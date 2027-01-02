import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import {
    LEFT_TEMPLATE, cleanLeft, forgetLeft, handleLeftAction, leftAudience, leftJobId, pickedLine, recordLeft, runLeftReminders,
} from '../api/_lib/ticketLeft.js';
import { setApprovedTemplatesForTests } from '../api/_lib/whatsapp.js';
import { contactIdFor } from '../api/_lib/outreachThreads.js';
import { TEMPLATES } from '../scripts/submit-wa-templates.mjs';

// CRON_SECRET: sends are handed to the worker (a stubbed fetch), so nothing leaves the tests.
const ENV = { WHATSAPP_ACCESS_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', CRON_SECRET: 'test' };
const NOW = '2027-01-02T08:00:00Z'; // 1:30 pm in India
const ago = (min) => new Date(Date.parse(NOW) - min * 60_000).toISOString();

describe('Left before paying', () => {
    let db;
    beforeEach(async () => {
        vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });
        vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('nothing may leave the tests'); }));
        Object.entries(ENV).forEach(([k, v]) => vi.stubEnv(k, v));
        setApprovedTemplatesForTests([LEFT_TEMPLATE]);
        db = new FakeFirestore();
        await db.collection('upcoming_events').doc('show').set({
            title: 'Nightshift', isTicketed: true, date: '2027-01-20T20:00', time: '8:00 PM', venue: 'The Warehouse', city: 'Delhi',
            ticketCategories: [{ id: 'ga', name: 'GA', price: 999 }, { id: 'vip', name: 'VIP', price: 2499 }],
        });
        const user = (id, n, d = {}) => db.collection('users').doc(id).set({ name: `${id[0].toUpperCase()}${id.slice(1)} Test`, phone: `+9190000000${n}`, phoneVerified: true, ...d });
        await user('riya', '01');
        await user('aman', '02');
        await user('kabir', '03');
        await user('bought', '04');
        await user('nonum', '05', { phoneVerified: false });
        await user('off', '06', { channelPrefs: { whatsapp: false } });
        await user('stop', '07');
        await user('fresh', '08');
        await db.collection('creator_contacts').doc(contactIdFor('+919000000007')).set({ whatsappOptOut: { at: '2026-12-01', via: 'STOP' } });
        const left = (uid, min, items = [{ id: 'ga', name: 'GA', count: 2 }]) => db.collection('checkout_left').doc(`show_${uid}`).set({ eventId: 'show', uid, items, subtotal: 1998, step: 'review', at: ago(min), firstAt: ago(min) });
        await left('riya', 90);
        await left('bought', 90);
        await left('nonum', 90);
        await left('off', 90);
        await left('stop', 90);
        await left('fresh', 10);
        const order = (id, d) => db.collection('ticket_orders').doc(id).set({ eventId: 'show', items: [{ id: 'vip', name: 'VIP', count: 1, price: 2499 }], totalAmount: 2499, ...d });
        // Aman opened the payment window two hours ago and never paid; Kabir is paying this minute.
        await order('o-aman', { userId: 'aman', customerName: 'Aman Test', customerPhone: '+919000000002', status: 'awaiting_payment', createdAt: ago(135), holdUntil: ago(120), gatewayOrderId: 'order_aman' });
        await order('o-kabir', { userId: 'kabir', customerName: 'Kabir Test', customerPhone: '+919000000003', status: 'awaiting_payment', createdAt: ago(5), holdUntil: ago(-10), gatewayOrderId: 'order_kabir' });
        await order('o-bought', { userId: 'bought', customerName: 'Bought Test', customerPhone: '+919000000004', status: 'dispatched', createdAt: ago(60) });
    });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); setApprovedTemplatesForTests([]); });

    const call = async (action, body = {}, deps) => {
        const res = { status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
        await handleLeftAction(action, { body: { eventId: 'show', ...body } }, res, { db, actor: { actorEmail: 'team@example.com' } }, deps);
        return res;
    };
    const jobs = () => [...db.store.entries()].filter(([k]) => k.startsWith('outreach_queue/')).map(([, v]) => v);

    it('lists people who saw the price or opened payment, and nobody who booked, is paying, or can’t be messaged', async () => {
        const { data } = await call('left-booking-list');
        expect(data.people.map(p => [p.name, p.stage, p.picked])).toEqual([
            ['Riya Test', 'summary', '2× GA'],
            ['Aman Test', 'payment', '1× VIP'],
        ]);
        expect(data.skipped).toEqual({ noNumber: 1, whatsappOff: 1, optedOut: 1 });
        // Kabir is paying, and "fresh" stopped ten minutes ago.
        expect(data.booking).toBe(2);
        expect(data.live).toBe(true);
        expect(data.auto.on).toBe(false);
        expect(jobs()).toHaveLength(0);
    });

    it('sends one reminder each with what they picked, and never a second one', async () => {
        const first = await call('left-booking-send', { keys: ['919000000001', '919000000002', '919000000004', '919999999999'] });
        expect(first.data).toMatchObject({ queued: 2, skipped: { already: 0, notListed: 2, paid: 0 } });
        const byPhone = Object.fromEntries(jobs().map(j => [j.data.phone, j.data]));
        expect(byPhone['+919000000001']).toMatchObject({ template: LEFT_TEMPLATE, eventId: 'show', bodyParams: ['Riya', 'Nightshift', expect.stringContaining('8:00 PM'), 'The Warehouse, Delhi', '2× GA'] });
        expect(byPhone['+919000000001'].buttons[0]).toEqual({ index: 0, param: 'show' });
        expect(byPhone['+919000000002'].bodyParams[4]).toBe('1× VIP');
        const again = await call('left-booking-send', { keys: ['919000000001', '919000000002'] });
        expect(again.data).toMatchObject({ queued: 0, skipped: { already: 2 } });
        expect(jobs()).toHaveLength(2);
        expect((await call('left-booking-list')).data.people.map(p => p.told)).toEqual(['queued', 'queued']);
        expect(fetch.mock.calls.some(([u]) => String(u).includes('facebook.com'))).toBe(false);
    });

    it('asks Razorpay first about someone who opened payment: a payment that went through gets its ticket, not a reminder', async () => {
        const settle = vi.fn(async () => true);
        const paidCheck = vi.fn(async (id) => (id === 'order_aman' ? { id: 'pay_1' } : null));
        const res = await call('left-booking-send', { keys: ['919000000001', '919000000002'] }, { paidCheck, settle });
        expect(res.data).toMatchObject({ queued: 1, skipped: { paid: 1 } });
        expect(settle).toHaveBeenCalledWith(db, 'order_aman', 'pay_1');
        expect(jobs().map(j => j.data.phone)).toEqual(['+919000000001']);
    });

    it('sends nothing until Meta approves the message, or once sales have closed', async () => {
        setApprovedTemplatesForTests([]);
        expect((await call('left-booking-send', { keys: ['919000000001'] })).code).toBe(409);
        setApprovedTemplatesForTests([LEFT_TEMPLATE]);
        await db.collection('upcoming_events').doc('show').update({ salesPaused: true });
        expect((await call('left-booking-send', { keys: ['919000000001'] })).code).toBe(409);
        expect(jobs()).toHaveLength(0);
    });

    it('goes by itself only where the team switched it on, an hour after someone left, in the daytime', async () => {
        expect(await runLeftReminders({ db, now: Date.now(), paidCheck: null })).toEqual({ events: 0, queued: 0 });
        expect((await call('left-booking-auto', { on: true })).data.auto.on).toBe(true);
        // Ten at night in India: it waits for the morning.
        expect((await runLeftReminders({ db, now: Date.parse('2027-01-02T16:30:00Z'), paidCheck: null })).queued).toBe(0);
        expect(await runLeftReminders({ db, now: Date.now(), paidCheck: null })).toEqual({ events: 1, queued: 2 });
        expect(jobs().every(j => j.createdBy === 'Sent by itself')).toBe(true);
        // A second run, and a second show the same day, send them nothing more.
        expect((await runLeftReminders({ db, now: Date.now(), paidCheck: null })).queued).toBe(0);
        await db.collection('upcoming_events').doc('other').set({ title: 'Other', isTicketed: true, date: '2027-01-25', city: 'Delhi', ticketCategories: [{ id: 'ga', name: 'GA', price: 500 }] });
        await db.collection('ticket_left_settings').doc('other').set({ auto: true });
        await db.collection('checkout_left').doc('other_riya').set({ eventId: 'other', uid: 'riya', items: [{ id: 'ga', name: 'GA', count: 1 }], subtotal: 500, at: ago(90) });
        expect((await runLeftReminders({ db, now: Date.now(), paidCheck: null })).queued).toBe(0);
        expect(jobs()).toHaveLength(2);
    });

    it('doesn’t go by itself about something from days ago', async () => {
        await call('left-booking-auto', { on: true });
        await db.collection('checkout_left').doc('show_riya').update({ at: ago(60 * 72) });
        await db.collection('ticket_orders').doc('o-aman').update({ holdUntil: ago(60 * 72) });
        expect((await runLeftReminders({ db, now: Date.now(), paidCheck: null })).queued).toBe(0);
    });

    it('keeps what a signed-in person picked at the price, priced by the server, and forgets it when they book', async () => {
        expect(await recordLeft(db, { eventId: 'show', items: [{ id: 'ga', count: 2 }] }, null)).toMatchObject({ saved: false });
        expect(await recordLeft(db, { eventId: 'nope', items: [{ id: 'ga', count: 2 }] }, { uid: 'kabir' })).toMatchObject({ saved: false });
        expect(await recordLeft(db, { eventId: 'show', items: [{ id: 'made-up', count: 2 }] }, { uid: 'kabir' })).toMatchObject({ saved: false });
        expect(await recordLeft(db, { eventId: 'show', items: [{ id: 'vip', count: 1 }, { id: 'ga', count: 1 }], step: 'review' }, { uid: 'kabir' })).toMatchObject({ saved: true });
        expect(db.store.get('checkout_left/show_kabir')).toMatchObject({ uid: 'kabir', eventId: 'show', subtotal: 3498, step: 'review', items: [{ id: 'vip', name: 'VIP', count: 1 }, { id: 'ga', name: 'GA', count: 1 }] });
        await forgetLeft(db, 'show', 'kabir');
        expect(db.store.has('checkout_left/show_kabir')).toBe(false);
    });

    it('deletes what people picked after 30 days', async () => {
        await db.collection('checkout_left').doc('show_old').set({ eventId: 'show', uid: 'old', at: ago(60 * 24 * 31) });
        expect(await cleanLeft(db, Date.now())).toBe(1);
        expect(db.store.has('checkout_left/show_old')).toBe(false);
        expect(db.store.has('checkout_left/show_riya')).toBe(true);
    });

    it('counts one person once when they both saw the price and opened payment', async () => {
        await db.collection('checkout_left').doc('show_aman').set({ eventId: 'show', uid: 'aman', items: [{ id: 'ga', name: 'GA', count: 4 }], subtotal: 3996, at: ago(140) });
        const event = { id: 'show', ...db.store.get('upcoming_events/show') };
        const { people } = await leftAudience(db, event, Date.now());
        const aman = people.filter(p => p.uid === 'aman');
        expect(aman).toHaveLength(1);
        // The later step is what they're reminded about.
        expect(aman[0]).toMatchObject({ stage: 'payment', gatewayOrderIds: ['order_aman'] });
        expect(pickedLine(aman[0].items)).toBe('1× VIP');
    });

    it('has a job id per person per show and a template with every blank filled', () => {
        expect(leftJobId('show', '+91 90000 00001')).toBe('leftbooking_show_919000000001');
        const t = TEMPLATES.find(x => x.name === LEFT_TEMPLATE);
        expect(t.category).toBe('MARKETING');
        expect(t.samples).toHaveLength(5);
        expect(new Set(t.body.match(/\{\{\d\}\}/g)).size).toBe(5);
        expect(t.buttons.map(b => b.type)).toEqual(['URL', 'QUICK_REPLY']);
        // A payment can still be on its way, so the message never says nothing was charged.
        expect(t.body).not.toMatch(/charged|paid|payment/i);
    });
});
