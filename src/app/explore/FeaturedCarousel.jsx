import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import { SmoothImage } from '../../components/app';
import { sizedImage } from '../../lib/image';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { FlagChip, PosterFallback } from './exploreParts';
import { whenLabel } from './exploreItems';
import { isBrandThumb } from '../../lib/brandThumbs';

/*
 * The big swipeable posters at the top of Explore: promoted and featured
 * shows first (exploreItems.pickFeatured). Each slide is the whole poster
 * (16:9, never cropped or covered), with its date, title, place, price and
 * Book on a dark panel under it. It moves on by itself every
 * few seconds, stops for a while once someone touches it, and never moves
 * for people who ask for reduced motion. The glow behind it takes the
 * current poster's colour.
 */

const AUTO_MS = 5000;
const PAUSE_AFTER_TOUCH_MS = 12000;

const Slide = ({ item, eager }) => {
    const t = useT();
    const when = whenLabel(item);
    const where = [item.venue, item.city].filter(Boolean).join(', ');
    // The panel under the poster takes a little of the poster's own colour.
    const tint = item.ambientColor ? { backgroundImage: `linear-gradient(180deg, ${item.ambientColor}33 0%, transparent 70%)` } : undefined;
    return (
        <Link
            to={item.to}
            state={item.linkState}
            className="group flex h-full w-full flex-col overflow-hidden rounded-[1.75rem] bg-[#0f1117] ring-1 ring-inset ring-white/10"
        >
            {/* The whole poster: event banners are 16:9, so nothing is cropped and no text covers it. */}
            <div className="relative aspect-video w-full overflow-hidden bg-[#0b0d12]">
                {item.image ? (
                    <SmoothImage
                        src={sizedImage(item.image, 960)}
                        placeholder={sizedImage(item.image, 160)}
                        alt=""
                        loading={eager ? 'eager' : 'lazy'}
                        className={cn('h-full w-full transition-transform duration-700 group-hover:scale-[1.03]', isBrandThumb(item.image) ? 'object-contain' : 'object-cover')}
                    />
                ) : <PosterFallback kind={item.kind} />}
                <div className="absolute left-3 top-3"><FlagChip item={item} /></div>
            </div>
            <div className="flex flex-1 flex-col p-4 text-white sm:p-5" style={tint}>
                {when && <p className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-neon-green">{when}</p>}
                <p className="mt-1 line-clamp-2 font-heading text-[21px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[24px]">{item.title}</p>
                {where && <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-zinc-400"><MapPin size={13} className="shrink-0" /><span className="truncate">{where}</span></p>}
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                    <span className="text-[14px] font-bold">{item.priceLabel}</span>
                    <span className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-neon-green px-4 font-heading text-[13px] font-bold text-black">
                        {item.kind === 'shows' || item.kind === 'trips' ? t('Book') : t('Open')} <ArrowRight size={15} />
                    </span>
                </div>
            </div>
        </Link>
    );
};

const FeaturedCarousel = ({ items }) => {
    const t = useT();
    const trackRef = useRef(null);
    const pausedUntil = useRef(0);
    const [active, setActive] = useState(0);
    const activeRef = useRef(0);
    useEffect(() => { activeRef.current = active; }, [active]);

    const slideAt = useCallback((i) => trackRef.current?.children?.[i] || null, []);
    const goTo = useCallback((i) => {
        const track = trackRef.current;
        const slide = slideAt(i);
        if (!track || !slide) return;
        track.scrollTo({ left: slide.offsetLeft - track.offsetLeft - (track.clientWidth - slide.clientWidth) / 2, behavior: 'smooth' });
    }, [slideAt]);

    // Which slide is in the middle, as the person swipes.
    const onScroll = () => {
        const track = trackRef.current;
        if (!track) return;
        const middle = track.scrollLeft + track.clientWidth / 2;
        let best = 0;
        let bestGap = Infinity;
        [...track.children].forEach((el, i) => {
            const gap = Math.abs(el.offsetLeft - track.offsetLeft + el.clientWidth / 2 - middle);
            if (gap < bestGap) { bestGap = gap; best = i; }
        });
        setActive(best);
    };

    useEffect(() => {
        if (items.length < 2) return undefined;
        if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
        const id = setInterval(() => {
            if (document.hidden || Date.now() < pausedUntil.current) return;
            goTo((activeRef.current + 1) % items.length);
        }, AUTO_MS);
        return () => clearInterval(id);
    }, [items.length, goTo]);

    const pause = () => { pausedUntil.current = Date.now() + PAUSE_AFTER_TOUCH_MS; };
    if (!items.length) return null;
    const glow = items[active]?.ambientColor;

    return (
        <section aria-label={t('Featured')} aria-roledescription="carousel" className="relative">
            {glow && (
                <div aria-hidden="true" className="pointer-events-none absolute -inset-x-6 -top-8 bottom-4 -z-10 opacity-40 blur-2xl transition-[background] duration-700 dark:opacity-50" style={{ background: `radial-gradient(60% 55% at 50% 45%, ${glow}, transparent 75%)` }} />
            )}
            <div
                ref={trackRef}
                onScroll={onScroll}
                onPointerDown={pause}
                onWheel={pause}
                className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-[7%] [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
            >
                {items.map((item, i) => (
                    <div
                        key={item.key}
                        role="group"
                        aria-roledescription="slide"
                        aria-label={t('{n} of {total}', { n: i + 1, total: items.length })}
                        className="flex w-[86%] shrink-0 snap-center sm:w-[62%] lg:w-[48%]"
                    >
                        <Slide item={item} eager={i === 0} />
                    </div>
                ))}
            </div>
            {items.length > 1 && (
                <div className="mt-3.5 flex justify-center gap-1.5">
                    {items.map((item, i) => (
                        <button
                            key={item.key}
                            type="button"
                            aria-label={t('Show {n} of {total}', { n: i + 1, total: items.length })}
                            aria-current={i === active ? 'true' : undefined}
                            onClick={() => { pause(); setActive(i); goTo(i); }}
                            className={cn('h-1.5 rounded-full transition-all duration-300', i === active ? 'w-6 bg-emerald-600 dark:bg-neon-green' : 'w-1.5 bg-black/20 dark:bg-white/25')}
                        />
                    ))}
                </div>
            )}
        </section>
    );
};

export default FeaturedCarousel;
