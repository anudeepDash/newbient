/**
 * The bookings of one Ghumi Ghumi trip date, for Ghumi Ghumi's own website (ghumighumiindia.com),
 * which copies them so travellers can use its app on the trip. Read only: nothing here writes.
 *
 *   POST /api/creator-join?action=ghumi-feed   {eventId, orderId?, known?}
 *     orderId   one booking alone, instead of every booking on the date
 *     known     {orderId: version}: traveller details the caller already has, so they aren't sent again
 *
 * Only that site's live server can ask. There is no shared password: Vercel signs a short-lived token
 * saying which project and environment is calling, made for this address alone (its audience), and it
 * is checked here against Vercel's public keys. It comes in its own header, so it never reaches the
 * sign-in checks of the other actions.
 *
 * Answers only for events that are trips, only for bookings that were paid for (or cancelled since),
 * and only the fields listed here. ID photos are links that stop working after 10 minutes.
 */
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getStorage } from 'firebase-admin/storage';
import { isTrip, SOLD_STATUSES } from '../../src/lib/ticketing.js';
import { isQuotaError } from './quota.js';

export const FEED_AUDIENCE = 'https://app.newbi.live/ghumi-feed';
const ISSUER = 'https://oidc.vercel.com/codebase10';
const CALLER = 'owner:codebase10:project:ghumighumi:environment:production';
const CALLER_PROJECT = 'prj_dbEzCnJMUl4eNmVwfEp1z0qrwuCM';

let keys = null;
let bucketOverride = null;
export const setGhumiFeedForTests = ({ jwks, storage } = {}) => { keys = jwks || null; bucketOverride = storage || null; };

const bucket = () => {
    if (bucketOverride) return bucketOverride;
    const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'newbi-ent-v2').trim();
    return getStorage().bucket((process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`).trim());
};

/** Is this Ghumi Ghumi's live server? */
export const isGhumiSite = async (token) => {
    if (!token || typeof token !== 'string' || token.length > 5000) return false;
    keys ||= createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));
    try {
        const { payload } = await jwtVerify(token, keys, { issuer: ISSUER, audience: FEED_AUDIENCE, subject: CALLER, algorithms: ['RS256'], requiredClaims: ['exp'] });
        return payload.project_id === undefined || payload.project_id === CALLER_PROJECT;
    } catch (err) {
        console.warn('[API/GHUMI-FEED] refused:', err.code || err.message);
        return false;
    }
};

const ORDER_FIELDS = [
    'saleKind', 'eventId', 'eventTitle', 'bookingRef', 'status', 'customerEmail', 'customerName', 'customerPhone', 'people', 'quantity',
    'totalAmount', 'amountPaid', 'balanceDue', 'paymentPlan', 'balanceDueDate', 'discount', 'platformFee', 'platformFeePerPerson',
    'travellerNames', 'travellerGenders', 'onlyGender', 'bookerGenderFrom', 'gatewayOrderId', 'balanceGatewayOrderId', 'paymentRef',
    'detailsSubmittedAt', 'detailsUpdatedAt', 'cancelledAt', 'cancelReason', 'cancelledBy', 'reminders', 'dueDateChangedAt', 'tripEndDate', 'createdAt',
];
const EVENT_FIELDS = ['saleKind', 'title', 'date', 'endDate', 'balanceDueDate', 'tripGroup'];
const plain = (v) => (v && typeof v.toDate === 'function' ? v.toDate().toISOString() : v);
const pick = (o, fields) => Object.fromEntries(fields.filter((k) => o[k] !== undefined).map((k) => [k, plain(o[k])]));
const feedOrder = (id, o) => ({
    ...pick(o, ORDER_FIELDS),
    _id: id,
    items: (Array.isArray(o.items) ? o.items : []).map((i) => ({ id: i.id, name: i.name, count: i.count, price: i.price })),
    payments: (Array.isArray(o.payments) ? o.payments : []).map((p) => ({ id: p.id, amount: p.amount, at: plain(p.at), kind: p.kind, note: p.note || '' })),
    ...(o.appliedCoupon?.code ? { appliedCoupon: { code: o.appliedCoupon.code } } : {}),
});

/** What says that a booking's traveller details have changed. */
const versionOf = (o) => String(plain(o.detailsUpdatedAt) || plain(o.detailsSubmittedAt) || '');

const detailsOf = async (doc, o) => {
    const snap = await doc.ref.collection('private').doc('travellers').get();
    if (!snap.exists) return null;
    const p = snap.data();
    const photos = {};
    await Promise.all(Object.entries(p.idPaths || {}).map(async ([i, path]) => {
        // Only ever this booking's own ID photos.
        if (typeof path !== 'string' || !path.startsWith(`trip-ids/${doc.id}/`) || path.includes('..')) return;
        const [url] = await bucket().file(path).getSignedUrl({ version: 'v4', action: 'read', expires: Date.now() + 10 * 60 * 1000 });
        photos[i] = { path, url };
    }));
    return {
        version: versionOf(o),
        travellers: (p.travellers || []).map((t) => ({ name: t.name, age: t.age, gender: t.gender, idType: t.idType, idNumber: t.idNumber })),
        emergency: p.emergency || {},
        notes: p.notes || '',
        photos,
    };
};

const id = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 128 && !v.includes('/') ? v : '');

export const handleGhumiFeed = async (req, res, db) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method !== 'POST' || !(await isGhumiSite(req.headers?.['x-ghumi-token']))) return res.status(404).json({ success: false, error: 'Not found.' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const eventId = id(body.eventId);
    if (!eventId) return res.status(400).json({ success: false, error: 'Which trip?' });
    try {
        const eventSnap = await db.collection('upcoming_events').doc(eventId).get();
        const event = eventSnap.exists ? eventSnap.data() : null;
        if (!event || !isTrip(event)) return res.status(404).json({ success: false, error: 'Not found.' });

        const one = id(body.orderId);
        const orders = db.collection('ticket_orders');
        const docs = one ? [await orders.doc(one).get()].filter((d) => d.exists && d.data().eventId === eventId) : (await orders.where('eventId', '==', eventId).get()).docs;
        const known = body.known && typeof body.known === 'object' ? body.known : {};
        const out = [];
        for (const doc of docs) {
            const o = doc.data();
            const stands = SOLD_STATUSES.includes(o.status) && !o.cancelledAt;
            // Checkouts nobody paid for aren't bookings.
            if (!stands && !o.cancelledAt) continue;
            const row = feedOrder(doc.id, o);
            const version = versionOf(o);
            if (stands && version && !o.detailsPurgedAt && known[doc.id] !== version) {
                // One booking's details failing must not hold up the rest: it is asked for again next time.
                const details = await detailsOf(doc, o).catch((err) => (console.warn('[API/GHUMI-FEED] details not read:', err.message), null));
                if (details) row.details = details;
            }
            out.push(row);
        }
        return res.status(200).json({ success: true, event: { _id: eventId, ...pick(event, EVENT_FIELDS) }, orders: out });
    } catch (err) {
        console.error('[API/GHUMI-FEED] failed:', err.message);
        return res.status(isQuotaError(err) ? 503 : 500).json({ success: false, error: 'Unavailable right now.' });
    }
};
