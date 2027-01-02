import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStableLocation } from '../../hooks/useStableLocation';
import X from '../../icons/x';
import Compass from '../../icons/compass';
import Mic from '../../icons/mic';
import Sparkles from '../../icons/sparkles';
import ArrowUp from '../../icons/arrow-up';
import { Card } from '../../components/app';
import { useAppStore } from '../../lib/store/appStore';
import { isPresent } from '../../lib/present';
import { cn } from '../../lib/utils';
import { useAppContent } from '../useAppContent';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { isListed, useTicketedEvents } from '../tickets/useTicketedEvents';
import { format } from 'date-fns';
import { PageBody } from './PageHeader';
import Headline from './Headline';
import { CardGrid, CardSkeleton, EmptyState } from './parts';
import { feedCard } from '../cards';
import { listingCard, ticketCard } from '../tickets/ticketCard';
import { useT } from '../../i18n';
import PosterDeck from '../explore/PosterDeck';
import { FilterLine } from '../explore/ExploreFilters';
import { CityLine, FullList, PosterGrid, PosterRow } from '../explore/Listing';
import CitySheet from '../explore/CitySheet';
import { withCard } from '../explore/exploreParts';
import { useNearCity } from '../explore/useNearCity';
import { cityLabelOf, isNear } from '../../lib/cityGeo';
import PicksRow from '../picks/PicksRow';
import ArtistsRow from '../artists/ArtistsRow';
import ArtistStrip from '../artists/ArtistStrip';
import { bySize, matchesArtist, namedIn, playsIn, useArtists } from '../artists/useArtists';
import { usePicks } from '../picks/usePicks';
import { useShowListings } from '../shows/useShowListings';
import { askNewbi } from '../explore/aiSearch';
import { addTurn, forAccount, openAsk, useAsk } from '../ask/askStore';
import { useAskOn } from '../ask/askOn';
import { useVoiceSearch } from '../explore/useVoiceSearch';
import { DATE_FILTERS, KINDS, PICKS, dateRange, daysWithItems, deckItems, fromFeed, fromListing, fromShow, genresOf, inRange, isDayKey, matchesSearch, usefulPicks } from '../explore/exploreItems';
import { onePerTrip } from '../../lib/ticketing';
import { concertsFirst } from '../../lib/showListings';

/*
 * Explore: everything on at Newbi.
 * The top is the poster deck (explore/PosterDeck): the few to lead with, as a
 * stack you swipe through, with the headline beside it. Promoted first, then
 * pinned, then what's on sale. Concerts and festivals come first in the deck and
 * in every section; comedy, theatre, trips and the rest follow (owner, 2027-01-02).
 *
 * Under it, always, everything that's on, featured or not (explore/Listing):
 * at most three sections, and one line of filters once there are more than
 * three things. The sections are this
 * weekend as a row that swipes, what's coming up as a grid, and the other
 * cities as words to tap. "See all" or any filter opens the full list, near you
 * first. Nothing is hidden for being far away: the guess at the city can be
 * wrong. How the city is known is in explore/useNearCity.
 *
 * The filters are in the address, so a filtered page can be shared: ?type= (a
 * kind), ?genre= (a type of show), ?when= (2027-01-02, or weekend, nextweek…),
 * ?pick=free|under500, ?view=all. Using one, or searching, puts the deck away.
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

const KIND_LABEL = { shows: 'Shows', trips: 'Trips', guestlist: 'Guestlists', giveaway: 'Giveaways' };

/*
 * The search box. Typing filters at once: shows by title, place and who's playing, and
 * the artists we list by name. Enter or the mic hands the question to Ask Newbi, the
 * chat (app/ask), where that is on. Only without the chat does it use the older AI
 * search here, which needs EXPLORE_AI_SEARCH=on in Vercel (api/ai.js refuses it otherwise).
 * On since 2 Jan 2027 (owner: "go live with search on").
 */
export const SEARCH_ON = true;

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

const ExplorePage = () => {
    const t = useT();
    useDynamicMeta({ page: 'explore' });
    useAppContent({ campaigns: false });
    const location = useStableLocation();
    const [params, setParams] = useSearchParams();
    const profileCity = useAppStore(s => s.profile?.city || '');

    const { events: ticketed, loaded: showsLoaded } = useTicketedEvents();
    const feed = useAppStore(s => s.communityFeed);
    const feedLoaded = useAppStore(s => s.communityFeedLoaded);
    const { shows: listings, loaded: listingsLoaded } = useShowListings();
    const loaded = showsLoaded && feedLoaded && listingsLoaded;

    // One list of everything; gigs and forms are shared as links only, never listed.
    const all = useMemo(() => [
        // A trip with several dates is one card (its soonest date).
        ...onePerTrip(ticketed.filter(isListed)).map(e => withCard(fromShow(e, location), ticketCard(e, location))),
        // Shows whose tickets are sold on other apps.
        ...listings.map(l => withCard(fromListing(l, location), listingCard(l, location))),
        ...feed.filter(i => i.type !== 'gig' && KINDS.includes(i.type)).map(i => withCard(fromFeed(i, location), feedCard(i, { from: location }))),
    ], [ticketed, listings, feed, location]);

    // The city that comes first, and the cities with something on, busiest first.
    const { picks: myPicks } = usePicks();
    const near = useNearCity(myPicks?.city || profileCity);
    const [cityOpen, setCityOpen] = useState(false);
    const cityOn = near.city;
    const cities = useMemo(() => {
        const counts = new Map();
        all.forEach(i => { if (isPresent(i.city)) { const c = cityLabelOf(i.city); counts.set(c, (counts.get(c) || 0) + 1); } });
        return [...counts].map(([name, count]) => ({ name, count })).sort((x, y) => y.count - x.count || x.name.localeCompare(y.name));
    }, [all]);

    const kind = KINDS.includes(params.get('type')) ? params.get('type') : 'all';
    // A day from the strip ('2027-01-02'), or one of the older named ranges from a link (?when=weekend).
    const dateKey = isDayKey(params.get('when')) || DATE_FILTERS.some(d => d.key === params.get('when')) ? params.get('when') : 'all';
    const [query, setQuery] = useState('');
    const [focused, setFocused] = useState(false);
    // The last smart search: { query, status: 'loading' | 'done' | 'error', reply, picks, error }.
    const [ai, setAi] = useState(null);
    const setParam = (key, value) => {
        const next = new URLSearchParams(params);
        if (!value || value === 'all') next.delete(key); else next.set(key, value);
        setParams(next, { replace: true });
    };

    // Everything, soonest first, split into near you (or with no city: it's for anyone) and the rest.
    const { nearby, elsewhere, local } = useMemo(() => {
        const sorted = [...all].sort((a, b) => (a.when?.getTime() ?? Infinity) - (b.when?.getTime() ?? Infinity));
        const isNearby = (i) => !cityOn || !isPresent(i.city) || isNear(i.city, cityOn);
        const close = sorted.filter(isNearby);
        const far = sorted.filter(i => !isNearby(i));
        return { nearby: close, elsewhere: far, local: [...close, ...far] };
    }, [all, cityOn]);
    const byKind = useMemo(() => Object.fromEntries(KINDS.map(k => [k, local.filter(i => i.kind === k)])), [local]);
    const featured = useMemo(() => deckItems(nearby, elsewhere), [nearby, elsewhere]);
    // So little on that filters would be silly.
    const few = local.length <= 3;

    // The artists we list (app/artists): search finds them by name, and Ask Newbi can answer with them.
    const { artists: directory } = useArtists();
    const askOn = useAskOn();
    const runAi = async (text) => {
        const q = String(text || '').trim();
        if (!q) return;
        // One Newbi to ask: the chat takes the question, and answers with cards of its own.
        if (askOn) {
            // The chat starts afresh for whoever is signed in the first time it opens: settle that before the question goes in.
            forAccount(useAppStore.getState().authUser?.uid || null);
            if (!useAsk.getState().turns.some(x => !x.answer)) addTurn(q.slice(0, 240));
            openAsk();
            return;
        }
        if (!local.length) return;
        setAi({ query: q, status: 'loading' });
        // Only the first eighty listings are sent, so the shows of an artist named in the question go first.
        const theirs = new Set(namedIn(directory, q).flatMap(a => playsIn(a, local)).map(i => i.key));
        const items = theirs.size ? [...local.filter(i => theirs.has(i.key)), ...local.filter(i => !theirs.has(i.key))] : local;
        const res = await askNewbi({ query: q, items, city: cityOn });
        setAi(cur => (cur?.query !== q ? cur : res.ok ? { query: q, status: 'done', reply: res.reply, picks: res.picks, artists: res.artists } : { query: q, status: 'error', error: res.error }));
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
    // Artists as answers: the ones Ask Newbi named, or while typing, the ones whose name matches.
    const aiArtists = useMemo(() => (aiNow?.status === 'done' ? (aiNow.artists || []).map(p => directory.find(a => a.key === p.key)).filter(Boolean) : []), [aiNow, directory]);
    const artistWhy = useMemo(() => Object.fromEntries((aiNow?.artists || []).map(p => [p.key, p.why])), [aiNow]);
    const typedArtists = useMemo(() => (query.trim().length >= 2 ? [...new Set([...namedIn(directory, query), ...directory.filter(a => matchesArtist(a, query)).sort(bySize)])].slice(0, 12) : []), [directory, query]);

    const pick = PICKS.find(p => p.key === params.get('pick')) || null;
    const viewAll = params.get('view') === 'all';
    const genres = useMemo(() => genresOf(local), [local]);
    const genre = genres.includes(params.get('genre')) ? params.get('genre') : null;
    const filtering = kind !== 'all' || genre || dateKey !== 'all' || pick || viewAll || query.trim();
    const results = useMemo(() => {
        if (!filtering) return [];
        const range = dateRange(dateKey);
        const now = new Date();
        return local.filter(i => (kind === 'all' || i.kind === kind) && inRange(i, range) && (!pick || pick.test(i, now)) && (!genre || i.genre === genre) && matchesSearch(i, query));
    }, [filtering, local, kind, dateKey, pick, genre, query]);

    const kindsShown = KINDS.filter(k => byKind[k].length);
    // The days with something on, of the kind picked.
    const days = useMemo(() => daysWithItems(kind === 'all' ? local : local.filter(i => i.kind === kind)), [local, kind]);
    // Picking a kind keeps the day only when that kind has something on it; otherwise the day is dropped, so a tap never lands on nothing.
    const pickKind = (k) => {
        const next = new URLSearchParams(params);
        if (!k || k === 'all') next.delete('type'); else next.set('type', k);
        const range = dateRange(dateKey);
        if (range && k !== 'all' && !local.some(i => i.kind === k && inRange(i, range))) next.delete('when');
        setParams(next, { replace: true });
    };
    const picks = useMemo(() => usefulPicks(local), [local]);
    // Opens the full list with these filters, from its top (the deck above it goes away).
    const openList = (next) => { setParams(new URLSearchParams(next)); window.scrollTo(0, 0); };
    const inNearby = useMemo(() => new Set(nearby.map(i => i.key)), [nearby]);
    // The sections show what's near; with little of that, everything, near first.
    const base = nearby.length > 3 ? nearby : local;
    const weekend = base.length > 8 ? concertsFirst(base.filter(i => inRange(i, dateRange('weekend')))).slice(0, 10) : [];
    const showWeekend = weekend.length > 2;
    const rest = concertsFirst(showWeekend ? base.filter(i => !weekend.includes(i)) : base);
    const otherCities = cities.filter(c => !cityOn || !isNear(c.name, cityOn));
    // What the date filter says, for the results line ("Sat 2 Jan", "This weekend").
    const dateLabel = dateKey === 'all' ? null
        : isDayKey(dateKey) ? format(dateRange(dateKey)?.[0] || new Date(), 'EEE d MMM')
        : t(DATE_FILTERS.find(d => d.key === dateKey)?.label || '');
    const clearAll = () => { setQuery(''); setAi(null); const next = new URLSearchParams(params); next.delete('type'); next.delete('when'); next.delete('pick'); next.delete('genre'); next.delete('view'); setParams(next, { replace: true }); };

    // The deck shows until someone narrows things down.
    const showDeck = !filtering && featured.length > 0;
    // The headline: what's on, with your city as the word you tap to change it.
    const header = (
        <div>
            <Headline before={cityOn ? t('What’s on near') : t('What’s on')} word={cityOn || t('everywhere')} onWord={() => setCityOpen(true)} wordLabel={t('Choose your city')} />
            {cityOn && local.length > 0 && !nearby.length
                ? <p className="mt-3 text-[15px] text-gray-600 dark:text-zinc-400">{t('Nothing near {city} yet. Here’s what’s on in other cities.', { city: cityOn })}</p>
                : !filtering && <p className="mt-1.5 text-[13.5px] text-gray-600 dark:text-zinc-400 sm:text-[15px] lg:mt-3">{t('Concerts, festivals and more around you.')}</p>}
        </div>
    );

    return (
        <PageBody>
            {/* The deck, with the headline beside it; while filtering or with nothing on, the headline alone. Then (once SEARCH_ON) a search box. */}
            <div className="space-y-4">
                {showDeck ? <PosterDeck items={featured} header={header} index={!few} /> : header}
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
                            <button type="button" onClick={() => { setQuery(''); setAi(null); }} aria-label={t('Clear search')} className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 dark:text-zinc-400"><X size={16} /></button>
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

            {!filtering && !featured.length && !loaded && !all.length && <div className="max-w-[26rem]"><CardSkeleton /></div>}

            {/* Not with only a few things on: there is nothing to narrow down. */}
            {(!few || filtering) && local.length > 0 && (
                <FilterLine
                    words={[
                        { key: 'all', label: t('All'), on: kind === 'all' && !pick && !genre && dateKey === 'all' && !query.trim(), onClick: () => (filtering && !viewAll ? clearAll() : openList({ view: 'all' })) },
                        ...picks.map(p => ({ key: p.key, label: t(p.label), on: pick?.key === p.key, onClick: () => setParam('pick', pick?.key === p.key ? '' : p.key) })),
                        ...(kindsShown.length > 1 ? kindsShown : []).map(k => ({ key: k, label: t(KIND_LABEL[k]), on: kind === k, onClick: () => pickKind(kind === k ? 'all' : k) })),
                        ...genres.map(g => ({ key: g, label: t(g), on: genre === g, onClick: () => setParam('genre', genre === g ? '' : g) })),
                    ]}
                    days={days}
                    day={dateKey}
                    dayLabel={dateLabel}
                    onDay={d => setParam('when', d)}
                />
            )}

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
                    {aiNow.status === 'done' && <ArtistStrip title={t('Artists')} artists={aiArtists} whyByKey={artistWhy} from={location} />}
                    {aiNow.status === 'loading' ? (
                        <CardGrid><CardSkeleton /><CardSkeleton /><CardSkeleton /></CardGrid>
                    ) : aiPicks.length > 0 && <CardResults items={aiPicks} whyByKey={whyByKey} />}
                </section>
            ) : filtering ? (
                <section className="space-y-5">
                    {aiNow?.status === 'error' && <p className="text-[13px] text-gray-600 dark:text-zinc-400">{aiNow.error}</p>}
                    {query.trim() && !aiNow && <p className="flex items-center gap-1.5 text-[13px] text-gray-600 dark:text-zinc-400"><Sparkles size={13} className="icon-first-line text-emerald-600 dark:text-neon-green" />{askOn ? t('Press enter to ask Newbi.') : t('Press enter and Newbi will pick the best matches.')}</p>}
                    {/* Someone looking for a person finds them here, with or without a show listed. */}
                    <ArtistStrip title={t('Artists')} artists={typedArtists} whyByKey={{}} from={location} />
                    {typedArtists.length > 0 && !results.length ? <p className="text-[14px] text-gray-600 dark:text-zinc-400">{t('We haven’t listed a show of theirs yet. Tap an artist for their music and Instagram.')}</p> : results.length
                        ? (
                            <FullList
                                key={[kind, dateKey, pick?.key, genre, cityOn].join('|')}
                                parts={[
                                    { key: 'near', title: cityOn ? t('Near {city}', { city: cityOn }) : null, items: results.filter(i => inNearby.has(i.key)) },
                                    { key: 'far', title: t('Other cities'), items: results.filter(i => !inNearby.has(i.key)) },
                                ]}
                            />
                        )
                        : <EmptyState icon={Compass} title={t('Nothing matches')} message={t('Try another date or city, or clear the filters.')} action={<button type="button" onClick={clearAll} className="h-11 px-4 text-[15px] font-bold underline decoration-neon-green decoration-2 underline-offset-4">{t('Clear filters')}</button>} />}
                </section>
            ) : local.length ? (
                <div className="space-y-11 lg:space-y-14">
                    {showWeekend && <PosterRow title={t('This weekend')} items={weekend} onAll={() => openList({ when: 'weekend' })} />}
                    <PosterGrid title={t('Coming up')} items={rest.slice(0, 8)} onAll={rest.length > 8 || base.length < local.length ? () => openList({ view: 'all' }) : undefined} />
                    <CityLine title={cityOn ? t('Other cities') : t('By city')} cities={cityOn || cities.length > 1 ? otherCities : []} onCity={(c) => { near.pick(c); window.scrollTo(0, 0); }} />
                </div>
            ) : (
                <EmptyState icon={Compass} title={t('Nothing open right now')} message={t('New shows, guestlists and giveaways show up here as soon as they open.')} />
            )}

            {/* The way in to the Artists page (app/artists). */}
            {!filtering && loaded && <ArtistsRow from={location} />}

            {/* The Thursday note on WhatsApp: asked for here, never pushed. */}
            {!filtering && loaded && <PicksRow className="lg:max-w-xl" />}

            <CitySheet open={cityOpen} onClose={() => setCityOpen(false)} near={near} cities={cities} />
        </PageBody>
    );
};

export default ExplorePage;
