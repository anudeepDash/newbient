import React, { useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import Compass from 'lucide-react/dist/esm/icons/compass';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import ListChecks from 'lucide-react/dist/esm/icons/list-checks';
import Gift from 'lucide-react/dist/esm/icons/gift';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import { Card } from '../../components/app';
import { useAppStore } from '../../lib/store/appStore';
import { isPresent } from '../../lib/present';
import { cn } from '../../lib/utils';
import { useAppContent } from '../useAppContent';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { feedCard } from '../cards';
import { isListed, useTicketedEvents } from '../tickets/useTicketedEvents';
import { ticketCard } from '../tickets/ticketCard';
import PageHeader, { PageBody } from './PageHeader';
import { CardGrid, CardSkeleton, EmptyState, SectionHeader } from './parts';
import { useT } from '../../i18n';
import { useLocalizedFeed } from '../../i18n/useHinglish';

/*
 * Explore: everything on at Newbi, in one place. Shows that sell tickets,
 * guestlists, giveaways and forms, filtered by kind (?type=) and city.
 * It took the place of the Tickets and Community tabs; /tickets and
 * /community still open here (pages/OldListRedirect.jsx).
 *
 * Volunteer gigs are not listed: each one is shared as its own link
 * (/gig/:id) from the admin. Your own passes live in You (/profile).
 */

const KINDS = [
    { key: 'all', label: 'All', icon: Compass },
    { key: 'shows', label: 'Shows', icon: Ticket },
    { key: 'guestlist', label: 'Guestlists', icon: ListChecks },
    { key: 'giveaway', label: 'Giveaways', icon: Gift },
    { key: 'form', label: 'Forms', icon: FileText },
];
const SECTION_TITLES = { shows: 'Shows with tickets', guestlist: 'Guestlists', giveaway: 'Giveaways', form: 'Forms' };

const Chips = ({ items, value, onChange, label }) => {
    const t = useT();
    return (
        <div role="tablist" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
            {items.map(({ key, label: text, icon }) => (
                <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={value === key}
                    onClick={() => onChange(key)}
                    className={cn(
                        'flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-bold transition-colors',
                        value === key
                            ? 'bg-gray-900 text-white dark:bg-white dark:text-black'
                            : 'border border-black/[0.08] bg-white text-gray-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300'
                    )}
                >
                    {icon && React.createElement(icon, { size: 15 })}
                    {t(text)}
                </button>
            ))}
        </div>
    );
};

const ExplorePage = () => {
    const t = useT();
    useDynamicMeta({ page: 'explore' });
    useAppContent({ campaigns: false });
    const location = useLocation();
    const [params, setParams] = useSearchParams();
    const [city, setCity] = useState('all');

    const { events: ticketed, loaded: showsLoaded } = useTicketedEvents();
    const shows = useMemo(() => ticketed.filter(isListed), [ticketed]);
    const feed = useLocalizedFeed(useAppStore(s => s.communityFeed));
    const feedLoaded = useAppStore(s => s.communityFeedLoaded);
    // Gigs are shared as links only, never listed.
    const items = useMemo(() => feed.filter(i => i.type !== 'gig'), [feed]);

    const cities = useMemo(() => {
        const all = [...shows.map(e => e.city), ...items.map(i => i.city)].filter(isPresent).map(c => String(c).trim());
        return [...new Set(all)].sort();
    }, [shows, items]);

    const sections = useMemo(() => {
        const inCity = (c) => city === 'all' || !isPresent(c) || String(c).trim() === city;
        return {
        shows: shows.filter(e => inCity(e.city)).map(e => ({ key: `show:${e.id}`, card: ticketCard(e, location) })),
        guestlist: items.filter(i => i.type === 'guestlist' && inCity(i.city)).map(i => ({ key: i.key, card: feedCard(i, { from: location }) })),
        giveaway: items.filter(i => i.type === 'giveaway' && inCity(i.city)).map(i => ({ key: i.key, card: feedCard(i, { from: location }) })),
        form: items.filter(i => i.type === 'form' && inCity(i.city)).map(i => ({ key: i.key, card: feedCard(i, { from: location }) })),
        };
    }, [shows, items, city, location]);

    // Only the kinds that have something open (All always shows).
    const kinds = KINDS.filter(k => k.key === 'all' || sections[k.key].length > 0);
    const asked = params.get('type') || 'all';
    const kind = kinds.some(k => k.key === asked) ? asked : 'all';
    const setKind = (key) => {
        const next = new URLSearchParams(params);
        if (key === 'all') next.delete('type'); else next.set('type', key);
        setParams(next, { replace: true });
    };

    const loaded = showsLoaded && feedLoaded;
    const shown = Object.keys(SECTION_TITLES).filter(k => (kind === 'all' || kind === k) && sections[k].length);

    return (
        <PageBody>
            <PageHeader eyebrow={t('Explore')} title={t('What’s')} highlight={t('on.')} subtitle={t('Shows, guestlists, giveaways and forms from Newbi.')} />

            {kinds.length > 2 && <Chips label={t('What to show')} items={kinds} value={kind} onChange={setKind} />}
            {cities.length > 1 && (
                <Chips label={t('City')} value={city} onChange={setCity} items={[{ key: 'all', label: 'All cities', icon: MapPin }, ...cities.map(c => ({ key: c, label: c }))]} />
            )}

            {!loaded && !shown.length ? (
                <CardGrid><CardSkeleton /><CardSkeleton /><CardSkeleton /></CardGrid>
            ) : shown.length ? (
                shown.map(k => (
                    <section key={k} className="space-y-3">
                        <SectionHeader title={t(SECTION_TITLES[k])} />
                        <CardGrid>{sections[k].map(({ key, card }) => <Card key={key} {...card} />)}</CardGrid>
                    </section>
                ))
            ) : (
                <EmptyState icon={Compass} title={t('Nothing open right now')} message={t('New shows, guestlists and giveaways show up here as soon as they open.')} />
            )}
        </PageBody>
    );
};

export default ExplorePage;
