import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { TRIP_ACTIONS, setTripStorageForTests } from '../api/_lib/trips.js';
import { getPublicFeed } from '../api/_lib/publicFeed.js';
import { eventSaleState, withoutTrips } from '../src/lib/ticketing.js';

/* Ghumi Ghumi trips live in their own section, with their own actions. */

const soon = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
const later = new Date(Date.now() + 34 * 86400000).toISOString().slice(0, 10);
const trip = (extra) => ({ saleKind: 'trip', isTicketed: true, title: 'Manali × Kasol', date: soon, endDate: soon, draft: false, isHidden: false, listed: true, createdIn: 'ghumi', ...extra });
const order = (extra) => ({ saleKind: 'trip', eventId: 'b', status: 'dispatched', totalAmount: 5000, amountPaid: 5000, balanceDue: 0, items: [{ id: 'a', name: 'Triple', count: 1 }], ...extra });
const as = (role) => ({ role: async () => role });
const run = (db, what, eventId = 'a', role = 'ghumi_admin') => TRIP_ACTIONS['ghumi-trip-do'](db, { eventId, do: what }, { email: 'team@test.in' }, as(role));

let db;
let deleted;
beforeEach(() => {
    deleted = [];
    setTripStorageForTests({ deleteFiles: async ({ prefix }) => { deleted.push(prefix); } });
    db = new FakeFirestore({
        'upcoming_events/a': trip({ tripGroup: 'a' }),
        'upcoming_events/b': trip({ tripGroup: 'a', date: later }),
        'upcoming_events/show': { title: 'Show', date: soon, isTicketed: true },
    });
});
const ev = async (id) => (await db.collection('upcoming_events').doc(id).get()).data();

describe('trips among events', () => {
    it('lists trips on the website Upcoming, but keeps them out of the admin’s event lists', async () => {
        expect((await getPublicFeed(db)).events.map(e => e.id).sort()).toEqual(['a', 'b', 'show']);
        await run(db, 'hide');
        expect((await getPublicFeed(db)).events.map(e => e.id)).toEqual(['show']);
        expect(withoutTrips([trip(), { id: 'show' }])).toEqual([{ id: 'show' }]);
        expect(withoutTrips(undefined)).toEqual([]);
    });
});

describe('trip actions', () => {
    it('only the Ghumi Ghumi team and Newbi admins, and only on trips', async () => {
        await expect(run(db, 'pin', 'a', 'content_admin')).rejects.toMatchObject({ status: 403 });
        await expect(run(db, 'delete', 'show')).rejects.toMatchObject({ code: 'NOT_FOUND' });
        await expect(run(db, 'constructor')).rejects.toMatchObject({ code: 'VALIDATION' });
    });
    it('pins, hides, pauses and unlists every date, from any of them', async () => {
        await run(db, 'pin', 'b'); await run(db, 'pause', 'b'); await run(db, 'unlist', 'b'); await run(db, 'hide', 'b');
        for (const id of ['a', 'b']) expect(await ev(id)).toMatchObject({ isPinned: true, salesPaused: true, listed: false, isHidden: true, hiddenByTeam: true });
        await run(db, 'resume');
        expect(eventSaleState(await ev('a')).state).toBe('paused'); // hidden: still can't be booked
        await run(db, 'show');
        expect(await ev('a')).toMatchObject({ isHidden: false, hiddenByTeam: false });
        expect(eventSaleState(await ev('a')).state).toBe('open');
        expect(await ev('show')).not.toHaveProperty('isPinned');
    });
    it('keeps a hidden, pinned trip that way through an edit, new dates included', async () => {
        await run(db, 'hide'); await run(db, 'pin');
        const third = new Date(Date.now() + 50 * 86400000).toISOString().slice(0, 10);
        await TRIP_ACTIONS['ghumi-trip-save'](db, { eventId: 'a', data: { title: 'New name', date: soon }, departures: [{ id: 'b', date: later }, { date: third }] }, { email: 't@t.in' }, as('ghumi_admin'));
        const all = (await db.collection('upcoming_events').where('tripGroup', '==', 'a').get()).docs.map(d => d.data());
        expect(all).toHaveLength(3);
        all.forEach(e => expect(e).toMatchObject({ title: 'New name', isHidden: true, hiddenByTeam: true, isPinned: true }));
    });
    it('will not publish a draft from the menu', async () => {
        await db.collection('upcoming_events').doc('d').set(trip({ draft: true, isHidden: true, salesPaused: true }));
        await expect(run(db, 'resume', 'd')).rejects.toMatchObject({ code: 'DRAFT' });
    });
    it('duplicates as one hidden draft with no bookings or dates tied to it', async () => {
        const { eventId } = await run(db, 'duplicate', 'b');
        const copy = await ev(eventId);
        expect(copy).toMatchObject({ title: 'Manali × Kasol (copy)', date: soon, draft: true, isHidden: true, salesPaused: true, saleKind: 'trip' });
        expect(copy).not.toHaveProperty('tripGroup');
    });
    it('refuses to delete a trip with a booking on any date, or a payment in progress', async () => {
        await db.collection('ticket_orders').doc('o1').set(order());
        await expect(run(db, 'delete', 'a')).rejects.toMatchObject({ code: 'HAS_BOOKINGS' });
        await db.collection('ticket_orders').doc('o1').set(order({ status: 'awaiting_payment', amountPaid: 0, holdUntil: new Date(Date.now() + 60000).toISOString() }));
        await expect(run(db, 'delete', 'a')).rejects.toMatchObject({ code: 'PAYING' });
        expect(await ev('a')).toBeTruthy();
    });
    it('deletes every date, keeps cancelled orders and removes their traveller IDs', async () => {
        await db.collection('ticket_orders').doc('o1').set(order({ status: 'rejected', cancelledAt: '2026-12-20T00:00:00Z' }));
        await db.collection('ticket_orders').doc('o1').collection('private').doc('travellers').set({ travellers: [{ name: 'Riya' }] });
        expect(await run(db, 'delete', 'b')).toMatchObject({ dates: 2 });
        expect(await ev('a')).toBeUndefined(); expect(await ev('b')).toBeUndefined(); expect(await ev('show')).toBeTruthy();
        expect((await db.collection('ticket_orders').doc('o1').get()).data().detailsPurgedAt).toBeTruthy();
        expect((await db.collection('ticket_orders').doc('o1').collection('private').doc('travellers').get()).exists).toBe(false);
        expect(deleted).toEqual(['trip-ids/o1/']);
    });
});
