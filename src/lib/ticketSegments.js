/**
 * Sorting a sale's buyers by day and ticket type, for sending passes before the show
 * (Ticketing → an event → Send passes). Pure: shared by the admin and the passes API.
 *
 * The day comes from the ticket type's name or description ("GA – Day 1", "Day 2 · Fan Pit");
 * a type named for the whole event ("Season Pass", "Both days", "2-day pass") is valid every
 * day; on a one-day event every type is just "the event".
 *
 * Each order gets one pass per ticket type it bought (its `items`, in order): the first
 * keeps the booking reference as its pass code (NB-ABC123), the next ones add -2, -3…
 * (NB-ABC123-2), so sending again always lands on the same pass.
 */
import { SOLD_STATUSES } from './ticketing.js';

const ALL_DAYS = /\b(season|festival|weekend|combo|all[\s-]*days?|both[\s-]*days?|full[\s-]*event|\d[\s-]*day[\s-]*pass)\b/i;
const DAY_N = /\bday[\s-]*(\d{1,2})\b/i;

/** { key: 'd1' | 'all', n, label } for one ticket type. */
export const dayOfTier = (tier) => {
    const text = `${tier?.name || ''} ${tier?.description || ''}`;
    const named = String(tier?.name || '').match(DAY_N);
    if (named) return { key: `d${Number(named[1])}`, n: Number(named[1]), label: `Day ${Number(named[1])}` };
    if (ALL_DAYS.test(text)) return { key: 'all', n: 0, label: 'All days' };
    const described = String(tier?.description || '').match(DAY_N);
    if (described) return { key: `d${Number(described[1])}`, n: Number(described[1]), label: `Day ${Number(described[1])}` };
    return { key: 'all', n: 0, label: 'All days' };
};

/** True when some ticket type is for a single day of several. */
export const isMultiDay = (tiers = []) => tiers.some(t => dayOfTier(t).key !== 'all');

/** The date of day n of the event ('YYYY-MM-DD'), from its start date. */
export const dayDate = (eventDate, n) => {
    const m = String(eventDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    d.setUTCDate(d.getUTCDate() + Math.max(0, (Number(n) || 1) - 1));
    return d.toISOString().slice(0, 10);
};

/** Every date a multi-day event runs on: day 1 to its last numbered day. */
export const eventDates = (event, tiers = []) => {
    const last = Math.max(1, ...tiers.map(t => dayOfTier(t).n || 0));
    return Array.from({ length: last }, (_, i) => dayDate(event?.date, i + 1)).filter(Boolean);
};

/**
 * The last day an event runs ('YYYY-MM-DD'): a trip's return date, or the last numbered day of a
 * show over several days ("GA – Day 2"), else its date. Auto-archive waits until this day is over.
 */
export const eventLastDay = (event, tiers = []) => {
    const days = [String(event?.date || '').slice(0, 10), String(event?.endDate || '').slice(0, 10)];
    if (isMultiDay(tiers)) days.push(...eventDates(event, tiers));
    return days.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().pop() || '';
};

/** True when a category's name says it's for the whole event ("Season Pass", "Both days", "2-day pass"). */
export const isAllDaysName = (name) => ALL_DAYS.test(String(name || '')) && !DAY_N.test(String(name || ''));

/** Every date from one day to another ('YYYY-MM-DD'), both included; just the first when there's no later last day. */
export const datesBetween = (from, to, max = 10) => {
    const first = dayDate(from, 1);
    if (!first) return [];
    const last = dayDate(to, 1);
    const out = [first];
    while (last && out[out.length - 1] < last && out.length < max) out.push(dayDate(first, out.length + 1));
    return out;
};

/** "Sat, 19 Dec – Sun, 20 Dec 2026" for a pass that's good on several days; '' for one day or none. */
export const dateRangeLabel = (days) => {
    const list = (Array.isArray(days) ? days : []).map(d => dayDate(d, 1)).filter(Boolean);
    if (list.length < 2) return '';
    const fmt = (iso, year) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'Asia/Kolkata' });
    return `${fmt(list[0], false)} – ${fmt(list[list.length - 1], true)}`;
};

/**
 * The days a ticket order's pass is good for, from what was bought: null on a one-day event, else
 * { days, multiDay, date } (a Season Pass → every day; "GA – Day 2" → day 2's date).
 */
export const orderPassDays = (event, tiers = [], items = []) => {
    if (!isMultiDay(tiers)) return null;
    const all = eventDates(event, tiers);
    if (all.length < 2) return null;
    const lines = (Array.isArray(items) ? items : []).filter(Boolean);
    const set = new Set();
    lines.forEach((line) => {
        const d = dayOfTier(tierFor(line, tiers) || { name: line.name });
        if (d.key === 'all') all.forEach(x => set.add(x));
        else { const x = dayDate(event?.date, d.n); if (x) set.add(x); }
    });
    const days = [...set].sort();
    if (!days.length) return null;
    return { days, multiDay: days.length > 1, date: days[0] };
};

/**
 * The days a campaign pass is good for, from its category:
 *   date      day 1 of the event; lastDate its last day when the campaign says one
 *   tiers     the linked event's ticket types; names every category the campaign offers
 * "Fan Pit – Day 2" → day 2's date. A category named for the whole event ("Season Pass"), or any
 * category without a day once the campaign has a last day → every day. Else the event's date.
 */
export const campaignPassDays = ({ date, lastDate = null, tiers = [], names = [], tier = '' } = {}) => {
    const range = datesBetween(date, lastDate);
    const known = [...tiers, ...names.map(name => ({ name }))];
    const all = range.length > 1 ? range : eventDates({ date }, known);
    const one = { days: null, multiDay: false, date };
    const numbered = String(tier || '').match(DAY_N);
    if (numbered) return { ...one, date: dayDate(date, Number(numbered[1])) || one.date };
    if (all.length < 2) return one;
    const match = tiers.find(t => String(t.name || '').trim().toLowerCase() === String(tier || '').trim().toLowerCase());
    const described = match ? dayOfTier(match) : null;
    if (described && described.n) return { ...one, date: dayDate(date, described.n) || one.date };
    if (range.length > 1 || isAllDaysName(tier) || (match && ALL_DAYS.test(`${match.name} ${match.description || ''}`))) return { days: all, multiDay: true, date: all[0] };
    return one;
};

/** The pass code for an order's i-th ticket type. */
export const segmentRef = (bookingRef, index) => {
    const ref = String(bookingRef || '').toUpperCase();
    return index > 0 ? `${ref}-${index + 1}` : ref;
};

/** A ticket type a buyer has, from an order line: matched to the event's types by id, else by name. */
const tierFor = (line, tiers) => tiers.find(t => t.id === line.id) || tiers.find(t => String(t.name).trim().toLowerCase() === String(line.name || '').trim().toLowerCase()) || null;

/**
 * Each sold order's ticket types, one segment each:
 *   [{ orderId, order, index, ref, tierId, tierName, count, admits, people, day }]
 */
export const orderSegments = (orders = [], tiers = []) => orders
    .filter(o => SOLD_STATUSES.includes(String(o.status)) && o.bookingRef)
    .flatMap((o) => (Array.isArray(o.items) && o.items.length ? o.items : [{ name: o.tierName || 'Ticket', count: o.quantity || 1 }])
        .map((line, index) => {
            const tier = tierFor(line, tiers) || { id: line.id || `name:${line.name}`, name: line.name || 'Ticket' };
            const count = Math.max(1, Number(line.count) || 1);
            const admits = Math.max(1, Number(line.admits) || 1);
            return {
                orderId: o.id, order: o, index, ref: segmentRef(o.bookingRef, index),
                tierId: tier.id, tierName: tier.name || line.name || 'Ticket', count, admits, people: count * admits,
                day: dayOfTier(tier),
            };
        }));

/**
 * The groups the admin sends by: days (Day 1, Day 2…, then All days), each with its ticket types
 * and how many tickets each type needs. [{ day, types: [{ tierId, tierName, segments, tickets }] }]
 */
export const groupSegments = (segments = [], tiers = []) => {
    const byTier = new Map();
    segments.forEach((s) => {
        const g = byTier.get(s.tierId) || { tierId: s.tierId, tierName: s.tierName, day: s.day, segments: [], tickets: 0 };
        g.segments.push(s);
        g.tickets += s.count;
        byTier.set(s.tierId, g);
    });
    const order = (id) => { const i = tiers.findIndex(t => t.id === id); return i < 0 ? 999 : i; };
    const days = new Map();
    [...byTier.values()].sort((a, b) => order(a.tierId) - order(b.tierId)).forEach((g) => {
        const d = days.get(g.day.key) || { day: g.day, types: [] };
        d.types.push(g);
        days.set(g.day.key, d);
    });
    return [...days.values()].sort((a, b) => (a.day.n || 99) - (b.day.n || 99));
};

// ── ticket sheets (a partner's PDF, one ticket a page) ────────────────────────

const squash = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Which ticket type a page of a partner's ticket sheet is for, from its text: the type whose
 * name appears on it (the longest match wins, so "VIP Standing" beats "VIP"), with the day
 * checked when the page says one. Null when nothing fits.
 */
export const matchPageTier = (text, tiers = []) => {
    const page = ` ${squash(text)} `;
    const dayOnPage = String(text || '').match(DAY_N);
    const scored = tiers.map((t) => {
        const day = dayOfTier(t);
        const base = squash(String(t.name || '').replace(DAY_N, '').replace(/[–—-]\s*$/, ''));
        if (!base || !page.includes(` ${base} `)) return null;
        if (dayOnPage && day.key !== 'all' && day.n !== Number(dayOnPage[1])) return null;
        if (!dayOnPage && day.key !== 'all' && page.includes(' day ')) return null;
        const full = squash(t.name);
        return { tier: t, score: base.length + (page.includes(` ${full} `) ? 100 : 0) + (dayOnPage && day.n === Number(dayOnPage[1]) ? 50 : 0) };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
    return scored[0]?.tier || null;
};

/** A page's identity (its text, squashed), so the same ticket is never sent twice. */
export const pageKey = (text) => {
    const s = squash(text);
    let h = 5381;
    for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return `p${h.toString(36)}${s.length.toString(36)}`;
};

/**
 * Hands out sheet pages to buyers: for each ticket type, the earliest orders first, `count`
 * pages each, skipping segments that already have a partner ticket.
 *   pages: [{ id, tierId }]  → { give: [{ segment, pages: [id] }], short: { tierId: n }, spare: { tierId: n } }
 * A segment only gets its tickets when there are enough pages for all of them.
 */
export const allocatePages = (segments = [], pages = [], { done = new Set() } = {}) => {
    const pool = new Map();
    pages.forEach((p) => { if (p.tierId) pool.set(p.tierId, [...(pool.get(p.tierId) || []), p.id]); });
    const give = [];
    const short = {};
    [...segments]
        .filter(s => !done.has(s.ref))
        .sort((a, b) => String(a.order?.createdAt || '').localeCompare(String(b.order?.createdAt || '')) || a.index - b.index)
        .forEach((s) => {
            const left = pool.get(s.tierId) || [];
            if (left.length < s.count) { short[s.tierId] = (short[s.tierId] || 0) + s.count - left.length; return; }
            give.push({ segment: s, pages: left.slice(0, s.count) });
            pool.set(s.tierId, left.slice(s.count));
        });
    const spare = Object.fromEntries([...pool.entries()].filter(([, l]) => l.length).map(([k, l]) => [k, l.length]));
    return { give, short, spare };
};
