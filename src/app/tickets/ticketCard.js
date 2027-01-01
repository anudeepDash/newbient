import { format } from 'date-fns';
import { isPresent } from '../../lib/present';
import { createElement } from 'react';
import { eventSaleState, isTrip } from '../../lib/ticketing';
import { onlyGenderOf } from '../../lib/trips';
import { GhumiBadge, OnlyGenderBadge } from '../../components/app/GhumiBrand';
import { appPath } from '../host';
import { fromPrice } from './useTicketedEvents';
import { clock, datesShort, venueName } from './eventDetails';
import { t as tNow } from '../../i18n';

/*
 * A show that sells tickets, as a card (Explore, and anywhere else that lists
 * shows). Tapping it opens /tickets/:id (EventPage) as a sheet over the list;
 * booking happens there.
 */

const dayLabel = (day) => {
    if (!day) return null;
    const d = new Date(`${day}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : format(d, 'EEE d MMM');
};
const rupees = (n) => (n ? tNow('From ₹{amount}', { amount: Number(n).toLocaleString('en-IN') }) : null);

/* A Ghumi Ghumi India trip: its badge, the dates as a range and the price per person. */
const tripCard = (e, from, sale) => {
    const price = fromPrice(e);
    return {
        type: 'event',
        image: e.image || e.poster || null,
        ambientColor: e.ambientColor,
        title: e.title,
        chips: [{ label: venueName(e) || e.city }],
        brand: createElement(GhumiBadge, { height: 12, className: 'h-[18px] rounded-md px-1.5' }),
        badges: onlyGenderOf(e) ? createElement(OnlyGenderBadge, { gender: onlyGenderOf(e), plain: true }) : null,
        meta: [
            { label: datesShort(e) || dayLabel(e.day) },
            { label: e.moreDates ? tNow('+{n} more dates', { n: e.moreDates }) : null },
            { label: e.city ? tNow('From {city}', { city: e.city }) : null },
        ],
        stats: [
            { label: tNow('Per person'), value: sale.state === 'open' ? (price ? tNow('₹{amount} each', { amount: Number(price).toLocaleString('en-IN') }) : tNow('Free')) : sale.state === 'upcoming' ? tNow('Soon') : tNow('Closed'), tone: 'accent' },
        ],
        cta: { label: sale.state === 'open' ? tNow('See the trip') : tNow('See details') },
        to: appPath(`/tickets/${encodeURIComponent(e.id)}`),
        linkState: from ? { backgroundLocation: from } : undefined,
    };
};

export const ticketCard = (e, from) => {
    const sale = eventSaleState(e);
    if (isTrip(e)) return tripCard(e, from, sale);
    return {
        type: 'event',
        image: e.image || e.poster || null,
        ambientColor: e.ambientColor,
        title: e.title,
        chips: [{ label: [venueName(e), e.city].filter(isPresent).join(', ') }],
        meta: [
            { label: dayLabel(e.day) },
            { label: isPresent(e.time) ? clock(e.time) : null },
        ],
        stats: [
            { label: tNow('Tickets'), value: sale.state === 'open' ? rupees(fromPrice(e)) : sale.state === 'upcoming' ? tNow('Soon') : tNow('Closed'), tone: 'accent' },
        ],
        cta: { label: sale.state === 'open' ? tNow('Book tickets') : tNow('See details') },
        // Opens like every other card: a sheet over the list.
        to: appPath(`/tickets/${encodeURIComponent(e.id)}`),
        linkState: from ? { backgroundLocation: from } : undefined,
    };
};

/* A show sold on another app (app/shows), as the same card. */
export const listingCard = (l, from) => ({
    type: 'event',
    image: l.image || null,
    title: l.title,
    chips: [{ label: [l.venue, l.city].filter(isPresent).join(', ') }],
    meta: [
        { label: dayLabel(l.date) },
        { label: isPresent(l.time) ? clock(l.time) : null },
    ],
    stats: [
        { label: tNow('Tickets'), value: l.soldOut ? tNow('Sold out') : l.linkBroken ? tNow('Soon') : l.free ? tNow('Free') : rupees(l.priceFrom) || tNow('On sale'), tone: 'accent' },
    ],
    cta: { label: tNow('See show') },
    to: appPath(`/shows/${encodeURIComponent(l.id)}`),
    linkState: from ? { backgroundLocation: from } : undefined,
});
