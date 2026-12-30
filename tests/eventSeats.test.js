import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../api/_lib/notify.js', () => ({
    notify: vi.fn(async () => ({ email: { status: 'sent' }, whatsapp: { status: 'sent' }, push: { status: 'skipped' } })),
}));

import { FakeFirestore } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { notify } from '../api/_lib/notify.js';
import { _internal } from '../api/_lib/passes.js';
import { issuedLines } from '../api/_lib/eventSeats.js';
import { createSheet, SHEET_ACTIONS } from '../api/_lib/ticketSheets.js';
import { issueTickets } from '../api/_lib/tickets.js';
import { computeAvailability } from '../src/lib/ticketing.js';
import { linesFromPasses, passTickets, groupLines } from '../src/lib/eventTickets.js';

/* Tickets sent from campaigns and made on sheets come out of the event's ticket sale. */

const staff = { staff: true, email: 'team@newbi.live' };
const act = (name, body, caller = staff) => _internal.actions[name](db, body, caller);
let db;
beforeEach(() => {
    vi.stubEnv('LINK_SIGNING_SECRET', 'test-secret');
    db = new FakeFirestore({
        'upcoming_events/e1': { title: 'Big Night', date: '2027-02-01', isTicketed: true, ticketCapacity: 5, ticketCategories: [{ id: 'ga', name: 'GA', price: 500 }, { id: 'vip', name: 'VIP', price: 900, capacity: 2 }] },
        'campaigns/c1': { title: 'Creators', eventId: 'e1' },
        'campaigns/c2': { title: 'No event yet' },
        ...Object.fromEntries([1, 2, 3].map(i => [`creators/k${i}`, { uid: `u${i}`, name: `Creator ${i}`, email: `k${i}@example.com`, shortlistedCampaigns: ['c1', 'c2'] }])),
    });
    setDbForTests(db);
    vi.mocked(notify).mockClear();
});
afterEach(() => { vi.unstubAllEnvs(); setDbForTests(null); });

const passes = () => Object.values(db.dump('passes'));
const seats = async () => computeAvailability({ id: 'e1', ...db.store.get('upcoming_events/e1') }, [], new Date(), await issuedLines(db, 'e1'));
const byHand = (items, over = {}) => issueTickets(db, { eventId: 'e1', customer: { name: 'Riya' }, items, ...over }, { makePass: async () => {} });

describe('campaign tickets and the ticket sale', () => {
    it('take seats from the event, and are not counted as sales', async () => {
        await act('issue-campaign', { campaignId: 'c1', creatorIds: ['k1'], qty: 2, tier: 'vip' });
        const a = await seats();
        expect(a.total).toMatchObject({ issued: 2, held: 2, sold: 0, remaining: 3 });
        expect(a.tiers.vip).toMatchObject({ issued: 2, remaining: 0, revenue: 0 });
        await expect(byHand([{ id: 'vip', count: 1 }])).rejects.toMatchObject({ code: 'SOLD_OUT' });
        await byHand([{ id: 'ga', count: 3 }]);
        await expect(byHand([{ id: 'ga', count: 1 }])).rejects.toMatchObject({ code: 'SOLD_OUT' });
    });

    it('are refused when the event is full, unless the team says to go over', async () => {
        await byHand([{ id: 'ga', count: 4 }]);
        const res = await act('issue-campaign', { campaignId: 'c1', creatorIds: ['k1'], qty: 2 });
        expect(res.results[0]).toMatchObject({ outcome: 'failed', code: 'SOLD_OUT', error: 'Only 1 ticket is left for this event.' });
        expect(passes()).toHaveLength(0);
        expect(notify).not.toHaveBeenCalled();
        const over = await act('issue-campaign', { campaignId: 'c1', creatorIds: ['k1'], qty: 2, allowOver: true });
        expect(over.results[0].outcome).toBe('issued');
    });

    it('give the seat back when revoked, and check room for a bigger count', async () => {
        const { results: [{ ref }] } = await act('issue-campaign', { campaignId: 'c1', creatorIds: ['k1'], qty: 2 });
        await byHand([{ id: 'ga', count: 3 }]);
        await expect(act('retier', { ref, qty: 3 })).rejects.toMatchObject({ code: 'SOLD_OUT' });
        // Its own seats don't count against it.
        await expect(act('retier', { ref, tier: 'VIP' })).resolves.toMatchObject({ outcome: 'updated' });
        await act('revoke', { ref });
        expect((await seats()).total.issued).toBe(0);
    });

    it('record passes handed over in person even when full', async () => {
        await byHand([{ id: 'ga', count: 5 }]);
        const res = await act('issue-campaign', { campaignId: 'c1', creatorIds: ['k1'], kind: 'inperson', qty: 1 });
        expect(res.results[0].outcome).toBe('issued');
        expect((await seats()).total.issued).toBe(1);
    });

    it('join the sale when their campaign is linked later, without the tickets being changed', async () => {
        const { results: [{ ref }] } = await act('issue-campaign', { campaignId: 'c2', creatorIds: ['k1'], qty: 2 });
        expect((await seats()).total.issued).toBe(0);
        const before = JSON.stringify(db.store.get(`passes/${ref}`));
        expect(await act('checkin', { code: ref, eventId: 'e1' })).toMatchObject({ valid: false, reason: 'wrong_event' });
        await db.collection('campaigns').doc('c2').update({ eventId: 'e1' });
        expect((await seats()).total.issued).toBe(2);
        expect(JSON.stringify(db.store.get(`passes/${ref}`))).toBe(before);
        expect(await act('checkin', { code: ref, eventId: 'e1' })).toMatchObject({ valid: true, reason: 'admitted' });
    });

    it('stay with the event they were sent for when the campaign moves to another', async () => {
        await act('issue-campaign', { campaignId: 'c1', creatorIds: ['k1'], qty: 2 });
        await db.collection('campaigns').doc('c1').update({ eventId: 'e2' });
        expect((await seats()).total.issued).toBe(2);
        expect(await issuedLines(db, 'e2')).toEqual([]);
    });
});

describe('ticket sheets and the ticket sale', () => {
    const make = (count, over = {}) => createSheet(db, { eventId: 'e1', rows: [{ name: 'College POC', tierId: 'ga', count }], ...over });

    it('take seats, refuse to go over, and give back what is cancelled but not what was scanned', async () => {
        const { sheetId } = await make(4);
        expect((await seats()).total).toMatchObject({ issued: 4, remaining: 1 });
        await expect(make(2)).rejects.toMatchObject({ code: 'SOLD_OUT' });
        expect(Object.keys(db.dump('ticket_sheets'))).toHaveLength(1);
        await act('checkin', { code: passes()[0].ref, eventId: 'e1' });
        await SHEET_ACTIONS['sheet-cancel'](db, { sheetId }, staff);
        expect((await seats()).total.issued).toBe(1);
        // The admin counts the same from the passes themselves.
        expect(linesFromPasses(passes(), 'e1').reduce((a, l) => a + l.count, 0)).toBe(1);
    });

    it('count a campaign sheet once', async () => {
        await createSheet(db, { campaignId: 'c1', rows: [{ name: 'College POC', category: 'GA', count: 2 }] });
        expect((await seats()).total.issued).toBe(2);
    });
});

describe('what counts', () => {
    it('leaves out partner tickets, revoked ones, and other sources', () => {
        expect(passTickets({ source: 'campaign', qty: 2, qr: false, externalTicket: { kind: 'link' } })).toBe(0);
        expect(passTickets({ source: 'campaign', qty: 2, status: 'revoked' })).toBe(0);
        expect(passTickets({ source: 'order', qty: 2 })).toBe(0);
        expect(passTickets({ source: 'campaign', qty: 1, inPerson: 1, qr: true })).toBe(2);
        expect(passTickets({ source: 'sheet', qty: 4, sheetTickets: 2 })).toBe(2);
    });

    it('groups by campaign and sheet', () => {
        const lines = linesFromPasses([
            { source: 'campaign', sourceId: 'c1', eventId: 'e1', campaignTitle: 'Creators', qty: 2, status: 'checked_in' },
            { source: 'campaign', sourceId: 'c1', eventId: 'e1', campaignTitle: 'Creators', qty: 1 },
            { source: 'sheet', sourceId: 'e1', sheetId: 's1', sheetTitle: 'POCs', eventId: 'e1', sheetTickets: 1, qty: 1 },
        ], 'e1');
        expect(groupLines(lines)).toEqual([
            expect.objectContaining({ label: 'Creators', campaignId: 'c1', count: 3, checkedIn: 2 }),
            expect.objectContaining({ label: 'POCs', campaignId: null, count: 1, checkedIn: 0 }),
        ]);
    });
});
