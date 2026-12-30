/**
 * Passes: the one record both ticket flows produce (Phase 5).
 *
 *   passes/{ref}  { ref (10 chars), eventId, holderUid, holderName, holderPhone, holderEmail,
 *                   source: 'guestlist' | 'campaign', sourceId, entryId?, creatorId?,
 *                   status: 'issued' | 'checked_in' | 'revoked', qty, tier, note,
 *                   qr (a Newbi QR pass that the gate scanner accepts),
 *                   externalTicket? { kind: 'link' | 'pdf', url | storagePath, filename, provider, qty, tier, note },
 *                   plusOneNames? (the names of the people coming with them, guestlists only),
 *                   event { title, date, time, venue, city, mapUrl, image }, campaignTitle?,
 *                   mode: 'qr' | 'rsvp' | 'confirmation' | 'guestlist' | 'inperson' (the last three: campaign passes without a QR),
 *                   qtyDue? (campaign passes: their full count, while a first send was for fewer),
 *                   inPerson? (campaign passes: how many were handed over in person, so a QR pass sent later is only for the rest),
 *                   delivery { email, whatsapp, push, inApp }, issuedAt, issuedBy,
 *                   qrCode? (a new code on its QR, sent for another day of the show; the ref stays), previousCodes?,
 *                   entryRound?, reentry? { label, at, by, fresh }, entryHistory? [{ round, label, code, checkedInAt, checkedInBy }] }
 *
 * Only this module writes passes (Admin SDK, in transactions). Holders read
 * their own (holderUid == uid); staff read all. One pass per person per
 * guestlist/campaign is enforced with a key doc: pass_keys/{source}_{sourceId}_{uid}.
 *
 * Served as /api/forms?type=passes&action=… (the project is at Vercel's
 * function limit, so this lives inside an existing function):
 *
 *   GET  guestlist                {id}                         public view of a guestlist (+ your place)
 *   POST register-guestlist       {guestlistId, guests, guestNames?, taskSubmission}   signed in
 *   POST register-guestlist-guest {guestlistId, name, email, phone, guests, guestNames?, taskSubmission}
 *                                 without an account (closed sign-in); one place per phone/email
 *   GET  get                      {ref}                        a pass to show (holder/staff get everything)
 *   POST file                     {ref} or {token}             short-lived link to the ticket PDF / link
 *   GET  open-token               {token}                      the ticket behind a signed /t/<token> link
 *   POST issue-campaign           {campaignId, creatorIds, kind?, qty?, due?, tier?, note?}   staff
 *                                 due: their full count when this send is for fewer (qty); kept as pass.qtyDue
 *                                 kind 'qr' (default: the campaign's passKind), 'confirmation' (no QR)
 *                                 or 'guestlist' (no QR: their name is on the door list, and they're told so)
 *                                 or 'inperson' (qty passes were handed over in person; nothing is sent, and
 *                                 the QR pass sent later with everyone's is for their count minus these)
 *   POST issue-campaign-external  {campaignId, uploadId, rows: [...]}                   staff
 *   GET  mine                     {}                     the caller's own passes             user
 *   POST staff-list               {campaignId} | {ids}   a campaign's or event's passes      staff
 *                                 (+ the campaign's send log). The browser reads these through
 *                                 here when Firestore rules don't let it read passes directly.
 *   POST event-issued             {eventIds}         tickets without an order, per event           staff
 *   POST retier                   {ref, tier?, qty?} change a campaign pass's category and/or count  staff
 *                                 (an upgrade); the creator is told on every channel
 *   POST upload-start / upload-finish / upload-pdf                                       staff
 *   POST resend                   {ref} | {campaignId, failedOnly}                       staff
 *   POST revoke                   {ref, reason?}                                         staff
 *   POST checkin                  {code, eventId, guestlistIds}                          staff (gate scanner)
 *   POST reentry-state / reentry  {eventId} | {campaignId}, …   passes for another day of the show  staff
 *                                 (restart the same QR, or send new QR codes: pass.qrCode, pass_codes/{code})
 */
import crypto from 'node:crypto';
import { getStorage } from 'firebase-admin/storage';
import { getDb, FieldValue, nowIso, istDate } from './db.js';
import { verifyToken } from './auth.js';
import { notify } from './notify.js';
import { isStaffCaller, normalizeEmail } from './mailing.js';
import { makeSignedToken, readSignedToken } from './linkSign.js';
import { reserveSeats, issuedLines } from './eventSeats.js';
import { passTickets } from '../../src/lib/eventTickets.js';
import { toE164 } from './whatsapp.js';
import { cleanAmbient, firstAmbient } from '../../src/lib/ambientColor.js';
import { ticketDeliveryOf, eventTiers, SOLD_STATUSES } from '../../src/lib/ticketing.js';
import { orderSegments, dayDate, eventDates, isMultiDay, orderPassDays, campaignPassDays, dateRangeLabel } from '../../src/lib/ticketSegments.js';

export const APP_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://app.newbi.live').replace(/\/+$/, '');
export const passUrl = (ref) => `${APP_ORIGIN}/p/${encodeURIComponent(ref)}`;
/* The pass as a ticket picture (api/_lib/ticketImage.js); v changes when the pass is sent again, so chats fetch it fresh. */
export const ticketImageUrl = (ref, v = 0) => `${APP_ORIGIN}/api/qr?ticket=${encodeURIComponent(ref)}${v ? `&v=${v}` : ''}`;
const campaignUrl = (id) => `${APP_ORIGIN}/c/${encodeURIComponent(id)}`;
const ticketLinkUrl = (token) => `${APP_ORIGIN}/t/${token}`;

const TICKET_LINK_TTL = 60 * 60 * 24 * 45; // WhatsApp/email "View ticket" links: 45 days
const FILE_URL_TTL_MS = 10 * 60 * 1000; // a PDF link handed to the browser
const META_FETCH_TTL_MS = 60 * 60 * 1000; // a PDF link Meta fetches for the WhatsApp document header
const MAX_PDF_BYTES = 3 * 1024 * 1024;
const MAX_BATCH = 25;

export class PassError extends Error {
    constructor(code, message, status = 400, extra = {}) {
        super(message);
        this.code = code;
        this.status = status;
        this.extra = extra;
    }
}

/* ---------- refs and small helpers ---------- */

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const makePassRef = () => Array.from({ length: 10 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
// New refs are 10 characters; passes migrated from old orders keep their NB-XXXXX code.
export const isPassRef = (v) => typeof v === 'string' && /^[A-Z0-9-]{5,16}$/.test(v);
const idOk = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
const str = (v, n = 300) => (v === undefined || v === null ? '' : String(v).trim().slice(0, n));
const intIn = (v, min, max, fallback) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const present = (v) => v !== undefined && v !== null && String(v).trim() !== '' && !/^(—|-|tbd|tba|n\/a)$/i.test(String(v).trim());
const pick = (...values) => values.find(present) ?? null;
const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''));
// A map link the app can open: https only, nothing else.
const mapLink = (v) => (/^https:\/\/\S+$/i.test(str(v, 600)) ? str(v, 600) : undefined);
const firstName = (name) => str(name).split(/\s+/)[0] || '';
const CLOSED = /^(closed|archived|ended|expired|inactive|draft|hidden|cancel+ed|past)$/i;

/** Reads a pass code from what a scanner sees: a /p/REF link, JSON {ref}, or the code itself. */
export const refFromCode = (raw) => {
    let text = String(raw || '').trim();
    for (let i = 0; i < 2; i++) { try { text = decodeURIComponent(text); } catch { break; } }
    try { const o = JSON.parse(text); if (o?.ref) return String(o.ref).trim().toUpperCase(); } catch { /* not JSON */ }
    const link = text.match(/\/(?:p|ticket)\/([A-Za-z0-9-]{5,16})(?:[/?#]|$)/);
    if (link) return link[1].toUpperCase();
    return text.toUpperCase().replace(/\s+/g, '');
};

/* An event day ("2026-10-20") ends at midnight in India, where the events are. */
const endOfEventDay = (date) => {
    if (!date) return null;
    const raw = typeof date?.toDate === 'function' ? date.toDate().toISOString() : String(date);
    const day = raw.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return new Date(`${day}T23:59:59+05:30`);
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
};
const isPastDate = (date) => {
    const end = endOfEventDay(date);
    return Boolean(end && end.getTime() < Date.now());
};

const toIso = (v) => {
    if (!v) return null;
    if (typeof v?.toDate === 'function') return v.toDate().toISOString();
    return String(v);
};

/* ---------- storage (ticket PDFs) ---------- */

let storageOverride = null;
export const setStorageForTests = (s) => { storageOverride = s; };

const bucket = () => {
    if (storageOverride) return storageOverride;
    const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'newbi-ent-v2').trim();
    const name = (process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`).trim();
    return getStorage().bucket(name);
};

const signedFileUrl = async (storagePath, ttlMs, filename) => {
    const [url] = await bucket().file(storagePath).getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: Date.now() + ttlMs,
        ...(filename ? { responseDisposition: `inline; filename="${filename.replace(/["\\]/g, '')}"` } : {}),
        responseType: 'application/pdf',
    });
    return url;
};

const safeFileName = (name) => {
    const base = str(name, 120).replace(/\.pdf$/i, '').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'ticket';
    return `${base}.pdf`;
};

/* ---------- callers ---------- */

const callerFrom = async (req) => {
    const token = await verifyToken(req);
    if (!token) return { uid: null, staff: false, token: null };
    return { uid: token.uid, email: normalizeEmail(token.email), staff: await isStaffCaller(token, getDb()), token };
};

const requireUser = (caller) => { if (!caller.uid) throw new PassError('AUTH', 'Sign in to continue.', 401); };
const requireStaff = (caller) => { if (!caller.staff) throw new PassError('FORBIDDEN', 'Only the Newbi team can do this.', 403); };

/** The signed-in person as the server sees them: users/{uid} plus their verified sign-in details. */
const loadProfile = async (db, caller) => {
    const snap = await db.collection('users').doc(caller.uid).get().catch(() => null);
    const data = snap?.exists ? snap.data() : {};
    const authPhone = toE164(caller.token?.phone_number);
    const phone = toE164(pick(data.phone, data.phoneNumber, authPhone));
    return {
        name: str(pick(data.name, data.displayName, caller.token?.name), 120),
        email: normalizeEmail(pick(data.email, caller.token?.email)) || '',
        phone: phone || '',
        phoneVerified: Boolean(phone && (data.phoneVerified || data.isPhoneVerified || (authPhone && authPhone === phone))),
    };
};

/* ---------- guestlists ---------- */

/**
 * A guestlist, merged with its event (or gig) for the details people see.
 * An event card made from a guestlist (it carries guestlistId) is that list:
 * its id resolves to the list, so sign-ups never split into a second one.
 */
export const resolveGuestlist = async (db, id, depth = 0) => {
    if (!idOk(id)) return null;
    const [glSnap, evSnap, gigSnap] = await Promise.all([
        db.collection('guestlists').doc(id).get(),
        db.collection('upcoming_events').doc(id).get(),
        db.collection('volunteer_gigs').doc(id).get(),
    ]);
    const gl = glSnap.exists ? glSnap.data() : null;
    let ev = evSnap.exists ? { id, ...evSnap.data() } : null;
    if (!ev && gl?.eventId && idOk(gl.eventId) && gl.eventId !== id) {
        const s = await db.collection('upcoming_events').doc(gl.eventId).get();
        if (s.exists) ev = { id: gl.eventId, ...s.data() };
    }
    if (ev?.id === id && idOk(ev.guestlistId) && ev.guestlistId !== id && depth < 2) {
        const linked = await resolveGuestlist(db, ev.guestlistId, depth + 1);
        if (linked) return linked;
    }
    const gig = gigSnap.exists ? gigSnap.data() : null;
    if (!gl && !ev?.isGuestlistEnabled && !gig?.guestlistEnabled) return null;

    const taskOn = Boolean((gl?.hasGuestlistTask && gl?.guestlistTask) || (!gl && ev?.hasGuestlistTask && ev?.guestlistTask));
    const task = taskOn ? (gl?.guestlistTask || ev?.guestlistTask) : null;
    const date = pick(ev?.date, gl?.date, gig?.date);
    const status = String(pick(gl?.status, ev?.status, gig?.status) || '');
    const maxSpots = Number(gl?.maxSpots ?? ev?.maxSpots) || 0;
    const taken = Math.max(0, Number(gl?.currentSpots) || 0);
    return {
        id,
        exists: Boolean(gl),
        eventId: ev?.id || (idOk(gl?.eventId) ? gl.eventId : null),
        title: str(pick(gl?.title, ev?.title, gig?.title), 200),
        description: str(pick(ev?.description, gl?.description, gig?.description), 4000),
        image: pick(ev?.hubImage, ev?.image, gl?.image, gl?.poster, gl?.thumbnail, gig?.image, gig?.poster),
        // The admin's glow colour for the picture (lib/ambientColor.js); blank samples it.
        ambientColor: firstAmbient(ev?.ambientColor, gl?.ambientColor, gig?.ambientColor),
        date: toIso(date),
        time: pick(ev?.time, gl?.time, gig?.time),
        venue: pick(ev?.location, ev?.venue, gl?.location, gl?.venue, gig?.location),
        city: pick(ev?.city, gl?.city, gig?.city),
        mapUrl: mapLink(ev?.locationUrl) || mapLink(gl?.locationUrl) || mapLink(gig?.locationUrl) || null,
        mode: (pick(gl?.guestlistMode, ev?.guestlistMode) || 'qr') === 'rsvp' ? 'rsvp' : 'qr',
        // "11:00 PM": guestlist entry closes then (nightlife lists); the morning of the event people are told.
        entryUntil: str(pick(gl?.entryUntil, ev?.entryUntil), 40) || null,
        perUserLimit: Math.max(1, Number(gl?.perUserLimit ?? ev?.perUserLimit) || 1),
        maxSpots,
        spotsLeft: maxSpots > 0 ? Math.max(0, maxSpots - taken) : null,
        closed: CLOSED.test(status.trim()) || gl?.isActive === false || ev?.isGuestlistEnabled === false && !gl,
        past: isPastDate(date),
        needsApproval: Boolean((task && task.reviewRequired !== false) || gl?.requiresApproval === true || gl?.approvalRequired === true),
        task: task ? compact({
            title: str(task.title, 200),
            description: str(task.description, 2000),
            allowFileUpload: task.allowFileUpload !== false,
            requireFileUpload: Boolean(task.requireFileUpload),
            fileTypeHint: str(task.fileTypeHint, 120),
            allowLink: task.allowLink !== false,
            requireLink: Boolean(task.requireLink),
            linkPlaceholder: str(task.linkPlaceholder, 200),
            allowText: task.allowText !== false,
            requireText: Boolean(task.requireText),
            textPrompt: str(task.textPrompt, 500),
        }) : null,
        artists: Array.isArray(ev?.artists) ? ev.artists.map(a => (typeof a === 'string' ? a : a?.name)).filter(present).slice(0, 12) : [],
        isTicketed: Boolean(ev?.isTicketed),
        raw: { gl, ev, gig },
    };
};

// ambientColor is kept even when blank (Auto), so switching a list back to Auto clears the pass's copy.
const eventSnapshot = (g) => ({ ...compact({ title: g.title, date: g.date, time: g.time, venue: g.venue, city: g.city, mapUrl: g.mapUrl, image: g.image }), ambientColor: cleanAmbient(g.ambientColor) });

// Names of the people coming with the holder: one per extra spot, blanks dropped.
const cleanGuestNames = (names, guests) => (Array.isArray(names) ? names : [])
    .slice(0, Math.max(0, guests - 1))
    .map(n => str(n, 80))
    .filter(Boolean);

const guestlistView = (g) => {
    const { raw, ...view } = g;
    void raw;
    return {
        ...view,
        full: g.spotsLeft === 0,
        open: !g.closed && !g.past && g.spotsLeft !== 0,
        // Full but still running: people can join the waitlist.
        waitlistOpen: !g.closed && !g.past && g.spotsLeft === 0 && g.maxSpots > 0,
    };
};

const ownPlace = async (db, gid, uid) => {
    const key = await db.collection('pass_keys').doc(`guestlist_${gid}_${uid}`).get();
    if (key.exists && key.data().ref) {
        const pass = await db.collection('passes').doc(key.data().ref).get();
        if (pass.exists && pass.data().status !== 'revoked') {
            // The pass stands only while its sign-up does: removed means free to sign up again, declined means declined.
            const entryId = pass.data().entryId || key.data().entryId;
            const entry = entryId ? await db.collection('guestlists').doc(gid).collection('entries').doc(entryId).get() : null;
            if (!entry || (entry.exists && String(entry.data().status) !== 'rejected')) return { ref: pass.id, status: pass.data().status };
            if (entry.exists) return { ref: null, status: 'declined' };
        }
        if (!pass.exists && key.data().entryId) {
            const entry = await db.collection('guestlists').doc(gid).collection('entries').doc(key.data().entryId).get();
            if (entry.exists && !GONE.has(String(entry.data().status))) return placeFor(entry.data(), null);
        }
    }
    // Registered before passes existed.
    const legacy = await db.collection('guestlists').doc(gid).collection('entries').where('userId', '==', uid).limit(5).get();
    const entries = legacy.docs.map(d => d.data());
    const e = entries.find(x => !GONE.has(String(x.status)) && !x.passRevoked);
    if (!e) return entries.some(x => String(x.status) === 'rejected') ? { ref: null, status: 'declined' } : null;
    const confirmed = ['approved', 'confirmed', 'attended'].includes(String(e.status)) || e.attended;
    if (confirmed) return { ref: e.passRef || e.bookingRef || null, status: 'issued', legacy: true };
    return { ...placeFor(e, e.passRef || e.bookingRef || null), legacy: true };
};

/* A sign-up still waiting: 'pending', 'changes' (with the team's note), 'waitlisted', or 'offered' (with until when). */
const placeFor = (entry, ref) => {
    const status = String(entry.status || 'pending');
    if (status === 'changes') return { ref, status, fix: str(entry.taskFix?.note, 300) || null };
    if (status === 'offered') return { ref, status, offerExpiresAt: toIso(entry.offerExpiresAt) || null };
    return { ref, status };
};

const guestlistAction = async (db, body, caller) => {
    const id = str(body.id, 128);
    const g = await resolveGuestlist(db, id);
    if (!g) {
        // A ticketed show opened through a guestlist link (older landing links did this): send them to its ticket page.
        const ev = idOk(id) ? await db.collection('upcoming_events').doc(id).get().catch(() => null) : null;
        const ticketed = Boolean(ev?.exists && ev.data().isTicketed);
        throw new PassError('NOT_FOUND', "We couldn't find this guestlist.", 404, ticketed ? { ticketsId: id } : {});
    }
    // A list with a waitlist moves along whenever it's looked at (expired offers pass to the next person).
    if (g.raw.gl?.hasWaitlist) await advanceWaitlist(db, g.id, { g }).catch(err => console.warn('[PASSES] waitlist not advanced:', err.message));
    const view = guestlistView(g.raw.gl?.hasWaitlist ? (await resolveGuestlist(db, g.id)) || g : g);
    if (caller.uid) view.me = await ownPlace(db, g.id, caller.uid);
    if (view.me?.status === 'waitlisted') view.me.position = await waitlistPosition(db, g.id, caller.uid);
    return { success: true, guestlist: view };
};

/* ---------- waitlist (full guestlists) ----------
 *
 *   waitlisted   joined while the list was full; holds no place
 *   offered      a place came free and is held for them until offerExpiresAt
 *   waitlist_expired   the offer ran out and passed to the next person
 *
 * advanceWaitlist runs when a place frees up (a decline or removal, more
 * capacity), when the list is looked at, and from the daily worker. It first
 * releases expired offers, then offers free places in sign-up order. The offer
 * goes on WhatsApp (guestlist_spot_opened), push and in-app, with a signed
 * link that confirms the place even without signing in.
 */
const GONE = new Set(['rejected', 'cancelled', 'waitlist_expired']);
export const OFFER_HOURS = 6;
const CLAIM_TTL = OFFER_HOURS * 3600 + 3600;
const millisOf = (v) => (typeof v?.toMillis === 'function' ? v.toMillis() : Date.parse(v || '') || 0);

/* "Today, 6:00 PM" / "Sat, 5 Dec, 6:00 PM" in IST, for the offer message. */
const claimByText = (ms, now = Date.now()) => {
    const day = (t) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });
    const time = new Date(ms).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).toUpperCase();
    if (day(ms) === day(now)) return `Today, ${time}`;
    if (day(ms) === day(now + 86_400_000)) return `Tomorrow, ${time}`;
    return `${new Date(ms).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
};

/* Their place in line (1 = next), by sign-up time. */
const waitlistPosition = async (db, gid, uid, entryId = null) => {
    const snap = await db.collection('guestlists').doc(gid).collection('entries').where('status', '==', 'waitlisted').get();
    const line = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const i = line.findIndex(e => (entryId ? e.id === entryId : uid && e.userId === uid));
    return i < 0 ? null : i + 1;
};

/* A link ending for the offer button: "<list id>?claim=<signed token>". */
export const claimParam = (gid, entryId) => {
    const token = makeSignedToken({ k: 'w', g: gid, e: entryId }, CLAIM_TTL);
    return token ? `${gid}?claim=${token}` : gid;
};

export const advanceWaitlist = async (db, gid, { now = Date.now(), g: known = null, send = notify } = {}) => {
    const glRef = db.collection('guestlists').doc(gid);
    const entries = glRef.collection('entries');
    const out = { expired: 0, offered: 0 };

    // 1. Offers that ran out give their place back.
    const offered = await entries.where('status', '==', 'offered').get();
    for (const d of offered.docs) {
        if (millisOf(d.data().offerExpiresAt) > now) continue;
        const done = await db.runTransaction(async (tx) => {
            const cur = await tx.get(d.ref);
            if (cur.data()?.status !== 'offered' || millisOf(cur.data().offerExpiresAt) > now) return false;
            tx.update(d.ref, { status: 'waitlist_expired', statusUpdatedAt: new Date(now).toISOString() });
            tx.update(glRef, { currentSpots: FieldValue.increment(-Math.max(1, Number(cur.data().guestsCount) || 1)) });
            return true;
        });
        if (done) out.expired += 1;
    }

    // 2. Free places go to the waitlist, in order, while they fit.
    const g = known || await resolveGuestlist(db, gid);
    if (!g || g.closed || g.past) return out;
    for (let i = 0; i < 20; i++) {
        const offer = await db.runTransaction(async (tx) => {
            const [glSnap, waiting] = await Promise.all([tx.get(glRef), tx.get(entries.where('status', '==', 'waitlisted'))]);
            const gl = glSnap.exists ? glSnap.data() : {};
            const next = waiting.docs.sort((a, b) => String(a.data().createdAt).localeCompare(String(b.data().createdAt)))[0];
            if (!next) {
                if (gl.hasWaitlist && !offered.docs.some(d => d.data().status === 'offered')) tx.set(glRef, { hasWaitlist: false }, { merge: true });
                return null;
            }
            const max = Number(gl.maxSpots ?? g.maxSpots) || 0;
            const guests = Math.max(1, Number(next.data().guestsCount) || 1);
            if (max > 0 && (Number(gl.currentSpots) || 0) + guests > max) return null;
            const expiresAt = new Date(now + OFFER_HOURS * 3600_000).toISOString();
            tx.update(next.ref, { status: 'offered', offeredAt: new Date(now).toISOString(), offerExpiresAt: expiresAt, statusUpdatedAt: new Date(now).toISOString() });
            tx.update(glRef, { currentSpots: FieldValue.increment(guests) });
            return { id: next.id, entry: next.data(), expiresAt };
        });
        if (!offer) break;
        out.offered += 1;
        const e = offer.entry;
        const param = claimParam(gid, offer.id);
        await send('guestlist-spot-opened', e.userId || null, {
            name: e.customerName || e.name, eventName: g.title, image: g.image, guestlistId: gid, claimParam: param,
            claimBy: claimByText(Date.parse(offer.expiresAt), now),
        }, { to: { email: e.customerEmail || e.email, phone: e.customerPhone || e.phone, name: e.customerName || e.name } })
            .catch(err => console.warn('[PASSES] waitlist offer notice failed:', err.message));
    }
    return out;
};

/* POST confirm-waitlist { guestlistId, claim? }: take the offered place (signed in, or with the offer link). */
const confirmWaitlistAction = async (db, body, caller) => {
    const gid = str(body.guestlistId, 128);
    if (!idOk(gid)) throw new PassError('VALIDATION', 'Missing guestlist.', 400);
    let entryId = null;
    const claim = body.claim ? readSignedToken(body.claim) : null;
    if (claim && claim.k === 'w' && claim.g === gid && idOk(claim.e)) entryId = claim.e;
    else if (caller.uid) entryId = (await db.collection('pass_keys').doc(`guestlist_${gid}_${caller.uid}`).get()).data()?.entryId || null;
    if (!entryId) throw new PassError(body.claim ? 'EXPIRED' : 'AUTH', body.claim ? 'This link has expired.' : 'Sign in to continue.', body.claim ? 410 : 401);
    const g = await resolveGuestlist(db, gid);
    if (!g) throw new PassError('NOT_FOUND', "We couldn't find this guestlist.", 404);
    const ref = db.collection('guestlists').doc(gid).collection('entries').doc(entryId);
    const status = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const e = snap.exists ? snap.data() : null;
        if (!e || (caller.uid && !claim && e.userId && e.userId !== caller.uid)) throw new PassError('NOT_FOUND', 'We couldn’t find your place.', 404);
        if (e.status !== 'offered') throw new PassError('NO_OFFER', e.status === 'waitlist_expired' ? 'The time to confirm ran out, so the place went to the next person.' : 'There’s no place waiting for you to confirm.', 409);
        if (millisOf(e.offerExpiresAt) <= Date.now()) throw new PassError('NO_OFFER', 'The time to confirm ran out, so the place went to the next person.', 409);
        const next = g.needsApproval ? 'pending' : 'confirmed';
        tx.update(ref, { status: next, statusUpdatedAt: nowIso(), confirmedFromWaitlistAt: nowIso() });
        return next;
    });
    if (status === 'confirmed') {
        const out = await deliverGuestlistPass(db, gid, entryId, { g }).catch(() => null);
        return { success: true, status: 'issued', ref: out?.ref || null };
    }
    return { success: true, status: 'pending' };
};

const cleanTaskSubmission = (s) => {
    if (!s || typeof s !== 'object') return null;
    const url = (v) => (/^https:\/\//i.test(str(v, 1000)) ? str(v, 1000) : '');
    const out = compact({
        fileUrl: url(s.fileUrl),
        fileName: str(s.fileName, 200),
        fileType: str(s.fileType, 100),
        fileSize: Number(s.fileSize) || undefined,
        link: url(s.link),
        text: str(s.text, 4000),
    });
    return Object.keys(out).length ? out : null;
};

const passFromGuestlistEntry = (ref, g, gid, entryId, entry, issuedBy) => ({
    ref,
    eventId: g.eventId || gid,
    holderUid: entry.userId || null,
    holderName: str(entry.customerName || entry.name, 120),
    holderPhone: toE164(entry.customerPhone || entry.phone) || '',
    holderEmail: normalizeEmail(entry.customerEmail || entry.email) || '',
    source: 'guestlist',
    sourceId: gid,
    entryId,
    status: entry.attended ? 'checked_in' : 'issued',
    qty: Math.max(1, Number(entry.guestsCount) || 1),
    plusOneNames: cleanGuestNames(entry.plusOneNames, Math.max(1, Number(entry.guestsCount) || 1)),
    tier: entry.tier || null,
    qr: g.mode !== 'rsvp',
    mode: g.mode,
    event: eventSnapshot(g),
    issuedAt: nowIso(),
    issuedBy,
});

/* Signed in: the account's name, and a phone or an email to send the pass to (no SMS check). */
const registerGuestlist = async (db, body, caller) => {
    requireUser(caller);
    const me = await loadProfile(db, caller);
    // An account without an email (a phone sign-in) can give one in the form; the pass goes there too.
    const typedEmail = normalizeEmail(body.email);
    if (!me.email && typedEmail && isEmail(typedEmail)) me.email = typedEmail;
    const missing = [!present(me.name) && 'name', !present(me.phone) && !present(me.email) && 'phone'].filter(Boolean);
    if (missing.length) throw new PassError('PROFILE_INCOMPLETE', 'Add your name first.', 422, { missing });
    return signUpOnList(db, body, { uid: caller.uid, name: me.name, email: me.email, phone: me.phone, key: caller.uid, mine: [['userId', caller.uid]] });
};

const GUEST_WINDOW_MS = 10 * 60 * 1000;
const guestHits = new Map();
// Best-effort, per warm instance: 8 no-account sign-ups per IP per 10 minutes.
const tooManyGuests = (ip) => {
    if (!ip) return false;
    const now = Date.now();
    const hits = (guestHits.get(ip) || []).filter(at => now - at < GUEST_WINDOW_MS);
    hits.push(now);
    guestHits.set(ip, hits);
    if (guestHits.size > 5000) guestHits.clear();
    return hits.length > 8;
};
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''));

/*
 * Without an account (they closed sign-in): name, email and phone typed into
 * the form. The pass is emailed and sent on WhatsApp; it isn't tied to an
 * account, so one person (phone or email) gets one place per list.
 */
const registerGuestlistGuest = async (db, body, caller) => {
    if (caller.uid) return registerGuestlist(db, body, caller);
    if (tooManyGuests(caller.ip)) throw new PassError('RATE_LIMITED', 'Too many sign-ups from here. Try again in a few minutes.', 429);
    const name = str(body.name, 120);
    const email = normalizeEmail(body.email) || '';
    const phone = toE164(body.phone) || '';
    if (name.length < 2) throw new PassError('VALIDATION', 'Add your name.', 422);
    if (!isEmail(email)) throw new PassError('VALIDATION', 'Add a valid email address.', 422);
    if (phone.replace(/\D/g, '').length < 10) throw new PassError('VALIDATION', 'Add a valid phone number.', 422);
    const key = `c_${crypto.createHash('sha256').update(phone).digest('hex').slice(0, 24)}`;
    return signUpOnList(db, body, { uid: null, name, email, phone, key, mine: [['customerPhone', phone], ['customerEmail', email]] });
};

/* One sign-up on a list, for an account (uid) or a guest: capacity, duplicates, the entry and the pass. */
const signUpOnList = async (db, body, who) => {
    const me = who;
    const g = await resolveGuestlist(db, str(body.guestlistId, 128));
    if (!g) throw new PassError('NOT_FOUND', "We couldn't find this guestlist.", 404);
    // The list it resolved to (an event card made from a guestlist signs people up on that list).
    const gid = g.id;
    if (g.closed) throw new PassError('CLOSED', 'This guestlist is closed.', 409);
    if (g.past) throw new PassError('CLOSED', 'This event has already happened.', 409);

    const taskSubmission = cleanTaskSubmission(body.taskSubmission);
    if (g.task) {
        const t = g.task;
        if (!taskSubmission
            || (t.requireFileUpload && !taskSubmission.fileUrl)
            || (t.requireLink && !taskSubmission.link)
            || (t.requireText && !taskSubmission.text)) {
            throw new PassError('TASK_REQUIRED', 'Complete the task to register.', 422);
        }
    }

    const guests = intIn(body.guests, 1, g.perUserLimit, 1);
    const status = g.needsApproval ? 'pending' : 'confirmed';
    const glRef = db.collection('guestlists').doc(gid);
    const keyRef = db.collection('pass_keys').doc(`guestlist_${gid}_${who.key}`);
    const entryRef = glRef.collection('entries').doc();

    const result = await db.runTransaction(async (tx) => {
        const [glSnap, keySnap, ...mineSnaps] = await Promise.all([
            tx.get(glRef),
            tx.get(keyRef),
            ...who.mine.map(([field, value]) => tx.get(glRef.collection('entries').where(field, '==', value).limit(5))),
        ]);
        if (keySnap.exists && keySnap.data().ref) {
            const passSnap = await tx.get(db.collection('passes').doc(keySnap.data().ref));
            const keyEntryId = passSnap.exists ? passSnap.data().entryId : null;
            // A pass whose sign-up was removed in the admin doesn't count as a place.
            const keyEntry = keyEntryId ? await tx.get(glRef.collection('entries').doc(keyEntryId)) : null;
            if (passSnap.exists && passSnap.data().status !== 'revoked' && (!keyEntry || keyEntry.exists)) {
                return { duplicate: true, ref: passSnap.id, status: passSnap.data().status };
            }
        }
        const mineDocs = mineSnaps.flatMap(snap => snap.docs);
        const mine = mineDocs.map(d => d.data());
        const liveDoc = mineDocs.find(d => !GONE.has(String(d.data().status)) && !d.data().passRevoked);
        const live = liveDoc?.data();
        if (!live && mine.some(e => String(e.status) === 'rejected')) throw new PassError('DECLINED', 'The team couldn’t confirm your spot on this list.', 409);
        // The team asked for a fix on their task: this is the task sent again, back in the queue.
        if (live && String(live.status) === 'changes' && g.task) {
            tx.set(liveDoc.ref, { taskSubmission, status: 'pending', statusUpdatedAt: nowIso(), taskFix: { resolvedAt: nowIso() } }, { merge: true });
            return { resubmitted: true, ref: live.passRef || live.bookingRef || null, status: 'pending' };
        }
        if (live) return { duplicate: true, ref: live.passRef || live.bookingRef || null, status: ['approved', 'confirmed', 'attended'].includes(String(live.status)) ? 'issued' : (live.status || 'pending') };

        const gl = glSnap.exists ? glSnap.data() : {};
        if (glSnap.exists && CLOSED.test(String(gl.status || '').trim())) throw new PassError('CLOSED', 'This guestlist is closed.', 409);
        const max = Number(gl.maxSpots ?? g.maxSpots) || 0;
        const taken = Math.max(0, Number(gl.currentSpots) || 0);
        // Full: the waitlist when they asked for it (holds no place), else say so.
        const waitlisted = max > 0 && taken + guests > max && body.waitlist === true;
        if (max > 0 && taken + guests > max && !waitlisted) {
            const left = Math.max(0, max - taken);
            throw new PassError('FULL', left ? `Only ${left} ${left === 1 ? 'spot is' : 'spots are'} left.` : 'This guestlist is full.', 409, { spotsLeft: left, waitlist: true });
        }

        let ref = makePassRef();
        const passRef = db.collection('passes').doc(ref);
        if ((await tx.get(passRef)).exists) ref = makePassRef();

        const now = nowIso();
        const entry = {
            userId: who.uid,
            name: me.name,
            customerName: me.name,
            email: me.email,
            customerEmail: me.email,
            phone: me.phone,
            customerPhone: me.phone,
            guestsCount: guests,
            // The holder is already on the list under their own name.
            plusOneNames: cleanGuestNames(body.guestNames, guests).filter(n => n.toLowerCase() !== String(me.name || '').trim().toLowerCase()),
            bookingRef: ref,
            passRef: ref,
            status: waitlisted ? 'waitlisted' : status,
            title: g.title || 'Guestlist',
            attended: false,
            guestlistMode: g.mode,
            eventId: g.eventId || gid,
            guestlistId: gid,
            hasTask: Boolean(g.task),
            taskSubmission,
            appliedAt: now,
            createdAt: now,
            source: who.uid ? 'app' : 'app-guest',
        };
        if (waitlisted) {
            tx.set(glRef, { hasWaitlist: true }, { merge: true });
        } else if (!glSnap.exists) {
            // An event or gig with its guestlist switched on, but no list doc yet.
            tx.set(glRef, {
                id: gid, title: g.title || 'Guestlist', date: g.date || null, status: 'Open', createdAt: now,
                isEmbedded: true, eventId: g.eventId || gid, guestlistMode: g.mode, perUserLimit: g.perUserLimit,
                isGuestlistEnabled: true, currentSpots: guests,
            });
        } else {
            tx.update(glRef, { currentSpots: FieldValue.increment(guests) });
        }
        tx.set(entryRef, entry);
        if (status === 'confirmed' && !waitlisted) tx.set(db.collection('passes').doc(ref), passFromGuestlistEntry(ref, g, gid, entryRef.id, entry, 'self'));
        tx.set(keyRef, { ref, entryId: entryRef.id, source: 'guestlist', sourceId: gid, uid: who.uid, at: now });
        return { ref, status: waitlisted ? 'waitlisted' : status === 'confirmed' ? 'issued' : 'pending', entryId: entryRef.id };
    });

    if (result.duplicate) return { success: true, duplicate: true, ref: result.ref, status: result.status };
    if (result.resubmitted) return { success: true, resubmitted: true, ref: result.ref, status: result.status };
    if (result.status === 'waitlisted') {
        return { success: true, ref: result.ref, status: 'waitlisted', position: await waitlistPosition(db, gid, null, result.entryId) };
    }
    let delivery = null;
    if (result.status === 'issued') {
        delivery = await deliverGuestlistPass(db, gid, result.entryId, { g }).catch((err) => {
            console.warn('[PASSES] guestlist delivery failed:', err.message);
            return null;
        });
    } else {
        // Waiting for the team: say we have it (WhatsApp only, once the template is approved).
        delivery = await notify('guestlist-pending', who.uid, {
            name: who.name, eventName: g.title, date: g.date, qty: guests, guestlistId: gid, image: g.image,
        }, { to: { email: who.email, phone: who.phone, name: who.name } }).catch((err) => {
            console.warn('[PASSES] pending notice failed:', err.message);
            return null;
        });
        return { success: true, ref: result.ref, status: result.status, delivery };
    }
    return { success: true, ref: result.ref, status: result.status, delivery: delivery?.delivery || null };
};

/**
 * Makes sure an approved guestlist entry has its pass (approvals from the
 * admin guestlist screen land here through the pass-confirmed event).
 */
export const ensureGuestlistPass = async (db, gid, entryId, { issuedBy = 'staff', g: known = null } = {}) => {
    const entryRef = db.collection('guestlists').doc(gid).collection('entries').doc(entryId);
    const g = known || await resolveGuestlist(db, gid);
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(entryRef);
        if (!snap.exists) throw new PassError('NOT_FOUND', 'Entry not found.', 404);
        const entry = snap.data();
        if (!['approved', 'confirmed', 'attended'].includes(String(entry.status || '').toLowerCase()) && !entry.attended) {
            throw new PassError('NOT_CONFIRMED', 'This place isn’t confirmed yet.', 409);
        }
        const candidates = [entry.passRef, entry.bookingRef].map(r => str(r, 16).toUpperCase()).filter(isPassRef);
        for (const r of candidates) {
            const p = await tx.get(db.collection('passes').doc(r));
            if (!p.exists || p.data().sourceId !== gid) continue;
            if (p.data().status !== 'revoked') return { ref: r, pass: p.data(), entry };
            // Declined, then approved after all: the same pass works again.
            const restored = { ...p.data(), status: entry.attended ? 'checked_in' : 'issued', revokedAt: null, revokedBy: null, revokeReason: null };
            tx.set(db.collection('passes').doc(r), restored);
            tx.set(entryRef, { passRevoked: false }, { merge: true });
            if (entry.userId) tx.set(db.collection('pass_keys').doc(`guestlist_${gid}_${entry.userId}`), { ref: r, entryId, source: 'guestlist', sourceId: gid, uid: entry.userId, at: nowIso() }, { merge: true });
            return { ref: r, pass: restored, entry };
        }
        let ref = candidates.find(Boolean) || makePassRef();
        if ((await tx.get(db.collection('passes').doc(ref))).exists) ref = makePassRef();
        const pass = passFromGuestlistEntry(ref, g || { mode: entry.guestlistMode === 'rsvp' ? 'rsvp' : 'qr', title: entry.title }, gid, entryId, entry, issuedBy);
        tx.set(db.collection('passes').doc(ref), pass);
        tx.set(entryRef, { passRef: ref, ...(entry.bookingRef ? {} : { bookingRef: ref }) }, { merge: true });
        if (entry.userId) tx.set(db.collection('pass_keys').doc(`guestlist_${gid}_${entry.userId}`), { ref, entryId, source: 'guestlist', sourceId: gid, uid: entry.userId, at: nowIso() }, { merge: true });
        return { ref, pass, entry };
    });
};

/** Issues (if needed) and sends a confirmed guestlist pass once: email, WhatsApp, push, in-app. */
export const deliverGuestlistPass = async (db, gid, entryId, { g = null, issuedBy = 'self', force = false } = {}) => {
    const { ref, pass, entry } = await ensureGuestlistPass(db, gid, entryId, { g, issuedBy });
    const entryRef = db.collection('guestlists').doc(gid).collection('entries').doc(entryId);
    if (!force) {
        const claimed = await db.runTransaction(async (tx) => {
            const s = await tx.get(entryRef);
            if (s.data()?.mail?.passConfirmedAt) return false;
            tx.set(entryRef, { mail: { passConfirmedAt: nowIso() } }, { merge: true });
            return true;
        });
        if (!claimed) return { duplicate: true, ref };
    }
    const data = {
        name: pass.holderName || entry.customerName || entry.name,
        eventName: pass.event?.title || entry.title,
        date: pass.event?.date,
        time: pass.event?.time,
        venue: pass.event?.venue,
        mapUrl: pass.event?.mapUrl,
        qty: pass.qty,
        guestNames: pass.plusOneNames,
        tier: pass.tier,
        ref,
        mode: pass.mode === 'rsvp' ? 'rsvp' : 'qr',
        source: 'guestlist',
        passUrl: passUrl(ref),
        image: pass.event?.image || '',
    };
    const delivery = await notify('pass-confirmed', pass.holderUid || null, data, {
        to: { email: pass.holderEmail, phone: pass.holderPhone, name: data.name },
        ref: { collection: 'passes', id: ref },
    });
    return { ref, delivery };
};

/**
 * A paid or free ticket order that's confirmed gets a pass with its booking
 * code as the ref, so old QR codes keep working and the order shows like any
 * other pass. (Paid checkout itself is unchanged.)
 */
/**
 * The days a ticket order is good for on an event over several days (a Season Pass → every day,
 * "GA – Day 2" → day 2): { days, multiDay, date, dateLabel }, or null on a one-day event.
 */
export const orderPassDates = (order, ev = {}) => {
    const when = orderPassDays({ date: toIso(ev.date) }, eventTiers(ev), order?.items);
    return when ? { ...when, dateLabel: when.multiDay ? dateRangeLabel(when.days) : '' } : null;
};
/* "Sat, 19 Dec – Sun, 20 Dec 2026" for a pass that covers several days, for the email and WhatsApp. */
const passDateLabel = (pass) => (pass?.multiDay ? dateRangeLabel(pass.days) : '') || undefined;

export const ensureOrderPass = async (db, orderId, order, ev = {}) => {
    const ref = str(order.bookingRef, 16).toUpperCase();
    if (!isPassRef(ref)) return null;
    const passRef = db.collection('passes').doc(ref);
    const snap = await passRef.get();
    if (snap.exists) return ref;
    // A couple or group pass lets in more than one person per ticket.
    const qty = (order.items || []).reduce((n, i) => n + (Number(i.count) || 0) * Math.max(1, Number(i.admits) || 1), 0) || Number(order.quantity) || 1;
    const delivery = ticketDeliveryOf({ ticketDelivery: order.ticketDelivery || ev.ticketDelivery });
    const when = orderPassDates(order, ev);
    await passRef.set(compact({
        ref,
        eventId: order.eventId || null,
        holderUid: order.userId || null,
        holderName: str(order.customerName, 120),
        holderEmail: normalizeEmail(order.customerEmail || order.email) || '',
        holderPhone: toE164(order.customerPhone) || '',
        source: 'order',
        sourceId: orderId,
        status: (order.isScanned || order.attended) ? 'checked_in' : 'issued',
        qty,
        tier: (order.items || []).filter(i => i.name).map(i => ((order.items || []).length > 1 || Number(i.count) > 1 ? `${Number(i.count) || 1}× ${i.name}` : i.name)).join(', ') || null,
        // The event's choice (Ticket sales → Tickets → What buyers get): a QR ticket, a confirmation or the guestlist.
        qr: delivery === 'qr',
        mode: delivery,
        // A Season Pass on a show over several days: good every day, scanned once a day (checkIns.{date}).
        multiDay: when?.multiDay || undefined,
        days: when?.multiDay ? when.days : undefined,
        // A Ghumi Ghumi India trip (saleKind 'trip'): the pass says "Trip booking" and runs to the day the trip is back.
        event: compact({ trip: ev.saleKind === 'trip' ? true : undefined, title: ev.title || order.eventTitle, date: when?.date || toIso(ev.date), lastDate: when?.multiDay ? when.days[when.days.length - 1] : (ev.saleKind === 'trip' && String(ev.endDate || '').slice(0, 10) > String(ev.date || '').slice(0, 10) ? String(ev.endDate).slice(0, 10) : undefined), time: ev.time, venue: ev.location || ev.venue, city: ev.city, mapUrl: mapLink(ev.locationUrl), image: ev.hubImage || ev.image, ambientColor: cleanAmbient(ev.ambientColor) }),
        issuedAt: nowIso(),
        issuedBy: 'order',
    }));
    return ref;
};

/* ---------- reading a pass ---------- */

/** What a pass page shows. Holders and staff see the ticket link; anyone with the code sees the pass. */
const publicPass = (pass, { full = false } = {}) => {
    const ext = pass.externalTicket || null;
    return compact({
        // The code on its QR: a new one after "new QR passes", else its ref.
        ref: codeOf(pass),
        source: pass.source,
        sourceId: pass.source === 'campaign' ? pass.sourceId : undefined,
        // A pass for every day of the show is "checked in" only on the day it was scanned.
        status: pass.multiDay && pass.status === 'checked_in' && !pass.checkIns?.[istDate()] ? 'issued' : pass.status,
        qty: Number(pass.qty) > 0 ? Number(pass.qty) : undefined,
        plusOneNames: full && Array.isArray(pass.plusOneNames) && pass.plusOneNames.length ? pass.plusOneNames : undefined,
        tier: pass.tier || undefined,
        note: full ? pass.note || undefined : undefined,
        mode: pass.mode || 'qr',
        qr: pass.qr !== false,
        inPerson: full && Number(pass.inPerson) > 0 ? Number(pass.inPerson) : undefined,
        // A ticket-sheet pass carries the name the team gave it (a company, a POC), so it shows whole.
        holderName: full || pass.source === 'sheet' ? pass.holderName || undefined : firstName(pass.holderName) || undefined,
        event: pass.event || {},
        days: pass.multiDay && Array.isArray(pass.days) && pass.days.length > 1 ? pass.days : undefined,
        campaignTitle: pass.campaignTitle || undefined,
        externalTicket: ext ? compact({
            kind: ext.kind,
            provider: ext.provider || undefined,
            filename: ext.filename || undefined,
            qty: ext.qty || undefined,
            tier: ext.tier || undefined,
            note: full ? ext.note || undefined : undefined,
            url: full && ext.kind === 'link' ? ext.url : undefined,
        }) : undefined,
        checkedInAt: pass.checkedInAt || undefined,
        // Passes for another day of the show (reentryAction): "Day 2" on the pass.
        entryLabel: pass.reentry?.label || undefined,
        // That day's pass was sent by mistake and cancelled: the pass says it isn't valid.
        voided: pass.reentryVoid ? (pass.reentryVoid.label || pass.reentry?.label || 'this day') : undefined,
        isHolder: full || undefined,
    });
};

const legacyPass = async (db, ref) => {
    const orders = await db.collection('ticket_orders').where('bookingRef', '==', ref).limit(1).get();
    let rec = null;
    let eventId = null;
    if (!orders.empty) {
        const o = orders.docs[0].data();
        const sold = ['approved', 'dispatched', 'confirmed', 'attended'].includes(String(o.status));
        rec = {
            ref, source: 'order', holderName: o.customerName, holderUid: o.userId || null, qr: true, mode: 'qr',
            status: o.status === 'rejected' ? 'revoked' : (o.isScanned || o.attended) ? 'checked_in' : sold ? 'issued' : 'pending',
            qty: (o.items || []).reduce((n, i) => n + (Number(i.count) || 0) * Math.max(1, Number(i.admits) || 1), 0) || Number(o.quantity) || 1,
            tier: (o.items || []).map(i => i.name).filter(Boolean).join(', ') || null,
        };
        eventId = o.eventId;
    } else {
        const entries = await db.collectionGroup('entries').where('bookingRef', '==', ref).limit(1).get().catch(() => ({ empty: true }));
        if (entries.empty) return null;
        const e = entries.docs[0].data();
        const ok = ['approved', 'confirmed', 'attended'].includes(String(e.status)) || e.attended;
        rec = {
            ref, source: 'guestlist', holderName: e.customerName || e.name, holderUid: e.userId || null,
            qr: e.guestlistMode !== 'rsvp', mode: e.guestlistMode === 'rsvp' ? 'rsvp' : 'qr',
            status: e.status === 'rejected' ? 'revoked' : e.attended ? 'checked_in' : ok ? 'issued' : 'pending',
            qty: Number(e.guestsCount) || 1,
            plusOneNames: cleanGuestNames(e.plusOneNames, Number(e.guestsCount) || 1),
        };
        eventId = e.eventId || e.guestlistId || entries.docs[0].ref.parent.parent?.id;
    }
    if (eventId && idOk(eventId)) {
        const g = await resolveGuestlist(db, eventId).catch(() => null);
        if (g) rec.event = eventSnapshot(g);
        else {
            const ev = await db.collection('upcoming_events').doc(eventId).get();
            if (ev.exists) rec.event = compact({ title: ev.data().title, date: toIso(ev.data().date), time: ev.data().time, venue: ev.data().location, mapUrl: mapLink(ev.data().locationUrl), image: ev.data().hubImage || ev.data().image, ambientColor: cleanAmbient(ev.data().ambientColor) });
        }
    }
    return rec;
};

const loadPass = async (db, ref) => {
    if (!isPassRef(ref)) return null;
    const snap = await db.collection('passes').doc(ref).get();
    return snap.exists ? { ...snap.data(), ref: snap.id } : null;
};

/*
 * New QR codes for passes already sent (a show over two days, everyone back for new bands: Ticketing →
 * an event → Passes for another day). The pass keeps its ref (its document, its booking reference);
 * its QR carries pass.qrCode instead, found through pass_codes/{code} → { ref }. A code the pass had
 * before (its ref, or an earlier qrCode) is stale: it no longer gets anyone in.
 */
export const codeOf = (pass) => (pass && isPassRef(pass.qrCode) ? pass.qrCode : pass?.ref);

/** The pass behind a scanned or typed code → { pass, stale }. pass.ref is always its document id. */
export const findPass = async (db, code) => {
    if (!isPassRef(code)) return { pass: null, stale: false };
    const direct = await loadPass(db, code);
    if (direct) return { pass: direct, stale: Boolean(isPassRef(direct.qrCode) && direct.qrCode !== code) };
    const alias = await db.collection('pass_codes').doc(code).get();
    const ref = alias.exists ? alias.data()?.ref : null;
    const pass = isPassRef(ref) ? await loadPass(db, ref) : null;
    return pass ? { pass, stale: pass.qrCode !== code } : { pass: null, stale: false };
};

const getAction = async (db, body, caller) => {
    const ref = refFromCode(body.ref);
    if (!isPassRef(ref)) throw new PassError('NOT_FOUND', "We couldn't find this pass.", 404);
    const found = await findPass(db, ref);
    const pass = found.pass || (await legacyPass(db, ref));
    if (!pass) throw new PassError('NOT_FOUND', "We couldn't find this pass. Check the code, or ask the Newbi team.", 404);
    // An old code of a pass that was given a new QR: its holder (and staff) see the new pass;
    // anyone else with the old code sees that it was replaced, not the new code.
    if (found.stale && !(caller.staff || (caller.uid && pass.holderUid === caller.uid))) {
        return { success: true, pass: compact({ ...publicPass({ ...pass, qrCode: null, ref }), qr: false, replaced: true, checkedInAt: undefined }) };
    }
    // A guestlist's time, venue or map link may have been added or changed since the
    // pass was issued: show the list's current details, and keep the pass's copy in step.
    if (pass.source === 'guestlist' && pass.issuedAt && idOk(pass.sourceId)) {
        const g = await resolveGuestlist(db, pass.sourceId).catch(() => null);
        const fresh = g ? { ...(pass.event || {}), ...eventSnapshot(g) } : null;
        if (fresh && JSON.stringify(fresh) !== JSON.stringify(pass.event || {})) {
            pass.event = fresh;
            db.collection('passes').doc(pass.ref).set({ event: fresh, updatedAt: nowIso() }, { merge: true }).catch(() => {});
        }
    }
    const full = Boolean(caller.staff || (caller.uid && pass.holderUid === caller.uid));
    if (full && pass.source !== 'order' && !pass.delivery?.inApp?.seenAt && pass.holderUid === caller.uid) {
        db.collection('passes').doc(pass.ref).set({ delivery: { inApp: { seenAt: nowIso() } } }, { merge: true }).catch(() => {});
    }
    return { success: true, pass: publicPass(pass, { full }) };
};

/** A short-lived URL for the ticket itself: the PDF (signed) or the partner's link. */
const fileAction = async (db, body, caller) => {
    let ref = refFromCode(body.ref);
    let viaToken = false;
    if (body.token) {
        const payload = readSignedToken(body.token);
        if (!payload?.r) throw new PassError('EXPIRED', 'This ticket link has expired. Open the ticket from the Newbi app instead.', 410);
        ref = payload.r;
        viaToken = true;
    }
    const pass = viaToken ? await loadPass(db, ref) : (await findPass(db, ref)).pass;
    if (!pass || pass.status === 'revoked') throw new PassError('NOT_FOUND', "This ticket isn't available.", 404);
    if (!viaToken && !caller.staff && !(caller.uid && pass.holderUid === caller.uid)) throw new PassError('FORBIDDEN', 'Sign in with the account this ticket was sent to.', 403);
    const ext = pass.externalTicket;
    if (!ext) throw new PassError('NOT_FOUND', 'This pass has no ticket file.', 404);
    if (ext.kind === 'link') return { success: true, kind: 'link', url: ext.url };
    const url = await signedFileUrl(ext.storagePath, FILE_URL_TTL_MS, ext.filename);
    return { success: true, kind: 'pdf', url, filename: ext.filename || 'ticket.pdf', expiresInSeconds: FILE_URL_TTL_MS / 1000 };
};

/* The /t/<token> link from WhatsApp and email: the ticket, without signing in. */
const openTokenAction = async (db, body) => {
    const payload = readSignedToken(body.token);
    if (!payload?.r) throw new PassError('EXPIRED', 'This ticket link has expired. Open the ticket from the Newbi app instead.', 410);
    const pass = await loadPass(db, payload.r);
    if (!pass || pass.status === 'revoked') throw new PassError('NOT_FOUND', "This ticket isn't available any more.", 404);
    return { success: true, pass: publicPass(pass, { full: true }) };
};

/* ---------- campaign tickets ---------- */

// Where creators go at the venue: the guestlist counter, or the regular ticket holders' entry.
const ENTRY_VIA = ['guestlist', 'tickets'];

const loadCampaignContext = async (db, campaignId) => {
    if (!idOk(campaignId)) throw new PassError('VALIDATION', 'Missing campaign.');
    const snap = await db.collection('campaigns').doc(campaignId).get();
    if (!snap.exists) throw new PassError('NOT_FOUND', 'Campaign not found.', 404);
    const campaign = { id: snap.id, ...snap.data() };
    let event = {};
    let tiers = [];
    if (idOk(campaign.eventId)) {
        const ev = await db.collection('upcoming_events').doc(campaign.eventId).get();
        if (ev.exists) {
            const e = ev.data();
            tiers = eventTiers(e);
            event = compact({ title: e.title, date: toIso(e.date), time: e.time, venue: e.location || e.venue, city: e.city, mapUrl: mapLink(e.locationUrl), image: e.hubImage || e.image, ambientColor: cleanAmbient(e.ambientColor) });
        }
    }
    // The campaign's own details (editor → Event passes) fill in, or override, the linked event's:
    // name, date, time, venue, when the box office opens, and which counter creators go to.
    event = compact({
        ...event,
        title: str(campaign.eventName, 120) || event.title || campaign.title,
        date: toIso(campaign.eventDate) || event.date || undefined,
        time: str(campaign.eventTime, 40) || event.time || undefined,
        venue: str(campaign.venue, 160) || event.venue || undefined,
        city: event.city || campaign.eventCity || undefined,
        boxOffice: str(campaign.boxOfficeTime, 80) || undefined,
        entry: ENTRY_VIA.includes(campaign.entryVia) ? campaign.entryVia : undefined,
    });
    if (!event.image && campaign.thumbnail) {
        event.image = campaign.thumbnail;
        const glow = cleanAmbient(campaign.ambientColor);
        if (glow) event.ambientColor = glow;
    }
    return { campaign, event, tiers };
};

/* A campaign pass's days, from its category: the pass's own copy of the event (that day's date, or the first and last day) and whether it's good every day. */
const campaignPassWhen = ({ campaign, event, tiers }, tier) => {
    const names = [...(Array.isArray(campaign.passCategories) ? campaign.passCategories : []), ...(Array.isArray(campaign.passTiers) ? campaign.passTiers.map(t => t?.name) : [])].filter(Boolean).map(String);
    const when = campaignPassDays({ date: event.date, lastDate: toIso(campaign.eventEndDate), tiers, names, tier });
    return {
        event: compact({ ...event, date: when.date || event.date, lastDate: when.multiDay ? when.days[when.days.length - 1] : undefined }),
        multiDay: when.multiDay,
        days: when.multiDay ? when.days : null,
    };
};

const loadCreator = async (db, creatorId) => {
    if (!idOk(creatorId)) return null;
    const snap = await db.collection('creators').doc(creatorId).get();
    if (snap.exists) return { id: snap.id, ...snap.data() };
    const byUid = await db.collection('creators').where('uid', '==', creatorId).limit(1).get();
    return byUid.empty ? null : { id: byUid.docs[0].id, ...byUid.docs[0].data() };
};

// Only creators actually shortlisted (told, in shortlistedCampaigns) or already paid. "Considering"
// (campaignStages 'shortlisted') is the team's private pick list, so it doesn't count.
export const isTicketEligible = (campaign, creator) => (creator?.shortlistedCampaigns || []).includes(campaign.id)
    || creator?.campaignPayouts?.[campaign.id]?.status === 'paid';
const hasApplied = (campaign, creator) => isTicketEligible(campaign, creator) || (creator?.joinedCampaigns || []).includes(campaign.id)
    || creator?.campaignStages?.[campaign.id] === 'shortlisted';

const holderOf = (creator) => ({
    holderUid: creator.uid || creator.id,
    creatorId: creator.id,
    holderName: str(creator.name || creator.displayName, 120),
    holderEmail: normalizeEmail(creator.email) || '',
    // WhatsApp only goes to a verified number (notify falls back to the user's verified phone).
    holderPhone: creator.isPhoneVerified ? (toE164(creator.whatsapp || creator.phone) || '') : '',
});

// Campaign passes without a QR code: a confirmation of their place, or their name on the guestlist.
// 'inperson': passes handed over in person (pass.inPerson of them). Nothing is sent for it, and a QR
// pass sent later is for the rest: someone due 2 who got 1 in hand gets a QR pass for 1.
const NO_QR_MODES = new Set(['confirmation', 'guestlist', 'inperson']);
const IN_PERSON = 'inperson';
const isInPersonOnly = (pass) => pass?.mode === IN_PERSON && pass.qr === false && !pass.externalTicket;

// Same link (or same PDF name and size), qty, tier and note = nothing to resend.
const ticketSignature = (t) => (t ? [t.kind, t.kind === 'pdf' ? `${t.filename || ''}:${t.size || ''}` : t.url || '', t.qty || '', t.tier || '', t.note || ''].join('|') : '');

/**
 * Creates or updates one creator's campaign pass in a transaction.
 * mode 'qr': a Newbi QR pass. mode 'confirmation': a pass without a QR code,
 * confirming their place. mode 'guestlist': no QR either; their name is on the
 * venue's guestlist. mode 'external': the partner's ticket (link or PDF).
 * mode 'inperson': a record that `qty` passes were handed over in person.
 * A QR pass sent later upgrades a confirmation or a partner ticket in place; for
 * someone who got passes in person it is for `qty` minus those (and takes the send's tier and note).
 * The tickets come out of the linked event's ticket sale: when it's full the send is refused
 * (SOLD_OUT) unless allowOver. Partner tickets and passes already handed over never are.
 * Returns { ref, outcome: 'issued' | 'updated' | 'unchanged' | 'exists', inPerson? }.
 */
const upsertCampaignPass = async (db, { campaign, event, creator, holder: holderIn = null, keyId = null, mode, ticket = null, qty, due = null, tier, note, staffEmail, uploadId, allowOver = false }) => {
    // Outreach passes come with their own holder (from the application) and key.
    const holder = holderIn || holderOf(creator);
    const keyRef = db.collection('pass_keys').doc(`campaign_${campaign.id}_${keyId || holder.holderUid}`);
    return db.runTransaction(async (tx) => {
        const keySnap = await tx.get(keyRef);
        let existing = null;
        if (keySnap.exists && keySnap.data().ref) {
            const p = await tx.get(db.collection('passes').doc(keySnap.data().ref));
            if (p.exists && p.data().status !== 'revoked') existing = { ...p.data(), ref: p.id };
        }
        const now = nowIso();
        // Before any write: is there room for `next` at the event? Returns the lock write that goes with it.
        const takeSeats = async (next) => {
            const count = passTickets(next);
            if (count <= passTickets(existing)) return () => {};
            const seats = await reserveSeats(db, tx, {
                eventId: existing?.eventId || (idOk(campaign.eventId) ? campaign.eventId : null),
                lines: [{ name: next.tier || null, count }],
                ignoreRef: existing?.ref || null,
            });
            if (seats.shortage && mode !== IN_PERSON && !allowOver) throw new PassError('SOLD_OUT', seats.shortage, 409);
            return seats.commit;
        };
        if (existing) {
            if (NO_QR_MODES.has(mode)) return { ref: existing.ref, outcome: 'exists' };
            if (mode === 'qr') {
                if (existing.qr !== false) return { ref: existing.ref, outcome: 'exists' };
                const inHand = existing.mode === IN_PERSON ? Math.max(0, Math.floor(Number(existing.inPerson) || 0)) : 0;
                if (inHand) {
                    const more = Math.max(1, Number(qty) || 1) - inHand;
                    if (more < 1) return { ref: existing.ref, outcome: 'exists', inPerson: inHand };
                    const take = await takeSeats({ ...existing, qr: true, mode: 'qr', qty: more, tier: tier || existing.tier });
                    take();
                    tx.update(db.collection('passes').doc(existing.ref), compact({ qr: true, mode: 'qr', qty: more, tier: tier || undefined, note: note || undefined, qrIssuedAt: now, updatedAt: now }));
                    return { ref: existing.ref, outcome: 'updated', inPerson: inHand };
                }
                const take = await takeSeats({ ...existing, qr: true, mode: 'qr' });
                take();
                tx.update(db.collection('passes').doc(existing.ref), { qr: true, mode: 'qr', qrIssuedAt: now, updatedAt: now });
                return { ref: existing.ref, outcome: 'updated' };
            }
            if (ticketSignature(existing.externalTicket) === ticketSignature(ticket)) return { ref: existing.ref, outcome: 'unchanged' };
            tx.update(db.collection('passes').doc(existing.ref), {
                externalTicket: { ...ticket, uploadId: uploadId || null, updatedAt: now },
                ...(ticket.qty ? { qty: ticket.qty } : {}),
                ...(ticket.tier ? { tier: ticket.tier } : {}),
                ...(ticket.note ? { note: ticket.note } : {}),
                updatedAt: now,
            });
            return { ref: existing.ref, outcome: 'updated' };
        }
        let ref = makePassRef();
        if ((await tx.get(db.collection('passes').doc(ref))).exists) ref = makePassRef();
        const pass = compact({
            ref,
            eventId: idOk(campaign.eventId) ? campaign.eventId : null,
            ...holder,
            source: 'campaign',
            sourceId: campaign.id,
            status: 'issued',
            qty: Math.max(1, Number(ticket?.qty || qty) || 1),
            tier: ticket?.tier || tier || null,
            note: ticket?.note || note || null,
            qr: mode === 'qr',
            mode: NO_QR_MODES.has(mode) ? mode : 'qr',
            inPerson: mode === IN_PERSON ? Math.max(1, Number(qty) || 1) : null,
            // Sent for fewer than they're due: their full count, so the rest can go out later (retier with the count).
            qtyDue: mode !== IN_PERSON && mode !== 'external' && Number(due) > Math.max(1, Number(qty) || 1) ? Number(due) : null,
            externalTicket: mode === 'external' ? { ...ticket, uploadId: uploadId || null, updatedAt: now } : null,
            event,
            campaignTitle: str(campaign.title, 200),
            issuedAt: now,
            issuedBy: staffEmail || 'staff',
        });
        const take = await takeSeats(pass);
        take();
        tx.set(db.collection('passes').doc(ref), pass);
        tx.set(keyRef, compact({ ref, source: 'campaign', sourceId: campaign.id, uid: holder.holderUid, creatorId: holder.creatorId || creator?.id, at: now }));
        return { ref, outcome: 'issued' };
    });
};

/** Sends a campaign ticket on every channel: in the campaign, email (PDF attached), WhatsApp. */
const deliverCampaignPass = async (db, ref, { skip = [], extra = {} } = {}) => {
    let pass = await loadPass(db, ref);
    if (!pass) throw new PassError('NOT_FOUND', 'Pass not found.', 404);
    // Event details may have changed since the pass was issued (date, time, box office,
    // entry counter): refresh the pass's copy so the app, email and WhatsApp agree.
    if (pass.source === 'campaign' && idOk(pass.sourceId)) {
        const ctx = await loadCampaignContext(db, pass.sourceId).catch(() => null);
        // Its days come from its category: "Fan Pit – Day 2" → day 2, a Season Pass → every day of the show.
        const when = ctx?.event ? campaignPassWhen(ctx, pass.tier) : null;
        if (when && (JSON.stringify(when.event) !== JSON.stringify(pass.event || {}) || Boolean(pass.multiDay) !== when.multiDay || JSON.stringify(pass.days || null) !== JSON.stringify(when.days))) {
            await db.collection('passes').doc(ref).update({ ...when, updatedAt: nowIso() });
            pass = { ...pass, ...when };
        }
    }
    const ext = pass.externalTicket || null;
    const ticketToken = makeSignedToken({ r: ref }, TICKET_LINK_TTL);
    const data = {
        name: pass.holderName,
        campaignTitle: pass.campaignTitle,
        campaignId: pass.sourceId,
        eventName: pass.event?.title,
        date: pass.event?.date,
        dateLabel: passDateLabel(pass),
        time: pass.event?.time,
        venue: pass.event?.venue,
        boxOffice: pass.event?.boxOffice,
        entry: pass.event?.entry,
        tier: pass.tier,
        qty: pass.qty,
        note: pass.note,
        // The code on its QR (a new one after "new QR passes").
        ref: pass.qr !== false ? codeOf(pass) : '',
        // Our own QR pass (no partner ticket): WhatsApp sends it as the QR ticket with the ticket picture.
        ownQr: pass.qr !== false && !ext,
        confirmation: pass.mode === 'confirmation' && pass.qr === false && !ext,
        guestlist: pass.mode === 'guestlist' && pass.qr === false && !ext,
        ticketUrl: ticketToken ? ticketLinkUrl(ticketToken) : passUrl(codeOf(pass)),
        campaignUrl: campaignUrl(pass.sourceId),
        ticketToken,
        hasPdf: false,
        image: pass.event?.image || '',
        // Passes they already collected in person: this one is for the rest.
        inPerson: Number(pass.inPerson) > 0 && !isInPersonOnly(pass) ? Number(pass.inPerson) : undefined,
        ...extra,
    };
    const attachments = [];
    if (ext?.kind === 'pdf' && ext.storagePath) {
        try {
            const file = bucket().file(ext.storagePath);
            const [buf] = await file.download();
            if (buf.length <= 8 * 1024 * 1024) {
                attachments.push({ filename: ext.filename || 'ticket.pdf', content: buf.toString('base64'), encoding: 'base64', contentType: 'application/pdf' });
                data.hasPdf = true;
            }
            data.whatsappDocumentUrl = await signedFileUrl(ext.storagePath, META_FETCH_TTL_MS, ext.filename);
            data.pdfFilename = ext.filename || 'ticket.pdf';
        } catch (err) {
            console.warn('[PASSES] ticket PDF not readable:', err.message);
        }
    }
    const version = Number(pass.deliveryVersion || 0) + 1;
    await db.collection('passes').doc(ref).set({ deliveryVersion: version, lastDeliveryAt: nowIso() }, { merge: true });
    return notify('campaign-ticket', pass.holderUid || null, data, {
        to: { email: pass.holderEmail, phone: pass.holderPhone, name: pass.holderName },
        ref: { collection: 'passes', id: ref },
        attachments: attachments.length ? attachments : undefined,
        skip,
        idempotencyKey: `pass_${ref}_v${version}`,
    });
};

const channelSummary = (delivery = {}) => ({
    email: delivery.email?.status || 'skipped',
    whatsapp: delivery.whatsapp?.status || 'skipped',
    push: delivery.push?.status || 'skipped',
});

const bumpUpload = async (db, uploadId, outcomes) => {
    if (!idOk(uploadId) || !outcomes.length) return;
    const inc = {};
    const add = (k) => { inc[k] = (inc[k] || 0) + 1; };
    outcomes.forEach((o) => {
        add(`counts.${o.outcome}`);
        if (o.channels) Object.entries(o.channels).forEach(([ch, st]) => add(`channels.${ch}.${['sent', 'queued', 'duplicate'].includes(st) ? 'sent' : st === 'skipped' ? 'skipped' : 'failed'}`));
    });
    const patch = Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, FieldValue.increment(v)]));
    await db.collection('ticket_uploads').doc(uploadId).update({ ...patch, updatedAt: nowIso() }).catch(e => console.warn('[PASSES] upload log:', e.message));
};

const runLimited = async (items, limit, fn) => {
    const out = new Array(items.length);
    let next = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) {
            const i = next++;
            out[i] = await fn(items[i], i);
        }
    });
    await Promise.all(workers);
    return out;
};

/* 'qr', 'confirmation', 'guestlist' or 'inperson': what the send asked for, else the campaign's setting (editor → Event passes). */
export const passModeFor = (campaign, kind) => {
    const k = kind || (campaign?.passKind === IN_PERSON ? '' : campaign?.passKind);
    return NO_QR_MODES.has(k) ? k : 'qr';
};

const issueCampaignAction = async (db, body, caller) => {
    requireStaff(caller);
    const { campaign, event } = await loadCampaignContext(db, str(body.campaignId, 128));
    const ids = [...new Set((Array.isArray(body.creatorIds) ? body.creatorIds : []).map(v => str(v, 128)).filter(idOk))].slice(0, MAX_BATCH);
    if (!ids.length) throw new PassError('VALIDATION', 'Choose at least one creator.');
    const mode = passModeFor(campaign, body.kind);
    // In person: how many were handed over (1 unless said), not the campaign's count per creator.
    const qty = intIn(body.qty ?? (mode === IN_PERSON ? 1 : campaign.ticketsPerCreator), 1, 20, 1);
    const tier = str(body.tier, 80) || null;
    const note = str(body.note, 500) || null;

    const results = await runLimited(ids, 3, async (creatorId) => {
        try {
            const creator = await loadCreator(db, creatorId);
            if (!creator) return { creatorId, outcome: 'failed', error: 'Creator not found' };
            if (!isTicketEligible(campaign, creator)) return { creatorId, outcome: 'skipped', error: 'Not selected for this campaign' };
            const { ref, outcome, inPerson } = await upsertCampaignPass(db, { campaign, event, creator, mode, qty, due: intIn(body.due, 1, 20, null), tier, note, staffEmail: caller.email, uploadId: body.uploadId, allowOver: body.allowOver === true });
            if (outcome === 'exists') return { creatorId, ref, outcome: 'skipped', error: inPerson ? `Already got ${inPerson} in person, nothing more to send` : mode === 'qr' ? 'Already has a QR pass' : 'Already has a pass' };
            // Handed over in person: it's on record and in their campaign; there's nothing to send.
            if (mode === IN_PERSON) return { creatorId, ref, outcome, inPerson: qty };
            const delivery = await deliverCampaignPass(db, ref);
            return { creatorId, ref, outcome, channels: channelSummary(delivery) };
        } catch (err) {
            console.warn('[PASSES] issue-campaign:', creatorId, err.message);
            return { creatorId, outcome: 'failed', error: err instanceof PassError ? err.message : 'Could not issue', ...(err.code === 'SOLD_OUT' ? { code: 'SOLD_OUT' } : {}) };
        }
    });
    await bumpUpload(db, body.uploadId, results);
    return { success: true, results };
};

const cleanExternalRow = (row, campaignId) => {
    const kind = row?.kind === 'pdf' ? 'pdf' : row?.kind === 'link' ? 'link' : null;
    if (!kind) return { error: 'Add a ticket link or a PDF.' };
    const ticket = compact({
        kind,
        qty: intIn(row.qty, 1, 50, undefined),
        tier: str(row.tier, 80),
        note: str(row.note, 500),
        provider: str(row.provider, 80),
    });
    if (kind === 'link') {
        let url;
        try { url = new URL(str(row.url, 2000)); } catch { return { error: 'The ticket link isn’t a valid web address.' }; }
        if (url.protocol !== 'https:') return { error: 'Ticket links must start with https://' };
        ticket.url = url.toString();
    } else {
        const path = str(row.storagePath, 500);
        if (!path.startsWith(`tickets/${campaignId}/`) || path.includes('..')) return { error: 'The PDF wasn’t uploaded for this campaign.' };
        ticket.storagePath = path;
        ticket.filename = safeFileName(row.filename || path.split('/').pop());
        // The size tells a corrected PDF with the same name apart from the one already sent.
        if (Number(row.size) > 0) ticket.size = Math.floor(Number(row.size));
    }
    return { ticket };
};

const issueExternalAction = async (db, body, caller) => {
    requireStaff(caller);
    const { campaign, event } = await loadCampaignContext(db, str(body.campaignId, 128));
    const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, MAX_BATCH);
    if (!rows.length) throw new PassError('VALIDATION', 'No tickets to send.');

    const results = await runLimited(rows, 3, async (row) => {
        const creatorId = str(row?.creatorId, 128);
        const base = { creatorId, row: row?.row ?? null };
        try {
            const { ticket, error } = cleanExternalRow(row, campaign.id);
            if (error) return { ...base, outcome: 'failed', error };
            const creator = await loadCreator(db, creatorId);
            if (!creator) return { ...base, outcome: 'failed', error: 'Creator not found' };
            if (!hasApplied(campaign, creator)) return { ...base, outcome: 'failed', error: 'Not an applicant of this campaign' };
            if (ticket.kind === 'pdf') {
                const [exists] = await bucket().file(ticket.storagePath).exists();
                if (!exists) return { ...base, outcome: 'failed', error: 'The PDF is missing. Upload it again.' };
            }
            const { ref, outcome } = await upsertCampaignPass(db, { campaign, event, creator, mode: 'external', ticket, staffEmail: caller.email, uploadId: body.uploadId });
            if (outcome === 'unchanged') return { ...base, ref, outcome };
            const delivery = await deliverCampaignPass(db, ref);
            return { ...base, ref, outcome, channels: channelSummary(delivery) };
        } catch (err) {
            console.warn('[PASSES] issue-external:', creatorId, err.message);
            return { ...base, outcome: 'failed', error: err instanceof PassError ? err.message : 'Could not send' };
        }
    });
    await bumpUpload(db, body.uploadId, results);
    return { success: true, results };
};

const uploadStartAction = async (db, body, caller) => {
    requireStaff(caller);
    const campaignId = str(body.campaignId, 128);
    if (!idOk(campaignId)) throw new PassError('VALIDATION', 'Missing campaign.');
    const totals = body.totals && typeof body.totals === 'object' ? body.totals : {};
    const ref = db.collection('ticket_uploads').doc();
    await ref.set({
        campaignId,
        mode: body.mode === 'qr' ? 'qr' : 'csv',
        fileName: str(body.fileName, 200) || null,
        totals: Object.fromEntries(['rows', 'matched', 'unmatched', 'duplicate', 'problem', 'sending'].map(k => [k, Math.max(0, Number(totals[k]) || 0)])),
        counts: {},
        channels: {},
        by: caller.email || null,
        byUid: caller.uid,
        status: 'sending',
        createdAt: nowIso(),
    });
    return { success: true, uploadId: ref.id };
};

const uploadFinishAction = async (db, body, caller) => {
    requireStaff(caller);
    if (!idOk(body.uploadId)) throw new PassError('VALIDATION', 'Missing upload.');
    await db.collection('ticket_uploads').doc(body.uploadId).update({ status: 'done', finishedAt: nowIso() });
    return { success: true };
};

const uploadPdfAction = async (db, body, caller) => {
    requireStaff(caller);
    const campaignId = str(body.campaignId, 128);
    if (!idOk(campaignId)) throw new PassError('VALIDATION', 'Missing campaign.');
    const creator = await loadCreator(db, str(body.creatorId, 128));
    if (!creator) throw new PassError('NOT_FOUND', 'Creator not found.', 404);
    const b64 = String(body.data || '').replace(/^data:application\/pdf;base64,/, '');
    const buf = Buffer.from(b64, 'base64');
    if (!buf.length) throw new PassError('VALIDATION', 'The PDF is empty.');
    if (buf.length > MAX_PDF_BYTES) throw new PassError('TOO_LARGE', 'Ticket PDFs must be under 3 MB.', 413);
    if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PassError('VALIDATION', 'That file isn’t a PDF.');
    const filename = safeFileName(body.filename);
    const uid = creator.uid || creator.id;
    const storagePath = `tickets/${campaignId}/${uid}/${Date.now().toString(36)}-${filename}`;
    await bucket().file(storagePath).save(buf, {
        resumable: false,
        contentType: 'application/pdf',
        metadata: { cacheControl: 'private, max-age=0', metadata: { campaignId, uid, uploadedBy: caller.email || caller.uid } },
    });
    return { success: true, storagePath, filename, size: buf.length };
};

const resendAction = async (db, body, caller) => {
    requireStaff(caller);
    let refs = [];
    if (body.ref) refs = [refFromCode(body.ref)].filter(isPassRef);
    else if (idOk(body.campaignId)) {
        const snap = await db.collection('passes').where('sourceId', '==', body.campaignId).get();
        refs = snap.docs.map(d => ({ ...d.data(), ref: d.id }))
            .filter(p => p.source === 'campaign' && p.status !== 'revoked' && !isInPersonOnly(p))
            .filter(p => !body.failedOnly || ['failed', 'retry'].includes(p.delivery?.email?.status) || p.delivery?.whatsapp?.status === 'failed')
            .map(p => p.ref)
            .slice(0, MAX_BATCH);
    }
    if (!refs.length) return { success: true, results: [] };
    const results = await runLimited(refs, 3, async (ref) => {
        try {
            const pass = await loadPass(db, ref);
            if (!pass || pass.status === 'revoked') return { ref, outcome: 'skipped', error: 'Revoked or missing' };
            if (isInPersonOnly(pass)) return { ref, outcome: 'skipped', error: 'Given in person, nothing to send' };
            // A resend for "failures only" leaves channels that already worked alone.
            const skip = body.failedOnly ? ['push', 'inApp', ...(pass.delivery?.email?.status === 'sent' ? ['email'] : []), ...(['sent', 'delivered', 'read'].includes(pass.delivery?.whatsapp?.status) ? ['whatsapp'] : [])] : [];
            if (pass.source === 'guestlist') {
                const out = await deliverGuestlistPass(db, pass.sourceId, pass.entryId, { force: true });
                return { ref, outcome: 'resent', channels: channelSummary(out.delivery) };
            }
            const delivery = await deliverCampaignPass(db, ref, { skip });
            return { ref, outcome: 'resent', channels: channelSummary(delivery) };
        } catch (err) {
            return { ref, outcome: 'failed', error: err.message };
        }
    });
    return { success: true, results };
};

/*
 * Moves a campaign pass to another category (tier), usually an upgrade: VIP for
 * someone with a Gold pass. Optionally changes the ticket count too. The pass
 * keeps its code; the creator gets the update on every channel. Partner tickets
 * aren't changed here: upload the partner's new ticket with a CSV instead.
 */
const retierAction = async (db, body, caller) => {
    requireStaff(caller);
    const ref = refFromCode(body.ref);
    if (!isPassRef(ref)) throw new PassError('VALIDATION', 'Missing pass.');
    const tierIn = str(body.tier, 80);
    const qty = body.qty === undefined || body.qty === null || body.qty === '' ? null : intIn(body.qty, 1, 20, null);
    // A count on its own is fine: the rest of someone's passes, after a first send for fewer.
    if (!tierIn && !qty) throw new PassError('VALIDATION', 'Choose a category or a ticket count.');
    const passRef = db.collection('passes').doc(ref);
    let tier = tierIn;
    let moved = true;
    const before = await db.runTransaction(async (tx) => {
        const snap = await tx.get(passRef);
        if (!snap.exists) throw new PassError('NOT_FOUND', 'Pass not found.', 404);
        const pass = snap.data();
        if (pass.source !== 'campaign') throw new PassError('VALIDATION', 'Only creator campaign passes have categories.');
        if (pass.status === 'revoked') throw new PassError('VALIDATION', 'This pass was revoked.');
        if (pass.externalTicket) throw new PassError('VALIDATION', 'This is a partner ticket. Upload their new ticket with a CSV instead.');
        tier = tierIn || pass.tier || '';
        moved = (pass.tier || '') !== tier;
        if (!moved && (!qty || Number(pass.qty) === qty)) return null;
        // More tickets, or another type: the event needs room for it.
        let seats = null;
        const next = { ...pass, tier, ...(qty ? (isInPersonOnly(pass) ? { qty, inPerson: qty } : { qty }) : {}) };
        if (moved || passTickets(next) > passTickets(pass)) {
            const eventId = pass.eventId || (await tx.get(db.collection('campaigns').doc(pass.sourceId))).data()?.eventId;
            seats = await reserveSeats(db, tx, { eventId: idOk(eventId) ? eventId : null, lines: [{ name: tier || null, count: passTickets(next) }], ignoreRef: ref });
            if (seats.shortage && !isInPersonOnly(pass) && body.allowOver !== true) throw new PassError('SOLD_OUT', seats.shortage, 409);
        }
        seats?.commit();
        tx.update(passRef, {
            ...(moved ? { tier, previousTier: pass.tier || '', tierChangedAt: nowIso(), tierChangedBy: caller.email || caller.uid || 'staff' } : {}),
            ...(qty ? { qty } : {}),
            // The rest of their passes have now gone out.
            ...(qty && Number(pass.qtyDue) > 0 && qty >= Number(pass.qtyDue) ? { qtyDue: null } : {}),
            updatedAt: nowIso(),
        });
        return pass;
    });
    if (!before) return { success: true, ref, outcome: 'unchanged' };
    // A record of passes given in person: the category is kept for their QR pass; nothing goes out now.
    if (isInPersonOnly(before)) {
        if (qty) await passRef.update({ inPerson: qty });
        return { success: true, ref, outcome: 'updated', silent: true };
    }
    // Only the count changed: their ticket goes out again as it is, with the new count.
    const delivery = await deliverCampaignPass(db, ref, { extra: moved ? { upgradedTo: tier, previousTier: before.tier || '' } : {} });
    return { success: true, ref, outcome: 'updated', moved, channels: channelSummary(delivery) };
};

const revokeAction = async (db, body, caller) => {
    requireStaff(caller);
    const ref = refFromCode(body.ref);
    const passRef = db.collection('passes').doc(ref);
    const out = await db.runTransaction(async (tx) => {
        const snap = await tx.get(passRef);
        if (!snap.exists) throw new PassError('NOT_FOUND', 'Pass not found.', 404);
        const pass = snap.data();
        if (pass.status === 'revoked') return { already: true };
        // Transactions read everything before the first write.
        const keyRef = pass.holderUid ? db.collection('pass_keys').doc(`${pass.source}_${pass.sourceId}_${pass.holderUid}`) : null;
        const key = keyRef ? await tx.get(keyRef) : null;
        const now = nowIso();
        tx.update(passRef, { status: 'revoked', revokedAt: now, revokedBy: caller.email || caller.uid, revokeReason: str(body.reason, 300) || null });
        if (key?.exists && key.data().ref === ref) tx.delete(keyRef);
        if (pass.source === 'guestlist' && pass.entryId) {
            tx.set(db.collection('guestlists').doc(pass.sourceId).collection('entries').doc(pass.entryId), { passRevoked: true, passRevokedAt: now }, { merge: true });
        }
        return { already: false };
    });
    return { success: true, ...out };
};

/** The gate scanner: checks a pass in for this event. Same result shape as store.scanTicket. */
const checkinAction = async (db, body, caller) => {
    requireStaff(caller);
    const code = refFromCode(body.code);
    if (!isPassRef(code)) return { success: true, found: false };
    // The code may be a pass's new QR code (pass_codes), or an old one it no longer gets in with.
    const found = await findPass(db, code);
    if (!found.pass) return { success: true, found: false };
    const ref = found.pass.ref;
    const passRef = db.collection('passes').doc(ref);
    const eventId = str(body.eventId, 128);
    const lists = new Set([eventId, ...(Array.isArray(body.guestlistIds) ? body.guestlistIds : [])].map(v => str(v, 128)).filter(Boolean));
    const out = await db.runTransaction(async (tx) => {
        const snap = await tx.get(passRef);
        if (!snap.exists) return { success: true, found: false };
        const pass = snap.data();
        const data = {
            code,
            id: ref,
            kind: 'pass',
            name: pass.holderName || 'Guest',
            phone: pass.holderPhone || '',
            type: pass.source === 'campaign' ? 'Creator ticket' : pass.source === 'order' || pass.source === 'sheet' ? 'Ticket' : pass.mode === 'rsvp' ? 'RSVP' : 'Guestlist',
            people: Math.max(1, Number(pass.qty) || 1),
            guestsCount: Math.max(1, Number(pass.qty) || 1),
            ...(Array.isArray(pass.plusOneNames) && pass.plusOneNames.length ? { plusOneNames: pass.plusOneNames } : {}),
            ...(pass.tier ? { items: [{ name: pass.tier, count: Math.max(1, Number(pass.qty) || 1) }] } : {}),
        };
        let forThisEvent = lists.has(pass.eventId) || lists.has(pass.sourceId);
        // Sent before its campaign was linked to this event: the campaign says which event it's for.
        if (!forThisEvent && !pass.eventId && ['campaign', 'sheet'].includes(pass.source) && idOk(pass.sourceId)) {
            const linkedTo = (await tx.get(db.collection('campaigns').doc(pass.sourceId))).data()?.eventId;
            forThisEvent = Boolean(linkedTo) && linkedTo === eventId;
        }
        if (!forThisEvent) return { success: true, found: true, valid: false, reason: 'wrong_event', message: `This pass is for ${pass.event?.title || 'another event'}.`, data };
        if (pass.status === 'revoked') return { success: true, found: true, valid: false, reason: 'rejected', message: 'This pass was cancelled.', data };
        // Its pass for another day was sent by mistake and cancelled (reentry-void): not valid at the gate.
        if (pass.reentryVoid) {
            const day = pass.reentryVoid.label || pass.reentry?.label || 'today';
            return { success: true, found: true, valid: false, reason: 'rejected', message: `Not valid for ${day}. This ticket was for an earlier day only: the ${day} pass was sent by mistake and was cancelled.`, data };
        }
        // A QR from before the team sent new QR passes (another day of the show): only the newest gets in.
        if (isPassRef(pass.qrCode) && pass.qrCode !== code) {
            return { success: true, found: true, valid: false, reason: 'rejected', message: `This is an old QR code. A new pass${pass.reentry?.label ? ` for ${pass.reentry.label}` : ''} was sent to ${firstName(pass.holderName) || 'them'}: ask them to open the newest one.`, data };
        }
        if (pass.qr === false) {
            const message = pass.externalTicket ? 'This is a partner ticket. Check it with the ticketing partner.'
                : pass.mode === IN_PERSON ? 'This creator collected their pass in person. There is no QR code for it.'
                : pass.mode === 'guestlist' ? `${pass.source === 'order' ? 'This buyer' : 'This creator'} is on the guestlist, no QR code. Check the name on your list.`
                    : 'This is a confirmation without a QR code. Check the name on your list.';
            return { success: true, found: true, valid: false, reason: 'rejected', message, data };
        }
        // The linked guestlist entry or order: the check-in desk may have marked it already.
        let linkedRef = null;
        let linked = null;
        if (pass.source === 'guestlist' && pass.entryId) linkedRef = db.collection('guestlists').doc(pass.sourceId).collection('entries').doc(pass.entryId);
        if (pass.source === 'order' && idOk(pass.sourceId)) linkedRef = db.collection('ticket_orders').doc(pass.sourceId);
        if (linkedRef) {
            const l = await tx.get(linkedRef);
            linked = l.exists ? l.data() : null;
        }
        if (pass.source === 'guestlist' && pass.entryId && (!linked || String(linked.status) === 'rejected' || linked.passRevoked)) {
            return { success: true, found: true, valid: false, reason: 'rejected', message: linked ? 'This sign-up was declined.' : 'This sign-up was removed from the list.', data };
        }
        if (pass.source === 'order' && linkedRef && !linked) {
            return { success: true, found: true, valid: false, reason: 'rejected', message: 'This order was deleted.', data };
        }
        if (pass.source === 'order' && linked && ['pending', 'rejected'].includes(String(linked.status))) {
            return { success: true, found: true, valid: false, reason: linked.status === 'pending' ? 'unpaid' : 'rejected', message: linked.status === 'pending' ? "Payment hasn't been verified yet." : 'This order was cancelled.', data };
        }
        // One pass per ticket type (pass.segment) is checked in on its own, not by its order's other passes;
        // a ticket for every day of the show (multiDay) gets in once a day.
        const today = istDate();
        const already = pass.multiDay
            ? Boolean(pass.checkIns?.[today])
            : pass.status === 'checked_in' || (!pass.segment && (linked?.attended || linked?.isScanned));
        if (already) {
            return { success: true, found: true, valid: true, scanned: true, reason: 'already', message: pass.multiDay ? 'Already checked in today.' : 'Already checked in.', data: { ...data, previousAt: (pass.multiDay ? pass.checkIns?.[today] : null) || pass.checkedInAt || linked?.attendedAt || linked?.scannedAt || null } };
        }
        const now = nowIso();
        tx.update(passRef, { status: 'checked_in', checkedInAt: now, checkedInBy: caller.email || caller.uid, ...(pass.multiDay ? { [`checkIns.${today}`]: now } : {}) });
        if (linkedRef && linked) tx.update(linkedRef, pass.source === 'order' ? { isScanned: true, scannedAt: now, attended: true, attendedAt: now } : { attended: true, attendedAt: now });
        return { success: true, found: true, valid: true, scanned: false, reason: 'admitted', message: 'Entry granted.', data, pass };
    });
    const { pass, ...result } = out;
    if (result.reason === 'admitted' && pass) await tellCheckedIn(ref, pass);
    return result;
};

const CHECKIN_NOTICE_MS = 2500;
const scanTime = () => new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).toUpperCase();

/* "Your pass was scanned" to the holder. The gate never waits more than a moment for it. */
const tellCheckedIn = (ref, pass) => {
    const send = notify('pass-checked-in', pass.holderUid || null, {
        name: pass.holderName, eventName: pass.event?.title || pass.campaignTitle, scannedAt: scanTime(), image: pass.event?.image,
    }, { to: { phone: pass.holderPhone, name: pass.holderName }, skip: ['email', 'push', 'inApp'] })
        .catch(err => console.warn('[PASSES] check-in notice failed:', ref, err.message));
    return Promise.race([send, new Promise(resolve => setTimeout(resolve, CHECKIN_NOTICE_MS))]);
};

/* ---------- listing (when the browser can't read passes from Firestore) ---------- */

const byIssued = (a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || ''));

/** The signed-in person's own passes: Community → My guestlists and "Your ticket" in a campaign. */
const mineAction = async (db, body, caller) => {
    requireUser(caller);
    const snap = await db.collection('passes').where('holderUid', '==', caller.uid).get();
    return { success: true, passes: snap.docs.map(d => ({ ...d.data(), docRef: d.id, ref: codeOf({ ...d.data(), ref: d.id }) })).sort(byIssued) };
};

/** Staff: one campaign's passes and send log, or the passes for a set of events/guestlists (gate scanner). */
const staffListAction = async (db, body, caller) => {
    requireStaff(caller);
    if (idOk(body.campaignId)) {
        const [passes, uploads] = await Promise.all([
            db.collection('passes').where('sourceId', '==', body.campaignId).get(),
            db.collection('ticket_uploads').where('campaignId', '==', body.campaignId).get(),
        ]);
        return {
            success: true,
            passes: passes.docs.map(d => ({ ...d.data(), ref: d.id })).filter(p => p.source === 'campaign').sort(byIssued),
            uploads: uploads.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 50),
        };
    }
    const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(v => str(v, 128)).filter(idOk))].slice(0, 30);
    if (!ids.length) throw new PassError('VALIDATION', 'Missing campaign or event.');
    const [byEvent, bySource] = await Promise.all([
        db.collection('passes').where('eventId', 'in', ids).get(),
        db.collection('passes').where('sourceId', 'in', ids).get(),
    ]);
    const seen = new Map();
    [...byEvent.docs, ...bySource.docs].forEach(d => seen.set(d.id, { ...d.data(), ref: d.id }));
    return { success: true, passes: [...seen.values()].sort(byIssued) };
};

/* ---------- routing ---------- */

/* ---------- passes for ticket buyers, sent before the show ----------
 *
 * Ticketing → an event → Send passes (src/components/admin/ticketing/SendPassesSheet.jsx). Buyers who got a
 * confirmation (or anyone) get one pass per ticket type they bought (src/lib/ticketSegments.js): a Newbi QR
 * pass, or the partner's ticket (a page or pages cut from the sheet the team uploaded, e.g. District's),
 * sent by email as an attachment and on WhatsApp. The pass code is the booking reference for the order's
 * first ticket type and NB-ABC123-2, -3… for the others, so sending again lands on the same pass.
 *
 *   POST order-passes-state   { eventId }                         → { passes, usedPages }
 *   POST order-passes-qr      { eventId, refs: [segment ref] }    → { results }
 *   POST order-passes-sheet   { eventId, uploadId?, rows: [{ ref, storagePath, filename, size, provider, pageKeys }] } → { results }
 *   POST order-passes-resend  { eventId, refs }                   → { results }  (sends a pass already sent, again)
 *   POST order-upload-pdf     { eventId, ref, data (base64 PDF), filename } → { storagePath, filename, size }
 */

const loadSale = async (db, eventId) => {
    if (!idOk(eventId)) throw new PassError('VALIDATION', 'Missing event.');
    const snap = await db.collection('upcoming_events').doc(eventId).get();
    if (!snap.exists) throw new PassError('NOT_FOUND', 'Event not found.', 404);
    const event = { id: snap.id, ...snap.data() };
    const tiers = eventTiers(event);
    const orders = (await db.collection('ticket_orders').where('eventId', '==', eventId).get()).docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(o => SOLD_STATUSES.includes(String(o.status)));
    return { event, tiers, segments: orderSegments(orders, tiers) };
};

/* The pass's event details, on the right day for a one-day ticket of a multi-day show. */
const segmentEvent = (event, seg) => compact({
    title: event.title,
    date: seg.day.n ? dayDate(event.date, seg.day.n) || toIso(event.date) : toIso(event.date),
    time: event.time,
    venue: event.location || event.venue,
    city: event.city,
    mapUrl: mapLink(event.locationUrl),
    image: event.hubImage || event.image,
    ambientColor: cleanAmbient(event.ambientColor),
});

/**
 * Makes or updates the pass for one order's ticket type. mode 'qr': a Newbi QR pass; 'external': the
 * partner's ticket (ticket = { kind: 'pdf', storagePath, filename, size, provider, pageKeys }).
 * → { ref, outcome: 'issued' | 'upgraded' | 'updated' | 'exists' | 'unchanged' | 'skipped', error? }
 */
const upsertSegmentPass = async (db, { event, tiers, seg, mode, ticket = null, staffEmail }) => {
    const ref = seg.ref;
    if (!isPassRef(ref)) return { ref, outcome: 'skipped', error: 'This order has no booking reference.' };
    const passRef = db.collection('passes').doc(ref);
    const o = seg.order;
    const allDays = seg.day.key === 'all' && isMultiDay(tiers);
    const now = nowIso();
    const segment = { index: seg.index, tierId: seg.tierId, tierName: seg.tierName, dayKey: seg.day.key, day: seg.day.label, count: seg.count };
    const base = {
        eventId: event.id,
        holderUid: o.userId || null,
        holderName: str(o.customerName, 120),
        holderEmail: normalizeEmail(o.customerEmail || o.email) || '',
        holderPhone: toE164(o.customerPhone) || '',
        source: 'order',
        sourceId: o.id,
        segment,
        qty: seg.people,
        tier: seg.tierName,
        // A ticket for every day of the show is scanned once a day (checkIns.{date}).
        multiDay: allDays,
        days: allDays ? eventDates(event, tiers) : null,
        event: compact({ ...segmentEvent(event, seg), lastDate: allDays ? eventDates(event, tiers).slice(-1)[0] : undefined }),
        updatedAt: now,
    };
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(passRef);
        const cur = snap.exists ? snap.data() : null;
        if (cur?.status === 'revoked') return { ref, outcome: 'skipped', error: 'This pass was cancelled.' };
        if (cur && cur.sourceId && cur.sourceId !== o.id) return { ref, outcome: 'skipped', error: 'This pass code belongs to another order.' };
        if (mode === 'qr') {
            if (cur?.segment && cur.qr !== false) return { ref, outcome: 'exists' };
            if (cur?.externalTicket) return { ref, outcome: 'skipped', error: 'Already has a partner ticket' };
            const patch = { ...base, qr: true, mode: 'qr', qrIssuedAt: now, externalTicket: null };
            if (cur) tx.set(passRef, patch, { merge: true });
            else tx.set(passRef, { ...patch, ref, status: 'issued', issuedAt: now, issuedBy: staffEmail || 'staff' });
            return { ref, outcome: cur ? 'upgraded' : 'issued' };
        }
        if (cur?.externalTicket?.storagePath && cur.externalTicket.storagePath === ticket.storagePath) return { ref, outcome: 'unchanged' };
        const patch = { ...base, qr: false, mode: 'external', externalTicket: { ...ticket, updatedAt: now } };
        if (cur) tx.set(passRef, patch, { merge: true });
        else tx.set(passRef, { ...patch, ref, status: 'issued', issuedAt: now, issuedBy: staffEmail || 'staff' });
        return { ref, outcome: cur?.externalTicket ? 'updated' : 'issued' };
    });
};

/* Sends one buyer's pass for a ticket type: the QR pass (pass-confirmed), or the partner's ticket with its PDF (order-ticket). */
const deliverSegmentPass = async (db, ref, { extra = {} } = {}) => {
    const pass = await loadPass(db, ref);
    if (!pass) return null;
    const version = Number(pass.deliveryVersion || 0) + 1;
    await db.collection('passes').doc(ref).set({ deliveryVersion: version, lastDeliveryAt: nowIso() }, { merge: true });
    const to = { email: pass.holderEmail, phone: pass.holderPhone, name: pass.holderName };
    const common = {
        name: pass.holderName,
        eventName: pass.event?.title,
        date: pass.event?.date,
        dateLabel: passDateLabel(pass),
        time: pass.event?.time,
        venue: pass.event?.venue,
        city: pass.event?.city,
        mapUrl: pass.event?.mapUrl || '',
        tier: pass.tier,
        qty: pass.qty,
        image: pass.event?.image || '',
        source: 'order',
        ...extra,
    };
    if (!pass.externalTicket) {
        const code = codeOf(pass);
        return notify('pass-confirmed', pass.holderUid || null, { ...common, ref: code, mode: 'qr', passUrl: passUrl(code) }, {
            to, ref: { collection: 'passes', id: ref }, idempotencyKey: `orderpass_${ref}_v${version}`,
        });
    }
    const ext = pass.externalTicket;
    const ticketToken = makeSignedToken({ r: ref }, TICKET_LINK_TTL);
    const data = { ...common, ref, provider: ext.provider || '', ticketToken, ticketUrl: ticketToken ? ticketLinkUrl(ticketToken) : passUrl(ref), hasPdf: false, pdfFilename: ext.filename || 'tickets.pdf' };
    const attachments = [];
    if (ext.kind === 'pdf' && ext.storagePath) {
        try {
            const [buf] = await bucket().file(ext.storagePath).download();
            if (buf.length <= 8 * 1024 * 1024) {
                attachments.push({ filename: ext.filename || 'tickets.pdf', content: buf.toString('base64'), encoding: 'base64', contentType: 'application/pdf' });
                data.hasPdf = true;
            }
            data.whatsappDocumentUrl = await signedFileUrl(ext.storagePath, META_FETCH_TTL_MS, ext.filename);
        } catch (err) {
            console.warn('[PASSES] order ticket PDF not readable:', err.message);
        }
    }
    return notify('order-ticket', pass.holderUid || null, data, {
        to, ref: { collection: 'passes', id: ref }, attachments: attachments.length ? attachments : undefined, idempotencyKey: `orderticket_${ref}_v${version}`,
    });
};

const orderPassesStateAction = async (db, body, caller) => {
    requireStaff(caller);
    const eventId = str(body.eventId, 128);
    if (!idOk(eventId)) throw new PassError('VALIDATION', 'Missing event.');
    const snap = await db.collection('passes').where('eventId', '==', eventId).get();
    const passes = snap.docs.map(d => ({ ...d.data(), ref: d.id })).filter(p => p.source === 'order');
    const usedPages = [...new Set(passes.flatMap(p => (Array.isArray(p.externalTicket?.pageKeys) ? p.externalTicket.pageKeys : [])))];
    return {
        success: true,
        usedPages,
        passes: passes.map(p => compact({
            ref: p.ref, orderId: p.sourceId, status: p.status, mode: p.mode || 'qr', qr: p.qr !== false, segment: p.segment ? true : undefined,
            partner: p.externalTicket ? compact({ provider: p.externalTicket.provider, filename: p.externalTicket.filename }) : undefined,
            email: p.delivery?.email?.status, whatsapp: p.delivery?.whatsapp?.status, sentAt: p.lastDeliveryAt,
        })),
    };
};

const segmentsFor = (segments, refs) => {
    const want = new Set((Array.isArray(refs) ? refs : []).map(r => refFromCode(r)).filter(isPassRef));
    return segments.filter(s => want.has(s.ref)).slice(0, MAX_BATCH);
};

const orderPassesQrAction = async (db, body, caller) => {
    requireStaff(caller);
    const { event, tiers, segments } = await loadSale(db, str(body.eventId, 128));
    const picked = segmentsFor(segments, body.refs);
    if (!picked.length) throw new PassError('VALIDATION', 'Choose who gets passes.');
    const results = await runLimited(picked, 3, async (seg) => {
        try {
            const { ref, outcome, error } = await upsertSegmentPass(db, { event, tiers, seg, mode: 'qr', staffEmail: caller.email });
            if (['exists', 'skipped'].includes(outcome)) return { ref, outcome: 'skipped', error: error || 'Already has a QR pass' };
            const delivery = await deliverSegmentPass(db, ref);
            return { ref, outcome, channels: channelSummary(delivery || {}) };
        } catch (err) {
            console.warn('[PASSES] order-passes-qr:', seg.ref, err.message);
            return { ref: seg.ref, outcome: 'failed', error: err instanceof PassError ? err.message : 'Could not issue' };
        }
    });
    return { success: true, results };
};

const orderPassesSheetAction = async (db, body, caller) => {
    requireStaff(caller);
    const { event, tiers, segments } = await loadSale(db, str(body.eventId, 128));
    const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, MAX_BATCH);
    if (!rows.length) throw new PassError('VALIDATION', 'No tickets to send.');
    const bySegment = new Map(segments.map(s => [s.ref, s]));
    const results = await runLimited(rows, 3, async (row) => {
        const ref = refFromCode(row?.ref);
        const seg = bySegment.get(ref);
        try {
            if (!seg) return { ref, outcome: 'failed', error: 'Not a paid order of this event' };
            const path = str(row.storagePath, 500);
            if (!path.startsWith(`tickets/events/${event.id}/`) || path.includes('..')) return { ref, outcome: 'failed', error: 'The PDF wasn’t uploaded for this event.' };
            const [exists] = await bucket().file(path).exists();
            if (!exists) return { ref, outcome: 'failed', error: 'The PDF is missing. Upload it again.' };
            const ticket = compact({
                kind: 'pdf', storagePath: path, filename: safeFileName(row.filename || path.split('/').pop()),
                size: Number(row.size) > 0 ? Math.floor(Number(row.size)) : undefined,
                provider: str(row.provider, 80), qty: seg.count, tier: seg.tierName,
                pageKeys: (Array.isArray(row.pageKeys) ? row.pageKeys : []).map(k => str(k, 40)).filter(Boolean).slice(0, 50),
                uploadId: idOk(body.uploadId) ? body.uploadId : undefined,
            });
            const { outcome, error } = await upsertSegmentPass(db, { event, tiers, seg, mode: 'external', ticket, staffEmail: caller.email });
            if (outcome === 'unchanged' || outcome === 'skipped') return { ref, outcome: 'skipped', error: error || 'Already sent' };
            const delivery = await deliverSegmentPass(db, ref);
            return { ref, outcome, channels: channelSummary(delivery || {}) };
        } catch (err) {
            console.warn('[PASSES] order-passes-sheet:', ref, err.message);
            return { ref, outcome: 'failed', error: err instanceof PassError ? err.message : 'Could not send' };
        }
    });
    return { success: true, results };
};

/* Sends buyers their pass again, as it is (the QR pass, or the partner's ticket with its PDF). Only passes already sent. */
const orderPassesResendAction = async (db, body, caller) => {
    requireStaff(caller);
    const eventId = str(body.eventId, 128);
    if (!idOk(eventId)) throw new PassError('VALIDATION', 'Missing event.');
    const refs = [...new Set((Array.isArray(body.refs) ? body.refs : []).map(r => refFromCode(r)).filter(isPassRef))].slice(0, MAX_BATCH);
    if (!refs.length) throw new PassError('VALIDATION', 'Choose who gets their tickets again.');
    const results = await runLimited(refs, 3, async (ref) => {
        try {
            const pass = await loadPass(db, ref);
            if (!pass || pass.source !== 'order' || pass.eventId !== eventId) return { ref, outcome: 'failed', error: 'Not a pass for this event' };
            if (pass.status === 'revoked') return { ref, outcome: 'skipped', error: 'This pass was cancelled.' };
            if (!pass.segment && !pass.externalTicket && pass.qr === false) return { ref, outcome: 'skipped', error: 'Only a confirmation so far' };
            const delivery = await deliverSegmentPass(db, ref);
            return { ref, outcome: 'resent', channels: channelSummary(delivery || {}) };
        } catch (err) {
            console.warn('[PASSES] order-passes-resend:', ref, err.message);
            return { ref, outcome: 'failed', error: err instanceof PassError ? err.message : 'Could not send' };
        }
    });
    return { success: true, results };
};

const orderUploadPdfAction = async (db, body, caller) => {
    requireStaff(caller);
    const eventId = str(body.eventId, 128);
    const ref = refFromCode(body.ref);
    if (!idOk(eventId) || !isPassRef(ref)) throw new PassError('VALIDATION', 'Missing event or pass.');
    const b64 = String(body.data || '').replace(/^data:application\/pdf;base64,/, '');
    const buf = Buffer.from(b64, 'base64');
    if (!buf.length) throw new PassError('VALIDATION', 'The PDF is empty.');
    if (buf.length > MAX_PDF_BYTES) throw new PassError('TOO_LARGE', 'One buyer’s tickets must be under 3 MB.', 413);
    if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PassError('VALIDATION', 'That file isn’t a PDF.');
    const filename = safeFileName(body.filename);
    const storagePath = `tickets/events/${eventId}/${ref}/${Date.now().toString(36)}-${filename}`;
    await bucket().file(storagePath).save(buf, {
        resumable: false,
        contentType: 'application/pdf',
        metadata: { cacheControl: 'private, max-age=0', metadata: { eventId, ref, uploadedBy: caller.email || caller.uid } },
    });
    return { success: true, storagePath, filename, size: buf.length };
};

/* ---------- passes for another day of the show ----------
 *
 * A show over two days where everyone collects a new band on day 2: the passes already sent for its
 * ticket sales (orders, ticket sheets) and creator campaigns let them in once, on day 1. From Ticketing →
 * an event → Another day (or a campaign's tickets), the team either
 *   restarts them   the same QR gets in again (day 1's check-in is kept in entryHistory), or
 *   sends new QRs   each pass gets a new code (pass.qrCode, pass_codes/{code}); the old QR is refused
 *                   at the gate, and its old link no longer shows the pass to anyone but its holder.
 * and (by default) sends each holder their pass again, by email, WhatsApp and in the app, with the day's
 * label ("Day 2"). A ticket sheet's passes have no one to send to: download the sheet again.
 *
 *   POST reentry-state  { eventId } | { campaignId }                         → { passes }
 *   POST reentry        { eventId } | { campaignId }, refs, fresh?, send?, label? → { results }
 */

const REENTRY_SOURCES = ['order', 'sheet', 'campaign'];

const reentryScope = (body) => {
    const campaignId = idOk(body.campaignId) ? body.campaignId : null;
    const eventId = !campaignId && idOk(body.eventId) ? body.eventId : null;
    if (!campaignId && !eventId) throw new PassError('VALIDATION', 'Missing event or campaign.');
    return { campaignId, eventId };
};

const inReentryScope = (pass, { campaignId, eventId }) => (campaignId
    ? pass.sourceId === campaignId && ['campaign', 'sheet'].includes(pass.source)
    : pass.eventId === eventId && REENTRY_SOURCES.includes(pass.source));

/* Why a pass can't be let in again by us, or null. */
const reentryBlocked = (pass) => {
    if (pass.status === 'revoked') return 'Cancelled';
    if (pass.event?.trip) return 'A trip booking';
    if (pass.externalTicket) return 'Partner ticket: its QR code is the partner’s';
    if (pass.qr === false) return pass.mode === IN_PERSON ? 'Collected in person, no QR code' : 'No QR code (a confirmation or the guestlist)';
    return null;
};

const orderCheckedIn = (o) => Boolean(o && (o.attended || o.isScanned || o.status === 'attended'));

/* Checked in on the current round: today for a pass good every day, else at all. */
const passCheckedIn = (pass, order) => (pass.multiDay
    ? Boolean(pass.checkIns?.[istDate()])
    : pass.status === 'checked_in' || (pass.source === 'order' && !pass.segment && orderCheckedIn(order)));

const reentryRow = (pass, order = null) => compact({
    ref: pass.ref,
    code: codeOf(pass),
    source: pass.source,
    sourceId: pass.sourceId,
    name: pass.holderName || pass.sheetTitle || '',
    phone: pass.holderPhone || undefined,
    email: pass.holderEmail || undefined,
    reachable: Boolean(pass.holderPhone || pass.holderEmail || pass.holderUid) || undefined,
    tier: pass.tier || undefined,
    day: pass.segment?.day || undefined,
    qty: Math.max(1, Number(pass.qty) || 1),
    campaignTitle: pass.campaignTitle || undefined,
    status: pass.status,
    checkedIn: passCheckedIn(pass, order) || undefined,
    checkedInAt: pass.checkedInAt || order?.scannedAt || order?.attendedAt || undefined,
    multiDay: pass.multiDay || undefined,
    round: Math.max(1, Number(pass.entryRound) || 1),
    label: pass.reentry?.label || undefined,
    renewedAt: pass.reentry?.at || undefined,
    // Its pass for another day was cancelled (sent by mistake): reentry-void.
    voided: pass.reentryVoid?.label || (pass.reentryVoid ? 'Cancelled' : undefined),
    voidSentAt: pass.reentryVoid?.sentAt || undefined,
    sentAt: pass.lastDeliveryAt || undefined,
    blocked: reentryBlocked(pass) || undefined,
});

const soldOrdersOf = async (db, eventId) => (await db.collection('ticket_orders').where('eventId', '==', eventId).get()).docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(o => SOLD_STATUSES.includes(String(o.status)));

const reentryStateAction = async (db, body, caller) => {
    requireStaff(caller);
    const scope = reentryScope(body);
    const snap = await db.collection('passes').where(scope.campaignId ? 'sourceId' : 'eventId', '==', scope.campaignId || scope.eventId).get();
    const passes = snap.docs.map(d => ({ ...d.data(), ref: d.id })).filter(p => inReentryScope(p, scope));
    let orders = new Map();
    const rows = [];
    if (scope.eventId) {
        const sold = await soldOrdersOf(db, scope.eventId);
        orders = new Map(sold.map(o => [o.id, o]));
        // Paid orders from before passes were kept for every order: listed by their booking reference,
        // and given their pass when they're let in again.
        const covered = new Set([...passes.map(p => p.ref), ...passes.filter(p => p.source === 'order').map(p => p.sourceId)]);
        sold.forEach((o) => {
            const ref = str(o.bookingRef, 16).toUpperCase();
            if (!isPassRef(ref) || covered.has(ref) || covered.has(o.id)) return;
            rows.push(compact({
                ref, code: ref, source: 'order', sourceId: o.id, legacy: true,
                name: o.customerName || o.customerEmail || '', phone: o.customerPhone || undefined, email: o.customerEmail || undefined,
                reachable: Boolean(o.customerPhone || o.customerEmail || o.userId) || undefined,
                tier: (o.items || []).map(i => i.name).filter(Boolean).join(', ') || undefined,
                qty: (o.items || []).reduce((n, i) => n + (Number(i.count) || 0) * Math.max(1, Number(i.admits) || 1), 0) || Number(o.quantity) || 1,
                status: 'issued', checkedIn: orderCheckedIn(o) || undefined, checkedInAt: o.scannedAt || o.attendedAt || undefined, round: 1,
            }));
        });
    }
    passes.forEach(p => rows.push(reentryRow(p, p.source === 'order' ? orders.get(p.sourceId) : null)));
    rows.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    return { success: true, passes: rows };
};

/* Lets one pass in again: the same code (restart) or a new one (fresh). One transaction. */
const restartPass = (db, ref, { scope, fresh, label, staffEmail }) => db.runTransaction(async (tx) => {
    const passRef = db.collection('passes').doc(ref);
    const snap = await tx.get(passRef);
    if (!snap.exists) return { ref, outcome: 'failed', error: 'Pass not found' };
    const pass = { ...snap.data(), ref };
    if (!inReentryScope(pass, scope)) return { ref, outcome: 'failed', error: scope.campaignId ? 'Not a pass of this campaign' : 'Not a pass for this event' };
    const why = reentryBlocked(pass);
    if (why) return { ref, outcome: 'skipped', error: why };
    const orderRef = pass.source === 'order' && idOk(pass.sourceId) ? db.collection('ticket_orders').doc(pass.sourceId) : null;
    const orderSnap = orderRef ? await tx.get(orderRef) : null;
    const order = orderSnap?.exists ? orderSnap.data() : null;
    // Transactions read everything before the first write: the new code is checked free here.
    let code = null;
    if (fresh) {
        for (let i = 0; i < 5 && !code; i += 1) {
            const c = makePassRef();
            const [asPass, asCode] = await Promise.all([tx.get(db.collection('passes').doc(c)), tx.get(db.collection('pass_codes').doc(c))]);
            if (!asPass.exists && !asCode.exists) code = c;
        }
        if (!code) return { ref, outcome: 'failed', error: 'Couldn’t make a new code. Try again.' };
    }
    const now = nowIso();
    const today = istDate();
    const round = Math.max(1, Number(pass.entryRound) || 1);
    const wasIn = passCheckedIn(pass, order);
    const patch = {
        status: 'issued',
        checkedInAt: null,
        checkedInBy: null,
        entryRound: round + 1,
        reentry: compact({ label, at: now, by: staffEmail || 'staff', fresh: fresh || undefined }),
        reentryVoid: null,
        updatedAt: now,
    };
    if (wasIn || pass.checkedInAt) {
        patch.entryHistory = FieldValue.arrayUnion(compact({
            round, label: pass.reentry?.label, code: codeOf(pass),
            checkedInAt: pass.checkedInAt || order?.scannedAt || order?.attendedAt, checkedInBy: pass.checkedInBy,
        }));
    }
    if (pass.multiDay && pass.checkIns?.[today]) patch[`checkIns.${today}`] = FieldValue.delete();
    if (code) {
        patch.qrCode = code;
        patch.previousCodes = FieldValue.arrayUnion(codeOf(pass));
        tx.set(db.collection('pass_codes').doc(code), { ref, createdAt: now, createdBy: staffEmail || 'staff' });
    }
    tx.update(passRef, patch);
    // The order behind it counts as checked in for the desk and the scanner's counts: not any more.
    if (orderRef && orderCheckedIn(order)) {
        tx.update(orderRef, {
            isScanned: false, scannedAt: null, attended: false, attendedAt: null,
            ...(order.status === 'attended' ? { status: 'confirmed' } : {}),
            entryHistory: FieldValue.arrayUnion(compact({ round, label: pass.reentry?.label, checkedInAt: order.scannedAt || order.attendedAt })),
            updatedAt: now,
        });
    }
    return { ref, outcome: fresh ? 'renewed' : 'restarted', code: code || codeOf(pass), wasIn, source: pass.source, reachable: Boolean(pass.holderPhone || pass.holderEmail || pass.holderUid) };
});

const reentryAction = async (db, body, caller) => {
    requireStaff(caller);
    const scope = reentryScope(body);
    const fresh = body.fresh === true;
    const send = body.send !== false;
    const label = str(body.label, 40);
    const refs = [...new Set((Array.isArray(body.refs) ? body.refs : []).map(r => refFromCode(r)).filter(isPassRef))].slice(0, MAX_BATCH);
    if (!refs.length) throw new PassError('VALIDATION', 'Choose whose passes to send.');
    // Orders from before every order had a pass: their pass is made first (as the order is now).
    let sale = null;
    const legacyOrder = async (ref) => {
        if (!scope.eventId) return null;
        if (!sale) {
            const ev = await db.collection('upcoming_events').doc(scope.eventId).get();
            sale = { event: ev.exists ? ev.data() : {}, orders: await soldOrdersOf(db, scope.eventId) };
        }
        return sale.orders.find(o => str(o.bookingRef, 16).toUpperCase() === ref) || null;
    };
    const results = await runLimited(refs, 3, async (asked) => {
        let ref = asked;
        try {
            // A pass's ref, or a code it was given since.
            const found = await findPass(db, asked);
            if (found.pass) ref = found.pass.ref;
            else {
                const order = await legacyOrder(asked);
                if (!order) return { ref, outcome: 'failed', error: 'Pass not found' };
                await ensureOrderPass(db, order.id, order, sale.event);
            }
            const r = await restartPass(db, ref, { scope, fresh, label, staffEmail: caller.email });
            if (!['restarted', 'renewed'].includes(r.outcome)) return r;
            const { reachable, source, ...out } = r;
            if (!send || source === 'sheet' || !reachable) return { ...out, channels: null };
            const extra = { reentryLabel: label || undefined, newCode: fresh || undefined };
            const delivery = source === 'order'
                ? await deliverSegmentPass(db, ref, { extra })
                : await deliverCampaignPass(db, ref, { extra });
            return { ...out, channels: channelSummary(delivery || {}) };
        } catch (err) {
            console.warn('[PASSES] reentry:', ref, err.message);
            return { ref, outcome: 'failed', error: err instanceof PassError ? err.message : 'Could not update this pass' };
        }
    });
    return { success: true, results };
};

/*
 * Cancelling passes for another day that were sent by mistake (e.g. only Season Pass holders get in on
 * Day 2, but everyone was sent a Day 2 pass). Each pass is marked reentryVoid: the gate refuses it with
 * a clear message, whatever code it shows; its earlier day's check-in comes back; and its holder is told
 * (email, push, in-app, and WhatsApp through the event_changed template when it's live).
 *
 *   POST reentry-void  { eventId } | { campaignId }, refs, label?, message?, send?, undo? → { results }
 *     undo: the pass is valid for that day again (nothing is sent).
 */
const voidPass = (db, ref, { scope, label, staffEmail, undo }) => db.runTransaction(async (tx) => {
    const passRef = db.collection('passes').doc(ref);
    const snap = await tx.get(passRef);
    if (!snap.exists) return { ref, outcome: 'failed', error: 'Pass not found' };
    const pass = { ...snap.data(), ref };
    if (!inReentryScope(pass, scope)) return { ref, outcome: 'failed', error: scope.campaignId ? 'Not a pass of this campaign' : 'Not a pass for this event' };
    const now = nowIso();
    if (undo) {
        if (!pass.reentryVoid) return { ref, outcome: 'skipped', error: 'Not cancelled' };
        tx.update(passRef, { reentryVoid: null, status: pass.status === 'revoked' ? 'revoked' : 'issued', checkedInAt: null, checkedInBy: null, updatedAt: now });
        return { ref, outcome: 'restored', pass };
    }
    if (pass.reentryVoid) return { ref, outcome: 'skipped', error: 'Already cancelled' };
    if (!pass.reentry) return { ref, outcome: 'skipped', error: 'Wasn’t sent for another day' };
    if (pass.status === 'revoked') return { ref, outcome: 'skipped', error: 'Cancelled' };
    const orderRef = pass.source === 'order' && idOk(pass.sourceId) ? db.collection('ticket_orders').doc(pass.sourceId) : null;
    const orderSnap = orderRef ? await tx.get(orderRef) : null;
    const order = orderSnap?.exists ? orderSnap.data() : null;
    // Their earlier day's check-in, kept when the pass was let in again.
    const history = Array.isArray(pass.entryHistory) ? pass.entryHistory : [];
    const last = history[history.length - 1] || null;
    const scannedToday = pass.status === 'checked_in';
    const day = label || pass.reentry.label || '';
    const patch = { reentryVoid: compact({ label: day, at: now, by: staffEmail || 'staff' }), updatedAt: now };
    if (!scannedToday && last?.checkedInAt) Object.assign(patch, { status: 'checked_in', checkedInAt: last.checkedInAt, checkedInBy: last.checkedInBy || null });
    tx.update(passRef, patch);
    if (orderRef && order && !orderCheckedIn(order) && last?.checkedInAt) {
        tx.update(orderRef, { isScanned: true, scannedAt: last.checkedInAt, attended: true, attendedAt: last.checkedInAt, updatedAt: now });
    }
    return { ref, outcome: 'cancelled', day, scannedToday, pass };
});

const voidMessage = (day, eventName) => `The ${day || 'extra-day'} pass we sent you for ${eventName || 'the event'} was sent by mistake and is not valid. Your ticket was for an earlier day only, so it won't work at the gate${day ? ` on ${day}` : ''}. Sorry for the confusion.`;

const reentryVoidAction = async (db, body, caller) => {
    requireStaff(caller);
    const scope = reentryScope(body);
    const undo = body.undo === true;
    const send = body.send !== false && !undo;
    const label = str(body.label, 40);
    const custom = str(body.message, 300);
    const refs = [...new Set((Array.isArray(body.refs) ? body.refs : []).map(r => refFromCode(r)).filter(isPassRef))].slice(0, MAX_BATCH);
    if (!refs.length) throw new PassError('VALIDATION', 'Choose whose passes to cancel.');
    const results = await runLimited(refs, 3, async (asked) => {
        let ref = asked;
        try {
            const found = await findPass(db, asked);
            if (!found.pass) return { ref, outcome: 'failed', error: 'Pass not found' };
            ref = found.pass.ref;
            const r = await voidPass(db, ref, { scope, label, staffEmail: caller.email, undo });
            const { pass, ...out } = r;
            if (r.outcome !== 'cancelled' || !send) return out;
            if (!(pass.holderPhone || pass.holderEmail || pass.holderUid)) return { ...out, channels: null };
            const eventName = pass.event?.title || pass.campaignTitle || '';
            const code = codeOf(pass);
            const delivery = await notify('pass-day-void', pass.holderUid || null, {
                name: pass.holderName, eventName, day: r.day, ref: code, passUrl: passUrl(code), image: pass.event?.image || '',
                change: custom || voidMessage(r.day, eventName),
            }, {
                to: { email: pass.holderEmail, phone: pass.holderPhone, name: pass.holderName },
                ref: { collection: 'passes', id: ref }, idempotencyKey: `reentryvoid_${ref}_${r.day || 'day'}`,
            });
            const channels = channelSummary(delivery || {});
            await db.collection('passes').doc(ref).set({ reentryVoid: { sentAt: nowIso(), channels } }, { merge: true });
            return { ...out, channels };
        } catch (err) {
            console.warn('[PASSES] reentry-void:', ref, err.message);
            return { ref, outcome: 'failed', error: err instanceof PassError ? err.message : 'Could not update this pass' };
        }
    });
    return { success: true, results };
};

/** Tickets without an order (campaigns, ticket sheets) for several events at once, for the Ticket sales list. */
const eventIssuedAction = async (db, body, caller) => {
    requireStaff(caller);
    const ids = [...new Set((Array.isArray(body.eventIds) ? body.eventIds : []).map(v => str(v, 128)).filter(idOk))].slice(0, 60);
    const found = await runLimited(ids, 6, async id => [id, await issuedLines(db, id)]);
    return { success: true, events: Object.fromEntries(found) };
};

const ACTIONS = {
    'event-issued': eventIssuedAction,
    guestlist: guestlistAction,
    'register-guestlist': registerGuestlist,
    'register-guestlist-guest': registerGuestlistGuest,
    get: getAction,
    file: fileAction,
    'open-token': openTokenAction,
    'issue-campaign': issueCampaignAction,
    'issue-campaign-external': issueExternalAction,
    retier: retierAction,
    mine: mineAction,
    'staff-list': staffListAction,
    'upload-start': uploadStartAction,
    'upload-finish': uploadFinishAction,
    'upload-pdf': uploadPdfAction,
    resend: resendAction,
    revoke: revokeAction,
    checkin: checkinAction,
    'confirm-waitlist': confirmWaitlistAction,
    'order-passes-state': orderPassesStateAction,
    'order-passes-qr': orderPassesQrAction,
    'order-passes-sheet': orderPassesSheetAction,
    'order-passes-resend': orderPassesResendAction,
    'order-upload-pdf': orderUploadPdfAction,
    'reentry-state': reentryStateAction,
    reentry: reentryAction,
    'reentry-void': reentryVoidAction,
};
// Ticket sheets (api/_lib/ticketSheets.js): tickets made up front for POCs to hand out.
// Loaded when used, since that module builds on this one.
['sheet-list', 'sheet-create', 'sheet-cancel'].forEach((name) => {
    ACTIONS[name] = async (...args) => (await import('./ticketSheets.js')).SHEET_ACTIONS[name](...args);
});
const POST_ONLY = new Set(['register-guestlist', 'register-guestlist-guest', 'confirm-waitlist', 'file', 'issue-campaign', 'issue-campaign-external', 'upload-start', 'upload-finish', 'upload-pdf', 'resend', 'retier', 'revoke', 'checkin', 'staff-list', 'order-passes-state', 'order-passes-qr', 'order-passes-sheet', 'order-passes-resend', 'order-upload-pdf', 'reentry-state', 'reentry', 'reentry-void', 'event-issued', 'sheet-list', 'sheet-create', 'sheet-cancel']);

export const handlePasses = async (req, res) => {
    const action = str(req.query?.action, 40);
    const fn = ACTIONS[action];
    if (!fn) return res.status(400).json({ success: false, code: 'UNKNOWN', error: 'Unknown action.' });
    if (POST_ONLY.has(action) && req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });
    const body = { ...(req.query || {}), ...(req.body && typeof req.body === 'object' ? req.body : {}) };
    try {
        const db = getDb();
        const caller = { ...(await callerFrom(req)), ip: String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || '' };
        const result = await fn(db, body, caller);
        res.setHeader('Cache-Control', 'private, no-store');
        return res.status(200).json(result);
    } catch (err) {
        if (err instanceof PassError) {
            return res.status(err.status).json({ success: false, code: err.code, error: err.message, ...err.extra });
        }
        console.error(`[API/PASSES] ${action} failed:`, err);
        return res.status(500).json({ success: false, code: 'SERVER', error: 'Something went wrong. Please try again.' });
    }
};

// For tests and the migration script.
/* ---------- Outreach (open-form applicants) ---------- */

/*
 * Campaign outreach applicants mostly have no creator profile, so their pass
 * holder comes from the application: the phone and email they applied with
 * (they agreed to WhatsApp updates on the form). When the application is
 * linked to a registered creator, the pass is keyed to their login as usual,
 * so they never get two, and it shows in their app.
 */
export const releaseApplicationPass = async (db, { campaignId, appId, staffEmail, qty, tier, note }) => {
    const { campaign, event } = await loadCampaignContext(db, campaignId);
    const appSnap = await db.collection('campaigns').doc(campaignId).collection('applications').doc(String(appId)).get();
    if (!appSnap.exists) throw new PassError('NOT_FOUND', 'Application not found.', 404);
    const app = appSnap.data();
    const creator = app.creatorId ? await loadCreator(db, app.creatorId) : null;
    const holder = {
        holderUid: creator?.uid || null,
        creatorId: creator?.id || null,
        holderName: str(app.fullName, 120),
        holderEmail: normalizeEmail(app.email) || '',
        holderPhone: toE164(app.phone) || '',
        applicationId: appSnap.id,
    };
    const { ref, outcome } = await upsertCampaignPass(db, {
        campaign, event, holder, keyId: holder.holderUid || `app_${appSnap.id}`, mode: passModeFor(campaign),
        qty: qty || campaign.ticketsPerCreator, due: qty ? campaign.ticketsPerCreator : null, tier, note, staffEmail,
    });
    const delivery = outcome === 'exists' ? null : await deliverCampaignPass(db, ref);
    return { ref, outcome, channels: delivery ? channelSummary(delivery) : null };
};

export const revokePassForOutreach = (db, ref, { reason, staffEmail }) => revokeAction(db, { ref, reason }, { staff: true, email: staffEmail });

/** The signed /t/<token> link to a pass, for the creator's deliverables page. */
export const ticketLinkFor = (ref) => {
    const token = makeSignedToken({ r: ref }, TICKET_LINK_TTL);
    return token ? ticketLinkUrl(token) : passUrl(ref);
};

/* What ticketSheets.js needs from here: a campaign's event and categories, and a campaign pass's days. */
export const _sheetHelpers = { loadCampaignContext, campaignPassWhen };

export const _internal = { actions: ACTIONS, upsertCampaignPass, deliverCampaignPass, publicPass, cleanExternalRow, passFromGuestlistEntry };
