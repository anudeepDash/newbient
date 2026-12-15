import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Check from 'lucide-react/dist/esm/icons/check';
import X from 'lucide-react/dist/esm/icons/x';
import Clock from 'lucide-react/dist/esm/icons/clock';
import Users from 'lucide-react/dist/esm/icons/users';
import { Button, GlassChip } from '../../components/app';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { sizedImage } from '../../lib/image';
import { useT } from '../../i18n';
import { rupees } from './ticketParts';

/*
 * What a Ghumi Ghumi India trip page has that a show's doesn't: the photos as
 * a swipeable carousel (the way Instagram shows a post with several pictures)
 * and the packages laid out with what each includes.
 */

/* The photos, 4:5, swiped sideways. Dots and "2 / 6" say where you are; arrows show where there's a mouse. */
export const TripCarousel = ({ images = [], title, chips = [] }) => {
    const t = useT();
    const ref = useRef(null);
    const [at, setAt] = useState(0);
    const shown = chips.filter(c => c && isPresent(c.label));

    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        let frame = 0;
        const onScroll = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const mid = el.scrollLeft + el.clientWidth / 2;
                let best = 0; let gap = Infinity;
                Array.from(el.children).forEach((child, i) => {
                    const d = Math.abs(child.offsetLeft + child.offsetWidth / 2 - mid);
                    if (d < gap) { gap = d; best = i; }
                });
                setAt(best);
            });
        };
        el.addEventListener('scroll', onScroll, { passive: true });
        return () => { el.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
    }, [images.length]);

    const go = (i) => {
        const el = ref.current;
        const child = el?.children[Math.max(0, Math.min(images.length - 1, i))];
        if (child) el.scrollTo({ left: child.offsetLeft - (el.clientWidth - child.offsetWidth) / 2, behavior: 'smooth' });
    };

    if (!images.length) return null;
    const many = images.length > 1;
    return (
        <div className="relative mb-5 aspect-[4/5] max-h-[74dvh] w-full shrink-0 overflow-hidden bg-black" role="group" aria-roledescription="carousel" aria-label={t('Photos of {title}', { title: title || t('the trip') })}>
            {/* The photo in view, blurred, fills the sides when the card is wider than the photo. */}
            <img src={sizedImage(images[at], 160)} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-2xl" />
            <div ref={ref} tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'ArrowRight') go(at + 1); if (e.key === 'ArrowLeft') go(at - 1); }}
                className="relative flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [justify-content:safe_center] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {images.map((src, i) => (
                    <div key={src} className="h-full w-auto max-w-full shrink-0 snap-center [aspect-ratio:4/5]" aria-roledescription="slide" aria-label={t('{n} of {total}', { n: i + 1, total: images.length })}>
                        <img src={sizedImage(src, 1080)} alt={t('{title}, photo {n}', { title: title || t('Trip'), n: i + 1 })} loading={i === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : undefined} draggable={false}
                            className="h-full w-full object-cover" />
                    </div>
                ))}
            </div>

            {shown.length > 0 && (
                <div className="pointer-events-none absolute left-4 top-4 z-10 flex max-w-[70%] flex-wrap items-center gap-2">
                    {shown.map(c => <GlassChip key={c.label} icon={c.icon} label={c.label} tone={c.tone} />)}
                </div>
            )}

            {many && (
                <>
                    {[[-1, ChevronLeft, 'left-3', t('Previous photo')], [1, ChevronRight, 'right-3', t('Next photo')]].map(([d, Icon, side, label]) => (
                        <button key={d} type="button" aria-label={label} onClick={() => go(at + d)} disabled={at + d < 0 || at + d >= images.length}
                            className={cn('absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-gray-900 shadow-md transition-opacity disabled:opacity-0 [@media(hover:hover)]:flex', side)}>
                            <Icon size={20} />
                        </button>
                    ))}
                    <span className="absolute bottom-4 right-4 z-10 rounded-full bg-black/65 px-2.5 py-1 text-[12px] font-bold tabular-nums text-white" aria-hidden="true">{at + 1} / {images.length}</span>
                    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center gap-1.5" aria-hidden="true">
                        {images.map((src, i) => (
                            <span key={src} className={cn('h-1.5 rounded-full transition-all', i === at ? 'w-4 bg-white' : 'w-1.5 bg-white/55')} />
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};

/* A trip that runs on several dates: one chip per departure, the one on screen marked. Picking another opens it. */
export const TripDates = ({ departures, currentId, hrefFor, linkState }) => {
    const t = useT();
    const label = (e) => {
        const day = (v) => new Date(`${String(v).slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        const start = String(e.date || '').slice(0, 10);
        const end = String(e.endDate || '').slice(0, 10);
        return end > start ? `${day(start)} – ${day(end)}` : day(start);
    };
    return (
        <div className="flex flex-wrap gap-2" role="list" aria-label={t('Trip dates')}>
            {departures.map((e) => {
                const on = e.id === currentId;
                return (
                    <Link key={e.id} role="listitem" to={hrefFor(e)} replace state={linkState} aria-current={on ? 'true' : undefined}
                        className={cn('flex min-h-[48px] flex-col justify-center rounded-2xl border-2 px-4 py-1.5 transition-colors', on ? 'border-transparent' : 'border-black/[0.1] dark:border-white/[0.14]')}
                        style={on ? { background: '#D4FF3F', color: '#0E0E12' } : undefined}>
                        <span className="text-[14.5px] font-extrabold leading-tight">{label(e)}</span>
                        <span className={cn('text-[11.5px] font-semibold', on ? 'opacity-80' : 'text-gray-500 dark:text-zinc-400')}>{new Date(`${String(e.date).slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long' })}</span>
                    </Link>
                );
            })}
        </div>
    );
};

/* The places a trip goes to: a photo each, in a row you can swipe. */
export const TripPlaces = ({ places }) => (
    <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {places.map((p, i) => (
            <li key={i} className="relative aspect-[4/5] w-40 shrink-0 snap-start overflow-hidden rounded-3xl sm:w-48" style={{ background: '#3D3BF3' }}>
                {isPresent(p.image) && <img src={sizedImage(p.image, 480)} alt="" loading="lazy" className="h-full w-full object-cover" />}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-3 pt-10 font-heading text-[20px] font-extrabold lowercase leading-none tracking-tight text-white">{p.name}</span>
            </li>
        ))}
    </ul>
);

/* What every traveller gets, as tiles (the brochure's "what's included"), and what the price leaves out. */
export const TripIncluded = ({ items, notIncluded = [] }) => {
    const t = useT();
    return (
        <div className="space-y-3">
            {items.length > 0 && (
                <ul className="grid grid-cols-2 gap-2.5">
                    {items.map((it, i) => (
                        <li key={i} className={cn('rounded-2xl border border-black/[0.07] bg-white/60 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.03]', items.length % 2 === 1 && i === items.length - 1 && 'col-span-2')}>
                            <p className="flex items-center gap-1.5 font-heading text-[15px] font-extrabold lowercase leading-tight tracking-tight">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ background: '#D4FF3F', color: '#0E0E12' }}><Check size={13} strokeWidth={3} /></span>
                                {it.title}
                            </p>
                            {isPresent(it.text) && <p className="mt-1 text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{it.text}</p>}
                        </li>
                    ))}
                </ul>
            )}
            {notIncluded.length > 0 && (
                <div className="rounded-2xl border border-dashed border-black/15 px-4 py-3 dark:border-white/15">
                    <p className="mb-1.5 text-[11px] font-black uppercase tracking-widest text-gray-500 dark:text-zinc-500">{t('Not included')}</p>
                    <ul className="space-y-1.5">
                        {notIncluded.map((line, i) => <li key={i} className="flex gap-2 text-[14px] leading-snug text-gray-600 dark:text-zinc-400"><X size={16} className="mt-0.5 shrink-0 text-gray-400 dark:text-zinc-500" aria-hidden="true" /> {line}</li>)}
                    </ul>
                </div>
            )}
        </div>
    );
};

/* The plan, day by day: a numbered badge, the date, a title, a line or two and a photo. */
export const TripPlan = ({ days, startDate }) => {
    const t = useT();
    const dateOf = (i) => {
        if (!/^\d{4}-\d{2}-\d{2}/.test(String(startDate || ''))) return '';
        const d = new Date(`${String(startDate).slice(0, 10)}T12:00:00`);
        d.setDate(d.getDate() + i);
        return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    };
    return (
        <ol className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white/60 dark:border-white/[0.08] dark:bg-white/[0.03]">
            {days.map((d, i) => (
                <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-dashed border-black/10 p-4 last:border-0 dark:border-white/15">
                    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full font-heading leading-none"
                        style={{ background: i === days.length - 1 && days.length > 1 ? '#FF6BB5' : '#D4FF3F', color: '#0E0E12' }} aria-hidden="true">
                        <span className="text-[9px] font-extrabold lowercase">{t('day')}</span>
                        <span className="text-[17px] font-black tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-bold lowercase text-gray-500 dark:text-zinc-400"><span className="sr-only">{t('Day {n}', { n: i + 1 })}: </span>{dateOf(i)}</p>
                        <h3 className="font-heading text-[17px] font-extrabold leading-tight tracking-tight">{d.title || t('Day {n}', { n: i + 1 })}</h3>
                    </div>
                    {isPresent(d.image) && <img src={sizedImage(d.image, 320)} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded-xl object-cover ring-1 ring-black/[0.06] dark:ring-white/[0.12] sm:h-20 sm:w-32" />}
                    {/* The line about the day runs the full width under the title, so it isn't squeezed beside the photo on a phone. */}
                    {isPresent(d.text) && <p className="basis-full whitespace-pre-line text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{d.text}</p>}
                </li>
            ))}
        </ol>
    );
};

/* A package's inclusions (ticks) and exclusions (crosses). Nothing when both are empty. */
export const PackageLists = ({ tier, className }) => {
    const t = useT();
    const ins = (tier.includes || []).filter(isPresent);
    const outs = (tier.excludes || []).filter(isPresent);
    if (!ins.length && !outs.length) return null;
    return (
        <div className={cn('space-y-3', className)}>
            {ins.length > 0 && (
                <ul className="space-y-1.5" aria-label={t('Included')}>
                    {ins.map((line, i) => (
                        <li key={i} className="flex gap-2 text-[14px] leading-snug text-gray-800 dark:text-zinc-200"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-neon-green" aria-hidden="true" /> {line}</li>
                    ))}
                </ul>
            )}
            {outs.length > 0 && (
                <div>
                    <p className="mb-1.5 text-[11px] font-black uppercase tracking-widest text-gray-500 dark:text-zinc-500">{t('Not included')}</p>
                    <ul className="space-y-1.5">
                        {outs.map((line, i) => (
                            <li key={i} className="flex gap-2 text-[14px] leading-snug text-gray-600 dark:text-zinc-400"><X size={16} className="mt-0.5 shrink-0 text-gray-400 dark:text-zinc-500" aria-hidden="true" /> {line}</li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};

/* The packages on the trip page: photo, name, how long, the price per person, what's in and out, and Book. */
export const TripPackages = ({ tiers, canBook, onBook, partPay = false }) => {
    const t = useT();
    return (
        <div className="space-y-3">
            {tiers.map((tier) => (
                <article key={tier.id} className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white/60 dark:border-white/[0.08] dark:bg-white/[0.03]">
                    {isPresent(tier.image) && <img src={sizedImage(tier.image, 960)} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />}
                    <div className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <h3 className="text-[17px] font-extrabold leading-tight">{tier.name}</h3>
                                    {isPresent(tier.badge) && <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">{t(tier.badge)}</span>}
                                </div>
                                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] font-semibold text-gray-500 dark:text-zinc-400">
                                    {isPresent(tier.duration) && <span className="inline-flex items-center gap-1"><Clock size={13} aria-hidden="true" /> {tier.duration}</span>}
                                    {tier.admits > 1 && <span className="inline-flex items-center gap-1"><Users size={13} aria-hidden="true" /> {t('For {n} people', { n: tier.admits })}</span>}
                                </p>
                            </div>
                            <p className="shrink-0 text-right">
                                {tier.originalPrice && <span className="block text-[12.5px] font-bold text-gray-400 line-through tabular-nums">{rupees(tier.originalPrice)}</span>}
                                <span className="block text-[19px] font-black leading-tight tabular-nums">{tier.price > 0 ? rupees(tier.price) : t('Free')}</span>
                                {tier.price > 0 && <span className="block text-[11.5px] font-semibold text-gray-500 dark:text-zinc-400">{tier.admits > 1 ? t('for {n} people', { n: tier.admits }) : t('per person')}</span>}
                            </p>
                        </div>
                        {isPresent(tier.description) && <p className="text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{tier.description}</p>}
                        <PackageLists tier={tier} />
                        {partPay && tier.bookingAmount > 0 && tier.bookingAmount < tier.price && (
                            <p className="text-[13px] font-bold text-gray-800 dark:text-zinc-200">{t('Book with {amount} now, the rest later', { amount: rupees(tier.bookingAmount) })}</p>
                        )}
                        {canBook && <Button variant="secondary" className="w-full" onClick={() => onBook(tier.id)}>{t('Book {name}', { name: tier.name })}</Button>}
                    </div>
                </article>
            ))}
        </div>
    );
};
