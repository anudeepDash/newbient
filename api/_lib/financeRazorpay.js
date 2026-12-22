/**
 * Razorpay payments for the Finance board, read straight from Razorpay.
 *
 * Served as /api/creator-join?action=finance-razorpay-payments (the project is at
 * Vercel's function limit). Founders and developers only, like the board itself.
 *
 *   finance-razorpay-payments  {from?, to?}  "YYYY-MM-DD" days in India time; both
 *                                           left out means every payment
 *
 * Only captured money counts (fully refunded payments come back with nothing
 * left). Invoice payments are left out: the invoice already records them, so
 * the board would count them twice. Buyer details stay in Razorpay: the board
 * only needs what the money was for.
 */
import { razorpay, razorpayConfigured } from './razorpay.js';

export class FinanceError extends Error {
    constructor(code, message, status = 400) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

const FINANCE_ROLES = ['developer', 'founder'];
const IST_OFFSET_MS = 330 * 60000;
const PAGE = 100;
const MAX_PAGES = 60; // 6,000 payments a request is far more than a year of sales

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" in IST → unix seconds at the start of that day (or the end, with endOfDay). */
export const istDayToUnix = (day, endOfDay = false) => {
    if (!DAY.test(String(day || ''))) return null;
    const [y, m, d] = day.split('-').map(Number);
    const startUtc = Date.UTC(y, m - 1, d) - IST_OFFSET_MS;
    return Math.floor((endOfDay ? startUtc + 86400000 - 1000 : startUtc) / 1000);
};

/** What a payment was for, from the notes our checkouts put on it. */
export const paymentKind = (p) => {
    const notes = p?.notes && typeof p.notes === 'object' && !Array.isArray(p.notes) ? p.notes : {};
    if (notes.kind === 'invoice') return 'invoice';
    if (notes.kind === 'trip-balance') return 'trip';
    if (notes.kind === 'paypage') return 'paypage';
    if (notes.kind === 'resale' || p?.payment_link_id || notes.resaleId) return 'resale';
    if (notes.bookingRef || notes.orderId) return 'ticket';
    return 'other';
};

const paise = (n) => Math.max(0, Math.round(Number(n) || 0));

/** One Razorpay payment → the row the board needs, or null when it isn't money we kept. */
export const toFinanceRow = (p) => {
    if (!p?.id || (p.currency && p.currency !== 'INR')) return null;
    if (p.status !== 'captured' && p.status !== 'refunded') return null;
    const kind = paymentKind(p);
    if (kind === 'invoice') return null;
    const amount = paise(p.amount);
    const refunded = Math.min(amount, paise(p.amount_refunded));
    const notes = p.notes && typeof p.notes === 'object' && !Array.isArray(p.notes) ? p.notes : {};
    return {
        id: String(p.id),
        kind,
        amount: amount / 100,
        refunded: refunded / 100,
        fee: paise(p.fee) / 100, // includes GST on the fee
        tax: paise(p.tax) / 100,
        method: String(p.method || ''),
        createdAt: (Number(p.created_at) || 0) * 1000,
        eventId: String(notes.eventId || '').slice(0, 80),
        label: String(notes.event || p.description || '').slice(0, 120),
    };
};

/** Every payment Razorpay has in [from, to] (unix seconds), newest first. */
const fetchPayments = async ({ from, to }, call = razorpay) => {
    const out = [];
    for (let page = 0; page < MAX_PAGES; page++) {
        const qs = new URLSearchParams({ count: String(PAGE), skip: String(page * PAGE) });
        if (from) qs.set('from', String(from));
        if (to) qs.set('to', String(to));
        const data = await call(`/payments?${qs}`);
        const items = Array.isArray(data?.items) ? data.items : [];
        out.push(...items);
        if (items.length < PAGE) return { items: out, truncated: false };
    }
    return { items: out, truncated: true };
};

/** Event names (and whether it's a trip) for the ticket payments, from upcoming_events. */
const eventInfo = async (db, ids) => {
    const unique = [...new Set(ids.filter(id => /^[\w-]{1,80}$/.test(id)))].slice(0, 300);
    if (!unique.length || !db) return {};
    const refs = unique.map(id => db.collection('upcoming_events').doc(id));
    const snaps = await db.getAll(...refs).catch(() => []);
    const info = {};
    snaps.forEach(s => {
        if (!s.exists) return;
        const e = s.data() || {};
        info[s.id] = { title: String(e.title || e.name || '').slice(0, 120), trip: e.saleKind === 'trip' };
    });
    return info;
};

export const listFinancePayments = async (db, body = {}, { call = razorpay } = {}) => {
    const from = body.from ? istDayToUnix(body.from) : null;
    const to = body.to ? istDayToUnix(body.to, true) : null;
    if ((body.from && from === null) || (body.to && to === null)) throw new FinanceError('VALIDATION', 'Dates must look like 2026-12-01.');
    if (from && to && from > to) throw new FinanceError('VALIDATION', 'The start date is after the end date.');

    let fetched;
    try {
        fetched = await fetchPayments({ from, to }, call);
    } catch (err) {
        throw new FinanceError('GATEWAY', `Razorpay didn’t answer: ${String(err?.message || 'try again').slice(0, 140)}`, 502);
    }
    const { items, truncated } = fetched;
    const rows = items.map(toFinanceRow).filter(Boolean);
    const info = await eventInfo(db, rows.filter(r => r.eventId).map(r => r.eventId));
    rows.forEach(r => {
        const e = info[r.eventId];
        if (!e) return;
        if (e.title) r.label = e.title;
        if (r.kind === 'ticket' && e.trip) r.kind = 'trip';
    });
    return { success: true, payments: rows, truncated };
};

const financeOnly = (fn) => async (db, body, decodedToken, ctx = {}) => {
    if (!decodedToken) throw new FinanceError('AUTH', 'Please sign in to continue.', 401);
    const role = await ctx.role?.();
    if (!FINANCE_ROLES.includes(role)) throw new FinanceError('FORBIDDEN', 'Only founders and developers can see payments.', 403);
    if (!razorpayConfigured()) throw new FinanceError('GATEWAY', 'Razorpay isn’t set up on the server.', 503);
    return fn(db, body);
};

export const FINANCE_ACTIONS = {
    'finance-razorpay-payments': financeOnly(listFinancePayments),
};
