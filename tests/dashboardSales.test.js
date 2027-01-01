import { describe, it, expect } from 'vitest';
import { ticketsByDay, collectedByMonth } from '../src/components/admin/dashboard/sales.js';

const now = new Date(2027, 0, 10, 18);
const at = (d) => new Date(2027, 0, d, 12).toISOString();

describe('dashboard sales chart', () => {
    it('counts paid tickets on their day, and nothing else', () => {
        const order = (o) => ({ status: 'approved', items: [{ count: 2, price: 500 }], totalAmount: 1000, createdAt: at(10), ...o });
        const bars = ticketsByDay([
            order({}), order({ createdAt: at(8) }),
            order({ status: 'pending' }), order({ saleKind: 'trip' }), order({ totalAmount: 0 }), order({ createdAt: new Date(2026, 10, 1).toISOString() }),
        ], { now });
        expect(bars).toHaveLength(14);
        expect(bars[13]).toMatchObject({ label: '10', value: 2, extra: 1000 });
        expect(bars[11].value).toBe(2);
        expect(bars.reduce((n, b) => n + b.value, 0)).toBe(4);
    });

    it('puts each payment in the month it came in', () => {
        const bars = collectedByMonth([
            { total: 900, status: 'Sent', paymentLogs: [{ amount: 300, timestamp: new Date(2026, 11, 20).toISOString() }, { amount: 200, timestamp: at(3) }] },
            { total: 500, status: 'Paid', paidAt: new Date(2026, 9, 5).toISOString() },
        ], { now });
        expect(bars.map(b => b.value)).toEqual([0, 0, 500, 0, 300, 200]);
    });
});
