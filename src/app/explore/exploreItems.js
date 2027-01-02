import { format } from 'date-fns';
import { appPath } from '../host';
import { eventIsFree, eventSaleState, isTrip } from '../../lib/ticketing';
import { lowestBookingAmount, onlyGenderOf } from '../../lib/trips';
import { fromPrice } from '../tickets/useTicketedEvents';
import { clock, lineupOf, venueName } from '../tickets/eventDetails';
import { isPresent } from '../../lib/present';
import { t } from '../../i18n';
import { brandThumb } from '../../lib/brandThumbs';
import { concertsFirst, isConcert } from '../../lib/showListings';

/*
 * Explore's items: shows that sell tickets and the community feed (guestlists
 * and giveaways) in one shape, so the featured carousel, the rails and the
 * grid draw them the same way.
 *
 *   { key, kind: 'shows'|'trips'|'guestlist'|'giveaway', title, image, ambientColor,
 *     when: Date|null, timeLabel, venue, city, priceLabel, label, featured, promoted,
 *     to, linkState }
 *
 * featured: pinned in the admin (isPinned); promoted: a paid placement (promoted),
 * labelled "Promoted" wherever it shows. Gigs and forms never come through
 * here: each is shared as its own link (/gig/:id, /forms/:id).
 */

// 'trips': Ghumi Ghumi India group trips (ticket sales with saleKind 'trip').
export const KINDS = ['shows', 'trips', 'guestlist', 'giveaway'];

const dayDate = (day) => {
    if (!day) return null;
    const d = day instanceof Date ? new Date(day) : new Date(`${String(day).slice(0, 10)}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
};

export const fromShow = (e, from) => {
    const sale = eventSaleState(e);
    const price = fromPrice(e);
    const trip = isTrip(e);
    const hold = trip ? lowestBookingAmount(e) : null;
    const free = !trip && eventIsFree(e);
    return {
        key: `show:${e.id}`,
        kind: trip ? 'trips' : 'shows',
        lineup: lineupOf(e).map(a => a.name),
        brand: trip ? 'ghumi' : null,
        // A trip for one gender only ('female' | 'male'): its cards say so.
        onlyGender: trip ? onlyGenderOf(e) || null : null,
        title: e.title || '',
        image: e.image || e.poster || brandThumb(e.title),
        ambientColor: e.ambientColor || null,
        when: dayDate(e.day),
        timeLabel: isPresent(e.time) ? clock(e.time) : null,
        venue: venueName(e) || null,
        city: e.city || null,
        category: e.category || e.performanceType || null,
        age: e.info?.ageLimit || e.ageLimit || null,
        gates: /^\d{1,2}:\d{2}$/.test(String(e.doorsOpen || '')) ? clock(e.doorsOpen) : null,
        mapUrl: /^https:\/\/\S+$/i.test(String(e.locationUrl || '')) ? e.locationUrl : null,
        words: e.genres,
        priceLabel: trip
            ? (sale.state === 'open'
                ? (hold ? t('Book with ₹{amount}', { amount: Number(hold).toLocaleString('en-IN') }) : price ? t('₹{amount} per person', { amount: Number(price).toLocaleString('en-IN') }) : t('Booking open'))
                : sale.state === 'upcoming' ? t('Booking opens soon') : t('Booking closed'))
            : sale.state === 'open'
            ? (free ? t('Free entry') : price ? t('₹{amount} onwards', { amount: Number(price).toLocaleString('en-IN') }) : t('Tickets on sale'))
            : sale.state === 'upcoming' ? t('Tickets soon') : t('Sales closed'),
        onSale: sale.state === 'open',
        price: Number(price) || null,
        free,
        label: null,
        featured: Boolean(e.isPinned || e.featured),
        promoted: Boolean(e.promoted),
        to: appPath(`/tickets/${encodeURIComponent(e.id)}`),
        linkState: from ? { backgroundLocation: from } : undefined,
    };
};

const FEED_PRICE = { guestlist: 'Free · get on the list', giveaway: 'Free to enter' };

export const fromFeed = (i, from) => ({
    key: i.key,
    kind: i.type,
    title: i.title || '',
    image: i.image || brandThumb(i.title),
    ambientColor: i.ambientColor || null,
    when: dayDate(i.date),
    timeLabel: isPresent(i.time) ? clock(i.time) : null,
    venue: i.venue || null,
    city: i.city || null,
    category: null,
    priceLabel: t(FEED_PRICE[i.type] || 'Open'),
    onSale: true,
    price: null,
    free: true,
    label: i.label || null,
    featured: Boolean(i.pinned),
    promoted: Boolean(i.promoted),
    to: i.to,
    linkState: from && i.to ? { backgroundLocation: from } : undefined,
});

/* A show sold on another app (app/shows/useShowListings). It opens its own page here first, never the ticket site straight away. */
export const fromListing = (l, from) => ({
    key: `listing:${l.id}`,
    kind: 'shows',
    title: l.title || '',
    // Who's playing, by name: for search and for an artist's own page.
    lineup: Array.isArray(l.lineup) ? l.lineup : [],
    image: l.image || brandThumb(l.title),
    ambientColor: null,
    when: dayDate(l.date),
    until: l.endDate ? dayDate(l.endDate) : null,
    timeLabel: isPresent(l.time) ? clock(l.time) : null,
    venue: l.venue || null,
    // A national festival belongs to every city, so it counts as near everyone.
    city: l.national ? null : l.city || null,
    // Where it really is, to say so.
    heldIn: l.city || null,
    category: l.type || null,
    genre: l.type || null,
    priceLabel: l.soldOut ? t('Sold out') : l.linkBroken ? t('Tickets soon') : l.free ? t('Free entry') : l.priceFrom ? t('₹{amount} onwards', { amount: Number(l.priceFrom).toLocaleString('en-IN') }) : t('Tickets on sale'),
    onSale: !l.soldOut && !l.linkBroken,
    price: l.priceFrom || null,
    free: l.free === true,
    label: null,
    featured: l.pinned === true,
    promoted: l.promoted === true,
    elsewhere: true,
    // Listed for students: picked for Campus by the team, or with a student price.
    // The app its tickets are sold on ("SkillBox"), to say so.
    platform: l.platform || null,
    // How many people said they're going.
    goingCount: Number(l.going) || 0,
    // For Ask Newbi's answers about one show: what its page says.
    age: l.age || null,
    gates: isPresent(l.gates) ? clock(l.gates) : null,
    mapUrl: l.mapUrl || null,
    priceTo: l.priceTo || null,
    about: l.description || null,
    campus: l.campus === true || l.student === true,
    studentPrice: l.student === true,
    to: appPath(`/shows/${encodeURIComponent(l.id)}`),
    linkState: from ? { backgroundLocation: from } : undefined,
});

/* "SAT, 13 DEC · 8:00 PM", or null without a date. plain: "Sat 13 Dec · 8:00 PM", and Today or Tomorrow by name. */
export const whenLabel = (item, { plain = false } = {}) => {
    if (!item.when) return null;
    if (plain) {
        const n = daysAway(item.when);
        return [n === 0 ? t('Today') : n === 1 ? t('Tomorrow') : format(item.when, 'EEE d MMM'), item.timeLabel].filter(Boolean).join(' · ');
    }
    const day = format(item.when, 'EEE, d MMM').toUpperCase();
    return item.timeLabel ? `${day} · ${item.timeLabel.replace(':00 ', ' ')}` : day;
};

/* ── Date filters ── */

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export const DATE_FILTERS = [
    { key: 'all', label: 'Any date' },
    { key: 'today', label: 'Today' },
    { key: 'tomorrow', label: 'Tomorrow' },
    { key: 'weekend', label: 'This weekend' },
    { key: 'week', label: 'Next 7 days' },
    { key: 'thisweek', label: 'This week' },
    { key: 'nextweek', label: 'Next week' },
];

/* "2027-01-02": one day, as the day strip sets it in ?when=. */
export const isDayKey = (key) => /^\d{4}-\d{2}-\d{2}$/.test(String(key || ''));
export const dayKey = (date) => format(date, 'yyyy-MM-dd');

/* [from, to) for a date filter (a named one or a single day), or null for any date. The weekend is Saturday and Sunday (today, if it's one of them). */
export const dateRange = (key, now = new Date()) => {
    const today = startOfDay(now);
    if (isDayKey(key)) {
        const day = dayDate(key);
        return day ? [day, addDays(day, 1)] : null;
    }
    if (key === 'today') return [today, addDays(today, 1)];
    if (key === 'tomorrow') return [addDays(today, 1), addDays(today, 2)];
    if (key === 'week') return [today, addDays(today, 7)];
    if (key === 'weekend') {
        const dow = today.getDay(); // 0 Sun … 6 Sat
        const sat = dow === 0 ? addDays(today, -1) : addDays(today, 6 - dow);
        return [dow === 0 ? today : sat, addDays(sat, 2)];
    }
    // Either side of the weekend, with no gap or overlap: up to Friday, and the week after.
    const [weekendFrom, weekendTo] = key === 'thisweek' || key === 'nextweek' ? dateRange('weekend', now) : [];
    if (key === 'thisweek') return [today, weekendFrom];
    if (key === 'nextweek') return [weekendTo, addDays(weekendTo, 7)];
    return null;
};

export const inRange = (item, range) => {
    if (!range) return true;
    if (!item.when) return false;
    // A festival counts on every day it runs.
    return (item.until || item.when) >= range[0] && item.when < range[1];
};

// Words that say nothing about which show ("something free this weekend in delhi" → "delhi").
const FILLER = new Set(['the', 'and', 'for', 'with', 'this', 'that', 'some', 'something', 'anything', 'show', 'shows', 'near', 'me', 'any', 'want', 'looking',
    'under', 'below', 'weekend', 'today', 'tonight', 'tomorrow', 'free', 'night', 'week', 'next', 'month', 'friends', 'good', 'best', 'event', 'events',
    'kuch', 'mein', 'koi', 'hai', 'chahiye', 'wala', 'wali', 'aaj', 'kal']);

/* Plain search: the whole phrase, or failing that any telling word in it (title, venue, city, type). */
export const matchesSearch = (item, query) => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const hay = [item.title, item.venue, item.city, item.category, ...(item.lineup || [])].map(v => String(v || '').toLowerCase()).join(' · ');
    if (hay.includes(q)) return true;
    const words = q.split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3 && !FILLER.has(w));
    return words.length > 0 && words.some(w => hay.includes(w));
};

/*
 * The spotlight at the top: promoted first, then what you can book or join
 * now (pinned ones ahead), then the rest, each with concerts and festivals ahead
 * and soonest first; at most `max`. A
 * pinned show whose sales have closed drops behind the ones still open.
 * Something always shows when there's anything with a picture.
 */
export const pickFeatured = (items, max = 5) => {
    const soonest = (a, b) => (a.when?.getTime() ?? Infinity) - (b.when?.getTime() ?? Infinity);
    const bookable = (i) => i.kind === 'shows' || i.kind === 'trips';
    const rank = (i) => (i.promoted ? 0 : i.featured && i.onSale ? 1 : bookable(i) && i.onSale ? 2 : i.featured ? 3 : i.onSale ? 4 : 5);
    return items
        .filter(i => i.image)
        .sort((a, b) => rank(a) - rank(b) || isConcert(b) - isConcert(a) || soonest(a, b))
        .slice(0, max);
};

/*
 * Explore's deck: what's near, plus whatever the team featured (or was paid for) in any
 * city, since featuring a show means everyone sees it. Other cities fill in the rest only
 * when there's little near.
 */
export const deckItems = (nearby, elsewhere, max = 6) => {
    const everywhere = elsewhere.filter(i => i.featured || i.promoted);
    const lead = pickFeatured([...nearby, ...everywhere], max);
    return nearby.length > 2 ? lead : [...lead, ...pickFeatured(elsewhere.filter(i => !everywhere.includes(i)), max)].slice(0, max);
};

/* ── The day strip and the by-date list ── */

/* The days that have something on, soonest first: [{ key: '2027-01-02', date, count }]. */
export const daysWithItems = (items, max = 21, now = new Date()) => {
    const today = startOfDay(now);
    const byDay = new Map();
    items.forEach((i) => {
        if (!i.when || i.when < today) return;
        const key = dayKey(i.when);
        const day = byDay.get(key) || { key, date: startOfDay(i.when), count: 0 };
        day.count += 1;
        byDay.set(key, day);
    });
    return [...byDay.values()].sort((a, b) => a.date - b.date).slice(0, max);
};

/* How far off a day is, in whole days from today (0 today, 1 tomorrow), or null without a date. */
export const daysAway = (date, now = new Date()) => (date ? Math.round((startOfDay(date) - startOfDay(now)) / 86400000) : null);

/* "Today", "Tomorrow", "In 5 days" for the next two weeks; null further out (the date says it). */
export const countdownLabel = (item, now = new Date()) => {
    const n = daysAway(item.when, now);
    if (n === null || n < 0 || n > 14) return null;
    return n === 0 ? t('Today') : n === 1 ? t('Tomorrow') : t('In {n} days', { n });
};

/*
 * A longer list by stretch rather than by day, so a grid of cards fills up:
 * this week, this weekend, next week, then month by month, last what has no date.
 * → [{ key, title, items }], the stretches in the order the items come in, and concerts
 * and festivals first in each.
 */
export const groupByStretch = (items, now = new Date()) => {
    const named = ['thisweek', 'weekend', 'nextweek'].map(key => ({ key, title: DATE_FILTERS.find(d => d.key === key).label, range: dateRange(key, now) }));
    const groups = new Map();
    items.forEach((i) => {
        const stretch = !i.when ? { key: 'open', title: 'Open now' }
            : named.find(n => inRange(i, n.range))
            || { key: format(i.when, 'yyyy-MM'), title: format(i.when, i.when - now < 330 * 86400000 ? 'MMMM' : 'MMMM yyyy') };
        if (!groups.has(stretch.key)) groups.set(stretch.key, { key: stretch.key, title: stretch.title, items: [] });
        groups.get(stretch.key).items.push(i);
    });
    const open = groups.get('open');
    groups.delete('open');
    return [...groups.values(), ...(open ? [open] : [])].map(g => ({ ...g, items: concertsFirst(g.items) }));
};

/* ── Quick picks ── */

export const PICKS = [
    { key: 'weekend', label: 'This weekend', test: (i, now) => inRange(i, dateRange('weekend', now)) },
    { key: 'free', label: 'Free', test: (i) => i.free && i.onSale },
    { key: 'under500', label: 'Under ₹500', test: (i) => i.kind === 'shows' && i.onSale && i.price > 0 && i.price < 500 },
];

/* The picks worth showing: ones that match something, but not everything. */
export const usefulPicks = (items, now = new Date()) => PICKS
    .map(p => ({ ...p, count: items.filter(i => p.test(i, now)).length }))
    .filter(p => p.count > 0 && p.count < items.length);

/* The types of show with something on, busiest first: only worth offering when there are at least two. "Other" says nothing, so it isn't one. */
export const genresOf = (items) => {
    const counts = new Map();
    items.forEach(i => { if (i.genre && i.genre !== 'Other') counts.set(i.genre, (counts.get(i.genre) || 0) + 1); });
    return counts.size > 1 ? [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g) : [];
};

/* What the AI search sees of an item (api/_lib/exploreSearch.js): public listing facts only. */
export const toAiItem = (i) => ({
    key: i.key,
    title: i.title,
    kind: i.kind,
    date: i.when ? format(i.when, 'yyyy-MM-dd') : null,
    time: i.timeLabel,
    venue: i.venue,
    city: i.city,
    category: i.category,
    price: i.price,
    free: i.free,
    artists: (i.lineup || []).slice(0, 8),
});
