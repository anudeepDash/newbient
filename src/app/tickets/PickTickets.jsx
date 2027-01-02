import React, { useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import ZoomIn from '../../icons/zoom-in';
import ZoomOut from '../../icons/zoom-out';
import ChevronDown from '../../icons/chevron-down';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { eventVenueMap, mapHasPickableZones, tierColor } from '../../lib/venueMap';
import { isTrip, tierMinPerOrder } from '../../lib/ticketing';
import VenueMapView from '../../components/venue/VenueMapView';
import { HAIR, MUTED } from '../creator/home/plain';
import { useT } from '../../i18n';
import { ACCENT, rupees, Stepper } from './ticketParts';
import { PackageLists } from './tripParts';

/*
 * Booking step 1: the ticket types (and, when the event has one, the venue
 * map: tap a zone to add its ticket type). Each row says what it costs,
 * what's included, how many are left and whether it's on sale yet, in the
 * same plain look as the other steps (./ticketParts).
 */

const when = (d) => (d ? format(d, 'EEE d MMM, h:mm a') : '');

export const useDarkMode = () => (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

/* The map with zoom buttons; on phones it scrolls sideways when zoomed. */
export const ZoomableMap = ({ children, label }) => {
    const [zoom, setZoom] = useState(1);
    return (
        <div className="relative overflow-hidden rounded-3xl border border-black/[0.06] dark:border-white/[0.08]">
            {/* Only a scroll area of its own when zoomed in, so a swipe over the map still scrolls the page. */}
            <div className={zoom > 1 ? 'max-h-[56dvh] overflow-auto overscroll-contain [-webkit-overflow-scrolling:touch]' : 'overflow-hidden'} aria-label={label}>
                <div style={{ width: `${zoom * 100}%` }} className="transition-[width] duration-200">{children}</div>
            </div>
            <div className="absolute right-2 top-2 flex flex-col gap-1.5">
                {[['in', ZoomIn, () => setZoom(z => Math.min(3, z + 0.5)), zoom >= 3], ['out', ZoomOut, () => setZoom(z => Math.max(1, z - 0.5)), zoom <= 1]].map(([k, Icon, onClick, disabled]) => (
                    <button key={k} type="button" aria-label={k === 'in' ? 'Zoom in' : 'Zoom out'} onClick={onClick} disabled={disabled}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-black/[0.08] bg-white/90 text-gray-700 shadow-sm backdrop-blur disabled:opacity-40 dark:border-white/[0.12] dark:bg-[#0d0f15]/90 dark:text-zinc-200">
                        <Icon size={17} />
                    </button>
                ))}
            </div>
        </div>
    );
};

/* How a ticket type stands, in a word or two: sold out, not on sale yet, nearly gone. */
const StateLine = ({ state, left }) => {
    const t = useT();
    if (state.state === 'sold_out') return <span className="font-bold text-red-600 dark:text-red-400">{t('Sold out')}</span>;
    if (state.state === 'upcoming') return <span className="font-semibold text-sky-700 dark:text-sky-300">{t('On sale {when}', { when: when(state.opensAt) })}</span>;
    if (state.state === 'closed') return <span className="font-semibold">{t('Sale ended')}</span>;
    if (left !== null && left !== undefined && left <= 20) return <span className="font-bold text-amber-600 dark:text-amber-400">{t('Only {count} left', { count: left })}</span>;
    return null;
};

/*
 * One ticket type (or trip package), as a row of the list: its name, the price, what it is in
 * plain words, and the − 2 + on the right. No box around it: the count is what shows it's picked.
 * `dot`: the colour of its zone on the venue map, only when the show has a map.
 */
export const TierCard = ({ tier, index, co, highlight, trip = false, dot = false }) => {
    const t = useT();
    const n = co.cart[tier.id] || 0;
    const state = co.tierState(tier);
    const left = co.tierLeft(tier.id);
    const onSale = state.state === 'on_sale';
    const min = tierMinPerOrder(tier);
    // What the price buys, as words beside it.
    const facts = [
        trip && tier.price > 0 && tier.admits <= 1 && t('per person'),
        tier.admits > 1 && (trip ? t('For {n} people', { n: tier.admits }) : t('Admits {n}', { n: tier.admits })),
        trip && isPresent(tier.duration) && tier.duration,
    ].filter(Boolean);
    return (
        <div
            id={`tier-${tier.id}`}
            className={cn(
                'scroll-mt-24 py-5 transition-colors duration-500',
                !onSale && n === 0 && 'opacity-60',
                // Picked on the venue map a moment ago: the row lights up, then settles.
                highlight && '-mx-3 rounded-2xl bg-emerald-500/10 px-3 dark:bg-neon-green/10',
            )}
        >
            <div className="flex items-start gap-4">
                <div className="min-w-0 flex-1">
                    {isPresent(tier.badge) && onSale && <p className={cn('mb-1 text-[13px] font-bold leading-none', ACCENT)}>{t(tier.badge)}</p>}
                    <p className="flex items-baseline gap-2 text-[17px] font-bold leading-tight tracking-[-0.01em]">
                        {dot && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: tierColor(tier, index) }} aria-hidden="true" />}
                        <span className="min-w-0">{tier.name}</span>
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
                        <span className="font-heading text-[20px] font-black leading-none tracking-[-0.02em] tabular-nums">{tier.price > 0 ? rupees(tier.price) : t('Free')}</span>
                        {tier.originalPrice && <span className={cn('text-[14px] font-semibold line-through', MUTED)}>{rupees(tier.originalPrice)}</span>}
                        {facts.length > 0 && <span className={cn('text-[14px]', MUTED)}>{facts.join(' · ')}</span>}
                    </p>
                    {isPresent(tier.description) && <p className={cn('mt-2 text-[14px] leading-snug', MUTED)}>{tier.description}</p>}
                    <p className={cn('mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[13px] empty:hidden', MUTED)}>
                        <StateLine state={state} left={left} />
                        {min > 1 && onSale && <span>{trip ? t('Book {n} or more together', { n: min }) : t('Sold in sets of {n}+', { n: min })}</span>}
                    </p>
                    {trip && ((tier.includes || []).length > 0 || (tier.excludes || []).length > 0) && (
                        <details className="group mt-1">
                            <summary className="flex h-10 cursor-pointer list-none items-center gap-1 text-[14px] font-bold underline decoration-black/25 underline-offset-4 dark:decoration-white/30 [&::-webkit-details-marker]:hidden">
                                {t('What’s included')} <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
                            </summary>
                            <PackageLists tier={tier} className="pb-1 pt-1" />
                        </details>
                    )}
                </div>
                {onSale || n > 0 ? (
                    <Stepper
                        value={n}
                        label={tier.name}
                        onMinus={() => co.changeTier(tier.id, -1)}
                        onPlus={() => co.changeTier(tier.id, 1)}
                        minusDisabled={n === 0}
                        plusDisabled={!co.canAdd(tier)}
                        addLabel={n === 0 ? t('Add') : null}
                    />
                ) : null}
            </div>
        </div>
    );
};

/* Where sales stand, said on the page: a bold line and a quiet one, not a coloured box. */
const Say = ({ title, children }) => (
    <div>
        {title && <p className="font-heading text-[20px] font-extrabold leading-tight tracking-[-0.02em]">{title}</p>}
        {isPresent(children) && <p className={cn('text-[15px] leading-snug', title && 'mt-1', MUTED)}>{children}</p>}
    </div>
);

const PickTickets = ({ event, co }) => {
    const t = useT();
    const map = useMemo(() => eventVenueMap(event), [event]);
    const pickable = map && mapHasPickableZones(map, co.tiers);
    const [flash, setFlash] = useState(null);
    const timer = useRef(null);
    const dark = useDarkMode();
    const trip = isTrip(event);

    const pickZone = (tierId) => {
        if (!co.cart[tierId]) co.changeTier(tierId, 1);
        setFlash(tierId);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setFlash(null), 1600);
        document.getElementById(`tier-${tierId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    return (
        <div className="space-y-6 pb-2 pt-1">
            {co.sale.state === 'upcoming' && <Say title={t('Sales open soon')}>{trip ? t('Bookings open {when}.', { when: when(co.sale.opensAt) }) : t('Tickets go on sale {when}.', { when: when(co.sale.opensAt) })}</Say>}
            {co.sale.state === 'paused' && <Say title={t('Sales are paused')}>{t('Check back soon.')}</Say>}
            {co.sale.state === 'closed' && <Say title={t('Sales have ended')}>{trip ? t('Bookings for this trip have closed.') : t('Tickets for this show aren’t on sale any more.')}</Say>}
            {co.sale.state === 'open' && co.soldOut && <Say title={t('Sold out')}>{trip ? t('Every spot on this trip has gone. Check back in case one opens up.') : t('Every ticket for this show has gone. Check back in case more are released.')}</Say>}
            {isPresent(event.ticketingDescription) && <p className={cn('whitespace-pre-line text-[15px] leading-snug', MUTED)}>{event.ticketingDescription}</p>}

            {map && !trip && (
                <section className="space-y-2">
                    <ZoomableMap label={t('Venue map')}>
                        <VenueMapView map={map} tiers={co.tiers} picked={co.cart} tierLeft={co.tierLeft} onPick={pickable && co.sale.state === 'open' ? pickZone : undefined} dark={dark} />
                    </ZoomableMap>
                    {pickable && co.sale.state === 'open' && <p className={cn('text-[14px]', MUTED)}>{t('Tap a zone to add it, then choose how many below.')}</p>}
                </section>
            )}

            {/* No title over the list: the step above already says Tickets, and the bar below says to pick. */}
            <section aria-label={trip ? t('Packages') : t('Ticket types')}>
                <div className={cn(HAIR, '-mt-3')}>
                    {co.visibleTiers.map((tier) => (
                        <TierCard key={tier.id} tier={tier} index={co.tiers.indexOf(tier)} co={co} highlight={flash === tier.id} trip={trip} dot={Boolean(map) && !trip} />
                    ))}
                </div>
                {co.count > 0 && co.orderMax < 20 && (
                    <p className={cn('mt-2 text-[13px]', MUTED)}>{trip ? t('Up to {max} per booking.', { max: co.orderMax }) : t('Up to {max} tickets per booking.', { max: co.orderMax })}</p>
                )}
            </section>
        </div>
    );
};

export default PickTickets;
