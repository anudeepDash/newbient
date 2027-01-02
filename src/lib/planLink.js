/*
 * A plan's own link: newbi.live/plan/<stops>. The stops are in the link itself, so making one
 * saves nothing, needs no sign-in and never expires. Each stop is a letter for what it is and the
 * start of its id ("sAb3dE9x"), joined with dots. Shared by the app and the link preview (api/og.js).
 */

const KINDS = { listing: 's', show: 't', guestlist: 'g', event: 'e' };
const NAMES = Object.fromEntries(Object.entries(KINDS).map(([name, letter]) => [letter, name]));
const MAX = 8;
// Ids Firestore made are 20 random characters: the first 8 are enough to tell one from another.
const SHORT = 8;
const RANDOM_ID = /^[A-Za-z0-9]{20}$/;

const split = (key) => {
    const at = String(key || '').indexOf(':');
    return [String(key || '').slice(0, at), String(key || '').slice(at + 1)];
};

/* ['listing:Ab3…', 'show:x1'] → 'sAb3dE9xQ.tx1', or '' when none of them has a page of its own to link to. */
export const planCode = (keys = []) => keys.map((key) => {
    const [kind, id] = split(key);
    if (!KINDS[kind] || !/^[A-Za-z0-9_-]{1,60}$/.test(id)) return null;
    return KINDS[kind] + (RANDOM_ID.test(id) ? id.slice(0, SHORT) : id);
}).filter(Boolean).slice(0, MAX).join('.');

/* The other way: [{ kind, id }], where id may be only the start of one. Anything unreadable is left out. */
export const readPlanCode = (code = '') => {
    const seen = new Set();
    return String(code).split('.').slice(0, MAX).map((part) => {
        const kind = NAMES[part[0]];
        const id = part.slice(1);
        if (!kind || !/^[A-Za-z0-9_-]{1,60}$/.test(id) || seen.has(part)) return null;
        seen.add(part);
        return { kind, id };
    }).filter(Boolean);
};

/* Whether an id is the one a stop means: the same, or a random id that starts with its 8 characters. */
export const isStop = (stop, id) => id === stop.id || (stop.id.length === SHORT && RANDOM_ID.test(id) && id.startsWith(stop.id));

/* The things a link's stops mean, from what the app lists now, in the link's order. */
export const findStops = (stops = [], things = []) => stops
    .map(stop => things.find((x) => { const [kind, id] = split(x.key); return kind === stop.kind && isStop(stop, id); }))
    .filter(Boolean);

/* When a plan is, from its days ('2027-01-09'): "Saturday 9 January", or "Sat 9 to Sun 10 January". */
export const planDays = (days = []) => {
    const all = [...new Set(days.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))))].sort();
    if (!all.length) return '';
    const say = (day, style) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { ...style, timeZone: 'UTC' }).formatToParts(new Date(`${day}T12:00:00Z`)).map(x => [x.type, x.value]));
        return [p.weekday, p.day, p.month].filter(Boolean).join(' ');
    };
    const first = all[0];
    const last = all[all.length - 1];
    if (first === last) return say(first, { weekday: 'long', day: 'numeric', month: 'long' });
    const sameMonth = first.slice(0, 7) === last.slice(0, 7);
    return `${say(first, { weekday: 'short', day: 'numeric', ...(sameMonth ? {} : { month: 'short' }) })} to ${say(last, { weekday: 'short', day: 'numeric', month: sameMonth ? 'long' : 'short' })}`;
};
