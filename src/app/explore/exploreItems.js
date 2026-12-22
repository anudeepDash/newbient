import { format } from 'date-fns';
import { appPath } from '../host';
import { eventSaleState, isTrip } from '../../lib/ticketing';
import { lowestBookingAmount, onlyGenderOf } from '../../lib/trips';
import { fromPrice } from '../tickets/useTicketedEvents';
import { clock, venueName } from '../tickets/eventDetails';
import { isPresent } from '../../lib/present';
import { t } from '../../i18n';
import { brandThumb } from '../../lib/brandThumbs';

/*
 * Explore's items: shows that sell tickets and the community feed (guestlists
 * and giveaways) in one shape, so the featured carousel, the rails and the
 * grid draw them the same way.
 *
 *   { key, kind: 'shows'|'guestlist'|'giveaway', title, image, ambientColor,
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
    return {
        key: `show:${e.id}`,
        kind: trip ? 'trips' : 'shows',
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
        priceLabel: trip
            ? (sale.state === 'open'
                ? (hold ? t('Book with ₹{amount}', { amount: Number(hold).toLocaleString('en-IN') }) : price ? t('₹{amount} per person', { amount: Number(price).toLocaleString('en-IN') }) : t('Booking open'))
                : sale.state === 'upcoming' ? t('Booking opens soon') : t('Booking closed'))
            : sale.state === 'open'
            ? (price ? t('₹{amount} onwards', { amount: Number(price).toLocaleString('en-IN') }) : t('Tickets on sale'))
            : sale.state === 'upcoming' ? t('Tickets soon') : t('Sales closed'),
        onSale: sale.state === 'open',
        price: Number(price) || null,
        free: false,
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

/* "SAT, 13 DEC · 8:00 PM", or null without a date. */
export const whenLabel = (item) => {
    if (!item.when) return null;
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
];

/* [from, to) for a date filter, or null for any date. The weekend is Saturday and Sunday (today, if it's one of them). */
export const dateRange = (key, now = new Date()) => {
    const today = startOfDay(now);
    if (key === 'today') return [today, addDays(today, 1)];
    if (key === 'tomorrow') return [addDays(today, 1), addDays(today, 2)];
    if (key === 'week') return [today, addDays(today, 7)];
    if (key === 'weekend') {
        const dow = today.getDay(); // 0 Sun … 6 Sat
        const sat = dow === 0 ? addDays(today, -1) : addDays(today, 6 - dow);
        return [dow === 0 ? today : sat, addDays(sat, 2)];
    }
    return null;
};

export const inRange = (item, range) => {
    if (!range) return true;
    if (!item.when) return false;
    return item.when >= range[0] && item.when < range[1];
};

// Words that say nothing about which show ("something free this weekend in delhi" → "delhi").
const FILLER = new Set(['the', 'and', 'for', 'with', 'this', 'that', 'some', 'something', 'anything', 'show', 'shows', 'near', 'me', 'any', 'want', 'looking',
    'under', 'below', 'weekend', 'today', 'tonight', 'tomorrow', 'free', 'night', 'week', 'next', 'month', 'friends', 'good', 'best', 'event', 'events',
    'kuch', 'mein', 'koi', 'hai', 'chahiye', 'wala', 'wali', 'aaj', 'kal']);

/* Plain search: the whole phrase, or failing that any telling word in it (title, venue, city, type). */
export const matchesSearch = (item, query) => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const hay = [item.title, item.venue, item.city, item.category].map(v => String(v || '').toLowerCase()).join(' · ');
    if (hay.includes(q)) return true;
    const words = q.split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3 && !FILLER.has(w));
    return words.length > 0 && words.some(w => hay.includes(w));
};

/*
 * The carousel at the top: promoted, then featured, then shows on sale, then
 * whatever has a picture, soonest first; at most `max`. Something always
 * shows when there's anything with a picture.
 */
export const pickFeatured = (items, max = 6) => {
    const soonest = (a, b) => (a.when?.getTime() ?? Infinity) - (b.when?.getTime() ?? Infinity);
    const rank = (i) => (i.promoted ? 0 : i.featured ? 1 : (i.kind === 'shows' || i.kind === 'trips') && i.onSale ? 2 : 3);
    return items
        .filter(i => i.image)
        .sort((a, b) => rank(a) - rank(b) || soonest(a, b))
        .slice(0, max);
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
});
