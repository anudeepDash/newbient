import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Search from '../../icons/search';
import X from '../../icons/x';
import Mic2 from '../../icons/mic-vocal';
import { ARTIST_TYPES } from '../../lib/artists';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useStableLocation } from '../../hooks/useStableLocation';
import { useT } from '../../i18n';
import { appPath } from '../host';
import PageHeader, { PageBody } from '../pages/PageHeader';
import { EmptyState } from '../pages/parts';
import { FilterLine } from '../explore/ExploreFilters';
import ArtistFace from './ArtistFace';
import { bySize, matchesArtist, typesIn, useArtists } from './useArtists';

/*
 * /artists: every artist the team lists (api/_lib/artistDirectory.js), big names
 * first. A face, a name and their kind of music; everything else is on the
 * artist's own page. One line of filters, in the address so a filtered page can
 * be shared (?type=Hip-hop, ?size=big), and a box that finds a name as you type.
 */

const PAGE = 36;
const GRID = 'grid grid-cols-3 gap-x-3 gap-y-7 sm:grid-cols-4 sm:gap-x-5 lg:grid-cols-6 lg:gap-y-9';

const Tile = ({ artist, from }) => (
    <Link
        to={appPath(`/artists/${encodeURIComponent(artist.key)}`)}
        state={{ backgroundLocation: from }}
        style={{ WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation' }}
        className="group flex min-w-0 flex-col items-center text-center transition-transform duration-200 active:scale-[0.97]"
    >
        <ArtistFace artist={artist} className="aspect-square w-full max-w-[148px] text-[34px] transition-transform duration-500 [@media(hover:hover)]:group-hover:scale-[1.04]" />
        <span className="mt-2.5 line-clamp-2 w-full break-words font-heading text-[14.5px] font-extrabold leading-[1.2] tracking-[-0.02em] sm:text-[16px]">{artist.name}</span>
        {artist.type && <span className="mt-0.5 line-clamp-1 w-full text-[12.5px] text-gray-600 dark:text-zinc-400">{artist.type}</span>}
    </Link>
);

const Skeleton = () => (
    <div className={GRID} aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="flex flex-col items-center">
                <div className="aspect-square w-full max-w-[148px] animate-pulse rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
                <div className="mt-3 h-3.5 w-2/3 animate-pulse rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
            </div>
        ))}
    </div>
);

const ArtistsPage = () => {
    const t = useT();
    useDynamicMeta({ page: 'artists' });
    const location = useStableLocation();
    const [params, setParams] = useSearchParams();
    const { artists, loaded } = useArtists();
    const [query, setQuery] = useState('');
    const [shown, setShown] = useState(PAGE);
    const endRef = useRef(null);

    const type = ARTIST_TYPES.includes(params.get('type')) ? params.get('type') : '';
    const big = params.get('size') === 'big';
    const setParam = (key, value) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value); else next.delete(key);
        setParams(next, { replace: true });
        setShown(PAGE);
    };
    const clear = () => { setParams(new URLSearchParams(), { replace: true }); setQuery(''); setShown(PAGE); };

    const types = useMemo(() => typesIn(artists), [artists]);
    const results = useMemo(() => artists
        .filter(a => (!type || a.type === type) && (!big || a.size === 'big') && matchesArtist(a, query))
        .sort(bySize), [artists, type, big, query]);
    const more = results.length > shown;

    useEffect(() => {
        const end = endRef.current;
        if (!more || !end || typeof IntersectionObserver === 'undefined') return undefined;
        // Well before the end, so scrolling never catches up with it.
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setShown(n => n + PAGE); }, { rootMargin: '700px 0px' });
        io.observe(end);
        return () => io.disconnect();
    }, [more, shown]);

    const count = artists.length;
    return (
        <PageBody>
            <PageHeader
                title={t('Who to see live')}
                highlight={t('Artists')}
                subtitle={count > 0 ? t('{count} artists who play across India. Tap one for what they sound like, their Spotify and their Instagram.', { count: count.toLocaleString('en-IN') }) : undefined}
            />

            {count > 8 && (
                <div className="relative lg:max-w-xl">
                    <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 dark:text-zinc-400" />
                    <input
                        type="search"
                        enterKeyHint="search"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
                        placeholder={t('Find an artist')}
                        aria-label={t('Find an artist')}
                        className="h-12 w-full rounded-2xl bg-white/80 pl-11 pr-11 text-[16px] outline-none ring-1 ring-inset ring-black/[0.08] placeholder:text-gray-400 focus:ring-2 focus:ring-emerald-500/70 dark:bg-white/[0.06] dark:ring-white/[0.1] dark:focus:ring-neon-green/70 [&::-webkit-search-cancel-button]:hidden"
                    />
                    {query && <button type="button" onClick={() => setQuery('')} aria-label={t('Clear search')} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-gray-500 dark:text-zinc-400"><X size={16} /></button>}
                </div>
            )}

            {count > 8 && (
                <FilterLine
                    words={[
                        { key: 'all', label: t('All'), on: !type && !big, onClick: clear },
                        ...(artists.some(a => a.size === 'big') ? [{ key: 'big', label: t('Big names'), on: big, onClick: () => setParam('size', big ? '' : 'big') }] : []),
                        ...types.map(x => ({ key: x, label: t(x), on: type === x, onClick: () => setParam('type', type === x ? '' : x) })),
                    ]}
                    days={[]}
                    day="all"
                    onDay={() => {}}
                />
            )}

            {!loaded && !count ? <Skeleton />
                : results.length ? (
                    <>
                        <div className={GRID}>{results.slice(0, shown).map(a => <Tile key={a.key} artist={a} from={location} />)}</div>
                        {more && (
                            <div ref={endRef} className="flex justify-center">
                                <button type="button" onClick={() => setShown(n => n + PAGE)} className="h-11 px-5 text-[14px] font-semibold text-gray-600 dark:text-zinc-400">{t('Show more')}</button>
                            </div>
                        )}
                    </>
                ) : count ? (
                    <EmptyState icon={Mic2} title={t('No one by that name')} message={t('Check the spelling, or look through everyone.')} action={<button type="button" onClick={clear} className="h-11 px-4 text-[15px] font-bold underline decoration-neon-green decoration-2 underline-offset-4">{t('Show everyone')}</button>} />
                ) : (
                    <EmptyState icon={Mic2} title={t('Artists are on their way')} message={t('The list is being put together. Check back soon.')} />
                )}
        </PageBody>
    );
};

export default ArtistsPage;
