import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import ChevronRight from '../../icons/chevron-right';
import { SmoothImage } from '../../components/app';
import { sizedImage } from '../../lib/image';
import { isBrandThumb } from '../../lib/brandThumbs';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { KIND_ONE, PosterFallback } from './exploreParts';
import { daysAway, groupByStretch } from './exploreItems';

/*
 * How Explore lists things: one kind of card everywhere, a poster with its
 * title and one line under it (when and how much). No boxes, badges or icons:
 * the posters do the talking, and everything else is a tap away on the show's
 * own page.
 *
 *   PosterRow    a row that swipes sideways (This weekend)
 *   PosterGrid   two across on a phone, three or four on bigger screens
 *   FullList     every one of them, under plain headings, more as you scroll
 *   CityLine     the other cities with something on, as words to tap
 */

const Heading = ({ children, onAll }) => {
    const t = useT();
    return (
        <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 truncate font-heading text-[22px] font-extrabold tracking-[-0.03em] lg:text-[28px]">{children}</h2>
            {onAll && (
                <button type="button" onClick={onAll} className="-mr-2 flex h-10 shrink-0 items-center gap-0.5 rounded-full px-2 text-[14px] font-semibold text-gray-600 dark:text-zinc-400">
                    {t('See all')} <ChevronRight size={15} />
                </button>
            )}
        </div>
    );
};

/* "Tomorrow · ₹799 onwards"; a trip, guestlist or giveaway says so first. */
const lineOf = (item, t) => {
    const n = daysAway(item.when);
    const day = n === 0 ? t('Today') : n === 1 ? t('Tomorrow') : item.when ? format(item.when, 'EEE d MMM') : null;
    const price = !item.onSale ? item.priceLabel : item.free ? t('Free') : item.price ? t('From ₹{amount}', { amount: Number(item.price).toLocaleString('en-IN') }) : null;
    return [item.kind !== 'shows' && t(KIND_ONE[item.kind]), day, price].filter(Boolean).slice(0, 3).join(' · ');
};

const PosterCard = ({ item, className, wide, withCity }) => {
    const t = useT();
    // A website card with nothing to open is only a card.
    const Root = item.to ? Link : 'div';
    return (
        <Root
            {...(item.to ? { to: item.to, state: item.linkState } : {})}
            style={{ WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation' }}
            className={cn('group block min-w-0 transition-transform duration-200 active:scale-[0.98]', className)}
        >
            <span className="relative block aspect-video w-full overflow-hidden rounded-2xl bg-[#0b0d12]">
                {item.image ? (
                    <SmoothImage
                        src={sizedImage(item.image, wide ? 960 : 480)}
                        placeholder={sizedImage(item.image, 160)}
                        alt=""
                        loading="lazy"
                        whole
                        className={cn('h-full w-full transition-transform duration-500 [@media(hover:hover)]:group-hover:scale-[1.03]', isBrandThumb(item.image) ? 'object-contain' : 'object-cover')}
                    />
                ) : <PosterFallback kind={item.kind} />}
                {/* A paid placement always says so (the plan's honesty rule). */}
                {item.promoted && <span className="absolute bottom-2 left-2 rounded-md bg-[#0b0d12]/90 px-1.5 py-1 text-[10px] font-bold leading-none text-white">{t('Promoted')}</span>}
                {/* Ours, where they're mixed with shows sold elsewhere (Home). */}
                {item.ours && !item.promoted && <span className="absolute bottom-2 left-2 rounded-md bg-neon-green px-1.5 py-1 text-[10px] font-bold leading-none text-black">{t('Featured')}</span>}
            </span>
            <span className={cn('mt-2.5 line-clamp-2 font-heading font-extrabold leading-[1.2] tracking-[-0.02em]', wide ? 'text-[18px]' : 'text-[15px] sm:text-[17px]')}>{item.title}</span>
            <span className="mt-1 line-clamp-2 text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{[withCity && item.city, lineOf(item, t)].filter(Boolean).join(' · ')}</span>
        </Root>
    );
};

export const PosterRow = ({ title, items, onAll }) => (
    <section className="space-y-4">
        <Heading onAll={onAll}>{title}</Heading>
        <div className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-8 lg:scroll-px-8 lg:gap-5 lg:px-8 [&::-webkit-scrollbar]:hidden">
            {items.map(i => <PosterCard key={i.key} item={i} wide className="w-[74%] max-w-[340px] shrink-0 snap-start" />)}
        </div>
    </section>
);

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-9';

/* withCity: for a list from several cities, each says which. */
export const PosterGrid = ({ title, items, onAll, withCity }) => (
    <section className="space-y-4">
        {title && <Heading onAll={onAll}>{title}</Heading>}
        <div className={GRID}>{items.map(i => <PosterCard key={i.key} item={i} withCity={withCity} />)}</div>
    </section>
);

const PAGE = 24;

/* parts: [{ title, items }]: near you, then other cities. Give it a key per filter, so a new one starts from the top. */
export const FullList = ({ parts }) => {
    const t = useT();
    const [shown, setShown] = useState(PAGE);
    const endRef = useRef(null);
    const total = parts.reduce((n, p) => n + p.items.length, 0);
    const more = total > shown;
    useEffect(() => {
        const end = endRef.current;
        if (!more || !end || typeof IntersectionObserver === 'undefined') return undefined;
        // Well before the end, so scrolling never catches up with it.
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setShown(n => n + PAGE); }, { rootMargin: '900px 0px' });
        io.observe(end);
        return () => io.disconnect();
    }, [more, shown]);
    let room = shown;
    return (
        <div className="space-y-12">
            {parts.map((p) => {
                // Grouped before it's cut, so showing more only ever adds at the end.
                const groups = groupByStretch(p.items).map((g) => {
                    const items = g.items.slice(0, Math.max(0, room));
                    room -= items.length;
                    return { ...g, items };
                }).filter(g => g.items.length);
                if (!groups.length) return null;
                return (
                    <div key={p.key} className="space-y-9">
                        {p.title && <Heading>{p.title}</Heading>}
                        {groups.map(g => (
                            <section key={g.key} className="space-y-4">
                                {(groups.length > 1 || !p.title) && <h3 className="text-[14px] font-semibold text-gray-600 dark:text-zinc-400">{t(g.title)}</h3>}
                                <div className={GRID}>{g.items.map(i => <PosterCard key={i.key} item={i} />)}</div>
                            </section>
                        ))}
                    </div>
                );
            })}
            {more && (
                <div ref={endRef} className="flex justify-center">
                    <button type="button" onClick={() => setShown(n => n + PAGE)} className="h-11 px-5 text-[14px] font-semibold text-gray-600 dark:text-zinc-400">{t('Show more')}</button>
                </div>
            )}
        </div>
    );
};

export const CityLine = ({ title, cities, onCity }) => {
    if (!cities.length) return null;
    return (
        <section className="space-y-2">
            <Heading>{title}</Heading>
            <div className="-ml-2 flex flex-wrap">
                {cities.map(c => (
                    <button key={c.name} type="button" onClick={() => onCity(c.name)} className="h-11 px-2 text-[16px] font-semibold text-gray-600 transition-colors hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white">
                        {c.name}
                    </button>
                ))}
            </div>
        </section>
    );
};
