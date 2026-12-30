import { describe, it, expect } from 'vitest';
import { computeAvailability, isIssuedOrder } from '../src/lib/ticketing.js';
import { buildIssuedRows, issuedSpec, issuedTotals } from '../src/components/admin/ticketing/issued.js';

const order = (over) => ({ id: 'o', status: 'dispatched', bookingRef: 'NB-1', customerName: 'Asha', items: [{ id: 'g', name: 'GA', count: 2, price: 500 }], totalAmount: 1000, ...over });
const coupon = (total) => order({ totalAmount: total, discount: 1000 - total, appliedCoupon: { code: 'X' } });

describe('issued, not sold', () => {
    it('is a free order, or a coupon for more than 99% off', () => {
        expect(isIssuedOrder(order())).toBe(false);
        expect(isIssuedOrder(order({ totalAmount: 0 }))).toBe(true);
        expect(isIssuedOrder(coupon(5))).toBe(true);
        expect(isIssuedOrder(coupon(10))).toBe(false); // exactly 99%
        expect(isIssuedOrder(order({ totalAmount: 5 }))).toBe(false); // no coupon: a price the team typed
    });
    it('leaves unpaid orders, trips and orders without an amount alone', () => {
        expect(isIssuedOrder({ ...coupon(5), status: 'pending' })).toBe(false);
        expect(isIssuedOrder(order({ totalAmount: 0, saleKind: 'trip' }))).toBe(false);
        expect(isIssuedOrder(order({ totalAmount: undefined }))).toBe(false);
    });
    it('takes seats without counting as sold', () => {
        const ev = { ticketCategories: [{ id: 'g', name: 'GA', price: 500, capacity: 10 }], ticketCapacity: 10 };
        const a = computeAvailability(ev, [order(), order({ totalAmount: 0 })], new Date(), [{ tier: 'GA', count: 3 }]);
        expect(a.total).toMatchObject({ sold: 2, issued: 5, held: 7, remaining: 3 });
        expect(a.tiers.g).toMatchObject({ sold: 2, issued: 5, remaining: 3, revenue: 1000 });
    });
});

describe('the issued list', () => {
    const sheet = (ref, seq, count, over) => ({ ref, source: 'sheet', eventId: 'e', sheetId: 's', sheetRow: 0, sheetSeq: seq, sheetTitle: 'POCs', holderName: 'Red Bull', tier: 'GA', sheetTickets: count, qty: count, status: 'issued', ...over });
    const passes = [
        sheet('B', 2, 4), sheet('A', 1, 4, { status: 'checked_in' }), sheet('C', 3, 2), sheet('D', 4, 9, { status: 'revoked' }),
        { ref: 'K', source: 'campaign', sourceId: 'c', campaignTitle: 'Launch', holderName: 'Riya', qty: 2, status: 'issued' },
        { ref: 'Z', source: 'campaign', sourceId: 'c', eventId: 'other', holderName: 'Elsewhere', qty: 1, status: 'issued' },
        { ref: 'NB-1', source: 'order', sourceId: 'o', eventId: 'e', qty: 2, status: 'issued' },
    ];
    const rows = buildIssuedRows({ eventId: 'e', orders: [order(), order({ id: 'f', totalAmount: 0 }), order({ id: 'r', totalAmount: 0, status: 'rejected' })], passes, campaignIds: ['c'] });

    it('puts a sheet row’s QRs together with their total', () => {
        const r = rows.find(x => x.source === 'sheet');
        expect(r).toMatchObject({ name: 'Red Bull', tickets: 10, checkedIn: 4 });
        expect(r.links.map(l => [l.code, l.count])).toEqual([['A', 4], ['B', 4], ['C', 2]]);
    });
    it('has creator tickets and free orders, and nothing sold, cancelled or for another event', () => {
        expect(rows).toHaveLength(3);
        expect(issuedTotals(rows)).toEqual({ all: 14, sheet: 10, campaign: 2, free: 2 });
    });
    it('makes a sheet with a line per QR and a tab of totals', () => {
        const spec = issuedSpec({ title: 'Show' }, rows);
        expect(spec.rows).toHaveLength(5);
        expect(spec.rows.find(r => r.code === 'C')).toMatchObject({ qr: '3 of 3', count: 2, total: 10, url: 'https://app.newbi.live/p/C' });
        expect(spec.sheets[0].rows.find(r => r.name === 'Red Bull')).toMatchObject({ tickets: 10, qrs: 3 });
    });
});
