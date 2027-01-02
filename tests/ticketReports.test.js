import { describe, expect, it } from 'vitest';
import { daysToGo, lastWeek, ticketHeadline, ticketHighlights, ticketPace, ticketSeries, ticketShare, ticketSummary, ticketsOver } from '../src/lib/clientDashboard.js';

const NOW = new Date('2026-12-21T06:00:00Z');
const EVENT = { id: 'e', title: 'Show', date: '2026-12-31', ticketCategories: [{ id: 'g', name: 'General', price: 500, capacity: 100 }, { id: 'v', name: 'VIP', price: 2000, capacity: 20 }] };
const order = (createdAt, count = 2, extra = {}) => ({ status: 'confirmed', totalAmount: 500 * count, items: [{ id: 'g', name: 'General', count, price: 500 }], createdAt, ...extra });
const daily = (from, n, count) => Array.from({ length: n }, (_, i) => order(new Date(Date.parse(`${from}T14:00:00Z`) + i * 86400000).toISOString(), count));

describe('a ticket sales report', () => {
    it('splits sales by India’s day and hour, and leaves hand-made tickets out of the times', () => {
        // 8 pm UTC on Saturday the 19th is 1:30 am on Sunday in India.
        const s = ticketSummary(EVENT, [order('2026-12-19T20:00:00Z'), order('2026-12-20T14:00:00Z', 5), order('2026-12-20T05:00:00Z', 1, { source: 'manual' })], NOW);
        expect(s.splits.weekday.filter(d => d.tickets).map(d => [d.name, d.tickets])).toEqual([['Sunday', 7]]);
        expect(s.splits.time.filter(d => d.tickets).map(d => [d.name, d.tickets])).toEqual([['Evening', 5], ['After midnight', 2]]);
        expect(s.splits.size.map(d => d.bookings)).toEqual([1, 1, 0, 1]);
        expect(s.days).toEqual([{ date: '2026-12-20', tickets: 8, amount: 4000, bookings: 3 }]);
    });
    it('keeps free tickets out of every split, and never carries a buyer', () => {
        const s = ticketSummary(EVENT, [order('2026-12-20T14:00:00Z', 3, { totalAmount: 0, customerName: 'Buyer Person', customerPhone: '+917777777777' })], NOW);
        expect(s).toMatchObject({ sold: 0, free: 3, bookings: 0 });
        expect(s.splits.size.every(d => d.bookings === 0)).toBe(true);
        expect(JSON.stringify(s)).not.toMatch(/Buyer|7777777/);
        expect(ticketHeadline(s)).toBe('3 free tickets have gone out.');
    });
    it('counts campaign tickets and ticket sheets against what is left', () => {
        const s = ticketSummary(EVENT, [order('2026-12-20T14:00:00Z', 10)], NOW, [{ tierId: 'g', tier: 'General', count: 30 }]);
        expect(s).toMatchObject({ sold: 10, left: 80, capacity: 120, waiting: 0 });
        expect(s.tiers.map(t => t.left)).toEqual([60, 20]);
    });
    it('compares full weeks only, and only when the sale is old enough', () => {
        const old = ticketSummary(EVENT, [...daily('2026-12-07', 7, 1), ...daily('2026-12-14', 7, 2), order('2026-12-21T05:00:00Z', 9)], NOW);
        expect(lastWeek(old)).toEqual({ tickets: 14, perDay: 2, change: 100 });
        expect(ticketPace(old)).toEqual({ left: 90, days: 10, now: 2, need: 9 });
        expect(lastWeek(ticketSummary(EVENT, daily('2026-12-14', 7, 2), NOW)).change).toBe(null);
        expect(lastWeek(ticketSummary(EVENT, daily('2026-12-18', 3, 2), NOW))).toBe(null);
    });
    it('says where things stand before, on and after the day', () => {
        const at = (now, extra = {}, more = {}) => ticketSummary({ ...EVENT, ...extra }, [order('2026-12-10T14:00:00Z', 2, more)], new Date(now));
        expect(ticketHeadline(at(NOW))).toBe('You’ve sold 2 tickets, with 10 days to go.');
        expect(ticketHeadline(at('2026-12-30T06:00:00Z'))).toBe('You’ve sold 2 tickets, with 1 day to go.');
        expect(ticketHeadline(at('2026-12-31T06:00:00Z'))).toBe('You’ve sold 2 tickets, and it’s today.');
        expect(ticketHeadline(at('2027-01-02T06:00:00Z'))).toBe('You sold 2 tickets and collected ₹1,000.');
        expect(ticketHeadline(at(NOW, { date: '' }))).toBe('You’ve sold 2 tickets so far.');
        expect(ticketHeadline(ticketSummary(EVENT, [], NOW))).toBe('No tickets sold yet.');
        // On for three days: not over on the second.
        const second = at('2027-01-01T06:00:00Z', { endDate: '2027-01-02' });
        expect([ticketsOver(second), daysToGo(second), ticketPace(second)]).toEqual([false, null, null]);
    });
    it('shows who came once it is over and tickets were scanned', () => {
        const s = (more) => ticketSummary(EVENT, [order('2026-12-10T14:00:00Z', 3, more), order('2026-12-10T14:00:00Z', 1)], new Date('2027-01-02T06:00:00Z'));
        expect(ticketShare(s({ status: 'attended' }))).toEqual({ kind: 'came', lit: 75 });
        expect(ticketShare(s({}))).toEqual({ kind: 'sold', lit: 3 });
    });
    it('draws quiet days up to today, and stops at the last sale once it is over', () => {
        const orders = [order('2026-12-18T10:00:00Z'), order('2026-12-19T10:00:00Z')];
        expect(ticketSeries(ticketSummary(EVENT, orders, NOW), 'tickets').points.map(p => p.value)).toEqual([2, 2, 0, 0]);
        expect(ticketSeries(ticketSummary(EVENT, orders, new Date('2027-01-05T06:00:00Z')), 'tickets').points).toHaveLength(2);
        expect(ticketSeries(ticketSummary(EVENT, [], NOW), 'tickets').points).toEqual([]);
    });
    it('says nothing stood out while there is little to go on, and never claims a tie', () => {
        expect(ticketHighlights(ticketSummary(EVENT, [order('2026-12-18T10:00:00Z')], NOW))).toEqual([]);
        const even = ticketHighlights(ticketSummary(EVENT, daily('2026-12-10', 6, 4), NOW));
        expect(even.map(h => h.id)).not.toContain('day');
        const low = ticketHighlights(ticketSummary(EVENT, [...daily('2026-12-10', 6, 15)], NOW));
        expect(low[0]).toMatchObject({ id: 'low', title: 'General is nearly gone', text: '10 tickets left of 100.' });
    });
});
