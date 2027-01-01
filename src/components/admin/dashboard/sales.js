import { isIssuedOrder } from '../../../lib/ticketing';
import { invoiceCollectedSince } from '../../../lib/invoicing';

/*
 * What the dashboard's sales chart draws, from the same records and rules as Ticket
 * sales and Invoices. Each bar: { key, label (axis), full (tooltip), value, extra }.
 */
const SOLD = ['approved', 'dispatched', 'confirmed', 'attended'];

const toDate = (v) => {
    const d = typeof v?.toDate === 'function' ? v.toDate() : typeof v?.seconds === 'number' ? new Date(v.seconds * 1000) : v ? new Date(v) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
};
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Tickets bought on each of the last `days` days, with the money they brought in. Free ones, and trips, aren't sales. */
export const ticketsByDay = (orders, { days = 14, now = new Date() } = {}) => {
    const bars = Array.from({ length: days }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - i));
        return { key: dayKey(d), label: String(d.getDate()), full: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }), value: 0, extra: 0 };
    });
    const byKey = new Map(bars.map(b => [b.key, b]));
    (orders || []).forEach(o => {
        if (o.saleKind === 'trip' || !SOLD.includes(o.status) || isIssuedOrder(o)) return;
        const at = toDate(o.createdAt);
        const bar = at && byKey.get(dayKey(at));
        if (!bar) return;
        bar.value += (o.items || []).reduce((n, it) => n + Number(it.count || 0), 0) || 1;
        bar.extra += Number(o.totalAmount) || 0;
    });
    return bars;
};

/** Money received on invoices in each of the last `months` months, this one included. */
export const collectedByMonth = (invoices, { months = 6, now = new Date() } = {}) => {
    const start = (i) => new Date(now.getFullYear(), now.getMonth() - (months - 1) + i, 1);
    const since = Array.from({ length: months + 1 }, (_, i) => (i > months - 1 ? 0 : (invoices || []).reduce((sum, inv) => sum + invoiceCollectedSince(inv, start(i)), 0)));
    return Array.from({ length: months }, (_, i) => ({
        key: String(i),
        label: start(i).toLocaleDateString('en-IN', { month: 'short' }),
        full: start(i).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
        value: Math.round((since[i] - since[i + 1]) * 100) / 100,
    }));
};
