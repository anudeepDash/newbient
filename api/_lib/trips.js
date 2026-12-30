/**
 * Ghumi Ghumi India trips, on top of ticket sales (api/_lib/tickets.js): paying the
 * balance of a part-paid booking, the traveller details every booking needs (ID,
 * emergency contact), and the Ghumi Ghumi admin section. Served through
 * /api/creator-join?action=… like every ticket action. Rules are in src/lib/trips.js.
 *
 * The traveller's own booking (signed in as the person who booked):
 *   trip-booking           {ref}                      where it stands, and the details saved so far
 *   trip-id-upload         {ref, index, photo}        one traveller's ID photo (a JPEG/PNG data URL)
 *   trip-details-save      {ref, details, consent}    every traveller's ID and the emergency contact
 *   trip-balance-start     {ref}                      opens a Razorpay order for the balance (details first)
 *   trip-balance-confirm   {ref, razorpay_* | sync}   confirms the balance payment
 *
 * The Ghumi Ghumi admin (role in GHUMI_ROLES; 'ghumi_admin' has no other access, and none to the
 * database itself, so everything it sees and saves goes through here):
 *   ghumi-trips            every trip with its numbers
 *   ghumi-trip             {eventId, manifest?}       one trip's bookings (manifest: with traveller details)
 *   ghumi-booking          {orderId}                  one booking's travellers, with short-lived links to the ID photos
 *   ghumi-trip-save        {eventId?, data, departures?}  create or edit a trip (always saved as saleKind 'trip').
 *                          departures: [{ id?, date }]: the trip's other dates. Each is its own document (own spots,
 *                          bookings and due date), tied to the first by tripGroup, with the same content shifted to its date.
 *                          draft: true saves a trip that isn't finished: hidden everywhere and not bookable.
 *   ghumi-trip-do          {eventId, do}              pin | unpin | hide | show | pause | resume | list | unlist | duplicate | delete,
 *                          for the whole trip (every date). A trip with bookings can't be deleted until they're cancelled.
 *   ghumi-booking-action   {orderId, do, …}           remind | extend {dueDate} | mark-paid {note} | cancel {reason}
 *
 * Private data: ticket_orders/{id}/private/travellers and storage trip-ids/{orderId}/… are
 * server only. runTripSweeps (the daily mail cron) reminds before the due date and deletes
 * both 30 days after the trip ends.
 */
import crypto from 'node:crypto';
import { getStorage } from 'firebase-admin/storage';
import { FieldValue } from 'firebase-admin/firestore';
import { notify } from './notify.js';
import { passUrl } from './passes.js';
import { razorpay, razorpayConfigured, razorpayKeyId, gatewaySignatureOk, paidPaymentFor } from './razorpay.js';
import { formatDate } from './mail/layout.js';
import { isTrip, TRIP_BRAND, SOLD_STATUSES } from '../../src/lib/ticketing.js';
import {
    bookingState, canRunGhumi, cleanTripDetails, tripDetailsProblems, istDay, ID_RETENTION_DAYS,
} from '../../src/lib/trips.js';
import { toPayload, EMPTY_SALE } from '../../src/components/admin/ticketing/saleModel.js';

export class TripError extends Error {
    constructor(code, message, status = 400) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

const REF_RE = /^NB-[A-HJ-NP-Z2-9]{6}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const money = (v) => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);
const nowIso = () => new Date().toISOString();
const str = (v, n) => String(v ?? '').trim().slice(0, n);

let storageOverride = null;
export const setTripStorageForTests = (s) => { storageOverride = s; };
const bucket = () => {
    if (storageOverride) return storageOverride;
    const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'newbi-ent-v2').trim();
    const name = (process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`).trim();
    return getStorage().bucket(name);
};

const privateRef = (orderRef) => orderRef.collection('private').doc('travellers');

const loadEvent = async (db, eventId) => {
    if (!eventId || typeof eventId !== 'string' || eventId.length > 128 || eventId.includes('/')) return null;
    const snap = await db.collection('upcoming_events').doc(eventId).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
};

/* What the traveller and the admin see of a booking. Nothing private. */
export const bookingSummary = (order, id) => {
    const st = bookingState(order);
    return {
        orderId: id,
        ref: order.bookingRef || '',
        eventId: order.eventId || '',
        title: order.eventTitle || '',
        name: order.customerName || '',
        people: Number(order.people) || Number(order.quantity) || 1,
        // Who's travelling, as named at checkout (older bookings: none).
        names: (Array.isArray(order.travellerNames) ? order.travellerNames : []).map(n => String(n || '')),
        // Their genders, in the same order ('' where none was chosen: older bookings).
        genders: (Array.isArray(order.travellerGenders) ? order.travellerGenders : []).map(g => String(g || '')),
        // Booked on a trip for one gender only ('female' | 'male'), or ''.
        onlyGender: order.onlyGender === 'female' || order.onlyGender === 'male' ? order.onlyGender : '',
        items: (order.items || []).map(i => ({ name: i.name, count: Number(i.count) || 1, price: Number(i.price) || 0 })),
        // Newbi's platform fee, already inside total (0 on bookings from before there was one).
        platformFee: money(order.platformFee),
        platformFeeWith: order.platformFeeWith === 'balance' ? 'balance' : 'booking',
        total: money(order.totalAmount),
        paid: money(order.amountPaid ?? (SOLD_STATUSES.includes(order.status) ? order.totalAmount : 0)),
        balance: st.balance,
        dueDate: st.dueDate,
        daysLeft: st.daysLeft,
        state: st.state,
        needsPay: st.needsPay,
        needsDetails: st.needsDetails,
        plan: order.paymentPlan === 'part' ? 'part' : 'full',
        detailsSubmittedAt: order.detailsSubmittedAt || null,
        cancelledAt: order.cancelledAt || null,
        cancelReason: order.cancelReason || '',
        createdAt: order.createdAt || null,
    };
};

/* ── the traveller's own booking ─────────────────────────────────────────── */

const ownBooking = async (db, body, token) => {
    if (!token?.uid) throw new TripError('AUTH', 'Please sign in to see your booking.', 401);
    const ref = str(body.ref, 16).toUpperCase();
    if (!REF_RE.test(ref)) throw new TripError('NOT_FOUND', "We couldn't find this booking.", 404);
    const snap = await db.collection('ticket_orders').where('bookingRef', '==', ref).limit(1).get();
    if (snap.empty) throw new TripError('NOT_FOUND', "We couldn't find this booking.", 404);
    const doc = snap.docs[0];
    const order = doc.data();
    const mine = (order.userId && order.userId === token.uid)
        || (!order.userId && token.email && token.email_verified !== false && String(order.customerEmail || '').toLowerCase() === String(token.email).toLowerCase());
    if (!mine) throw new TripError('FORBIDDEN', 'This booking was made from another account. Sign in with that one.', 403);
    if (order.saleKind !== 'trip') throw new TripError('VALIDATION', 'This booking isn’t for a trip.');
    return { orderRef: doc.ref, order, id: doc.id };
};

const readPrivate = async (orderRef) => {
    const snap = await privateRef(orderRef).get();
    return snap.exists ? snap.data() : {};
};
const photoFlags = (priv, people) => Array.from({ length: people }, (_, i) => Boolean(priv.idPaths?.[i]));

const bookingAction = async (db, body, token) => {
    const { orderRef, order, id } = await ownBooking(db, body, token);
    const summary = bookingSummary(order, id);
    const priv = await readPrivate(orderRef);
    return {
        success: true,
        booking: summary,
        // Their own details back, to finish or correct. ID photos never leave the server: only whether each is there.
        details: priv.travellers ? { travellers: priv.travellers, emergency: priv.emergency || {}, notes: priv.notes || '' } : null,
        hasPhoto: photoFlags(priv, summary.people),
        customer: { name: order.customerName || '', phone: order.customerPhone || '' },
    };
};

const mustBeOpen = (order) => {
    const st = bookingState(order);
    if (st.state === 'cancelled') throw new TripError('CANCELLED', 'This booking was cancelled.', 409);
    if (st.state === 'pending') throw new TripError('VALIDATION', 'This booking isn’t confirmed yet.', 409);
    return st;
};

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const readPhoto = (dataUrl) => {
    const m = String(dataUrl || '').match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) throw new TripError('VALIDATION', 'Add the ID as a photo (JPG or PNG).');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length < 2000) throw new TripError('VALIDATION', 'That photo is too small to read. Take it again.');
    if (buf.length > MAX_PHOTO_BYTES) throw new TripError('VALIDATION', 'That photo is too large. Take it again or pick a smaller one.');
    // The file must be what it says it is.
    const jpeg = buf[0] === 0xff && buf[1] === 0xd8;
    const png = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    if (!(m[1] === 'jpeg' ? jpeg : png)) throw new TripError('VALIDATION', 'That file isn’t a photo. Add a JPG or PNG.');
    return { buf, type: `image/${m[1]}`, ext: m[1] === 'jpeg' ? 'jpg' : 'png' };
};

const idUploadAction = async (db, body, token) => {
    const { orderRef, order, id } = await ownBooking(db, body, token);
    mustBeOpen(order);
    const people = Number(order.people) || 1;
    const index = Math.floor(Number(body.index));
    if (!(index >= 0 && index < people)) throw new TripError('VALIDATION', 'That traveller isn’t on this booking.');
    const { buf, type, ext } = readPhoto(body.photo);
    const path = `trip-ids/${id}/${index}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
    await bucket().file(path).save(buf, { contentType: type, resumable: false, metadata: { cacheControl: 'private, no-store' } });
    const priv = await readPrivate(orderRef);
    const old = priv.idPaths?.[index];
    await privateRef(orderRef).set({ idPaths: { [index]: path }, updatedAt: nowIso() }, { merge: true });
    if (old && old !== path) await bucket().file(old).delete().catch(() => {});
    return { success: true, index };
};

const detailsSaveAction = async (db, body, token) => {
    const { orderRef, order, id } = await ownBooking(db, body, token);
    mustBeOpen(order);
    if (body.consent !== true) throw new TripError('CONSENT', 'Tick the box to share these details for the trip.');
    const people = Number(order.people) || 1;
    const details = cleanTripDetails(body.details, people);
    // Booked on a trip for one gender only: every traveller stays that gender.
    if (order.onlyGender === 'female' || order.onlyGender === 'male') details.travellers.forEach((t) => { t.gender = order.onlyGender; });
    const priv = await readPrivate(orderRef);
    const problems = tripDetailsProblems(details, photoFlags(priv, people), order.customerPhone);
    if (problems.length) {
        const err = new TripError('VALIDATION', problems[0].message);
        err.errors = problems;
        throw err;
    }
    const at = nowIso();
    await privateRef(orderRef).set({ ...details, consentAt: priv.consentAt || at, submittedAt: at, updatedAt: at }, { merge: true });
    await orderRef.update({ detailsSubmittedAt: order.detailsSubmittedAt || at, detailsUpdatedAt: at });
    return { success: true, booking: bookingSummary({ ...order, detailsSubmittedAt: order.detailsSubmittedAt || at }, id) };
};

const balanceStartAction = async (db, body, token) => {
    if (!razorpayConfigured()) throw new TripError('GATEWAY', 'Online payment isn’t set up yet. Please try again later.', 503);
    const { orderRef, order, id } = await ownBooking(db, body, token);
    const st = mustBeOpen(order);
    if (!st.needsPay) throw new TripError('PAID', 'This booking is paid in full.', 409);
    if (st.needsDetails) throw new TripError('DETAILS', 'Add every traveller’s details first.', 409);
    try {
        const gw = await razorpay('/orders', {
            method: 'POST',
            body: {
                amount: Math.round(st.balance * 100),
                currency: 'INR',
                receipt: `${order.bookingRef}-BAL`,
                notes: { orderId: id, eventId: order.eventId || '', bookingRef: order.bookingRef, kind: 'trip-balance' },
            },
        });
        await orderRef.update({ balanceGatewayOrderId: gw.id });
        return {
            success: true,
            keyId: razorpayKeyId(),
            gatewayOrderId: gw.id,
            amount: gw.amount,
            currency: gw.currency || 'INR',
            name: TRIP_BRAND,
            description: `Balance · ${String(order.eventTitle || 'Trip').slice(0, 60)}`,
            bookingRef: order.bookingRef,
        };
    } catch (err) {
        console.error('[API/TRIPS] balance order failed:', err.message);
        throw new TripError('GATEWAY', 'Online payment isn’t working right now. Please try again in a moment.', 503);
    }
};

const tripNotifyData = (order, id, event = {}) => {
    const st = bookingState(order);
    return {
        trip: true,
        brand: event.presenters?.[0]?.name || event.organizer || TRIP_BRAND,
        name: order.customerName,
        eventName: event.title || order.eventTitle,
        ref: order.bookingRef,
        passUrl: order.bookingRef ? passUrl(order.bookingRef) : '',
        image: event.hubImage || event.image || '',
        totalAmount: money(order.totalAmount),
        amountPaid: money(order.amountPaid),
        balance: st.balance,
        dueLabel: st.dueDate ? formatDate(st.dueDate) : '',
        daysLeft: st.daysLeft,
        needsPay: st.needsPay,
        needsDetails: st.needsDetails,
        orderId: id,
        eventId: order.eventId || '',
    };
};
const tell = (event, order, id, data) => notify(event, order.userId || null, data, {
    to: { email: order.customerEmail, phone: order.customerPhone, name: order.customerName },
    ref: { collection: 'ticket_orders', id },
}).catch(err => { console.warn(`[API/TRIPS] ${event} not sent:`, err.message); return null; });

/** Marks the balance paid and tells the traveller. Safe to call twice (checkout and the webhook both do). */
const settleBalance = async (db, orderRef, order, paymentId, { kind = 'balance', by = null, note = '' } = {}) => {
    const id = orderRef.id;
    if (!(money(order.balanceDue) > 0)) return { success: true, paid: true, booking: bookingSummary(order, id) };
    const at = nowIso();
    const amount = money(order.balanceDue);
    const patch = {
        amountPaid: money(order.totalAmount),
        balanceDue: 0,
        balancePaidAt: at,
        balancePaymentRef: paymentId,
        payments: FieldValue.arrayUnion({ id: paymentId, amount, at, kind, ...(by ? { by } : {}), ...(note ? { note } : {}) }),
    };
    await orderRef.update(patch);
    const after = { ...order, ...patch, payments: undefined };
    const event = (await loadEvent(db, order.eventId)) || {};
    await tell('trip-balance-paid', after, id, { ...tripNotifyData(after, id, event), paidNow: amount });
    return { success: true, paid: true, booking: bookingSummary(after, id) };
};

/** Razorpay's webhook says this gateway order was paid. True when it was a trip's balance. */
export const settleTripBalanceByGatewayOrder = async (db, gatewayOrderId, paymentId) => {
    const q = await db.collection('ticket_orders').where('balanceGatewayOrderId', '==', gatewayOrderId).limit(1).get();
    if (q.empty) return false;
    await settleBalance(db, q.docs[0].ref, q.docs[0].data(), String(paymentId));
    return true;
};

const balanceConfirmAction = async (db, body, token) => {
    if (!razorpayConfigured()) throw new TripError('GATEWAY', 'Online payment isn’t set up.', 503);
    const { orderRef, order } = await ownBooking(db, body, token);
    if (!(money(order.balanceDue) > 0)) return { success: true, paid: true, booking: bookingSummary(order, orderRef.id) };
    if (!order.balanceGatewayOrderId) throw new TripError('VALIDATION', 'No balance payment was started for this booking.');
    let paymentId = null;
    if (body.sync) {
        const paid = await paidPaymentFor(order.balanceGatewayOrderId);
        if (!paid) return { success: true, paid: false };
        paymentId = paid.id;
    } else {
        if (body.razorpay_order_id !== order.balanceGatewayOrderId || !gatewaySignatureOk(order.balanceGatewayOrderId, body.razorpay_payment_id, body.razorpay_signature)) {
            throw new TripError('SIGNATURE', 'We couldn’t confirm that payment. If money left your account, contact us with your booking reference.', 400);
        }
        paymentId = String(body.razorpay_payment_id);
    }
    return settleBalance(db, orderRef, order, paymentId);
};

/* ── the Ghumi Ghumi admin ───────────────────────────────────────────────── */

const ghumiOnly = (fn) => async (db, body, token, ctx = {}) => {
    if (!token) throw new TripError('AUTH', 'Please sign in to continue.', 401);
    const role = await ctx.role?.();
    if (!canRunGhumi(role)) throw new TripError('FORBIDDEN', 'Only the Ghumi Ghumi team can do this.', 403);
    return fn(db, body, { ...ctx, staffEmail: token.email || null, role });
};

// Orders that never got paid for (an abandoned Razorpay window) aren't bookings.
const isBooking = (o) => o.status !== 'awaiting_payment' && !(o.status === 'rejected' && !o.cancelledAt && !(money(o.amountPaid) > 0) && o.paymentRef === '');

const tripOrders = async (db, eventId = null) => {
    const q = eventId
        ? db.collection('ticket_orders').where('eventId', '==', eventId)
        : db.collection('ticket_orders').where('saleKind', '==', 'trip');
    const snap = await q.get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(isBooking);
};

const tripNumbers = (orders) => {
    const rows = orders.map(o => bookingSummary(o, o.id));
    const live = rows.filter(r => r.state !== 'cancelled' && r.state !== 'pending');
    return {
        bookings: live.length,
        travellers: live.reduce((a, r) => a + r.people, 0),
        collected: money(rows.filter(r => r.state !== 'pending').reduce((a, r) => a + r.paid, 0)),
        balance: money(live.reduce((a, r) => a + r.balance, 0)),
        toFinish: live.filter(r => r.state === 'due').length,
        overdue: live.filter(r => r.state === 'overdue').length,
        cancelled: rows.filter(r => r.state === 'cancelled').length,
    };
};

const tripCard = (e) => ({
    tripGroup: e.tripGroup || '',
    draft: e.draft === true,
    id: e.id, title: e.title || '', image: e.hubImage || e.image || '', date: String(e.date || '').slice(0, 10), endDate: e.endDate || '',
    location: e.location || '', city: e.city || '', balanceDueDate: e.balanceDueDate || '', listed: e.listed !== false, salesPaused: e.salesPaused === true,
    isPinned: e.isPinned === true, hidden: e.hiddenByTeam === true,
});

const tripsAction = async (db) => {
    const [events, orders] = await Promise.all([
        db.collection('upcoming_events').where('saleKind', '==', 'trip').get(),
        tripOrders(db),
    ]);
    const byEvent = new Map();
    orders.forEach(o => { if (!byEvent.has(o.eventId)) byEvent.set(o.eventId, []); byEvent.get(o.eventId).push(o); });
    const trips = events.docs.map(d => ({ id: d.id, ...d.data() }))
        .map(e => ({ ...tripCard(e), numbers: tripNumbers(byEvent.get(e.id) || []) }))
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return { success: true, trips, gatewayReady: razorpayConfigured() };
};

const adminRow = (o) => ({
    ...bookingSummary(o, o.id),
    email: o.customerEmail || '',
    phone: o.customerPhone || '',
    payments: (Array.isArray(o.payments) ? o.payments : []).map(p => ({ id: p.id, amount: money(p.amount), at: p.at, kind: p.kind, note: p.note || '', by: p.by || '' })),
    coupon: o.appliedCoupon?.code || '',
    lastReminderAt: o.lastReminderAt || null,
    status: o.status,
});

const tripAction = async (db, body) => {
    const event = await loadEvent(db, str(body.eventId, 128));
    if (!event || !isTrip(event)) throw new TripError('NOT_FOUND', 'Trip not found.', 404);
    const orders = (await tripOrders(db, event.id)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const bookings = orders.map(adminRow);
    if (body.manifest === true) {
        // The traveller list for the trip leader: names, ages, IDs and emergency contacts. No photos.
        const privs = await Promise.all(orders.map(o => db.collection('ticket_orders').doc(o.id).collection('private').doc('travellers').get().catch(() => null)));
        bookings.forEach((b, i) => {
            const p = privs[i]?.exists ? privs[i].data() : null;
            b.travellers = p?.travellers || [];
            b.emergency = p?.emergency || null;
            b.notes = p?.notes || '';
        });
    }
    // The trip's other dates, to move between them.
    let departures = [];
    let liveBookings = tripNumbers(orders).bookings;
    if (event.tripGroup) {
        const sib = await db.collection('upcoming_events').where('tripGroup', '==', event.tripGroup).get();
        departures = sib.docs.map(d => ({ id: d.id, date: String(d.data().date || '').slice(0, 10), endDate: d.data().endDate || '', first: d.id === event.tripGroup }))
            .sort((a, b) => a.date.localeCompare(b.date));
        const others = await Promise.all(departures.filter(d => d.id !== event.id).map(d => tripOrders(db, d.id)));
        liveBookings = tripNumbers([...orders, ...others.flat()]).bookings;
    }
    return { success: true, event, bookings, numbers: tripNumbers(orders), liveBookings, departures };
};

const adminBooking = async (db, body) => {
    const orderId = str(body.orderId, 64);
    if (!orderId || orderId.includes('/')) throw new TripError('VALIDATION', 'Missing booking.');
    const orderRef = db.collection('ticket_orders').doc(orderId);
    const snap = await orderRef.get();
    if (!snap.exists || snap.data().saleKind !== 'trip') throw new TripError('NOT_FOUND', 'Booking not found.', 404);
    return { orderRef, order: snap.data(), id: snap.id };
};

const ghumiBookingAction = async (db, body) => {
    const { orderRef, order, id } = await adminBooking(db, body);
    const priv = await readPrivate(orderRef);
    const people = Number(order.people) || 1;
    // ID photos open through links that stop working after 10 minutes.
    const photos = await Promise.all(Array.from({ length: people }, async (_, i) => {
        const path = priv.idPaths?.[i];
        if (!path) return null;
        try {
            const [url] = await bucket().file(path).getSignedUrl({ version: 'v4', action: 'read', expires: Date.now() + 10 * 60 * 1000 });
            return url;
        } catch { return null; }
    }));
    return {
        success: true,
        booking: adminRow({ ...order, id }),
        travellers: priv.travellers || [],
        emergency: priv.emergency || null,
        notes: priv.notes || '',
        photos,
        purgedAt: order.detailsPurgedAt || null,
    };
};

const shiftDay = (day, delta) => (DAY.test(String(day || '').slice(0, 10))
    ? `${new Date(Date.parse(`${String(day).slice(0, 10)}T00:00:00Z`) + delta * 86400000).toISOString().slice(0, 10)}${String(day).slice(10)}`
    : day);
/** The same trip on another date: every date in it moved by the same number of days. */
export const shiftTrip = (data, fromDay, toDay) => {
    const delta = Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / 86400000);
    const out = { ...data };
    ['date', 'endDate', 'balanceDueDate', 'salesStart', 'salesEnd'].forEach((k) => { if (out[k]) out[k] = shiftDay(out[k], delta); });
    return out;
};

// What a trip may save: the sale editor's own fields, and nothing else.
const TRIP_KEYS = Object.keys(toPayload(EMPTY_SALE('trip')));

const tripSaveAction = async (db, body, ctx) => {
    const data = body.data && typeof body.data === 'object' ? body.data : null;
    if (!data) throw new TripError('VALIDATION', 'Nothing to save.');
    const clean = Object.fromEntries(TRIP_KEYS.filter(k => data[k] !== undefined).map(k => [k, data[k]]));
    if (!str(clean.title, 200)) throw new TripError('VALIDATION', 'Give the trip a name.');
    if (JSON.stringify(clean).length > 200000) throw new TripError('VALIDATION', 'That’s too much to save in one trip.');
    const at = nowIso();
    // A draft: saved with things still missing (no packages, no dates…). Hidden everywhere and not bookable until it's saved complete.
    const draft = body.draft === true;
    const fixed = { saleKind: 'trip', isTicketed: true, ticketMode: 'qr', updatedAt: at, updatedBy: ctx.staffEmail || null, draft, isHidden: draft, ...(draft ? { salesPaused: true } : {}) };
    const events = db.collection('upcoming_events');
    // New dates of a pinned or hidden trip are pinned or hidden too.
    let carried = {};
    const made = { createdIn: 'ghumi', isGuestlistEnabled: false, buttonText: 'Book this trip', createdAt: at, createdBy: ctx.staffEmail || null };
    let eventId = str(body.eventId, 128);
    let created = false;
    if (eventId) {
        const existing = await loadEvent(db, eventId);
        if (!existing || !isTrip(existing)) throw new TripError('NOT_FOUND', 'Trip not found.', 404);
        // Editing from one of the later dates edits the trip: the first date holds it.
        if (existing.tripGroup && existing.tripGroup !== eventId) throw new TripError('VALIDATION', 'Open the trip’s first date to edit it.');
        // A trip the team hid stays hidden through an edit, until they show it again.
        if (existing.hiddenByTeam === true) fixed.isHidden = true;
        carried = { isPinned: existing.isPinned === true, hiddenByTeam: existing.hiddenByTeam === true };
        await events.doc(eventId).update({ ...clean, ...fixed });
    } else {
        eventId = (await events.add({ ...clean, ...fixed, ...made })).id;
        created = true;
    }

    // The trip's other dates. Left out of the request: they stay as they are.
    const kept = [];
    if (Array.isArray(body.departures)) {
        const start = String(clean.date || '').slice(0, 10);
        if (!DAY.test(start)) throw new TripError('VALIDATION', 'Add the day the trip leaves.');
        const wanted = [];
        body.departures.slice(0, 24).forEach((d) => {
            const date = str(d?.date, 10);
            if (DAY.test(date) && date !== start && !wanted.some(w => w.date === date)) wanted.push({ id: str(d?.id, 128), date });
        });
        const siblings = (await events.where('tripGroup', '==', eventId).get()).docs.filter(d => d.id !== eventId);
        const byId = new Map(siblings.map(d => [d.id, d]));
        for (const w of wanted) {
            const shifted = { ...shiftTrip(clean, start, w.date), ...fixed, tripGroup: eventId, showOnSite: false };
            if (w.id && byId.has(w.id)) { await events.doc(w.id).update(shifted); byId.delete(w.id); }
            else await events.add({ ...shifted, ...made, ...carried });
        }
        // Dates taken off the list: gone when nobody has booked them, otherwise kept (with bookings paused) for the team to sort out.
        for (const [id, doc] of byId) {
            const orders = (await tripOrders(db, id)).filter(o => bookingState(o).state !== 'cancelled');
            if (orders.length) { await events.doc(id).update({ salesPaused: true, updatedAt: at }); kept.push({ id, date: String(doc.data().date || '').slice(0, 10), bookings: orders.length }); }
            else await events.doc(id).delete();
        }
        await events.doc(eventId).update({ tripGroup: wanted.length || kept.length ? eventId : FieldValue.delete() });
    }
    return { success: true, eventId, created, kept };
};

/* What a trip's menu does. One trip is every one of its dates, so each action covers them all. */
const TRIP_PATCHES = {
    pin: { isPinned: true },
    unpin: { isPinned: false },
    hide: { hiddenByTeam: true, isHidden: true },
    show: { hiddenByTeam: false, isHidden: false },
    pause: { salesPaused: true },
    resume: { salesPaused: false },
    list: { listed: true },
    unlist: { listed: false },
};
const tripDoAction = async (db, body, ctx) => {
    const event = await loadEvent(db, str(body.eventId, 128));
    if (!event || !isTrip(event)) throw new TripError('NOT_FOUND', 'Trip not found.', 404);
    const events = db.collection('upcoming_events');
    const act = str(body.do, 20);
    const at = nowIso();
    const by = ctx.staffEmail || null;
    const found = event.tripGroup ? (await events.where('tripGroup', '==', event.tripGroup).get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(isTrip) : [];
    const dates = found.length ? found : [event];

    if (Object.hasOwn(TRIP_PATCHES, act)) {
        if (dates.some(d => d.draft === true) && ['show', 'resume', 'list'].includes(act)) throw new TripError('DRAFT', 'This trip is a draft. Finish it in Edit trip first.', 409);
        const batch = db.batch();
        dates.forEach(d => batch.update(events.doc(d.id), { ...TRIP_PATCHES[act], ...(act === 'show' || act === 'hide' ? { isHidden: act === 'hide' || d.draft === true } : {}), updatedAt: at, updatedBy: by }));
        await batch.commit();
        return { success: true, dates: dates.length };
    }
    if (act === 'duplicate') {
        const lead = dates.find(d => d.id === event.tripGroup) || event;
        const copy = Object.fromEntries(TRIP_KEYS.filter(k => lead[k] !== undefined).map(k => [k, lead[k]]));
        const ref = await events.add({
            ...copy, title: `${str(lead.title, 190)} (copy)`, saleKind: 'trip', isTicketed: true, ticketMode: 'qr', isGuestlistEnabled: false, buttonText: 'Book this trip',
            draft: true, isHidden: true, salesPaused: true, isPinned: false, createdIn: 'ghumi', createdAt: at, createdBy: by, updatedAt: at, updatedBy: by,
        });
        return { success: true, eventId: ref.id };
    }
    if (act === 'delete') {
        const orders = (await Promise.all(dates.map(d => db.collection('ticket_orders').where('eventId', '==', d.id).get())))
            .flatMap(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
        const live = orders.filter(o => isBooking(o) && bookingState(o).state !== 'cancelled');
        if (live.length) throw new TripError('HAS_BOOKINGS', `This trip has ${live.length} ${live.length === 1 ? 'booking' : 'bookings'}. Cancel ${live.length === 1 ? 'it' : 'them'} first, or hide the trip instead.`, 409);
        // Someone is on the payment screen right now: deleting would leave them paid with no trip.
        if (orders.some(o => o.status === 'awaiting_payment' && new Date(o.holdUntil || 0).getTime() > Date.now())) throw new TripError('PAYING', 'Someone is paying for this trip right now. Pause bookings and try again in a few minutes.', 409);
        // The cancelled bookings stay for the accounts; the travellers' IDs don't outlive the trip.
        for (const o of orders.filter(isBooking)) if (!o.detailsPurgedAt) await purgeTripDetails(db, o.id);
        const batch = db.batch();
        dates.forEach(d => batch.delete(events.doc(d.id)));
        await batch.commit();
        return { success: true, dates: dates.length };
    }
    throw new TripError('VALIDATION', 'Unknown action.');
};

const bookingDoAction = async (db, body, ctx) => {
    const { orderRef, order, id } = await adminBooking(db, body);
    const st = bookingState(order);
    const event = (await loadEvent(db, order.eventId)) || {};
    const at = nowIso();
    const act = str(body.do, 20);

    if (act === 'remind') {
        if (!['due', 'overdue'].includes(st.state)) throw new TripError('VALIDATION', 'There’s nothing left for this booking to finish.', 409);
        const delivery = await tell('trip-balance-due', order, id, tripNotifyData(order, id, event));
        await orderRef.update({ lastReminderAt: at, lastReminderBy: ctx.staffEmail || null });
        return { success: true, delivery, booking: adminRow({ ...order, id, lastReminderAt: at }) };
    }
    if (act === 'extend') {
        const dueDate = str(body.dueDate, 10);
        if (!DAY.test(dueDate) || dueDate < istDay()) throw new TripError('VALIDATION', 'Pick a date from today onwards.');
        const start = String(event.date || '').slice(0, 10);
        if (start && dueDate > start) throw new TripError('VALIDATION', 'The new date should be on or before the day the trip starts.');
        if (st.state === 'cancelled') throw new TripError('CANCELLED', 'This booking was cancelled.', 409);
        const patch = { balanceDueDate: dueDate, dueDateChangedAt: at, dueDateChangedBy: ctx.staffEmail || null, reminders: {} };
        await orderRef.update(patch);
        return { success: true, booking: adminRow({ ...order, ...patch, id }) };
    }
    if (act === 'mark-paid') {
        if (!st.needsPay) throw new TripError('PAID', 'This booking is paid in full.', 409);
        const note = str(body.note, 200);
        if (note.length < 3) throw new TripError('VALIDATION', 'Say how the balance was paid (cash, UPI to the team, bank transfer).');
        const out = await settleBalance(db, orderRef, order, `MANUAL-${Date.now().toString(36).toUpperCase()}`, { kind: 'manual', by: ctx.staffEmail || 'team', note });
        const fresh = (await orderRef.get()).data();
        return { success: true, booking: adminRow({ ...fresh, id }), paid: out.paid };
    }
    if (act === 'cancel') {
        if (st.state === 'cancelled') return { success: true, booking: adminRow({ ...order, id }) };
        const reason = str(body.reason, 300);
        const patch = { status: 'rejected', cancelledAt: at, cancelledBy: ctx.staffEmail || null, cancelReason: reason || (st.state === 'overdue' ? 'Balance or traveller details not received by the due date' : 'Cancelled by the team'), holdUntil: null };
        await orderRef.update(patch);
        // The pass stops working too.
        if (REF_RE.test(String(order.bookingRef || ''))) {
            const passRef = db.collection('passes').doc(order.bookingRef);
            const pass = await passRef.get().catch(() => null);
            if (pass?.exists) await passRef.set({ status: 'revoked', revokedAt: at, revokedBy: ctx.staffEmail || null, revokeReason: patch.cancelReason }, { merge: true });
        }
        const after = { ...order, ...patch };
        if (body.tell !== false) await tell('trip-booking-cancelled', after, id, { ...tripNotifyData(after, id, event), reason: patch.cancelReason });
        return { success: true, booking: adminRow({ ...after, id }) };
    }
    throw new TripError('VALIDATION', 'Unknown action.');
};

export const TRIP_ACTIONS = {
    'trip-booking': bookingAction,
    'trip-id-upload': idUploadAction,
    'trip-details-save': detailsSaveAction,
    'trip-balance-start': balanceStartAction,
    'trip-balance-confirm': balanceConfirmAction,
    'ghumi-trips': ghumiOnly(tripsAction),
    'ghumi-trip': ghumiOnly(tripAction),
    'ghumi-booking': ghumiOnly(ghumiBookingAction),
    'ghumi-trip-save': ghumiOnly(tripSaveAction),
    'ghumi-trip-do': ghumiOnly(tripDoAction),
    'ghumi-booking-action': ghumiOnly(bookingDoAction),
};

/* ── the daily sweep (api/mail.js cron) ──────────────────────────────────── */

// Days before the due date a reminder goes out (0: the day itself).
export const REMINDER_DAYS = [7, 3, 1, 0];

/** Deletes a booking's traveller details and ID photos. */
export const purgeTripDetails = async (db, orderId) => {
    const orderRef = db.collection('ticket_orders').doc(orderId);
    await bucket().deleteFiles({ prefix: `trip-ids/${orderId}/` }).catch(err => console.warn('[API/TRIPS] ID photos not deleted:', err.message));
    await privateRef(orderRef).delete().catch(() => {});
    await orderRef.update({ detailsPurgedAt: nowIso() });
};

/**
 * Once a day: remind bookings that still owe the balance or the traveller details (7, 3 and 1 days
 * before the due date, and on it), and delete traveller details 30 days after a trip ends.
 */
export const runTripSweeps = async (db, { now = new Date(), deadline = Date.now() + 15000 } = {}) => {
    const out = { reminded: 0, purged: 0 };
    const snap = await db.collection('ticket_orders').where('saleKind', '==', 'trip').get();
    const events = new Map();
    const eventOf = async (id) => {
        if (!events.has(id)) events.set(id, await loadEvent(db, id).catch(() => null));
        return events.get(id);
    };
    const today = istDay(now);
    for (const doc of snap.docs) {
        if (Date.now() > deadline) break;
        const order = doc.data();
        const st = bookingState(order, now);
        if (st.state === 'due' && REMINDER_DAYS.includes(st.daysLeft) && !order.reminders?.[`d${st.daysLeft}`]) {
            const event = (await eventOf(order.eventId)) || {};
            await doc.ref.update({ [`reminders.d${st.daysLeft}`]: nowIso(), lastReminderAt: nowIso() });
            await tell('trip-balance-due', order, doc.id, tripNotifyData(order, doc.id, event));
            out.reminded += 1;
        }
        if (order.detailsSubmittedAt && !order.detailsPurgedAt) {
            const event = await eventOf(order.eventId);
            // A trip that's gone from Upcoming is over: its last day is on the booking's own event date.
            const ends = String(event?.endDate || event?.date || order.tripEndDate || '').slice(0, 10);
            const cutoff = DAY.test(ends) ? new Date(Date.parse(`${ends}T00:00:00Z`) + ID_RETENTION_DAYS * 86400000).toISOString().slice(0, 10) : '';
            if (cutoff && today > cutoff) { await purgeTripDetails(db, doc.id); out.purged += 1; }
        }
    }
    return out;
};
