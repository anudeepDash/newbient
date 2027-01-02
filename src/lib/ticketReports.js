/*
 * Ticket sales on a client's dashboard: adding up one event's orders, and saying what
 * happened in words, the way adReports.js does for ads. Used through clientDashboard.js.
 * Pure functions only, and no browser-only imports (the server makes the summary).
 * Counts and money only: never a buyer's name, phone or email.
 */
import { computeAvailability, isIssuedOrder, isTrip, orderItems, SOLD_STATUSES } from './ticketing.js';
import { daySeries, round2, rupees } from './adReports.js';

const DAY = 86400000;
const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
const count = (n, one, many = `${one}s`) => `${(Number(n) || 0).toLocaleString('en-IN')} ${Number(n) === 1 ? one : many}`;

/** A moment in India as { day, weekday, hour }, or null. */
const istTime = (v) => {
    const t = typeof v?.toMillis === 'function' ? v.toMillis() : (typeof v?.seconds === 'number' ? v.seconds * 1000 : Date.parse(v || ''));
    if (!Number.isFinite(t)) return null;
    const d = new Date(t + 330 * 60000);
    return { day: d.toISOString().slice(0, 10), weekday: (d.getUTCDay() + 6) % 7, hour: d.getUTCHours() };
};

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TIMES = [
    { name: 'Morning', hint: '6 am to 12 pm', is: (h) => h >= 6 && h < 12 },
    { name: 'Afternoon', hint: '12 to 5 pm', is: (h) => h >= 12 && h < 17 },
    { name: 'Evening', hint: '5 to 9 pm', is: (h) => h >= 17 && h < 21 },
    { name: 'Night', hint: '9 pm to 12 am', is: (h) => h >= 21 },
    { name: 'After midnight', hint: '12 to 6 am', is: (h) => h < 6 },
];
const SIZES = [
    { name: '1 ticket', is: (n) => n === 1 }, { name: '2 tickets', is: (n) => n === 2 },
    { name: '3 or 4 tickets', is: (n) => n === 3 || n === 4 }, { name: '5 or more', is: (n) => n >= 5 },
];
const empty = (list) => list.map(x => ({ name: x.name || x, ...(x.hint ? { hint: x.hint } : {}), tickets: 0, bookings: 0, amount: 0 }));
const addTo = (row, tickets, amount) => { row.tickets += tickets; row.bookings += 1; row.amount = round2(row.amount + amount); };

/** One event's sales as its organiser sees them. `issued`: its tickets without an order (api/_lib/eventSeats.js), which take seats too. */
export const ticketSummary = (event, orders, now = new Date(), issued = []) => {
    const availability = computeAvailability(event, orders, now, issued);
    const tiers = Object.values(availability.tiers).map(t => ({
        name: String(t.name || 'Ticket'), price: Number(t.price) || 0, sold: t.sold, capacity: t.capacity, left: t.remaining, revenue: t.revenue, checkedIn: t.checkedIn,
    }));
    const days = new Map();
    const splits = { weekday: empty(WEEKDAYS), time: empty(TIMES), size: empty(SIZES) };
    let revenue = 0;
    let free = 0;
    let bookings = 0;
    (orders || []).filter(o => SOLD_STATUSES.includes(o.status)).forEach(o => {
        const n = orderItems(o).reduce((a, it) => a + it.count, 0) || 1;
        const amount = Number(o.totalAmount) || 0;
        revenue += amount;
        // Free tickets and coupons over 99% off are issued, not sold.
        if (!isTrip(event) && isIssuedOrder(o)) { free += n; return; }
        bookings += 1;
        addTo(splits.size[SIZES.findIndex(s => s.is(n))], n, amount);
        const at = istTime(o.createdAt);
        if (!at) return;
        const cur = days.get(at.day) || { date: at.day, tickets: 0, amount: 0, bookings: 0 };
        addTo(cur, n, amount);
        days.set(at.day, cur);
        // Made by hand: the time is when the team typed it in, not when someone bought.
        if (o.source === 'manual') return;
        addTo(splits.weekday[at.weekday], n, amount);
        addTo(splits.time[TIMES.findIndex(t => t.is(at.hour))], n, amount);
    });
    const today = istTime(now.toISOString()).day;
    const allLimited = tiers.length > 0 && tiers.every(t => t.capacity !== null);
    const capacity = availability.total.capacity ?? (allLimited ? tiers.reduce((a, t) => a + t.capacity, 0) : null);
    const room = [availability.total.remaining, allLimited ? tiers.reduce((a, t) => a + t.left, 0) : null].filter(n => n !== null);
    return {
        id: String(event?.id || ''),
        title: String(event?.title || 'Event'),
        date: String(event?.date || ''),
        endDate: String(event?.endDate || '').slice(0, 10),
        venue: String(event?.location || event?.venue || ''),
        image: String(event?.image || event?.poster || ''),
        today,
        capacity,
        left: room.length ? Math.min(...room) : null,
        sold: availability.total.sold,
        waiting: Math.max(0, availability.total.held - availability.total.sold - availability.total.issued),
        free,
        bookings,
        revenue: round2(revenue),
        checkedIn: tiers.reduce((a, t) => a + t.checkedIn, 0),
        soldToday: days.get(today)?.tickets || 0,
        tiers,
        splits,
        days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
};

/** Days with no sales filled in with zero, so a chart's time axis is honest. At most the last `max` days. */
export const fillDays = (days, key, max = 30) => {
    if (!days?.length) return [];
    const byDate = new Map(days.map(d => [d.date, d]));
    const last = ms(days[days.length - 1].date);
    const first = Math.max(ms(days[0].date), last - (max - 1) * DAY);
    const out = [];
    for (let t = first; t <= last; t += DAY) {
        const date = isoOf(t);
        out.push({ date, value: Number(byDate.get(date)?.[key]) || 0 });
    }
    return out;
};

/* ── When it is ── */

/** Is the event over? One on for several days is over after the last. */
export const ticketsOver = (e) => Boolean(e?.date) && (e.endDate > e.date ? e.endDate : e.date) < e.today;
/** Days until it starts: 0 on the day, null once started or with no date. */
export const daysToGo = (e) => (e?.date && e.date >= e.today ? Math.round((ms(e.date) - ms(e.today)) / DAY) : null);

/** One number over the whole sale; quiet days count, up to today while it is on sale. → { unit, points } */
export const ticketSeries = (e, key) => {
    const last = e.days[e.days.length - 1]?.date;
    return daySeries(e.days, key, { to: ticketsOver(e) ? last : [last, e.today].sort().pop() });
};

/** Tickets sold in the 7 full days before today, and the change on the 7 before those when the sale is old enough. */
export const lastWeek = (e) => {
    const from = (n) => isoOf(ms(e.today) - n * DAY);
    const first = e.days[0]?.date;
    if (!first || first > from(7)) return null;
    const sum = (a, b) => e.days.filter(d => d.date >= from(a) && d.date < from(b)).reduce((n, d) => n + d.tickets, 0);
    const tickets = sum(7, 0);
    const before = first <= from(14) ? sum(14, 7) : 0;
    return { tickets, perDay: round2(tickets / 7), change: before > 0 ? Math.round(((tickets - before) / before) * 100) : null };
};

/** How fast it sells against how fast it must, to sell out: { left, days, now, need }, or null when that says nothing. */
export const ticketPace = (e) => {
    const days = daysToGo(e);
    const week = lastWeek(e);
    if (!days || !week || !(e.left > 0)) return null;
    return { left: e.left, days, now: week.perDay, need: round2(e.left / days) };
};

/* ── In words ── */

/** The whole report in one sentence. */
export const ticketHeadline = (e) => {
    const over = ticketsOver(e);
    if (!e.sold) return e.free ? `${count(e.free, 'free ticket')} ${e.free === 1 ? 'has' : 'have'} gone out.` : over ? 'No tickets were sold for this one.' : 'No tickets sold yet.';
    const sold = count(e.sold, 'ticket');
    if (over) return e.revenue > 0 ? `You sold ${sold} and collected ${rupees(e.revenue)}.` : `You sold ${sold}.`;
    if (e.left === 0) return `You’ve sold out, with ${sold} sold.`;
    const days = daysToGo(e);
    if (days === 0) return `You’ve sold ${sold}, and it’s today.`;
    return days ? `You’ve sold ${sold}, with ${count(days, 'day')} to go.` : `You’ve sold ${sold} so far.`;
};

/** A share worth drawing as a hundred dots: who came, once it's over and tickets were scanned, otherwise how much is sold. */
export const ticketShare = (e) => {
    const pct = (a, b) => Math.min(100, Math.round((a / b) * 100));
    const out = e.sold + e.free;
    if (ticketsOver(e) && e.checkedIn > 0 && out > 0) return { kind: 'came', lit: pct(e.checkedIn, out) };
    return e.capacity > 0 && e.sold > 0 ? { kind: 'sold', lit: pct(e.sold, e.capacity) } : null;
};

const top = (rows, key) => {
    const sum = (rows || []).reduce((a, r) => a + r[key], 0);
    const best = [...(rows || [])].sort((a, b) => b[key] - a[key]);
    return sum && best[0][key] > (best[1]?.[key] || 0) ? { ...best[0], share: Math.round((best[0][key] / sum) * 100) } : null;
};
const longDay = (iso) => new Date(ms(iso)).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** What stood out, each as a title and a sentence: [{ id, title, text }], at most four. Nothing while the numbers are too small to mean anything. */
export const ticketHighlights = (e) => {
    const out = [];
    if (e.sold < 10) return out;
    const low = ticketsOver(e) || e.tiers.length < 2 ? null : e.tiers.filter(t => t.capacity > 0 && t.left > 0 && t.left <= t.capacity * 0.15).sort((a, b) => a.left / a.capacity - b.left / b.capacity)[0];
    if (low) out.push({ id: 'low', title: `${low.name} is nearly gone`, text: `${count(low.left, 'ticket')} left of ${low.capacity.toLocaleString('en-IN')}.` });
    const day = e.days.length >= 5 ? top(e.days, 'tickets') : null;
    if (day) out.push({ id: 'day', title: `Best day: ${longDay(day.date)}`, text: `${count(day.tickets, 'ticket')} and ${rupees(day.amount)} in one day.` });
    const time = top(e.splits?.time, 'tickets');
    if (time?.share >= 30) out.push({ id: 'time', title: `${{ Morning: 'Mornings', Afternoon: 'Afternoons', Evening: 'Evenings', Night: 'Nights', 'After midnight': 'Late nights' }[time.name]} sell best`, text: `${time.share}% of tickets were bought from ${time.hint}.` });
    const tier = e.tiers.length > 1 ? top(e.tiers, 'sold') : null;
    if (tier) out.push({ id: 'tier', title: `${tier.name} sold the most`, text: `${tier.share}% of all tickets sold.` });
    const size = e.bookings >= 10 ? top(e.splits?.size, 'bookings') : null;
    if (size?.share > 50) out.push({ id: 'size', title: { '1 ticket': 'Most people book for one', '2 tickets': 'Most people come in twos' }[size.name] || 'Most people come as a group', text: `${size.share}% of bookings were for ${size.name === '5 or more' ? '5 or more tickets' : size.name}.` });
    return out.slice(0, 4);
};
