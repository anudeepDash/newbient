import { describe, it, expect } from 'vitest';
import { buildCheckInRows, checkInSummary, eventCheckInDays, defaultCheckInDay, isInOn } from '../src/components/admin/ticketing/checkins.js';
import { attendeeSpec } from '../src/components/admin/ticketing/exports.js';
import { eventLastDay } from '../src/lib/ticketSegments.js';

/* Who came in at an event over two days: bought tickets, guestlist, ticket sheets and creator tickets. */

const D1 = '2026-12-19';
const D2 = '2026-12-20';
const at = (day, hhmm = '20:00') => new Date(`${day}T${hhmm}:00+05:30`).toISOString();

const event = {
    id: 'ev1', date: D1, isTicketed: true,
    ticketCategories: [{ id: 'd1', name: 'GA – Day 1', price: 0 }, { id: 'd2', name: 'GA – Day 2', price: 0 }, { id: 'sp', name: 'Season Pass', price: 0 }],
};

const orders = [
    { id: 'o1', eventId: 'ev1', status: 'confirmed', bookingRef: 'NB-AAA111', items: [{ name: 'GA – Day 1', count: 2 }], attended: true, attendedAt: at(D1), scannedAt: at(D1) },
    { id: 'o2', eventId: 'ev1', status: 'confirmed', bookingRef: 'NB-BBB222', items: [{ name: 'GA – Day 1', count: 1 }] },
    { id: 'o3', eventId: 'ev1', status: 'rejected', bookingRef: 'NB-CCC333', items: [{ name: 'GA – Day 1', count: 1 }], attended: true },
];
const guestEntries = [
    { id: 'g1', _glId: 'ev1', status: 'approved', guestsCount: 2, attended: true, attendedAt: at(D2) },
];
const passes = [
    // Two ticket sheets: a Season Pass scanned on both days, and a day-1 QR scanned once.
    { ref: 'K7QM2XPA9Z', source: 'sheet', eventId: 'ev1', qty: 1, multiDay: true, days: [D1, D2], status: 'checked_in', checkedInAt: at(D2), checkIns: { [D1]: at(D1), [D2]: at(D2) } },
    { ref: 'H3RT5YPB2C', source: 'sheet', eventId: 'ev1', qty: 3, status: 'checked_in', checkedInAt: at(D1) },
    { ref: 'M4NB6VCX8Z', source: 'sheet', eventId: 'ev1', qty: 1, status: 'issued' },
    // A creator ticket scanned on day 1, and one cancelled.
    { ref: 'P9LK8JHG7F', source: 'campaign', eventId: 'ev1', qty: 1, multiDay: true, days: [D1, D2], status: 'checked_in', checkIns: { [D1]: at(D1) } },
    { ref: 'Q2WE3RTY4U', source: 'campaign', eventId: 'ev1', qty: 1, status: 'revoked' },
    // The QR pass behind order o2, scanned at the gate on day 2 (the order itself was never marked).
    { ref: 'NB-BBB222', source: 'order', sourceId: 'o2', eventId: 'ev1', qty: 1, status: 'checked_in', checkedInAt: at(D2) },
];

describe('check-ins for an event over two days', () => {
    const rows = buildCheckInRows({ orders, guestEntries, passes });
    const days = eventCheckInDays(event, rows, passes);

    it('lists every kind of ticket, without cancelled ones', () => {
        expect(rows.map(r => r.source).sort()).toEqual(['campaign', 'guestlist', 'order', 'order', 'sheet', 'sheet', 'sheet']);
        expect(rows.find(r => r.id === 'Q2WE3RTY4U')).toBeUndefined();
    });

    it('knows both days of the show', () => {
        expect(days).toEqual([D1, D2]);
    });

    it('counts everyone who came on any day, ticket sheets and creator tickets included', () => {
        const s = checkInSummary(rows, 'all', days);
        // orders 2 + 1, guests 2, sheets 1 + 3, creator 1
        expect(s.arrived).toBe(10);
        expect(s.expected).toBe(2 + 1 + 2 + 1 + 3 + 1 + 1);
        expect(s.bySource.sheet).toMatchObject({ in: 4, expected: 5 });
        expect(s.bySource.campaign).toMatchObject({ in: 1, expected: 1 });
        expect(s.bySource.order).toMatchObject({ in: 3, expected: 3 });
        expect(s.bySource.guestlist).toMatchObject({ in: 2, expected: 2 });
    });

    it('splits arrivals by day, so day 1 is not lost on day 2', () => {
        const s = checkInSummary(rows, 'all', days);
        expect(s.perDay).toEqual([{ day: D1, in: 2 + 1 + 3 + 1 }, { day: D2, in: 1 + 2 + 1 }]);
        expect(checkInSummary(rows, D1, days).arrived).toBe(7);
        expect(checkInSummary(rows, D2, days).arrived).toBe(4);
    });

    it('opens on today while the show runs, and on every day after', () => {
        expect(defaultCheckInDay(days, D2)).toBe(D2);
        expect(defaultCheckInDay(days, '2026-12-21')).toBe('all');
        expect(defaultCheckInDay([D1], D1)).toBe('all');
    });

    it('counts a QR scan of an order even when the order was not marked', () => {
        const o2 = rows.find(r => r.id === 'o2');
        expect(isInOn(o2, D2)).toBe(true);
        expect(o2.scanned).toBe(true);
    });

    it('puts the days and last scan in the all-tickets export', () => {
        const spec = attendeeSpec(event, orders, guestEntries, passes);
        const season = spec.rows.find(r => r.ref === 'K7QM2XPA9Z');
        expect(season.checkedIn).toBe('Yes');
        expect(season.inDays.split('; ')).toHaveLength(2);
        expect(spec.rows.find(r => r.ref === 'NB-BBB222')).toMatchObject({ checkedIn: 'Yes' });
        expect(spec.rows.find(r => r.ref === 'M4NB6VCX8Z')).toMatchObject({ checkedIn: 'No', inDays: '' });
    });
});

describe('when a show is over', () => {
    it('waits for the last numbered day before archiving', () => {
        expect(eventLastDay(event, event.ticketCategories)).toBe(D2);
        expect(eventLastDay({ date: D1 }, [{ name: 'GA' }])).toBe(D1);
        expect(eventLastDay({ date: D1, endDate: '2026-12-23' }, [])).toBe('2026-12-23');
    });
});

describe('passes let in again for another day', () => {
    // "Same QR, again" on the night of day 1: the day-1 scan moved to entryHistory, the pass is issued again.
    const restarted = { ref: 'R5TY7UIO9P', source: 'sheet', eventId: 'ev1', qty: 2, status: 'issued', checkedInAt: null,
        entryRound: 2, reentry: { label: 'Day 2', at: at(D1, '23:30') }, entryHistory: [{ round: 1, checkedInAt: at(D1) }] };
    // "New QR codes": the desk must send the new code, and day 1 still counts.
    const renewed = { ref: 'W8ER6TY4UI', qrCode: 'Z3XC5VB7NM', source: 'campaign', eventId: 'ev1', qty: 1, status: 'checked_in', checkedInAt: at(D2),
        entryRound: 2, reentry: { label: 'Day 2', at: at(D2, '09:00'), fresh: true }, entryHistory: [{ round: 1, code: 'W8ER6TY4UI', checkedInAt: at(D1) }] };
    // The order behind a restarted pass keeps its day-1 entry too.
    const order = { id: 'o9', eventId: 'ev1', status: 'confirmed', bookingRef: 'NB-RST999', items: [{ name: 'GA', count: 1 }], entryHistory: [{ round: 1, checkedInAt: at(D1) }] };
    const oneDay = { id: 'ev1', date: D1, ticketCategories: [{ id: 'ga', name: 'GA' }] };
    const passes = [restarted, renewed];
    const rows = buildCheckInRows({ orders: [order], passes });
    const days = eventCheckInDays(oneDay, rows, passes);

    it('keeps day 1 and adds the new day, even on a sale with no day tickets', () => {
        expect(days).toEqual([D1, D2]);
        const s = checkInSummary(rows, 'all', days);
        expect(s.perDay).toEqual([{ day: D1, in: 2 + 1 + 1 }, { day: D2, in: 1 }]);
    });

    it('shows a restarted pass as not in yet today', () => {
        expect(isInOn(rows.find(r => r.id === 'R5TY7UIO9P'), D2)).toBe(false);
        expect(isInOn(rows.find(r => r.id === 'o9'), D2)).toBe(false);
    });

    it('checks in with the new QR code', () => {
        expect(rows.find(r => r.id === 'W8ER6TY4UI').ref).toBe('Z3XC5VB7NM');
    });
});

describe('a pass let in again on day 2 after a day-2 scan', () => {
    it('does not invent a day 3, and keeps every day on the pass', async () => {
        const { passCheckInDays } = await import('../src/components/admin/ticketing/checkins.js');
        const p = { ref: 'T6YU8IOP2A', source: 'campaign', eventId: 'ev1', qty: 2, multiDay: true, days: [D1, D2], status: 'issued',
            reentry: { at: at(D2, '13:00') }, entryHistory: [{ checkedInAt: at(D1) }, { checkedInAt: at(D2, '12:00') }] };
        const rows = buildCheckInRows({ passes: [p] });
        expect(eventCheckInDays({ date: D1, ticketCategories: [{ name: 'GA' }] }, rows, [p])).toEqual([D1, D2]);
        expect(passCheckInDays(p)).toEqual([D1, D2]);
    });
});

describe('the scanned list', () => {
    it('knows when an order let in again was last scanned, and which ticket sheet a QR came from', () => {
        const o = { id: 'o5', eventId: 'ev1', status: 'confirmed', bookingRef: 'NB-HIS555', items: [{ name: 'GA', count: 1 }], entryHistory: [{ checkedInAt: at(D1, '21:15') }] };
        const p = { ref: 'B2NM4KL6JH', source: 'sheet', sheetId: 's1', eventId: 'ev1', qty: 1, status: 'checked_in', checkedInAt: at(D1, '20:05') };
        const rows = buildCheckInRows({ orders: [o], passes: [p], sheetTitles: { s1: 'Pinnaca x Plan A' } });
        expect(rows.find(r => r.id === 'o5')).toMatchObject({ checkedIn: true, at: at(D1, '21:15') });
        expect(rows.find(r => r.id === 'B2NM4KL6JH')).toMatchObject({ sheet: 'Pinnaca x Plan A' });
        expect(rows.find(r => r.id === 'B2NM4KL6JH').detail).toContain('Pinnaca x Plan A');
    });
});
