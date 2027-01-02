/*
 * What goes in a saved plan (api/_lib/plans.js, src/app/plan): a show, or a stop of your own
 * ("Dinner", "Afterparty"). Shared by the server and the app, so both read a place, an order
 * and a date the same way.
 */

export const MAX_STOPS = 12;
export const MAX_COST = 100000;
// What a stop of your own usually is. The words are only a start: any name works.
export const STOP_IDEAS = ['Dinner', 'Drinks', 'Afterparty', 'Travel'];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const tidy = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const LINK = /(?:https?:\/\/|www\.)\S+/i;
// "pay.example.com/x" with nothing in front is still a link.
const BARE_LINK = /\b[a-z0-9-]+\.(?:com|in|net|org|co|live|link|me|io|app|xyz|site|online|shop|info|ly|gl|gg)\b(?:\/\S*)?/i;

/* A Google or Apple Maps link, or null. Any other link is refused: the page carries Newbi's name. */
export const mapLink = (raw) => {
    let u;
    try { u = new URL(String(raw || '').trim()); } catch { return null; }
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.href.length > 1000) return null;
    const host = u.hostname.toLowerCase();
    const ok = host === 'maps.app.goo.gl' || host === 'maps.apple.com' || /^maps\.google\.(com|co\.in)$/.test(host)
        || (host === 'goo.gl' && u.pathname.startsWith('/maps/')) || (/^(www\.)?google\.(com|co\.in)$/.test(host) && /^\/maps(\/|$)/.test(u.pathname));
    return ok ? u.href : null;
};

/* "Corner Table", a pasted Maps link, or both (what Maps shares) → { place, map }, or { error }. */
export const readWhere = (raw) => {
    const text = tidy(raw, 1200);
    const found = text.match(LINK)?.[0] || null;
    const map = found ? mapLink(found) : null;
    if (found && !map) return { error: 'Only Google Maps or Apple Maps links work here.' };
    let place = tidy(found ? text.replace(found, ' ') : text, 80);
    if (BARE_LINK.test(place)) return { error: 'Only Google Maps or Apple Maps links work here.' };
    if (!place && map) {
        const name = new URL(map).pathname.match(/\/maps\/place\/([^/@]+)/)?.[1];
        try { place = name ? tidy(decodeURIComponent(name.replace(/\+/g, ' ')), 80) : ''; } catch { place = ''; }
    }
    return { place, map: map || '' };
};

/* Where "Map" leads: the link they pasted, or a search for the place. */
export const mapOf = (stop) => stop.map || (stop.place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.place)}` : '');

/* A stop of their own, checked → { stop } or { error }. */
export const readStop = (raw = {}) => {
    const title = tidy(raw.title, 60);
    if (!title) return { error: 'Give it a name, like Dinner.' };
    if (LINK.test(title) || BARE_LINK.test(title)) return { error: 'Put links under Where.' };
    const where = readWhere(raw.where ?? [raw.place, raw.map].filter(Boolean).join(' '));
    if (where.error) return where;
    const date = String(raw.date || '');
    if (!DAY.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return { error: 'Pick a day for it.' };
    const time = String(raw.time || '');
    if (time && !TIME.test(time)) return { error: 'That time doesn’t look right.' };
    const cost = raw.cost === '' || raw.cost === null || raw.cost === undefined ? null : Number(raw.cost);
    if (cost !== null && (!Number.isInteger(cost) || cost < 0 || cost > MAX_COST)) return { error: 'Put the cost in whole rupees.' };
    return { stop: { title, place: where.place, map: where.map, date, time, cost } };
};

/*
 * Stops in the order the night runs: by day, then time. 12:30 AM on Saturday's plan is the end
 * of Saturday night, not its start, so anything before 5 AM goes last. No time yet: after the rest.
 */
const clockAt = (time) => {
    const m = String(time || '').match(/^(\d{1,2}):(\d{2})/);
    if (!m) return 48 * 60;
    const at = Number(m[1]) * 60 + Number(m[2]);
    return at < 300 ? at + 1440 : at;
};
export const inOrder = (stops = []) => stops.map((s, i) => [s, i])
    .sort(([a, i], [b, j]) => String(a.date || '9999').localeCompare(String(b.date || '9999')) || clockAt(a.time) - clockAt(b.time) || i - j)
    .map(([s]) => s);

/* The same, a day at a time: [{ date, stops }]. */
export const byDay = (stops = []) => inOrder(stops).reduce((days, s) => {
    const last = days[days.length - 1];
    if (last && last.date === (s.date || '')) last.stops.push(s); else days.push({ date: s.date || '', stops: [s] });
    return days;
}, []);

/* "Sat 9 Jan", or "Sat 9 to Sun 10 Jan": short enough for a headline on one line. */
export const shortDays = (days = []) => {
    const all = [...new Set(days.filter(d => DAY.test(String(d || ''))))].sort();
    if (!all.length) return '';
    const say = (d, month = true) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).formatToParts(new Date(`${d}T12:00:00Z`)).map(x => [x.type, x.value]));
        return [p.weekday, p.day, month && p.month.slice(0, 3)].filter(Boolean).join(' ');
    };
    const [first, last] = [all[0], all[all.length - 1]];
    return first === last ? say(first) : `${say(first, first.slice(0, 7) !== last.slice(0, 7))} to ${say(last)}`;
};
