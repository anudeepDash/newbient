import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { runEventFeedback } from '../api/_lib/eventFeedback.js';
import { runSalesSummary } from '../api/_lib/salesSummary.js';
import { tellPassHolders } from '../api/_lib/passHolders.js';
import { render } from '../api/_lib/mail/templates/index.js';
import { problemsWith, TEMPLATES } from '../scripts/submit-wa-templates.mjs';

const at = (s) => Date.parse(`${s}+05:30`);
let db;
beforeEach(() => { db = new FakeFirestore({}); setDbForTests(db); });
afterEach(() => { setDbForTests(null); vi.unstubAllEnvs(); });

describe('how was it', () => {
    const pass = (over = {}, event = {}) => ({ status: 'checked_in', source: 'order', eventId: 'e1', holderName: 'Riya', holderEmail: 'riya@example.com', event: { title: 'Skyline', date: '2027-01-04T19:00', ...event }, ...over });
    it('asks yesterday’s checked-in guests once, after the last day of a longer show', async () => {
        db.store.set('passes/A', pass());
        db.store.set('passes/HOME', pass({ status: 'issued' }));
        db.store.set('passes/CREATOR', pass({ source: 'campaign' }));
        db.store.set('passes/TRIP', pass({}, { trip: true }));
        db.store.set('passes/DAY1', pass({}, { lastDate: '2027-01-05' }));
        db.store.set('passes/LAST', pass({ holderEmail: 'dev@example.com' }, { date: '2027-01-02', lastDate: '2027-01-04' }));
        const told = [];
        const send = async (event, uid, data, opts) => { told.push(opts.to.email); return { email: { status: 'sent' } }; };
        expect((await runEventFeedback({ db, now: at('2027-01-05T08:00'), send })).skipped).toBe('hours');
        expect((await runEventFeedback({ db, now: at('2027-01-05T11:00'), send })).sent).toBe(2);
        expect(told.sort()).toEqual(['dev@example.com', 'riya@example.com']);
        expect((await runEventFeedback({ db, now: at('2027-01-05T12:00'), send })).sent).toBe(0);
    });
});

describe('yesterday’s sales', () => {
    it('counts paid orders once a day, and says nothing without any', async () => {
        db.store.set('admins/a', { uid: 'lead', role: 'gate_manager' });
        db.store.set('admins/b', { uid: 'writer', role: 'editor' });
        const order = (over) => ({ createdAt: '2027-01-04T10:00:00.000Z', status: 'dispatched', eventTitle: 'Skyline', items: [{ name: 'GA', count: 2, price: 500 }], totalAmount: 1000, ...over });
        db.store.set('ticket_orders/1', order());
        db.store.set('ticket_orders/2', order({ eventTitle: 'Techno', items: [{ name: 'GA', count: 1, price: 499.5 }], totalAmount: 499.5 }));
        db.store.set('ticket_orders/free', order({ totalAmount: 0 }));
        db.store.set('ticket_orders/gone', order({ status: 'rejected' }));
        db.store.set('ticket_orders/paying', order({ status: 'awaiting_payment' }));
        db.store.set('ticket_orders/today', order({ createdAt: '2027-01-04T18:31:00.000Z' }));
        const push = vi.fn(async () => ({}));
        const out = await runSalesSummary(db, { now: at('2027-01-05T09:05'), push });
        expect(out).toMatchObject({ told: 1, orders: 2, tickets: 3, money: 1500, top: 'Skyline' });
        const notes = [...db.store].filter(([k]) => k.startsWith('notifications/')).map(([, v]) => v);
        expect(notes).toHaveLength(1);
        expect(notes[0]).toMatchObject({ userId: 'lead', title: 'Yesterday: ₹1,500 in ticket sales', message: '3 tickets in 2 orders. Most for Skyline (2).' });
        expect((await runSalesSummary(db, { now: at('2027-01-05T10:05'), push })).skipped).toBe('done');
        expect((await runSalesSummary(db, { now: at('2027-01-07T10:05'), push })).skipped).toBe('no sales');
    });
});

describe('event notices', () => {
    it('emails pass holders about a cancellation, but not someone whose order was already cancelled', async () => {
        const pass = (over) => ({ eventId: 'e1', status: 'issued', holderEmail: 'riya@example.com', event: { title: 'Skyline', date: '2027-02-01' }, ...over });
        db.store.set('passes/A', pass());
        db.store.set('passes/B', pass({ source: 'order', sourceId: 'o9' }));
        db.store.set('ticket_orders/o9', { status: 'rejected' });
        const send = vi.fn(async () => ({}));
        await tellPassHolders(db, { eventId: 'e1', kind: 'cancelled', refund: 'Full refund in 7 days', send });
        expect(send).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][3].to.email).toBe('riya@example.com');
        expect(send.mock.calls[0][3].skip).toBeUndefined();
    });
});

describe('the new wording', () => {
    it('renders every new email without gaps, even with little to go on', () => {
        ['order-cancelled', 'event-reminder', 'guestlist-entry-cutoff', 'event-changed', 'event-cancelled', 'event-feedback', 'giveaway-won', 'campaign-paid'].forEach((name) => {
            const { subject, html, text } = render(name, {}, { origin: 'https://newbi.live', appOrigin: 'https://app.newbi.live' });
            expect(subject, name).toBeTruthy();
            expect(html + text, name).not.toMatch(/undefined|null|NaN|\[object/);
        });
        expect(render('event-reminder', { eventName: 'X', mode: 'guestlist' }, { origin: 'https://newbi.live' }).text).not.toMatch(/QR/);
    });
    it('passes Meta’s own checks', () => {
        ['order_cancelled', 'giveaway_winner', 'team_sales_summary'].forEach((n) => {
            expect(problemsWith(TEMPLATES.find(t => t.name === n)), n).toEqual([]);
        });
    });
});
