import { useMemo } from 'react';
import { format } from 'date-fns';
import { useAppStore } from '../../lib/store/appStore';
import { eventSaleState, onePerTrip, isTrip } from '../../lib/ticketing';
import { usePublicFeed } from '../usePublicFeed';
import { fromPrice, isListed, useTicketedEvents } from '../tickets/useTicketedEvents';
import { lineupOf } from '../tickets/eventDetails';
import { listingCard, ticketCard } from '../tickets/ticketCard';
import { useShowListings } from '../shows/useShowListings';
import { fromListing, fromShow } from '../explore/exploreItems';
import { withCard } from '../explore/exploreParts';
import { showCard } from '../cards';

/*
 * Everything with a date that Home can show, soonest first, in Explore's item shape
 * with its card: our ticket sales, the site's events and guestlists (each only when
 * "Where it shows → App home" is on in the admin) and shows sold on other apps.
 *
 * `ours`: ours to sell or fill, so it's listed whatever the city, comes before shows sold
 * elsewhere and says Featured.
 */
export const useHomeItems = (location) => {
    const { events: ticketed, loaded: salesLoaded } = useTicketedEvents();
    const feed = usePublicFeed();
    const community = useAppStore(s => s.communityFeed);
    const { shows: listings, loaded: listingsLoaded } = useShowListings();
    return useMemo(() => {
        const byId = new Map();
        // An event card made from a guestlist is keyed by that list, so the two show once.
        // A website card that only points at a volunteer gig stays off: gigs are link-only in the app.
        (feed?.events || []).filter(e => e.showInApp !== false && !(e.gigId && !e.isTicketed && !e.hasGuestlist)).forEach(e => byId.set(e.guestlistId || e.id, {
            id: e.guestlistId || e.id, title: e.title, image: e.image, ambientColor: e.ambientColor, day: e.date, time: e.time, venue: e.location, city: e.city,
            category: e.category, ticketed: e.isTicketed, guestlist: e.hasGuestlist, giveawaySlug: e.giveawaySlug,
        }));
        (community || []).filter(i => i.type === 'guestlist' && i.showInApp && i.date).forEach((i) => {
            const day = i.date instanceof Date ? format(i.date, 'yyyy-MM-dd') : String(i.date).slice(0, 10);
            const had = byId.get(i.id) || {};
            // The list's own details win over a copied event card (it has the time).
            byId.set(i.id, {
                ...had, id: i.id, title: i.title, image: i.image || had.image, ambientColor: i.ambientColor || had.ambientColor, day, time: i.time || had.time,
                venue: i.venue, city: i.city, guestlist: true, featured: Boolean(i.pinned), promoted: Boolean(i.promoted),
            });
        });
        // A link-only sale (listed: false) stays off Home, whatever its App home switch says.
        // One whose sales have closed leaves Home (Explore still has it), unless it hasn't opened yet.
        const live = e => ['open', 'upcoming'].includes(eventSaleState(e).state);
        (ticketed || []).filter(e => !live(e)).forEach(e => byId.delete(e.id));
        onePerTrip((ticketed || []).filter(e => e.showInApp !== false && isListed(e) && live(e))).forEach(e => byId.set(e.id, {
            ...(byId.get(e.id) || {}),
            id: e.id, title: e.title, image: e.image || e.poster || null, ambientColor: e.ambientColor, day: e.day, time: e.time, venue: e.venue || e.location,
            city: e.city, category: e.category || e.performanceType, ticketed: true, price: fromPrice(e), sale: e,
        }));

        const today = format(new Date(), 'yyyy-MM-dd');
        const own = [...byId.values()].filter(e => e.day && e.day >= today).map((e) => {
            if (e.sale) {
                const item = { ...fromShow(e.sale, location), words: e.sale.genres, lineup: lineupOf(e.sale).map(a => a.name), ours: true };
                return withCard(item, isTrip(e.sale) ? ticketCard(e.sale, location) : showCard(e, { from: location }));
            }
            const card = showCard(e, { from: location });
            return withCard({
                key: `${e.guestlist ? 'guestlist' : 'event'}:${e.id}`, kind: e.guestlist ? 'guestlist' : e.giveawaySlug ? 'giveaway' : 'shows',
                title: e.title || '', when: new Date(`${String(e.day).slice(0, 10)}T00:00:00`), city: e.city || null, category: e.category || null,
                featured: e.featured, promoted: e.promoted, onSale: Boolean(card.to), ours: true, to: card.to,
            }, card);
        });
        const elsewhere = listings.filter(l => (l.endDate || l.date) >= today).map(l => withCard({ ...fromListing(l, location), lineup: l.lineup }, listingCard(l, location)));
        const items = [...own, ...elsewhere].sort((a, b) => (a.when?.getTime() ?? Infinity) - (b.when?.getTime() ?? Infinity));
        return { items, loaded: salesLoaded && listingsLoaded };
    }, [ticketed, salesLoaded, feed, community, listings, listingsLoaded, location]);
};
