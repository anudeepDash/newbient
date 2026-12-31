import MapPin from '../../icons/map-pin';
import CalendarDays from '../../icons/calendar-days';
import Clock from '../../icons/clock';
import IndianRupee from '../../icons/indian-rupee';
import { format } from 'date-fns';
import { isPresent } from '../../lib/present';
import { createElement } from 'react';
import Plane from '../../icons/plane';
import { eventSaleState, isTrip } from '../../lib/ticketing';
import { lowestBookingAmount, onlyGenderOf } from '../../lib/trips';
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

/* A Ghumi Ghumi India trip: its badge, the dates as a range, the price per person and what holds a spot. */
const tripCard = (e, from, sale) => {
    const price = fromPrice(e);
    const hold = lowestBookingAmount(e);
    return {
        type: 'event',
        image: e.image || e.poster || null,
        ambientColor: e.ambientColor,
        title: e.title,
        eyebrow: e.category || tNow('Group trip'),
        description: e.description,
        chips: [{ icon: Plane, label: venueName(e) || e.city }],
        // The brand sits by the eyebrow, so the pills have room for the dates and "Women only" / "Men only".
        brand: createElement(GhumiBadge),
        badges: onlyGenderOf(e) ? createElement(OnlyGenderBadge, { gender: onlyGenderOf(e) }) : null,
        meta: [
            { icon: CalendarDays, label: datesShort(e) || dayLabel(e.day) },
            { label: e.moreDates ? tNow('+{n} more dates', { n: e.moreDates }) : null },
            { icon: MapPin, label: e.city ? tNow('From {city}', { city: e.city }) : null },
        ],
        stats: [
            { label: tNow('Per person'), value: sale.state === 'open' ? (price ? `₹${Number(price).toLocaleString('en-IN')}` : tNow('Free')) : sale.state === 'upcoming' ? tNow('Soon') : tNow('Closed'), icon: IndianRupee, tone: 'accent' },
            { label: tNow('Book with'), value: sale.state === 'open' && hold ? `₹${Number(hold).toLocaleString('en-IN')}` : null, icon: IndianRupee },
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
        eyebrow: e.category || e.performanceType || null,
        description: e.description,
        chips: [{ icon: MapPin, label: e.city }],
        meta: [
            { icon: CalendarDays, label: dayLabel(e.day) },
            { icon: Clock, label: isPresent(e.time) ? clock(e.time) : null },
        ],
        stats: [
            { label: tNow('Tickets'), value: sale.state === 'open' ? rupees(fromPrice(e)) : sale.state === 'upcoming' ? tNow('Soon') : tNow('Closed'), icon: IndianRupee, tone: 'accent' },
            { label: tNow('Venue'), value: venueName(e) || null, icon: MapPin },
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
    // "Other" says nothing about a show.
    eyebrow: l.type && l.type !== 'Other' ? l.type : null,
    description: l.description,
    chips: [{ icon: MapPin, label: [l.venue, l.city].filter(isPresent).join(', ') }],
    meta: [
        { icon: CalendarDays, label: dayLabel(l.date) },
        { icon: Clock, label: isPresent(l.time) ? clock(l.time) : null },
    ],
    stats: [
        { label: tNow('Tickets'), value: l.soldOut ? tNow('Sold out') : l.linkBroken ? tNow('Soon') : l.free ? tNow('Free') : rupees(l.priceFrom) || tNow('On sale'), icon: IndianRupee, tone: 'accent' },
        { label: tNow('Sold on'), value: l.platform },
    ],
    cta: { label: tNow('See show') },
    to: appPath(`/shows/${encodeURIComponent(l.id)}`),
    linkState: from ? { backgroundLocation: from } : undefined,
});
