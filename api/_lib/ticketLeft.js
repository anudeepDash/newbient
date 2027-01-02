/**
 * Ticketing → an event → Left before paying: one WhatsApp reminder to people who got as far as
 * the price and didn't book.
 *
 * Two ways someone ends up here:
 *   'summary'   they reached the Review step of the checkout (the price summary) and stopped.
 *               The checkout tells us (ticket-left, below) and we keep what they picked in
 *               checkout_left/{eventId}_{uid}. Signed-in people only.
 *   'payment'   they opened the payment window and never paid: a ticket_orders row still
 *               awaiting_payment after its 15-minute hold ran out.
 *
 * Nobody who has since booked, is paying right now, turned WhatsApp off, replied STOP or has no
 * verified number is listed. Someone counts as having left once LEFT_AFTER_MINUTES have passed.
 *
 *   ticket-left              (the checkout, signed in) { eventId, items: [{ id, count }], step }
 *   POST ?action=left-booking-list  { eventId }
 *     → { event, people: [{ key, name, phone, stage, picked, amount, leftAt, told }], skipped, booking, live, template, auto, rate }
 *   POST ?action=left-booking-send  { eventId, keys: [key], again? }
 *     → { queued, skipped: { already, notListed, paid } }
 *   POST ?action=left-booking-auto  { eventId, on }
 *     → { auto }
 *
 * One reminder per person per event (the queue job's id), whoever presses Send and however often.
 * By itself it sends only for events where the team switched that on (ticket_left_settings/{eventId}):
 * an hour after someone left, between 9 am and 9 pm in India, never about something older than two
 * days, and never more than one a day to the same person across every show.
 *
 * What people picked is deleted when they book, and after 30 days otherwise.
 */
import { APP_URL, getDb, nowIso } from './db.js';
import { headerImageUrl, imageHeaderFor, isTemplateLive, isWhatsAppConfigured, loadApprovedTemplates, toE164 } from './whatsapp.js';
import { enqueueJob, kickWorker, rateStatus, runQueue } from './outreachQueue.js';
import { contactIdFor } from './outreachThreads.js';
import { firstName } from './mail/layout.js';
import { promoFacts } from './eventPromo.js';
import { paidPaymentFor, razorpayConfigured } from './razorpay.js';
import { STOP_PAYLOAD } from '../../src/lib/outreach/whatsappTemplate.js';
import { AWAITING_PAYMENT, SOLD_STATUSES, eventSaleState, isTrip, linesAdmit, orderHoldsSeats, priceCart } from '../../src/lib/ticketing.js';

export const LEFT_ACTIONS = new Set(['left-booking-list', 'left-booking-send', 'left-booking-auto']);
export const LEFT_TEMPLATE = 'booking_left_reminder';
/* Someone has left once this long has passed since their last step in the checkout. */
export const LEFT_AFTER_MINUTES = 30;
/* The reminder that goes by itself waits this long, and never goes about something older than the window. */
export const AUTO_AFTER_MINUTES = 60;
export const AUTO_WINDOW_HOURS = 48;
/* Hours in India between which it may go by itself. */
export const AUTO_HOURS = { from: 9, to: 21 };
const KEEP_DAYS = 30;
const MAX_SEND = 1000;
const MAX_AUTO_EVENTS = 40;

const send = (res, status, body) => res.status(status).json(body);
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const short = (s, n) => {
    const v = String(s || '').trim();
    return v.length > n ? `${v.slice(0, n - 1).trimEnd()}…` : v;
};
const digits = (phone) => String(phone || '').replace(/\D/g, '');
const ms = (iso) => Date.parse(iso || '') || 0;
const istHour = (now) => Number(new Date(now).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }));

const draftRef = (db, eventId, uid) => db.collection('checkout_left').doc(`${eventId}_${uid}`);
/* One job per person per event. */
export const leftJobId = (eventId, phone) => `leftbooking_${eventId}_${digits(phone)}`.slice(0, 140);
const lastRef = (db, phone) => db.collection('ticket_left_reminded').doc(digits(phone));

const cartFromItems = (items) => {
    const cart = {};
    (Array.isArray(items) ? items : []).slice(0, 30).forEach((it) => {
        if (!it || typeof it.id !== 'string') return;
        cart[it.id] = (cart[it.id] || 0) + (Math.floor(Number(it.count)) || 0);
    });
    return cart;
};

const loadEvent = async (db, eventId) => {
    if (!eventId || eventId.length > 128 || eventId.includes('/')) return null;
    const snap = await db.collection('upcoming_events').doc(eventId).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
};

/* "2× GA – Day 1, 1× VIP": what the message and the team's list say they picked. */
export const pickedLine = (items) => short((Array.isArray(items) ? items : [])
    .filter(i => Number(i?.count) > 0)
    .map(i => `${Number(i.count)}× ${str(i.name, 60) || 'Ticket'}`)
    .join(', '), 120) || 'Your tickets';

// ── the checkout tells us ────────────────────────────────────────────────────

/**
 * The checkout reached the price summary (or went on to pay) with these tickets. Kept only for
 * someone signed in, on an event that's selling. Never fails the checkout: any problem is "not saved".
 */
export const recordLeft = async (db, body, decodedToken) => {
    const none = { success: true, saved: false };
    const uid = decodedToken?.uid;
    if (!uid) return none;
    try {
        const event = await loadEvent(db, str(body?.eventId, 128));
        if (!event?.isTicketed || eventSaleState(event).state !== 'open') return none;
        const { lines, subtotal } = priceCart(event, cartFromItems(body.items));
        if (!lines.length) return none;
        const ref = draftRef(db, event.id, uid);
        const cur = await ref.get();
        const now = nowIso();
        await ref.set({
            eventId: event.id,
            uid,
            items: lines.map(l => ({ id: l.id, name: l.name, count: l.count })),
            people: linesAdmit(lines),
            subtotal,
            step: body.step === 'pay' ? 'pay' : 'review',
            at: now,
            firstAt: (cur.exists && cur.data().firstAt) || now,
        });
        return { success: true, saved: true };
    } catch (err) {
        console.warn('[TICKET-LEFT] not recorded:', err.message);
        return none;
    }
};

/* They booked: what they picked before is no longer needed. */
export const forgetLeft = async (db, eventId, uid) => {
    if (!eventId || !uid) return;
    await draftRef(db, eventId, uid).delete().catch(() => {});
};

// ── who left ─────────────────────────────────────────────────────────────────

const numberOf = (u) => (u && (u.phoneVerified || u.isPhoneVerified) ? toE164(u.phone || u.phoneNumber) : null);

/**
 * Everyone who left this event's checkout and can be reminded, one row per number.
 * → { people: [{ key, phone, name, uid, stage, items, amount, leftAt, gatewayOrderIds }], skipped, booking }
 */
export const leftAudience = async (db, event, now = Date.now()) => {
    const [draftSnap, orderSnap, optSnap] = await Promise.all([
        db.collection('checkout_left').where('eventId', '==', event.id).get(),
        db.collection('ticket_orders').where('eventId', '==', event.id)
            .select('status', 'holdUntil', 'createdAt', 'userId', 'customerName', 'customerPhone', 'items', 'totalAmount', 'payNow', 'gatewayOrderId').get(),
        db.collection('creator_contacts').where('whatsappOptOut.at', '>', '').select().get().catch(() => ({ docs: [] })),
    ]);
    const stopped = new Set(optSnap.docs.map(d => d.id));
    const orders = orderSnap.docs.map(d => ({ orderId: d.id, ...d.data() }));

    // Booked already (or an older order the team is still checking), and paying this minute.
    const done = { uids: new Set(), phones: new Set() };
    const paying = { uids: new Set(), phones: new Set() };
    const mark = (set, o) => { if (o.userId) set.uids.add(o.userId); const p = toE164(o.customerPhone); if (p) set.phones.add(p); };
    orders.forEach((o) => {
        if (SOLD_STATUSES.includes(String(o.status)) || o.status === 'pending') mark(done, o);
        else if (orderHoldsSeats(o, new Date(now))) mark(paying, o);
    });

    // One row per person: by account, else by the number on the order.
    const rows = new Map();
    const put = (key, next) => {
        const cur = rows.get(key);
        if (!cur) { rows.set(key, next); return; }
        const newer = next.leftAt > cur.leftAt ? next : cur;
        rows.set(key, {
            ...cur, ...newer,
            stage: cur.stage === 'payment' || next.stage === 'payment' ? 'payment' : 'summary',
            name: newer.name || cur.name || next.name,
            orderPhone: newer.orderPhone || cur.orderPhone || next.orderPhone,
            gatewayOrderIds: [...new Set([...cur.gatewayOrderIds, ...next.gatewayOrderIds])],
        });
    };
    orders.forEach((o) => {
        if (o.status !== AWAITING_PAYMENT || orderHoldsSeats(o, new Date(now))) return;
        const orderPhone = toE164(o.customerPhone);
        if (!o.userId && !orderPhone) return;
        put(o.userId ? `u:${o.userId}` : `p:${orderPhone}`, {
            uid: o.userId || null, stage: 'payment', name: str(o.customerName, 80), orderPhone,
            items: Array.isArray(o.items) ? o.items : [], amount: Number(o.payNow ?? o.totalAmount) || 0,
            leftAt: o.holdUntil || o.createdAt || '', gatewayOrderIds: o.gatewayOrderId ? [o.gatewayOrderId] : [],
        });
    });
    draftSnap.docs.forEach((d) => {
        const x = d.data();
        if (!x.uid) return;
        put(`u:${x.uid}`, {
            uid: x.uid, stage: 'summary', name: '', orderPhone: null,
            items: Array.isArray(x.items) ? x.items : [], amount: Number(x.subtotal) || 0,
            leftAt: x.at || '', gatewayOrderIds: [],
        });
    });

    // Their accounts: the verified number, the name, and whether WhatsApp is off.
    const uids = [...new Set([...rows.values()].map(r => r.uid).filter(Boolean))];
    const users = new Map();
    for (let i = 0; i < uids.length; i += 100) {
        const part = uids.slice(i, i + 100);
        const snaps = await db.getAll(...part.map(uid => db.collection('users').doc(uid)));
        snaps.forEach((s, k) => { if (s.exists) users.set(part[k], s.data()); });
    }

    const skipped = { noNumber: 0, whatsappOff: 0, optedOut: 0 };
    // Still at it: paying this minute, or stopped too recently to call it leaving.
    const busy = new Set([...paying.uids].map(uid => `u:${uid}`));
    orders.forEach((o) => { if (!o.userId && orderHoldsSeats(o, new Date(now)) && toE164(o.customerPhone)) busy.add(`p:${toE164(o.customerPhone)}`); });
    const byPhone = new Map();
    [...rows.values()].sort((a, b) => String(b.leftAt).localeCompare(String(a.leftAt))).forEach((r) => {
        const u = r.uid ? users.get(r.uid) : null;
        if (u && (u.mergedInto || u.isBlocked)) return;
        // The number they verified; for someone who got to payment, the one on their order (the checkout asks for a verified one).
        const phone = numberOf(u) || r.orderPhone;
        const id = r.uid ? `u:${r.uid}` : `p:${phone}`;
        if ((r.uid && done.uids.has(r.uid)) || (phone && done.phones.has(phone))) return;
        if ((r.uid && paying.uids.has(r.uid)) || (phone && paying.phones.has(phone))) { busy.add(id); return; }
        // Still in the checkout, as far as we can tell.
        if (now - ms(r.leftAt) < LEFT_AFTER_MINUTES * 60_000) { busy.add(id); return; }
        if (!phone) { skipped.noNumber += 1; return; }
        if (u?.channelPrefs?.whatsapp === false) { skipped.whatsappOff += 1; return; }
        if (stopped.has(contactIdFor(phone))) { skipped.optedOut += 1; return; }
        if (byPhone.has(phone)) return;
        byPhone.set(phone, {
            key: phone.slice(1), phone, uid: r.uid,
            name: str(r.name || u?.name || (u?.displayName === 'Member' ? '' : u?.displayName), 80),
            stage: r.stage, items: r.items, amount: r.amount, leftAt: r.leftAt, gatewayOrderIds: r.gatewayOrderIds,
        });
    });
    return { people: [...byPhone.values()], skipped, booking: busy.size };
};

/* Which of these numbers were already reminded about this event. */
const toldState = async (db, eventId, phones) => {
    const out = new Map();
    for (let i = 0; i < phones.length; i += 100) {
        const part = phones.slice(i, i + 100);
        const snaps = await db.getAll(...part.map(p => db.collection('outreach_queue').doc(leftJobId(eventId, p)))).catch(() => []);
        snaps.forEach((s, k) => {
            if (!s.exists) return;
            const status = s.data().status === 'sending' ? 'queued' : s.data().status;
            if (['queued', 'sent', 'failed'].includes(status)) out.set(part[k], status);
        });
    }
    return out;
};

// ── the message ──────────────────────────────────────────────────────────────

/* The template's variables, in order: name, the show, when, where, what they picked. */
export const leftParams = (event, person) => {
    const f = promoFacts(event);
    return [firstName(person.name), f.title, f.when, f.where, pickedLine(person.items)];
};

/* Why this event can't be reminded about right now, or null. */
const eventProblem = (event) => {
    if (!event.isTicketed) return 'This event isn’t selling tickets.';
    if (eventSaleState(event).state !== 'open') return 'Sales for this event aren’t open, so there’s nothing to come back to.';
    if (event.listed === false || event.showInApp === false) return 'This event is hidden in the app, so the Finish booking button wouldn’t open it. Show it in the app first.';
    return null;
};

/**
 * Someone who opened the payment window: ask Razorpay once more before nudging them. A payment that
 * did go through is confirmed here (their ticket goes out) and they aren't reminded.
 */
const paidAfterAll = async (db, person, { paidCheck, settle }) => {
    for (const gatewayOrderId of person.gatewayOrderIds || []) {
        const paid = await paidCheck(gatewayOrderId).catch(() => null);
        if (!paid) continue;
        await settle(db, gatewayOrderId, paid.id).catch(err => console.warn('[TICKET-LEFT] late payment not settled:', err.message));
        return true;
    }
    return false;
};

const defaultSettle = async (db, gatewayOrderId, paymentId) => (await import('./tickets.js')).settleTicketByGatewayOrder(db, gatewayOrderId, paymentId);

/** Queues the reminder for these people. → { queued, already, paid } */
const queueReminders = async (db, event, people, { by, again = false, paidCheck, settle }) => {
    const template = LEFT_TEMPLATE;
    const image = event.hubImage || event.image;
    const header = imageHeaderFor(template, headerImageUrl(image) ? image : null);
    const buttons = [{ index: 0, param: event.id }, { index: 1, payload: STOP_PAYLOAD }];
    const out = { queued: 0, already: 0, paid: 0 };
    for (const p of people) {
        if (paidCheck && p.gatewayOrderIds?.length && await paidAfterAll(db, p, { paidCheck, settle })) { out.paid += 1; continue; }
        const bodyParams = leftParams(event, p);
        const id = await enqueueJob(db, {
            id: leftJobId(event.id, p.phone),
            kind: 'template',
            again,
            createdBy: by,
            data: {
                phone: p.phone, name: p.name || null, template, language: null, header, bodyParams, buttons,
                eventId: event.id,
                text: `${isTrip(event) ? 'Booking not finished' : 'Tickets not booked'}: ${bodyParams[1]} (${bodyParams[4]})`,
            },
        });
        if (!id) { out.already += 1; continue; }
        out.queued += 1;
        await lastRef(db, p.phone).set({ at: nowIso(), eventId: event.id }).catch(() => {});
    }
    return out;
};

const startSending = async (db) => {
    const req = { headers: { host: new URL(APP_URL).host } };
    if (!(await kickWorker(req, 0).catch(() => false))) await runQueue({ db, deadline: Date.now() + 15_000 }).catch(() => null);
};

const readAuto = async (db, eventId) => {
    const snap = await db.collection('ticket_left_settings').doc(eventId).get();
    return { on: Boolean(snap.exists && snap.data().auto === true), afterMinutes: AUTO_AFTER_MINUTES, from: AUTO_HOURS.from, to: AUTO_HOURS.to };
};

// ── the team's screen ────────────────────────────────────────────────────────

const handleList = async (req, res, { db }) => {
    const event = await loadEvent(db, str(req.body?.eventId, 128));
    if (!event) return send(res, 404, { success: false, error: 'Event not found.' });
    const { people, skipped, booking } = await leftAudience(db, event);
    const told = await toldState(db, event.id, people.map(p => p.phone));
    return send(res, 200, {
        success: true,
        event: { id: event.id, title: event.title || '', trip: isTrip(event), problem: eventProblem(event), facts: promoFacts(event) },
        people: people.map(p => ({
            key: p.key, name: p.name, phone: p.phone, stage: p.stage, picked: pickedLine(p.items), amount: p.amount, leftAt: p.leftAt,
            told: told.get(p.phone) || null,
        })),
        skipped,
        booking,
        template: LEFT_TEMPLATE,
        live: isWhatsAppConfigured() && isTemplateLive(LEFT_TEMPLATE),
        auto: await readAuto(db, event.id),
        rate: await rateStatus(db),
    });
};

const handleSend = async (req, res, { db, actor }, deps = {}) => {
    const b = req.body || {};
    if (!isWhatsAppConfigured()) return send(res, 409, { success: false, error: 'The WhatsApp API isn’t set up yet.' });
    const event = await loadEvent(db, str(b.eventId, 128));
    if (!event) return send(res, 404, { success: false, error: 'Event not found.' });
    if (!isTemplateLive(LEFT_TEMPLATE)) return send(res, 409, { success: false, error: `${LEFT_TEMPLATE} isn’t approved by Meta yet. Submit it from WhatsApp → Templates; it switches on by itself once Meta approves it.` });
    const problem = eventProblem(event);
    if (problem) return send(res, 409, { success: false, error: problem });
    const keys = [...new Set((Array.isArray(b.keys) ? b.keys : []).map(k => digits(str(k, 20))).filter(Boolean))];
    if (!keys.length) return send(res, 400, { success: false, error: 'Choose at least one person.' });
    if (keys.length > MAX_SEND) return send(res, 400, { success: false, error: `Up to ${MAX_SEND} at a time.` });

    // Checked again here: only people who are still in the list (haven't booked since, haven't said stop).
    const { people } = await leftAudience(db, event);
    const byKey = new Map(people.map(p => [p.key, p]));
    const chosen = keys.map(k => byKey.get(k)).filter(Boolean);
    const out = await queueReminders(db, event, chosen, {
        by: actor.actorEmail || 'Newbi team',
        again: b.again === true,
        paidCheck: deps.paidCheck || (razorpayConfigured() ? paidPaymentFor : null),
        settle: deps.settle || defaultSettle,
    });
    if (out.queued) await startSending(db);
    return send(res, 200, { success: true, queued: out.queued, skipped: { already: out.already, notListed: keys.length - chosen.length, paid: out.paid }, rate: await rateStatus(db) });
};

const handleAuto = async (req, res, { db, actor }) => {
    const event = await loadEvent(db, str(req.body?.eventId, 128));
    if (!event) return send(res, 404, { success: false, error: 'Event not found.' });
    const on = req.body?.on === true;
    await db.collection('ticket_left_settings').doc(event.id).set({ auto: on, eventId: event.id, by: actor.actorEmail || null, at: nowIso() }, { merge: true });
    return send(res, 200, { success: true, auto: await readAuto(db, event.id) });
};

export const handleLeftAction = async (action, req, res, ctx, deps) => {
    await loadApprovedTemplates();
    if (action === 'left-booking-list') return handleList(req, res, ctx);
    if (action === 'left-booking-send') return handleSend(req, res, ctx, deps);
    if (action === 'left-booking-auto') return handleAuto(req, res, ctx);
    return send(res, 400, { success: false, error: 'Unknown action.' });
};

// ── by itself ────────────────────────────────────────────────────────────────

/**
 * The reminder that goes by itself, for events where the team switched it on. Run by the mail worker
 * every 15 minutes (api/mail.js). → { events, queued }
 */
export const runLeftReminders = async ({ db = getDb(), now = Date.now(), deadline = Date.now() + 10_000, paidCheck, settle = defaultSettle } = {}) => {
    const report = { events: 0, queued: 0 };
    const hour = istHour(now);
    if (hour < AUTO_HOURS.from || hour >= AUTO_HOURS.to || !isWhatsAppConfigured()) return report;
    const settings = await db.collection('ticket_left_settings').where('auto', '==', true).limit(MAX_AUTO_EVENTS).get();
    if (settings.empty) return report;
    await loadApprovedTemplates();
    if (!isTemplateLive(LEFT_TEMPLATE)) return report;
    const check = paidCheck === undefined ? (razorpayConfigured() ? paidPaymentFor : null) : paidCheck;

    for (const doc of settings.docs) {
        if (Date.now() >= deadline) break;
        const event = await loadEvent(db, doc.id);
        if (!event || eventProblem(event)) continue;
        report.events += 1;
        const { people } = await leftAudience(db, event, now);
        const due = people.filter((p) => {
            const age = now - ms(p.leftAt);
            return age >= AUTO_AFTER_MINUTES * 60_000 && age <= AUTO_WINDOW_HOURS * 3_600_000;
        });
        if (!due.length) continue;
        const told = await toldState(db, event.id, due.map(p => p.phone));
        const fresh = [];
        for (const p of due) {
            if (told.has(p.phone)) continue;
            // One a day at most for anyone, whichever shows they looked at.
            const last = await lastRef(db, p.phone).get();
            if (last.exists && now - ms(last.data().at) < 86_400_000) continue;
            fresh.push(p);
        }
        if (!fresh.length) continue;
        const out = await queueReminders(db, event, fresh, { by: 'Sent by itself', paidCheck: check, settle });
        report.queued += out.queued;
    }
    return report;
};

/** What people picked is kept for 30 days at most. → how many were deleted */
export const cleanLeft = async (db = getDb(), now = Date.now()) => {
    const before = new Date(now - KEEP_DAYS * 86_400_000).toISOString();
    let gone = 0;
    for (const name of ['checkout_left', 'ticket_left_reminded']) {
        const snap = await db.collection(name).where('at', '<', before).limit(300).get();
        await Promise.all(snap.docs.map(d => d.ref.delete().then(() => { gone += 1; }).catch(() => {})));
    }
    return gone;
};
