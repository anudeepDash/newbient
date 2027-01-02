/**
 * Server-built notifications for flows that still save from the browser
 * (until Phases 4/5 move them to their own APIs). The browser only says what
 * happened and which record; the server loads the record, checks the caller
 * may trigger it, builds the email itself and sends it once.
 *
 *   POST /api/mail { action: 'event', event: 'pass-confirmed', guestlistId, entryId }
 */
import { getDb, nowIso, istDate, SITE_URL } from '../db.js';
import { notify, campaignInvitePush } from '../notify.js';
import { sendTransactional } from './send.js';
import { formatDate } from './layout.js';
import { render } from './templates/index.js';
import { createCampaign } from './campaigns.js';
import { sendPush } from '../push.js';
import { isCampaignCityMatch } from '../../../src/lib/constants.js';
import { normalizeEmail, isValidEmail } from '../mailing.js';
import { deliverGuestlistPass, ensureOrderPass, orderPassDates, passUrl, resolveGuestlist, advanceWaitlist } from '../passes.js';
import { isTemplateLive, sendTemplate } from '../whatsapp.js';
import { contactForAdmin, roleLabel } from '../teamAlerts.js';
import { tellPassHolders, countPassHolders } from '../passHolders.js';
import { tellPostsOpened } from '../postsOpen.js';
import { isRequiredTask } from '../../../src/lib/creator/tasks.js';
import { approvedSummary } from '../../../src/lib/outreach/whatsappTemplate.js';
import { ticketDeliveryOf, isTrip, TRIP_BRAND } from '../../../src/lib/ticketing.js';
import { campaignMailData, campaignPicture } from '../../../src/lib/outreach/campaignMail.js';
import { openCampaigns } from './openCampaigns.js';
import { payCampaign, payReferral, quietly } from '../earnPoints.js';

// The admin has its own host; staff emails link there.
const ADMIN_URL = 'https://admin.newbi.live';

class EventError extends Error {
    constructor(message, status = 400) { super(message); this.status = status; }
}

const FRESH_MS = 20 * 60 * 1000;
const isFresh = (iso) => Date.now() - (Date.parse(iso || '') || 0) < FRESH_MS;
const safePath = (p, fallback) => (typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') ? p.slice(0, 300) : fallback);
const idOk = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);

/** Marks a record so the same email can't be triggered twice. Returns false if it was already sent. */
const claimOnce = async (ref, field) => {
    const db = getDb();
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists && snap.data()?.mail?.[field]) return false;
        tx.set(ref, { mail: { [field]: nowIso() } }, { merge: true });
        return true;
    });
};

/* ---------- Passes ---------- */

const passFromGuestlist = async ({ guestlistId, entryId }, caller) => {
    if (!idOk(guestlistId) || !idOk(entryId)) throw new EventError('Missing guestlist entry.');
    const db = getDb();
    const entryRef = db.collection('guestlists').doc(guestlistId).collection('entries').doc(entryId);
    const entrySnap = await entryRef.get();
    if (!entrySnap.exists) throw new EventError('Entry not found.', 404);
    const entry = entrySnap.data();
    // The person who registered (right after registering) or staff (approving).
    const own = caller.uid && entry.userId && entry.userId === caller.uid;
    if (!caller.staff && !own && !isFresh(entry.createdAt || entry.appliedAt)) throw new EventError('Forbidden', 403);
    if (!['approved', 'confirmed'].includes(String(entry.status || '').toLowerCase())) throw new EventError('This place isn’t confirmed yet.', 409);
    // Issues the pass (passes/{ref}) if it doesn't exist yet, then sends it once.
    const out = await deliverGuestlistPass(db, guestlistId, entryId, { issuedBy: caller.staff ? (caller.email || 'staff') : 'self' });
    return out.duplicate ? { duplicate: true } : { delivery: out.delivery, ref: out.ref };
};

/* A guestlist sign-up the team is acting on (staff only): the entry, its holder and its list's title. */
const loadEntry = async ({ guestlistId, entryId }, caller, wantStatus) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(guestlistId) || !idOk(entryId)) throw new EventError('Missing guestlist entry.');
    const db = getDb();
    const ref = db.collection('guestlists').doc(guestlistId).collection('entries').doc(entryId);
    const snap = await ref.get();
    if (!snap.exists) throw new EventError('Entry not found.', 404);
    const entry = snap.data();
    if (String(entry.status || '').toLowerCase() !== wantStatus) throw new EventError(`This sign-up isn’t ${wantStatus === 'rejected' ? 'declined' : 'waiting for a fix'}.`, 409);
    const g = await resolveGuestlist(db, guestlistId).catch(() => null);
    return { ref, entry, title: g?.title || entry.title || 'the guestlist', image: g?.image || '' };
};

const entryContact = (entry) => ({ email: entry.customerEmail || entry.email, phone: entry.customerPhone || entry.phone, name: entry.customerName || entry.name });

/* Declined, and the admin ticked "tell them": once per sign-up. */
const guestlistDeclined = async (body, caller) => {
    const { ref, entry, title, image } = await loadEntry(body, caller, 'rejected');
    if (!(await claimOnce(ref, 'declinedNoticeAt'))) return { duplicate: true };
    const delivery = await notify('guestlist-declined', entry.userId || null, {
        name: entry.customerName || entry.name, eventName: title, image, reason: String(body.reason || '').trim().slice(0, 120),
    }, { to: entryContact(entry) });
    return { delivery };
};

/* The team asked for a fix on the task (entries/{id}.taskFix.note): once per request. */
const guestlistTaskChanges = async (body, caller) => {
    const { ref, entry, title, image } = await loadEntry(body, caller, 'changes');
    const askedAt = entry.taskFix?.at;
    if (!askedAt || entry.mail?.taskFixFor === askedAt) return { duplicate: true };
    await ref.set({ mail: { taskFixFor: askedAt } }, { merge: true });
    const delivery = await notify('guestlist-task-changes', entry.userId || null, {
        name: entry.customerName || entry.name, eventName: title, image, feedback: entry.taskFix?.note, guestlistId: body.guestlistId,
    }, { to: entryContact(entry) });
    return { delivery };
};

/* A place may have come free (a decline, a removal, more capacity): offer it to the waitlist. */
const guestlistSpotFreed = async ({ guestlistId }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(guestlistId)) throw new EventError('Missing guestlist.');
    return advanceWaitlist(getDb(), guestlistId);
};

/* Campaign deliverables just opened by the team: tell the creators group on WhatsApp (campaign_posts_open, "…can go up from today"). */
const postsOpened = async ({ campaignId, taskIds }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(campaignId)) throw new EventError('Missing campaign.');
    const ids = (Array.isArray(taskIds) ? taskIds : []).map(String).filter(Boolean).slice(0, 50);
    if (!ids.length) throw new EventError('Missing deliverables.');
    return tellPostsOpened({ db: getDb(), campaignId, taskIds: ids });
};

/* Ticketing → Settings → Tell pass holders: a change, or the event is cancelled. Call again while `remaining` > 0. */
const passHoldersNotice = (kind) => async ({ eventId, guestlistIds = [], change, refund, countOnly }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(eventId)) throw new EventError('Missing event.');
    const lists = (Array.isArray(guestlistIds) ? guestlistIds : []).filter(idOk).slice(0, 10);
    const db = getDb();
    if (countOnly) return { count: await countPassHolders(db, { eventId, guestlistIds: lists }) };
    const out = await tellPassHolders(db, { eventId, guestlistIds: lists, kind, change, refund, staffEmail: caller.email || 'staff' });
    if (out.error) throw new EventError(out.error);
    return out;
};

const orderItems = (order) => (Array.isArray(order.items) && order.items.length
    ? order.items.map(i => ({ name: i.name || 'Ticket', count: Number(i.count || 1), price: Number(i.price || 0) }))
    : [{ name: order.tierName || 'Ticket', count: Number(order.quantity || order.count || 1), price: Number(order.totalAmount || 0) / Math.max(1, Number(order.quantity || 1)) }]);

/** Shared with the checkout API: the email for a ticket order. */
export const sendOrderEmail = async (orderId, { event: eventDoc = null, whatsappOnly = false, emailOnly = false } = {}) => {
    const db = getDb();
    const orderRef = db.collection('ticket_orders').doc(orderId);
    const snap = await orderRef.get();
    if (!snap.exists) throw new EventError('Order not found.', 404);
    const order = snap.data();
    const status = String(order.status || '').toLowerCase();
    // Orders are free or paid on Razorpay, so there's nothing to say until one is confirmed.
    if (!['confirmed', 'approved', 'dispatched'].includes(status)) throw new EventError('This order has nothing to send.', 409);
    const email = normalizeEmail(order.customerEmail || order.email);
    // Staff re-sending on WhatsApp: no email needed, and it is a deliberate repeat, so no once-only claim.
    if (whatsappOnly) {
        if (!String(order.customerPhone || '').trim()) throw new EventError('This order has no phone number.', 422);
    } else {
        if (!isValidEmail(email)) throw new EventError('This order has no email address.', 422);
        if (!(await claimOnce(orderRef, 'passConfirmedAt'))) return { duplicate: true };
    }

    let ev = eventDoc;
    if (!ev && order.eventId) {
        const evSnap = await db.collection('upcoming_events').doc(order.eventId).get().catch(() => null);
        ev = evSnap?.exists ? evSnap.data() : {};
    }
    ev = ev || {};
    const ref = String(order.bookingRef || '');
    // Confirmed orders get a pass record too, so the gate scanner and the app show them like any other pass.
    if (ref) {
        await ensureOrderPass(db, orderId, order, ev).catch(err => console.warn('[MAIL/EVENTS] order pass not issued:', err.message));
    }
    const getsWhat = ticketDeliveryOf({ ticketDelivery: order.ticketDelivery || ev.ticketDelivery });
    // On a show over several days: a Season Pass says every date, a one-day ticket its own day's.
    const days = orderPassDates(order, ev);
    // A Ghumi Ghumi India trip: the day it leaves to the day it's back.
    const trip = isTrip(ev);
    const tripEnd = trip && String(ev.endDate || '').slice(0, 10) > String(ev.date || '').slice(0, 10) ? String(ev.endDate).slice(0, 10) : '';
    const tripDates = tripEnd ? `${formatDate(String(ev.date).slice(0, 10)).replace(/,?\s\d{4}$/, '')} – ${formatDate(tripEnd)}` : '';
    const data = {
        trip: trip || undefined,
        eventId: trip ? order.eventId : undefined,
        brand: trip ? (ev.presenters?.[0]?.name || ev.organizer || TRIP_BRAND) : undefined,
        pickup: trip ? String(ev.venueAddress || '').trim() : undefined,
        reportBy: trip ? String(ev.doorsOpen || '').trim() : undefined,
        // Part payment: what's paid, what's left and by when. Traveller details are due by the same day.
        amountPaid: trip && order.paymentPlan === 'part' ? Number(order.amountPaid ?? order.payNow ?? 0) : undefined,
        balance: trip ? Number(order.balanceDue || 0) : undefined,
        dueLabel: trip && order.balanceDueDate ? formatDate(order.balanceDueDate) : undefined,
        needsDetails: trip && !order.detailsSubmittedAt ? true : undefined,
        name: order.customerName,
        eventName: ev.title || order.eventTitle,
        date: days?.date || ev.date,
        dateLabel: days?.dateLabel || tripDates || undefined,
        time: ev.time,
        venue: ev.location || ev.venue,
        mapUrl: /^https:\/\/\S+$/i.test(String(ev.locationUrl || '').trim()) ? String(ev.locationUrl).trim() : '',
        ref,
        items: orderItems(order),
        totalAmount: Number(order.totalAmount || 0),
        platformFee: trip ? Number(order.platformFee || 0) : undefined,
        paymentRef: order.paymentRef && order.paymentRef !== 'FREE' ? order.paymentRef : '',
        // QR ticket, confirmation (no QR) or guestlist (name at the door): fixed on the order, else the event's setting.
        mode: getsWhat,
        // On a guestlist the door checks "Name + guests", so it needs how many are coming.
        qty: getsWhat === 'guestlist' ? Number(order.people) || Number(order.quantity) || 1 : undefined,
        source: 'order',
        passUrl: ref ? passUrl(ref) : '',
        city: ev.city || '',
        // The event's picture: the WhatsApp message's header and the email's banner.
        image: ev.hubImage || ev.image || '',
    };
    const delivery = await notify('pass-confirmed', order.userId || null, data, {
        to: { email, phone: order.customerPhone, name: order.customerName },
        ref: { collection: 'ticket_orders', id: orderId },
        // emailOnly: the team chose not to message the number (tickets made by hand).
        ...(whatsappOnly ? { skip: ['email', 'push', 'inApp'] } : emailOnly ? { skip: ['whatsapp'] } : {}),
    });
    return { delivery };
};

const REFUNDS = {
    sent: (amount) => `${amount ? `₹${amount.toLocaleString('en-IN')}` : 'Your money'} is going back to the way you paid. Banks usually take 5 to 7 working days.`,
    none: () => 'This order isn’t being refunded. Reply to us if you have a question.',
    talk: () => 'We’ll contact you about your refund.',
};

/* An order the team cancelled in Ticket sales, when they chose to tell the buyer: once per cancellation. */
const orderCancelled = async ({ orderId, refund }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(orderId)) throw new EventError('Missing order.');
    const db = getDb();
    const orderRef = db.collection('ticket_orders').doc(orderId);
    const found = await db.runTransaction(async (tx) => {
        const snap = await tx.get(orderRef);
        if (!snap.exists) throw new EventError('Order not found.', 404);
        const o = snap.data();
        if (String(o.status || '').toLowerCase() !== 'rejected') throw new EventError('This order isn’t cancelled.', 409);
        // An order brought back and cancelled again is told again.
        const at = o.rejectedAt || 'cancelled';
        if (o.mail?.cancelledFor === at) return null;
        tx.set(orderRef, { mail: { cancelledFor: at } }, { merge: true });
        return o;
    });
    if (!found) return { duplicate: true };
    // Trips have their own cancellation (api/_lib/trips.js).
    if (found.saleKind === 'trip') return { skipped: 'trip' };
    const evSnap = found.eventId ? await db.collection('upcoming_events').doc(found.eventId).get().catch(() => null) : null;
    const ev = evSnap?.exists ? evSnap.data() : {};
    const paid = Number(found.totalAmount) || 0;
    const delivery = await notify('order-cancelled', found.userId || null, {
        name: found.customerName,
        eventName: ev.title || found.eventTitle,
        image: ev.hubImage || ev.image || '',
        ref: found.bookingRef || '',
        refund: paid ? (Object.hasOwn(REFUNDS, String(refund)) ? REFUNDS[refund] : REFUNDS.talk)(paid) : 'It was free, so there’s nothing to refund.',
        orderId,
    }, { to: { email: found.customerEmail || found.email, phone: found.customerPhone, name: found.customerName }, ref: { collection: 'ticket_orders', id: orderId } });
    return { delivery };
};

const passFromOrder = async ({ orderId, channel }, caller) => {
    if (!idOk(orderId)) throw new EventError('Missing order.');
    if (!caller.staff) throw new EventError('Forbidden', 403);
    return sendOrderEmail(orderId, { whatsappOnly: channel === 'whatsapp' });
};

/* ---------- Creators ---------- */

const loadCreator = async (creatorId) => {
    if (!idOk(creatorId)) throw new EventError('Missing creator.');
    const ref = getDb().collection('creators').doc(creatorId);
    const snap = await ref.get();
    if (!snap.exists) throw new EventError('Creator not found.', 404);
    return { ref, creator: snap.data() };
};

const creatorDecision = (event) => async ({ creatorId, reason }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    const { creator } = await loadCreator(creatorId);
    const want = event === 'creator-approved' ? 'approved' : 'rejected';
    if (String(creator.profileStatus || '').toLowerCase() !== want) throw new EventError(`This creator isn't ${want}.`, 409);
    const uid = creator.uid || creatorId;
    if (event === 'creator-approved') await quietly(payReferral(getDb(), creatorId));
    const delivery = await notify(event, uid, {
        name: creator.displayName || creator.name,
        reason: event === 'creator-rejected' ? String(reason || creator.rejectionReason || '').slice(0, 600) : undefined,
        dashboardUrl: `${SITE_URL}/creator-dashboard`,
        reapplyUrl: `${SITE_URL}/creator/join`,
        campaigns: event === 'creator-approved' ? await openCampaigns(getDb(), creator.city) : [],
    }, {
        to: { email: creator.email, phone: creator.isPhoneVerified ? creator.phone : '', name: creator.displayName || creator.name },
        // One per creator per day, so a double click can't send two.
        idempotencyKey: `${event}_${creatorId}_${istDate()}`,
    });
    return { delivery };
};

/** Emails every matching creator about a new campaign, through the bulk queue. */
const campaignInvite = async ({ campaignId, again = false }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(campaignId)) throw new EventError('Missing campaign.');
    const db = getDb();
    const campRef = db.collection('campaigns').doc(campaignId);
    const campSnap = await campRef.get();
    if (!campSnap.exists) throw new EventError('Campaign not found.', 404);
    const campaign = { id: campaignId, ...campSnap.data() };
    // Once per campaign, unless staff explicitly announce it again.
    if (again === true) await campRef.set({ mail: { inviteQueuedAt: nowIso() } }, { merge: true });
    else if (!(await claimOnce(campRef, 'inviteQueuedAt'))) return { duplicate: true };

    const creatorsSnap = await db.collection('creators').get();
    const creators = creatorsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(c => String(c.profileStatus || 'approved').toLowerCase() !== 'rejected')
        .filter(c => isCampaignCityMatch(campaign.targetCity, c.city));
    const recipients = creators.filter(c => isValidEmail(c.email)).map(c => ({ email: c.email, name: c.displayName || c.name || '', role: 'Creator' }));

    const link = `${SITE_URL}/campaign/${encodeURIComponent(campaignId)}`;
    const data = {
        name: '{{name}}',
        campaignTitle: campaign.title,
        brand: campaign.brandName || campaign.brand,
        reward: campaign.reward,
        city: campaign.targetCity,
        deadline: campaign.deadline || campaign.applicationDeadline,
        description: campaign.description,
        campaignUrl: link,
        ...campaignMailData(campaign),
        campaignId,
    };
    let queued = null;
    if (recipients.length) {
        const email = render('campaign-invite', data, { origin: SITE_URL });
        queued = await createCampaign({
            createdBy: caller.email || caller.uid,
            subject: email.subject,
            html: email.html,
            recipients,
            accountType: 'creators',
            meta: { category: 'CREATORS', recipientType: 'campaign-invite', headerText: campaign.title || '' },
        });
        await campRef.set({ mail: { inviteCampaignId: queued.campaignId } }, { merge: true });
    }

    // Push to creators who allowed it (the in-app alert is still created by the admin).
    let pushed = 0;
    const withUid = creators.filter(c => c.uid || c.id).slice(0, 500);
    for (let i = 0; i < withUid.length; i += 20) {
        const res = await Promise.all(withUid.slice(i, i + 20).map(c => sendPush(c.uid || c.id, campaignInvitePush({
            brand: campaign.brand || campaign.brandName,
            campaignTitle: campaign.title,
            reward: campaign.reward,
            campaignId,
            campaignUrl: `/c/${encodeURIComponent(campaignId)}`,
        }))));
        pushed += res.filter(r => r.ok).length;
    }

    // No WhatsApp here. Announcing goes to everyone in the campaign's city ("Any" = every creator) with no
    // follower or niche check, and on 4 Nov 2026 that queued ~850 WhatsApps nobody meant to send. Campaign
    // WhatsApps go only from Outreach → WhatsApp → Campaign open, where the team sets the criteria and sees
    // exactly who gets it (api/_lib/outreachOpenCall.js).
    return { emailCampaignId: queued?.campaignId || null, emailed: queued?.queued || 0, pushed, whatsapp: 0 };
};

// Campaign pages live in the app (app.newbi.live/c/:id); the URL button suffix is the campaign id.
const CAMPAIGN_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://app.newbi.live').replace(/\/+$/, '');

/**
 * The shortlist welcome: email, WhatsApp (template `campaign_shortlisted`), push and the in-app alert,
 * with the campaign's WhatsApp group link. Only for creators who are on the shortlist; once per
 * creator per campaign unless `again` (the admin's "Send the welcome again").
 *   { campaignId, creatorIds: [doc id or uid], message?, again? } → { results: [{ id, delivery | skipped }] }
 */
const campaignShortlisted = async ({ campaignId, creatorIds = [], message = '', again = false }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(campaignId)) throw new EventError('Missing campaign.');
    const db = getDb();
    const campSnap = await db.collection('campaigns').doc(campaignId).get();
    if (!campSnap.exists) throw new EventError('Campaign not found.', 404);
    const campaign = campSnap.data();
    const ids = Array.from(new Set((Array.isArray(creatorIds) ? creatorIds : []).filter(idOk))).slice(0, 200);
    const campaignUrl = `${CAMPAIGN_ORIGIN}/c/${encodeURIComponent(campaignId)}`;
    const groupLink = /^https:\/\//.test(String(campaign.whatsappLink || '')) ? String(campaign.whatsappLink) : '';
    const note = String(message || '').slice(0, 600);

    const results = [];
    for (let i = 0; i < ids.length; i += 10) {
        const batch = await Promise.all(ids.slice(i, i + 10).map(async (id) => {
            let snap = await db.collection('creators').doc(id).get();
            if (!snap.exists) {
                const q = await db.collection('creators').where('uid', '==', id).limit(1).get();
                snap = q.empty ? null : q.docs[0];
            }
            if (!snap) return { id, skipped: 'Creator not found' };
            const creator = snap.data();
            if (!(creator.shortlistedCampaigns || []).includes(campaignId)) return { id, skipped: 'Not shortlisted' };
            if (!again && creator.campaignWelcome?.[campaignId]?.sentAt) return { id, skipped: 'Already sent' };
            const uid = creator.uid || snap.id;
            const delivery = await notify('campaign-shortlisted', uid, {
                name: creator.displayName || creator.name,
                campaignTitle: campaign.title,
                ...campaignMailData(campaign),
                brand: campaign.brand || campaign.brandName,
                reward: campaign.reward,
                deadline: campaign.deadline || campaign.endDate,
                groupLink,
                campaignUrl,
                campaignId,
                message: note,
            }, {
                // WhatsApp only to a number the creator verified (same rule as the approval message).
                to: { email: creator.email, phone: creator.isPhoneVerified ? (creator.whatsapp || creator.phone) : '', name: creator.displayName || creator.name },
                idempotencyKey: `shortlisted_${campaignId}_${snap.id}${again ? `_${Date.now() - (Date.now() % 60000)}` : ''}`,
            });
            const channels = Object.fromEntries(Object.entries(delivery).map(([k, v]) => [k, v?.status || 'unknown']));
            await snap.ref.set({ campaignWelcome: { [campaignId]: { sentAt: nowIso(), channels } } }, { merge: true }).catch(() => {});
            return { id, delivery: channels };
        }));
        results.push(...batch);
    }
    return { results };
};

/** The same welcome, sent by the server itself (a campaign that shortlists eligible applicants automatically). */
export const sendShortlistWelcome = (campaignId, creatorIds) => campaignShortlisted({ campaignId, creatorIds }, { staff: true });

/** The same review messages, sent by the server itself (a campaign POC's review, api/_lib/campaignPocs.js). */
export const sendSubmissionReviewed = (campaignId, reviews) => submissionReviewed({ campaignId, reviews }, { staff: true });

const submissionReviewed = async ({ campaignId, reviews = [], campaignPath }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(campaignId)) throw new EventError('Missing campaign.');
    const campSnap = await getDb().collection('campaigns').doc(campaignId).get();
    if (!campSnap.exists) throw new EventError('Campaign not found.', 404);
    const campaign = campSnap.data();
    const tasks = Array.isArray(campaign.tasks) ? campaign.tasks : [];
    const list = (Array.isArray(reviews) ? reviews : []).slice(0, 100);
    const results = [];
    for (const r of list) {
        if (!idOk(r.uid)) continue;
        const status = ['approved', 'rejected', 'changes'].includes(r.status) ? r.status : 'changes';
        const task = tasks.find(t => String(t.id) === String(r.taskId)) || {};
        const delivery = await notify('submission-reviewed', r.uid, {
            campaignTitle: campaign.title,
            image: campaignPicture(campaign),
            brandLogo: campaign.brandLogo || '',
            brand: campaign.brand || campaign.brandName || '',
            taskTitle: task.title || r.taskTitle,
            status,
            feedback: String(r.reason || '').slice(0, 800),
            campaignUrl: campaignPath ? `${SITE_URL}${safePath(campaignPath, '/')}` : `${CAMPAIGN_ORIGIN}/c/${encodeURIComponent(campaignId)}`,
            campaignId,
            taskId: r.taskId,
        }, { idempotencyKey: `review_${campaignId}_${r.taskId}_${r.uid}_${status}_${Date.now() - (Date.now() % 60000)}` });
        results.push({ uid: r.uid, delivery });
    }
    // Once a creator's last required post is approved, one "all approved" message (never one per post).
    const approvedUids = [...new Set(list.filter(r => idOk(r.uid) && r.status === 'approved').map(r => r.uid))];
    for (const uid of approvedUids) {
        // Before the message below: it marks the campaign as finished.
        await quietly(payCampaign(getDb(), campaignId, campaign, uid));
        const done = await allPostsApproved(campaignId, campaign, uid);
        if (done) results.push({ uid, allApproved: done });
    }
    return { results };
};

/* Checks every required task for this creator (new submissions doc, else the older per-task record) and tells them once. */
const allPostsApproved = async (campaignId, campaign, uid) => {
    const required = (Array.isArray(campaign.tasks) ? campaign.tasks : []).filter(isRequiredTask);
    if (!required.length) return null;
    const db = getDb();
    const subRef = db.collection('campaigns').doc(campaignId).collection('submissions').doc(uid);
    const sub = (await subRef.get().catch(() => null))?.data() || {};
    const statusOf = (t) => sub.tasks?.[t.id]?.status || t.submissions?.[uid]?.status || null;
    if (!required.every(t => String(statusOf(t) || '').toLowerCase() === 'approved')) return null;
    if (!(await claimOnce(subRef, 'allApprovedNotifiedAt'))) return null;
    const delivery = await notify('campaign-all-approved', uid, {
        campaignTitle: campaign.title,
        campaignId,
        summary: approvedSummary(required.map(t => t.title)),
        campaignUrl: `${CAMPAIGN_ORIGIN}/c/${encodeURIComponent(campaignId)}`,
    }, { idempotencyKey: `all_approved_${campaignId}_${uid}` });
    return delivery;
};

/* ---------- NB points (earnPoints.js checks each record itself) ---------- */

const PAY_MAX = 200;
const inTens = async (ids, pay) => {
    let paid = 0;
    for (let i = 0; i < ids.length; i += 10) paid += (await Promise.all(ids.slice(i, i + 10).map(id => quietly(pay(id))))).filter(Boolean).length;
    return paid;
};
const idList = (v) => [...new Set((Array.isArray(v) ? v : []).filter(idOk))].slice(0, PAY_MAX);

/* Work marked done by the team (a sheet, or by hand), which sends no review message: { campaignId, creatorIds }. */
const pointsCampaign = async ({ campaignId, creatorIds }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(campaignId)) throw new EventError('Missing campaign.');
    const snap = await getDb().collection('campaigns').doc(campaignId).get();
    if (!snap.exists) throw new EventError('Campaign not found.', 404);
    return { paid: await inTens(idList(creatorIds), id => payCampaign(getDb(), campaignId, snap.data(), id)) };
};

/* Creators approved in bulk, which sends no message either: { creatorIds }. */
const pointsReferral = async ({ creatorIds }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    return { paid: await inTens(idList(creatorIds), id => payReferral(getDb(), id)) };
};

/* ---------- Everything else ---------- */

const giveawayEntry = async ({ giveawayId }, caller) => {
    if (!caller.uid) throw new EventError('Sign in first.', 401);
    if (!idOk(giveawayId)) throw new EventError('Missing giveaway.');
    const db = getDb();
    const entryRef = db.collection('giveaway_entries').doc(`${giveawayId}_${caller.uid}`);
    const [entrySnap, gSnap] = await Promise.all([entryRef.get(), db.collection('giveaways').doc(giveawayId).get()]);
    if (!entrySnap.exists || !gSnap.exists) throw new EventError('Entry not found.', 404);
    if (!(await claimOnce(entryRef, 'entryEmailAt'))) return { duplicate: true };
    const g = gSnap.data();
    const entry = entrySnap.data();
    const endsAt = g.endDate ? `${g.endDate}${g.endTime ? `T${g.endTime}` : ''}` : '';
    const result = await sendTransactional('giveaway-entry', entry.email || caller.email, {
        name: entry.name || entry.fullName || caller.name,
        giveawayName: g.name || g.title,
        prize: g.prize || g.reward,
        endsAt,
        giveawayUrl: g.slug ? `${SITE_URL}/giveaway/${encodeURIComponent(g.slug)}` : SITE_URL,
    }, { uid: caller.uid, ref: { collection: 'giveaway_entries', id: entryRef.id } });
    return { email: result.status };
};

const payeeRegistered = async ({ payeeId }, caller) => {
    if (!caller.uid) throw new EventError('Sign in first.', 401);
    const db = getDb();
    let snap = null;
    if (idOk(payeeId)) {
        snap = await db.collection('finance_payees').doc(payeeId).get();
    } else {
        const q = await db.collection('finance_payees').where('submittedByUid', '==', caller.uid).limit(20).get();
        snap = q.docs.sort((a, b) => String(b.data().createdAt).localeCompare(String(a.data().createdAt)))[0] || null;
    }
    if (!snap?.exists) throw new EventError('Not found.', 404);
    const payee = snap.data();
    if (payee.submittedByUid !== caller.uid) throw new EventError('Forbidden', 403);
    if (!(await claimOnce(snap.ref, 'registeredEmailAt'))) return { duplicate: true };
    const acct = payee.paymentMode === 'UPI' ? payee.upiId : payee.bankDetails?.accountNumber;
    const result = await sendTransactional('payee-registered', payee.email || caller.email, {
        name: payee.name,
        method: payee.paymentMode,
        last4: acct ? String(acct).replace(/\s/g, '').slice(-4) : '',
    }, { uid: caller.uid, ref: { collection: 'finance_payees', id: snap.id } });
    return { email: result.status };
};

const staffAuthorized = async ({ email, role }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    const to = normalizeEmail(email);
    if (!isValidEmail(to)) throw new EventError('Invalid email.');
    const admins = await getDb().collection('admins').where('email', '==', to).limit(1).get();
    if (admins.empty) throw new EventError('That person isn’t on the team yet.', 409);
    const admin = admins.docs[0].data();
    const result = await sendTransactional('staff-authorized', to, { role: String(role || admin.role || '').slice(0, 40), adminUrl: `${ADMIN_URL}/admin` }, { idempotencyKey: `staff_${to}_${role}_${istDate()}` });
    // And on WhatsApp, when their number is known (admin record or verified account phone).
    let whatsapp = 'skipped';
    if (isTemplateLive('staff_authorized')) {
        const contact = await contactForAdmin(getDb(), admin);
        if (contact.phone) {
            const r = await sendTemplate({ to: contact.phone, template: 'staff_authorized', bodyParams: [contact.name, roleLabel(role || admin.role), to], event: 'staff-authorized', autoRetry: false });
            whatsapp = r.status;
        }
    }
    return { email: result.status, ok: result.ok, whatsapp };
};

/* Volunteers the team marked confirmed for a gig (Volunteer gigs → responses): a WhatsApp each, once. */
const gigSelected = async ({ responseIds = [] }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    const ids = (Array.isArray(responseIds) ? responseIds : []).filter(idOk).slice(0, 100);
    const db = getDb();
    const gigs = new Map();
    const results = [];
    for (const id of ids) {
        const ref = db.collection('form_responses').doc(id);
        const snap = await ref.get();
        if (!snap.exists) continue;
        const resp = snap.data();
        if (String(resp.status || '').toLowerCase() !== 'confirmed') continue;
        if (!gigs.has(resp.formId)) {
            const g = await db.collection('volunteer_gigs').where('formId', '==', resp.formId).limit(1).get().catch(() => null);
            gigs.set(resp.formId, g && !g.empty ? g.docs[0].data() : null);
        }
        const gig = gigs.get(resp.formId);
        if (!gig) continue;
        if (!(await claimOnce(ref, 'gigSelectedNotifiedAt'))) continue;
        const phoneField = (resp.fields || []).find(f => f.type === 'phone');
        const dates = (Array.isArray(gig.dates) && gig.dates.length ? gig.dates : [gig.date]).filter(Boolean);
        const delivery = await notify('gig-selected', resp.userId || null, {
            name: resp.name,
            gigTitle: gig.title,
            reportAt: [dates.map(d => formatDay(d)).join(', '), gig.time].filter(Boolean).join(', '),
            location: gig.location,
        }, { to: { phone: phoneField ? resp.answers?.[phoneField.id] : '', name: resp.name }, ref: { collection: 'form_responses', id } });
        results.push({ id, delivery });
    }
    return { results };
};

const formatDay = (d) => {
    const t = Date.parse(`${String(d).slice(0, 10)}T12:00:00+05:30`);
    return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : String(d);
};

/* Winners the team just confirmed: email, WhatsApp, push and the app, once per draw. */
const giveawayWon = async ({ giveawayId, entryIds = [] }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(giveawayId)) throw new EventError('Missing giveaway.');
    const db = getDb();
    const gSnap = await db.collection('giveaways').doc(giveawayId).get();
    if (!gSnap.exists) throw new EventError('Giveaway not found.', 404);
    const g = gSnap.data();
    const slug = g.slug || giveawayId;
    const ids = [...new Set((Array.isArray(entryIds) ? entryIds : []).filter(idOk))].slice(0, 100);
    const results = await Promise.all(ids.map(async (id) => {
        const ref = db.collection('giveaway_entries').doc(id);
        const entry = await db.runTransaction(async (tx) => {
            const e = (await tx.get(ref)).data();
            const draw = e?.drawId || 'won';
            if (!e || e.campaignId !== giveawayId || !e.isWinner || e.mail?.wonFor === draw) return null;
            tx.set(ref, { mail: { wonFor: draw } }, { merge: true });
            return e;
        });
        if (!entry) return { id, skipped: true };
        const user = entry.userId ? (await db.collection('users').doc(entry.userId).get()).data() || {} : {};
        // WhatsApp only to a number they proved is theirs.
        const phone = user.phoneVerified ? user.phone || user.phoneNumber || '' : '';
        const delivery = await notify('giveaway-won', entry.userId || null, {
            name: entry.name, giveawayName: g.name || g.title, prize: entry.prize || '', slug,
            giveawayUrl: `${CAMPAIGN_ORIGIN}/community/giveaways/${encodeURIComponent(slug)}`,
        }, { to: { email: entry.email, phone, name: entry.name }, skip: phone ? [] : ['whatsapp'], ref: { collection: 'giveaway_entries', id } });
        return { id, delivery };
    }));
    return { results, told: results.filter(r => r.delivery).length };
};

/* Creators shortlisted in the app who were just marked paid: once per payment. */
const campaignPaid = async ({ campaignId, creatorIds = [] }, caller) => {
    if (!caller.staff) throw new EventError('Forbidden', 403);
    if (!idOk(campaignId)) throw new EventError('Missing campaign.');
    const db = getDb();
    const campSnap = await db.collection('campaigns').doc(campaignId).get();
    if (!campSnap.exists) throw new EventError('Campaign not found.', 404);
    const campaign = campSnap.data();
    const ids = [...new Set((Array.isArray(creatorIds) ? creatorIds : []).filter(idOk))].slice(0, 100);
    const results = await Promise.all(ids.map(async (id) => {
        const byId = await db.collection('creators').doc(id).get();
        const creator = byId.exists ? byId.data() : (await db.collection('creators').where('uid', '==', id).limit(1).get()).docs[0]?.data();
        const payout = creator?.campaignPayouts?.[campaignId];
        if (payout?.status !== 'paid') return { id, skipped: true };
        const phone = creator.isPhoneVerified ? creator.whatsapp || creator.phone || '' : '';
        const delivery = await notify('campaign-paid', creator.uid || id, {
            name: creator.displayName || creator.name, campaignTitle: campaign.title, campaignId,
            ...campaignMailData(campaign),
            amount: Number(payout.amount) || 0, reference: payout.reference || '',
            campaignUrl: `${CAMPAIGN_ORIGIN}/c/${encodeURIComponent(campaignId)}`,
        }, {
            to: { email: creator.email, phone, name: creator.displayName || creator.name }, skip: phone ? [] : ['whatsapp'],
            idempotencyKey: `paid_${campaignId}_${id}_${payout.recordedAt || istDate()}`,
        });
        return { id, delivery };
    }));
    return { results, told: results.filter(r => r.delivery).length };
};

const HANDLERS = {
    'pass-confirmed': (body, caller) => (body.orderId ? passFromOrder(body, caller) : passFromGuestlist(body, caller)),
    'creator-approved': creatorDecision('creator-approved'),
    'creator-rejected': creatorDecision('creator-rejected'),
    'campaign-invite': campaignInvite,
    'campaign-shortlisted': campaignShortlisted,
    'submission-reviewed': submissionReviewed,
    'giveaway-entry': giveawayEntry,
    'payee-registered': payeeRegistered,
    'staff-authorized': staffAuthorized,
    'order-cancelled': orderCancelled,
    'giveaway-won': giveawayWon,
    'campaign-paid': campaignPaid,
    'gig-selected': gigSelected,
    'guestlist-declined': guestlistDeclined,
    'guestlist-task-changes': guestlistTaskChanges,
    'guestlist-spot-freed': guestlistSpotFreed,
    'posts-opened': postsOpened,
    'points-campaign': pointsCampaign,
    'points-referral': pointsReferral,
    'event-changed': passHoldersNotice('changed'),
    'event-cancelled': passHoldersNotice('cancelled'),
};

export const isEvent = (name) => Object.prototype.hasOwnProperty.call(HANDLERS, name);

/** caller: { uid, email, name, staff } → { status, body } */
export const handleEvent = async (name, body, caller) => {
    if (!isEvent(name)) return { status: 400, body: { success: false, error: 'Unknown event' } };
    try {
        const result = await HANDLERS[name](body || {}, caller);
        return { status: 200, body: { success: true, ...result } };
    } catch (err) {
        if (err instanceof EventError) return { status: err.status, body: { success: false, error: err.message } };
        console.error(`[MAIL] Event ${name} failed:`, err);
        return { status: 500, body: { success: false, error: 'Something went wrong sending that.' } };
    }
};
