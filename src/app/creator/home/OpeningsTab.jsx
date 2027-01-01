import React, { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Search from '../../../icons/search';
import { useAppStore } from '../../../lib/store/appStore';
import { isCampaignCityMatch } from '../../../lib/constants';
import { Card } from '../../../components/app';
import { campaignCard } from '../../cards';
import { CardGrid, CardSkeleton } from '../../pages/parts';
import { cn } from '../../../lib/utils';
import { Heading, MUTED, Nothing, TEXT_LINK, Words } from './plain';
import { isInCampaign, matchesCollege, creatorCity, showsInCity } from '../useCreatorData';
import { isTesterRole } from '../../../constants/roles';
import { useT } from '../../../i18n';

/* Openings: open campaigns for your city and for everywhere. Campaigns for another college, or
 * for another city (unless the team set them to show in every city), are left out. */
const OpeningsTab = ({ creator }) => {
    const t = useT();
    const location = useLocation();
    const campaigns = useAppStore(s => s.openCampaigns);
    const loaded = useAppStore(s => s.campaignsLoaded);
    const profile = useAppStore(s => s.profile);
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');

    const tester = isTesterRole(useAppStore(s => s.authUser?.role));
    const city = creatorCity(creator, profile);
    const available = useMemo(() => campaigns.filter(c => tester || (matchesCollege(c, creator, profile) && showsInCity(c, city))), [campaigns, creator, profile, tester, city]);
    const filters = [
        { id: 'all', label: t('All') },
        { id: 'new', label: t('Not applied') },
        city ? { id: 'city', label: t('In {city}', { city }) } : null,
    ].filter(Boolean);

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        return available.filter((c) => {
            if (filter === 'new' && isInCampaign(creator, c.id)) return false;
            // Campaigns aimed at your city (not the anywhere ones).
            if (filter === 'city' && (isCampaignCityMatch(c.targetCity, '') || !isCampaignCityMatch(c.targetCity, city))) return false;
            if (!q) return true;
            return [c.title, c.brand, c.targetCity, c.reward, c.description].some(v => String(v || '').toLowerCase().includes(q));
        });
    }, [available, filter, query, creator, city]);

    if (!loaded) return <CardGrid><CardSkeleton /><CardSkeleton /></CardGrid>;
    if (!available.length) {
        return <Nothing title={t('No open campaigns right now')}>{t('New brand and event campaigns show up here first.')}</Nothing>;
    }
    // With only a few open there is nothing to narrow down.
    const few = available.length <= 3;

    return (
        <section className="space-y-4">
            <div className="space-y-1">
                <Heading title={t('Open campaigns')} count={few ? null : available.length}>
                    {!few && (
                        <label className="flex h-11 w-full items-center gap-2.5 border-b border-black/20 transition-colors focus-within:border-gray-950 dark:border-white/20 dark:focus-within:border-white sm:w-64">
                            <Search size={17} className={cn('shrink-0', MUTED)} />
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={t('Search campaigns')}
                                aria-label={t('Search campaigns')}
                                className="h-full w-full bg-transparent text-[16px] outline-none placeholder:text-gray-500 dark:placeholder:text-zinc-400"
                            />
                        </label>
                    )}
                </Heading>
                {!few && <Words label={t('Show')} items={filters} value={filter} onPick={setFilter} />}
            </div>
            {few || shown.length ? (
                <CardGrid>
                    {(few ? available : shown).map(c => <Card key={c.id} {...campaignCard(c, { applied: isInCampaign(creator, c.id), from: location })} />)}
                </CardGrid>
            ) : (
                <Nothing title={t('Nothing matches')}>
                    <button type="button" onClick={() => { setQuery(''); setFilter('all'); }} className={TEXT_LINK}>{t('Show all campaigns')}</button>
                </Nothing>
            )}
        </section>
    );
};

export default OpeningsTab;
