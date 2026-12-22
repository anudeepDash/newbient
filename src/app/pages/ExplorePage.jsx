import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import X from 'lucide-react/dist/esm/icons/x';
import Check from 'lucide-react/dist/esm/icons/check';
import Compass from 'lucide-react/dist/esm/icons/compass';
import Mic from 'lucide-react/dist/esm/icons/mic';
import Sparkles from 'lucide-react/dist/esm/icons/sparkles';
import ArrowUp from 'lucide-react/dist/esm/icons/arrow-up';
import { Card, GlassChip, Sheet } from '../../components/app';
import { useAppStore } from '../../lib/store/appStore';
import { isPresent } from '../../lib/present';
import { cn } from '../../lib/utils';
import { useAppContent } from '../useAppContent';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { isListed, useTicketedEvents } from '../tickets/useTicketedEvents';
import { PageBody } from './PageHeader';
import { CardGrid, CardSkeleton, EmptyState, Rail, SectionHeader } from './parts';
import { feedCard } from '../cards';
import { ticketCard } from '../tickets/ticketCard';
import { appPath } from '../host';
import { useT, t as tNow } from '../../i18n';
import { useLocalizedFeed } from '../../i18n/useHinglish';
import FeaturedCarousel from '../explore/FeaturedCarousel';
import { KIND_ICON } from '../explore/exploreParts';
import { askNewbi } from '../explore/aiSearch';
import { useVoiceSearch } from '../explore/useVoiceSearch';
import { DATE_FILTERS, KINDS, dateRange, fromFeed, fromShow, inRange, matchesSearch, pickFeatured } from '../explore/exploreItems';
import { onePerTrip } from '../../lib/ticketing';

/*
 * Explore: everything on at Newbi, laid out like an events app's home.
 * Top to bottom: your city and a search box, big swipeable featured posters
 * (promoted, then pinned, then shows on sale), tiles for each kind, date
 * chips, then a row of the app's usual cards per kind ("This weekend" first). Picking a
 * kind (?type=), a date or searching switches to one grid of results.
 *
 * Search: typing filters at once by title, venue and city. Pressing enter (or
 * speaking, with the mic) asks Newbi: the AI picks from the listings on
 * screen and says why each fits (explore/aiSearch, api/_lib/exploreSearch).
 * If it can't answer, the plain results stay.
 *
 * It took the place of the Tickets and Community tabs; /tickets and
 * /community still open here (redirects.jsx). Volunteer gigs and forms are
 * never listed: each is shared as its own link (/gig/:id, /forms/:id).
 * Your passes live in You.
 */

const KIND_META = {
    shows: { label: 'Shows', section: 'Shows with tickets', tile: 'from-fuchsia-600/90 to-violet-700/90' },
    // Ghumi Ghumi India's cobalt.
    trips: { label: 'Trips', section: 'Group trips with Ghumi Ghumi', tile: 'from-[#3D3BF3] to-[#2A28C9]' },
    guestlist: { label: 'Guestlists', section: 'Guestlists', tile: 'from-emerald-500/90 to-green-700/90' },
    giveaway: { label: 'Giveaways', section: 'Giveaways', tile: 'from-amber-400/90 to-orange-600/90' },
};
/*
 * The search box (plain search, "Ask Newbi" AI search and the mic). Off until
 * it's ready to launch: flip to true here, and set EXPLORE_AI_SEARCH=on in
 * Vercel for the AI part (api/ai.js refuses it without that).
 */
export const SEARCH_ON = false;

const CITY_KEY = 'nb-explore-city';

/*
 * Every item draws as the app's own Card (the same cards as Home), built by
 * cards.jsx / tickets/ticketCard. Promoted and featured ones get a pill.
 */
const withCard = (item, card) => ({
    ...item,
    card: item.promoted || item.featured
        ? { ...card, badges: <>{card.badges}<GlassChip label={tNow(item.promoted ? 'Promoted' : 'Featured')} tone="accent" /></> }
        : card,
});

/* A row of cards (swipe on phones, a grid on bigger screens). */
const CardRow = ({ items }) => <Rail>{items.map(i => <Card key={i.key} {...i.card} />)}</Rail>;

/* The grid of results; with the smart search, why each one fits sits inside its card. */
const CardResults = ({ items, whyByKey }) => (
    <CardGrid>
        {items.map(i => (
            <Card key={i.key} {...i.card}>
                {whyByKey?.[i.key] && (
                    <p className="flex items-start gap-1.5 text-[13px] font-semibold leading-snug text-emerald-700 dark:text-neon-green">
                        <Sparkles size={14} className="mt-[2px] shrink-0" />{whyByKey[i.key]}
                    </p>
                )}
            </Card>
        ))}
    </CardGrid>
);

const readCity = () => { try { return localStorage.getItem(CITY_KEY) || ''; } catch { return ''; } };
const saveCity = (c) => { try { if (c) localStorage.setItem(CITY_KEY, c); else localStorage.removeItem(CITY_KEY); } catch { /* private mode */ } };

const CitySheet = ({ open, onClose, cities, value, onPick }) => {
    const t = useT();
    const rows = [{ key: '', label: t('All cities') }, ...cities.map(c => ({ key: c, label: c }))];
    return (
        <Sheet open={open} onClose={onClose} title={t('Choose your city')}>
            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {rows.map(({ key, label }) => (
                    <li key={key || 'all'}>
                        <button type="button" onClick={() => { onPick(key); onClose(); }} className="flex w-full items-center gap-3 py-3.5 text-left text-[16px] font-semibold">
                            <MapPin size={17} className="shrink-0 text-gray-400" />
                            <span className="flex-1">{label}</span>
                            {value === key && <Check size={18} className="text-emerald-600 dark:text-neon-green" />}
                        </button>
                    </li>
                ))}
            </ul>
        </Sheet>
    );
};

const ExplorePage = () => {
    const t = useT();
    useDynamicMeta({ page: 'explore' });
    useAppContent({ campaigns: false });
    const location = useLocation();
    const [params, setParams] = useSearchParams();
    const profileCity = useAppStore(s => s.profile?.city || '');

    const { events: ticketed, loaded: showsLoaded } = useTicketedEvents();
    const feed = useLocalizedFeed(useAppStore(s => s.communityFeed));
    const feedLoaded = useAppStore(s => s.communityFeedLoaded);
    const loaded = showsLoaded && feedLoaded;

    // One list of everything; gigs and forms are shared as links only, never listed.
    const all = useMemo(() => [
        // A trip with several dates is one card (its soonest date).
        ...onePerTrip(ticketed.filter(isListed)).map(e => withCard(fromShow(e, location), ticketCard(e, location))),
        ...feed.filter(i => i.type !== 'gig' && KINDS.includes(i.type)).map(i => withCard(fromFeed(i, location), feedCard(i, { from: location }))),
    ], [ticketed, feed, location]);

    const cities = useMemo(() => [...new Set(all.map(i => i.city).filter(isPresent).map(c => String(c).trim()))].sort(), [all]);

    // Your city: what you picked here last time, else your profile's city when something is on there.
    const [city, setCityState] = useState(readCity);
    const [cityOpen, setCityOpen] = useState(false);
    useEffect(() => {
        if (city || !profileCity || !cities.length) return;
        const match = cities.find(c => c.toLowerCase() === profileCity.trim().toLowerCase());
        if (match) setCityState(match);
    }, [city, profileCity, cities]);
    const setCity = (c) => { setCityState(c); saveCity(c); };
    const cityOn = city && cities.includes(city) ? city : '';

    const kind = KINDS.includes(params.get('type')) ? params.get('type') : 'all';
    const dateKey = DATE_FILTERS.some(d => d.key === params.get('when')) ? params.get('when') : 'all';
    const [query, setQuery] = useState('');
    const [focused, setFocused] = useState(false);
    // The last smart search: { query, status: 'loading' | 'done' | 'error', reply, picks, error }.
    const [ai, setAi] = useState(null);
    const setParam = (key, value) => {
        const next = new URLSearchParams(params);
        if (!value || value === 'all') next.delete(key); else next.set(key, value);
        setParams(next, { replace: true });
    };

    // Everything in your city (or with no city), soonest first.
    const local = useMemo(() => all
        .filter(i => !cityOn || !isPresent(i.city) || String(i.city).trim() === cityOn)
        .sort((a, b) => (a.when?.getTime() ?? Infinity) - (b.when?.getTime() ?? Infinity)), [all, cityOn]);
    const byKind = useMemo(() => Object.fromEntries(KINDS.map(k => [k, local.filter(i => i.kind === k)])), [local]);
    const featured = useMemo(() => pickFeatured(local), [local]);
    const weekend = useMemo(() => local.filter(i => inRange(i, dateRange('weekend'))), [local]);

    const runAi = async (text) => {
        const q = String(text || '').trim();
        if (!q || !local.length) return;
        setAi({ query: q, status: 'loading' });
        const res = await askNewbi({ query: q, items: local, city: cityOn });
        setAi(cur => (cur?.query !== q ? cur : res.ok ? { query: q, status: 'done', reply: res.reply, picks: res.picks } : { query: q, status: 'error', error: res.error }));
    };
    const voice = useVoiceSearch({
        onPartial: (text) => setQuery(text),
        onFinal: (text) => { setQuery(text); runAi(text); },
    });
    // The smart answer belongs to the words it was asked for; typing more drops it.
    const aiNow = ai && ai.query === query.trim() ? ai : null;
    const aiPicks = useMemo(() => {
        if (aiNow?.status !== 'done') return [];
        const byKey = new Map(local.map(i => [i.key, i]));
        return aiNow.picks.map(p => byKey.get(p.key)).filter(Boolean);
    }, [aiNow, local]);
    const whyByKey = useMemo(() => Object.fromEntries((aiNow?.picks || []).map(p => [p.key, p.why])), [aiNow]);

    const filtering = kind !== 'all' || dateKey !== 'all' || query.trim();
    const results = useMemo(() => {
        if (!filtering) return [];
        const range = dateRange(dateKey);
        return local.filter(i => (kind === 'all' || i.kind === kind) && inRange(i, range) && matchesSearch(i, query));
    }, [filtering, local, kind, dateKey, query]);

    const kindsShown = KINDS.filter(k => byKind[k].length);
    const clearAll = () => { setQuery(''); setAi(null); const next = new URLSearchParams(params); next.delete('type'); next.delete('when'); setParams(next, { replace: true }); };

    return (
        <PageBody>
            <h1 className="sr-only">{t('Explore')}</h1>

            {/* Where, and (once SEARCH_ON) a search box. */}
            <div className="space-y-3">
                <button type="button" onClick={() => setCityOpen(true)} className="flex items-center gap-2 text-left" aria-label={t('Choose your city')}>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:bg-neon-green/10 dark:text-neon-green"><MapPin size={18} /></span>
                    <span>
                        <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-gray-500 dark:text-zinc-400">{t('What’s on in')}</span>
                        <span className="flex items-center gap-1 font-heading text-[18px] font-extrabold leading-tight tracking-[-0.02em]">{cityOn || t('All cities')} <ChevronDown size={16} /></span>
                    </span>
                </button>
                {SEARCH_ON && (
                    <>
                <form
                    role="search"
                    onSubmit={(e) => { e.preventDefault(); runAi(query); e.currentTarget.querySelector('input')?.blur(); }}
                    className="relative"
                >
                    <Sparkles size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-neon-green" />
                    <input
                        type="search"
                        enterKeyHint="search"
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setTimeout(() => setFocused(false), 150)}
                        placeholder={voice.listening ? t('Listening… say what you’re in the mood for') : t('Ask for anything: “hip-hop this weekend”')}
                        aria-label={t('Search or ask Newbi')}
                        className="h-12 w-full rounded-2xl bg-white/80 pl-11 pr-[5.5rem] text-[16px] outline-none ring-1 ring-inset ring-black/[0.08] placeholder:text-gray-400 focus:ring-2 focus:ring-emerald-500/70 dark:bg-white/[0.06] dark:ring-white/[0.1] dark:focus:ring-neon-green/70"
                    />
                    <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                        {query && !voice.listening && (
                            <button type="button" onClick={() => { setQuery(''); setAi(null); }} aria-label={t('Clear search')} className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500"><X size={16} /></button>
                        )}
                        {query.trim() && !voice.listening ? (
                            <button type="submit" aria-label={t('Ask Newbi')} className="flex h-9 w-9 items-center justify-center rounded-full bg-neon-green text-black"><ArrowUp size={17} strokeWidth={2.6} /></button>
                        ) : voice.supported ? (
                            <button
                                type="button"
                                onClick={voice.toggle}
                                aria-label={voice.listening ? t('Stop listening') : t('Search by voice')}
                                aria-pressed={voice.listening}
                                className={cn('flex h-9 w-9 items-center justify-center rounded-full transition-colors', voice.listening ? 'animate-pulse bg-red-500 text-white' : 'text-gray-600 hover:bg-black/[0.05] dark:text-zinc-300 dark:hover:bg-white/[0.08]')}
                            >
                                <Mic size={17} />
                            </button>
                        ) : null}
                    </div>
                </form>
                {voice.error === 'mic-blocked' && <p className="text-[13px] text-red-600 dark:text-red-400">{t('Allow the microphone for this site to search by voice.')}</p>}
                {focused && !query && (
                    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                        {['Hip-hop this weekend under ₹1,000', 'Something free on Sunday', 'A big festival next month', 'Chill indie night with friends'].map(ex => (
                            <button
                                key={ex}
                                type="button"
                                onMouseDown={e => e.preventDefault()}
                                onClick={() => { const text = t(ex); setQuery(text); runAi(text); }}
                                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-3.5 text-[13px] font-semibold text-emerald-800 dark:bg-neon-green/10 dark:text-neon-green"
                            >
                                <Sparkles size={13} /> {t(ex)}
                            </button>
                        ))}
                    </div>
                )}
                    </>
                )}
            </div>

            {/* Featured: big posters, promoted first. */}
            {!filtering && featured.length > 0 && <FeaturedCarousel items={featured} />}

            {/* One tile per kind that has something on. */}
            {kindsShown.length > 1 && (
                <nav aria-label={t('What to show')} className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${kindsShown.length}, minmax(0, 1fr))` }}>
                    {kindsShown.map(k => {
                        const Icon = KIND_ICON[k];
                        const on = kind === k;
                        return (
                            <button
                                key={k}
                                type="button"
                                aria-pressed={on}
                                onClick={() => setParam('type', on ? 'all' : k)}
                                className={cn(
                                    'relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br p-2.5 text-left text-white transition-transform active:scale-95 sm:p-3.5',
                                    kindsShown.length > 3 ? 'aspect-square sm:aspect-[5/3]' : 'h-[84px] sm:h-auto sm:aspect-[5/3]',
                                    KIND_META[k].tile,
                                    on ? 'ring-2 ring-offset-2 ring-offset-[#f4f4f1] ring-gray-900 dark:ring-neon-green dark:ring-offset-[#050608]' : kind !== 'all' && 'opacity-60'
                                )}
                            >
                                <Icon size={20} strokeWidth={2.2} />
                                <span>
                                    <span className="block font-heading text-[13px] font-extrabold leading-tight sm:text-[15px]">{t(KIND_META[k].label)}</span>
                                    <span className="block text-[11px] font-semibold opacity-80">{byKind[k].length}</span>
                                </span>
                            </button>
                        );
                    })}
                </nav>
            )}

            {/* When. */}
            <div role="tablist" aria-label={t('When')} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                {DATE_FILTERS.map(d => (
                    <button
                        key={d.key}
                        type="button"
                        role="tab"
                        aria-selected={dateKey === d.key}
                        onClick={() => setParam('when', d.key)}
                        className={cn(
                            'h-10 shrink-0 rounded-full px-4 text-[14px] font-bold transition-colors',
                            dateKey === d.key ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'border border-black/[0.08] bg-white text-gray-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-zinc-300'
                        )}
                    >
                        {t(d.label)}
                    </button>
                ))}
            </div>

            {!loaded && !all.length ? (
                <CardGrid><CardSkeleton /><CardSkeleton /><CardSkeleton /></CardGrid>
            ) : aiNow && aiNow.status !== 'error' ? (
                <section className="space-y-4" aria-live="polite">
                    <div className="flex items-start gap-3 rounded-2xl bg-emerald-500/[0.07] p-4 ring-1 ring-inset ring-emerald-500/20 dark:bg-neon-green/[0.06] dark:ring-neon-green/20">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neon-green text-black"><Sparkles size={15} /></span>
                        <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-emerald-700 dark:text-neon-green">{t('Newbi’s picks')}</p>
                            <p className="mt-0.5 text-[15px] font-semibold">
                                {aiNow.status === 'loading' ? t('Finding the right shows for you…') : aiNow.reply || (aiPicks.length ? t('Here’s what fits.') : t('Nothing fits that yet. Try something broader.'))}
                            </p>
                        </div>
                        <button type="button" onClick={() => { setQuery(''); setAi(null); }} className="shrink-0 text-[13px] font-bold text-gray-600 underline underline-offset-4 dark:text-zinc-300">{t('Clear')}</button>
                    </div>
                    {aiNow.status === 'loading' ? (
                        <CardGrid><CardSkeleton /><CardSkeleton /><CardSkeleton /></CardGrid>
                    ) : aiPicks.length > 0 && <CardResults items={aiPicks} whyByKey={whyByKey} />}
                </section>
            ) : filtering ? (
                <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-[14px] font-semibold text-gray-600 dark:text-zinc-400">
                            {results.length === 1 ? t('1 result') : t('{count} results', { count: results.length })}
                        </p>
                        <button type="button" onClick={clearAll} className="text-[14px] font-bold text-gray-900 underline decoration-neon-green decoration-2 underline-offset-4 dark:text-white">{t('Clear filters')}</button>
                    </div>
                    {aiNow?.status === 'error' && <p className="text-[13px] text-gray-600 dark:text-zinc-400">{aiNow.error}</p>}
                    {query.trim() && !aiNow && <p className="flex items-center gap-1.5 text-[13px] text-gray-600 dark:text-zinc-400"><Sparkles size={13} className="text-emerald-600 dark:text-neon-green" />{t('Press enter and Newbi will pick the best matches.')}</p>}
                    {results.length
                        ? <CardResults items={results} />
                        : <EmptyState icon={Compass} title={t('Nothing matches')} message={t('Try another date or city, or clear the filters.')} />}
                </section>
            ) : local.length ? (
                <>
                    {weekend.length > 0 && (
                        <section className="space-y-3">
                            <SectionHeader title={t('This weekend')} to={`${appPath('/explore')}?when=weekend`} />
                            <CardRow items={weekend} />
                        </section>
                    )}
                    {kindsShown.map(k => (
                        <section key={k} className="space-y-3">
                            <SectionHeader title={t(KIND_META[k].section)} to={byKind[k].length > 2 ? `${appPath('/explore')}?type=${k}` : undefined} />
                            <CardRow items={byKind[k]} />
                        </section>
                    ))}
                </>
            ) : (
                <EmptyState icon={Compass} title={t('Nothing open right now')} message={cityOn ? t('Nothing in {city} yet. Try all cities.', { city: cityOn }) : t('New shows, guestlists and giveaways show up here as soon as they open.')} />
            )}

            <CitySheet open={cityOpen} onClose={() => setCityOpen(false)} cities={cities} value={cityOn} onPick={setCity} />
        </PageBody>
    );
};

export default ExplorePage;
