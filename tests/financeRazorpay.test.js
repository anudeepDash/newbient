import { describe, it, expect, vi } from 'vitest';
import { istDayToUnix, paymentKind, toFinanceRow, listFinancePayments, FINANCE_ACTIONS } from '../api/_lib/financeRazorpay.js';
import { buildLedger, sumRange, gatewayRows } from '../src/components/admin/finance/money.js';

// 2026-12-10 12:00 IST
const NOON_DEC_10 = Math.floor(Date.UTC(2026, 11, 10, 6, 30) / 1000);

const payment = (over = {}) => ({
    id: 'pay_1', status: 'captured', currency: 'INR', amount: 100000, amount_refunded: 0,
    fee: 2360, tax: 360, method: 'upi', created_at: NOON_DEC_10, notes: { orderId: 'o1', eventId: 'ev1', bookingRef: 'NB1' },
    ...over,
});

describe('Razorpay payments for the Finance board (server)', () => {
    it('turns an IST day into the right unix range', () => {
        expect(istDayToUnix('2026-12-01')).toBe(Math.floor(Date.UTC(2026, 10, 30, 18, 30) / 1000));
        expect(istDayToUnix('2026-12-01', true)).toBe(Math.floor(Date.UTC(2026, 11, 1, 18, 29, 59) / 1000));
        expect(istDayToUnix('Dec 1')).toBeNull();
    });

    it('tells what each payment was for from its notes', () => {
        expect(paymentKind(payment())).toBe('ticket');
        expect(paymentKind(payment({ notes: { kind: 'trip-balance' } }))).toBe('trip');
        expect(paymentKind(payment({ notes: { kind: 'paypage', pageId: 'p' } }))).toBe('paypage');
        expect(paymentKind(payment({ notes: [], payment_link_id: 'plink_1' }))).toBe('resale');
        expect(paymentKind(payment({ notes: { kind: 'invoice', invoiceId: 'i' } }))).toBe('invoice');
        expect(paymentKind(payment({ notes: [] }))).toBe('other');
    });

    it('keeps captured money only and leaves invoice payments to the invoices', () => {
        expect(toFinanceRow(payment())).toMatchObject({ id: 'pay_1', kind: 'ticket', amount: 1000, refunded: 0, fee: 23.6 });
        expect(toFinanceRow(payment({ status: 'failed' }))).toBeNull();
        expect(toFinanceRow(payment({ status: 'authorized' }))).toBeNull();
        expect(toFinanceRow(payment({ notes: { kind: 'invoice', invoiceId: 'i' } }))).toBeNull();
        expect(toFinanceRow(payment({ status: 'refunded', amount_refunded: 100000 }))).toMatchObject({ amount: 1000, refunded: 1000 });
        // No buyer details leave the server.
        expect(JSON.stringify(toFinanceRow(payment({ email: 'a@b.c', contact: '+919999999999' })))).not.toMatch(/a@b\.c|9999/);
    });

    it('pages through Razorpay and names events, marking trips', async () => {
        const first = Array.from({ length: 100 }, (_, i) => payment({ id: `pay_${i}` }));
        const call = vi.fn()
            .mockResolvedValueOnce({ items: first })
            .mockResolvedValueOnce({ items: [payment({ id: 'pay_last', notes: { orderId: 'o2', eventId: 'trip1' } })] });
        const db = {
            collection: () => ({ doc: (id) => ({ id }) }),
            getAll: async (...refs) => refs.map(r => ({
                id: r.id, exists: true, data: () => (r.id === 'trip1' ? { title: 'Spiti trip', saleKind: 'trip' } : { title: 'Sunburn' }),
            })),
        };
        const out = await listFinancePayments(db, { from: '2026-12-01', to: '2026-12-31' }, { call });
        expect(call).toHaveBeenCalledTimes(2);
        expect(call.mock.calls[0][0]).toContain(`from=${istDayToUnix('2026-12-01')}`);
        expect(call.mock.calls[1][0]).toContain('skip=100');
        expect(out.payments).toHaveLength(101);
        expect(out.payments[0]).toMatchObject({ kind: 'ticket', label: 'Sunburn' });
        expect(out.payments[100]).toMatchObject({ kind: 'trip', label: 'Spiti trip' });
        expect(out.truncated).toBe(false);
    });

    it('is for founders and developers only', async () => {
        const action = FINANCE_ACTIONS['finance-razorpay-payments'];
        await expect(action({}, {}, null, {})).rejects.toMatchObject({ status: 401 });
        await expect(action({}, {}, { email: 'x@y.z' }, { role: async () => 'admin' })).rejects.toMatchObject({ status: 403 });
    });
});

describe('Razorpay payments on the Finance board (ledger)', () => {
    const row = { ...toFinanceRow(payment({ amount_refunded: 20000 })), label: 'Sunburn' };

    it('counts what was kept as money in and the fee as money out', () => {
        const rows = gatewayRows(row);
        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({ source: 'razorpay', direction: 'in', amount: 800, day: '2026-12-10', category: 'Ticket sales' });
        expect(rows[1]).toMatchObject({ source: 'razorpay', direction: 'out', amount: 23.6, type: 'Gateway Fee' });
    });

    it('adds to the month totals beside invoices and other income', () => {
        const ledger = buildLedger({ gatewayPayments: [row], otherIncomes: [{ id: 'i', amount: 500, status: 'Received', date: '2026-12-02' }] });
        const t = sumRange(ledger, '2026-12-01', '2026-12-31');
        expect(t).toMatchObject({ income: 1300, gatewayIn: 800, otherIn: 500, invoiceIn: 0, out: 23.6, net: 1276.4 });
        expect(sumRange(ledger, '2026-11-01', '2026-11-30').income).toBe(0);
    });

    it('leaves a fully refunded payment with only its fee', () => {
        const rows = gatewayRows({ ...row, refunded: 1000 });
        expect(rows.map(r => r.direction)).toEqual(['out']);
    });
});
