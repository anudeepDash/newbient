import { isPresent } from './present.js';

/*
 * How the app's notification list reads a notification: what it's about, which
 * filter it sits under, which day it belongs to. No React here, so it's tested
 * on its own (tests/notificationList.test.js).
 */

// The link's path inside the app: '/campus/badges' for /campus/badges, /app/campus/badges and app.newbi.live/campus/badges.
const pathOf = (link) => String(link || '').replace(/^https?:\/\/[^/]+/i, '').replace(/^\/app(?=\/|$)/, '') || '';

/*
 * What it's about. The link is asked first: Campus and staff notifications are
 * all stored as type 'info'. Then the type, then the words of the title.
 */
const BY_TYPE = [
    [/giveaway|winner/, 'win'],
    [/guestlist/, 'guestlist'],
    [/ticket|booking|payment/, 'ticket'],
    [/campaign|task/, 'campaign'],
    [/creator/, 'creator'],
    [/event/, 'event'],
    [/message|contact/, 'message'],
    [/gig|volunteer|hiring|squad/, 'gig'],
    [/form/, 'form'],
    [/announcement|blog|post|article/, 'news'],
];

export const kindOf = (n) => {
    const path = pathOf(n?.link || n?.url);
    const title = String(n?.title || '').toLowerCase();
    if (/^\/admin(\/|$)/.test(path)) return 'staff';
    if (/^\/campus(\/|$)/.test(path)) return 'campus';
    if (/^\/pay\//.test(path) && /payout/.test(title)) return 'payout';
    const type = String(n?.type || n?.category || '').toLowerCase();
    if (type === 'ticket' && /guestlist|a place is free/.test(title)) return 'guestlist';
    const byType = BY_TYPE.find(([pattern]) => pattern.test(type));
    if (byType) return byType[1];
    if (/referral/.test(title)) return 'creator';
    return BY_TYPE.find(([pattern]) => pattern.test(title))?.[1] || 'other';
};

/* The filters, in the order they show. "all" is always first; one with nothing in it isn't shown. */
const FILTER_KINDS = {
    tickets: ['ticket', 'guestlist', 'event'],
    creator: ['campaign', 'payout', 'creator'],
    campus: ['campus'],
};
export const filterOf = (n) => {
    const kind = kindOf(n);
    return Object.keys(FILTER_KINDS).find(f => FILTER_KINDS[f].includes(kind)) || 'other';
};

/* [{ id, unread }] for the filters worth showing: none when everything is of one sort. */
export const filtersFor = (list) => {
    const found = ['tickets', 'creator', 'campus', 'other']
        .map(id => ({ id, items: list.filter(n => filterOf(n) === id) }))
        .filter(f => f.items.length);
    if (found.length < 2) return [];
    return [{ id: 'all', items: list }, ...found].map(({ id, items }) => ({ id, unread: items.filter(n => !n.isRead).length }));
};

const dateOf = (n) => {
    const d = n?.createdAt ? new Date(n.createdAt) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
};
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
// Whole calendar days ago, on this device's clock (rounded, so a clock change can't shift it).
const daysAgo = (d, now) => Math.round((midnight(now) - midnight(d)) / 86400000);

const dayGroup = (d, now) => {
    if (!d) return 'earlier';
    const days = daysAgo(d, now);
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? 'week' : 'earlier';
};

/* [{ id: 'today' | 'yesterday' | 'week' | 'earlier', items }], newest first, empty days left out. */
export const groupByDay = (list, now = new Date()) => ['today', 'yesterday', 'week', 'earlier']
    .map(id => ({ id, items: list.filter(n => dayGroup(dateOf(n), now) === id) }))
    .filter(g => g.items.length);

/* When, as short as the day it sits under allows: "5 min ago", "6:40 pm", "Tuesday", "12 Dec". */
export const whenText = (n, now = new Date()) => {
    const d = dateOf(n);
    if (!d) return '';
    const group = dayGroup(d, now);
    if (group === 'today') {
        const mins = Math.floor((now - d) / 60000);
        if (mins < 1) return 'Just now';
        return mins < 60 ? `${mins} min ago` : `${Math.floor(mins / 60)} hr ago`;
    }
    if (group === 'yesterday') return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
    if (group === 'week') return d.toLocaleDateString('en-IN', { weekday: 'long' });
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
};

/* The title without the emoji older notifications start or end with; the picture beside it says it now. */
export const titleOf = (n) => {
    const raw = String(n?.title || '').trim();
    const plain = raw.replace(/^(?:\p{Extended_Pictographic}|\uFE0F|\u200D|\s)+|(?:\p{Extended_Pictographic}|\uFE0F|\u200D|\s)+$/gu, '');
    return isPresent(plain) ? plain : raw;
};
