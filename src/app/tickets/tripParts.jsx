import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ChevronLeft from '../../icons/chevron-left';
import ChevronRight from '../../icons/chevron-right';
import Check from '../../icons/check';
import X from '../../icons/x';
import Clock from '../../icons/clock';
import Users from '../../icons/users';
import { Button } from '../../components/app';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { sizedImage } from '../../lib/image';
import { useT } from '../../i18n';
import { rupees } from './ticketParts';

/*
 * The pieces of a Ghumi Ghumi India trip page (TripPage.jsx), in its own look:
 * they sit inside .theme-ghumi (index.css) and take its colours from the
 * --g-* variables, so they follow light and dark mode in the brand's palette.
 */

// A sticker card from the logo kit: an outline in ink (cream in dark mode) and a thicker bottom edge.
export const STICKER = { background: 'var(--g-card)', border: '2px solid var(--g-edge)', borderBottomWidth: 5 };
const LIME = '#D4FF3F';
const PINK = '#FF6BB5';
const INK = '#0E0E12';

/* A section of the page: a lowercase heading in the accent colour, then its content. */
export const GSection = ({ title, children, className }) => (
    <section className={cn('space-y-3', className)}>
        <h2 className="font-heading text-[22px] font-extrabold lowercase leading-none tracking-[-0.03em]" style={{ color: 'var(--g-accent)' }}>{title}</h2>
        {children}
    </section>
);

/* The trip's photos, one at a time like an Instagram post: swipe, or the arrows where there's a mouse. */
export const TripCarousel = ({ images = [], title }) => {
    const t = useT();
    const ref = useRef(null);
    const [at, setAt] = useState(0);

    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        let frame = 0;
        const onScroll = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
        };
        el.addEventListener('scroll', onScroll, { passive: true });
        return () => { el.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
    }, [images.length]);

    const go = (i) => {
        const el = ref.current;
        if (el) el.scrollTo({ left: Math.max(0, Math.min(images.length - 1, i)) * el.clientWidth, behavior: 'smooth' });
    };

    if (!images.length) return null;
    const many = images.length > 1;
    return (
        <div className="mx-auto w-full max-w-[440px]" role="group" aria-roledescription="carousel" aria-label={t('Photos of {title}', { title: title || t('the trip') })}>
            <div className="relative overflow-hidden rounded-[28px]" style={{ border: '2px solid var(--g-edge)', boxShadow: '5px 5px 0 var(--g-edge)' }}>
                <div ref={ref} tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowRight') go(at + 1); if (e.key === 'ArrowLeft') go(at - 1); }}
                    className="flex aspect-[4/5] snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {images.map((src, i) => (
                        <div key={src} className="h-full w-full shrink-0 snap-center" aria-roledescription="slide" aria-label={t('{n} of {total}', { n: i + 1, total: images.length })}>
                            <img src={sizedImage(src, 1080)} alt={t('{title}, photo {n}', { title: title || t('Trip'), n: i + 1 })} loading={i === 0 ? 'eager' : 'lazy'} draggable={false} className="h-full w-full object-cover" />
                        </div>
                    ))}
                </div>
                {many && (
                    <>
                        {[[-1, ChevronLeft, 'left-3', t('Previous photo')], [1, ChevronRight, 'right-3', t('Next photo')]].map(([d, Icon, side, label]) => (
                            <button key={d} type="button" aria-label={label} onClick={() => go(at + d)} disabled={at + d < 0 || at + d >= images.length}
                                className={cn('absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full transition-opacity disabled:opacity-0 [@media(hover:hover)]:flex', side)}
                                style={{ background: LIME, color: INK, border: `2px solid ${INK}` }}>
                                <Icon size={20} />
                            </button>
                        ))}
                        <span className="absolute right-3 top-3 z-10 rounded-full px-2.5 py-1 text-[12px] font-extrabold tabular-nums" style={{ background: INK, color: LIME }} aria-hidden="true">{at + 1} / {images.length}</span>
                    </>
                )}
            </div>
            {many && (
                <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
                    {images.map((src, i) => <span key={src} className="h-2 rounded-full transition-all" style={{ width: i === at ? 20 : 8, background: i === at ? 'var(--g-accent)' : 'var(--g-line)' }} />)}
                </div>
            )}
        </div>
    );
};

/* A trip that runs on several dates: one chip per departure, the one on screen in lime. Picking another opens it. */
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
                        className="flex min-h-[52px] flex-col justify-center rounded-2xl px-4 py-1.5"
                        style={on ? { background: LIME, color: INK, border: `2px solid ${INK}`, borderBottomWidth: 4 } : { ...STICKER, borderBottomWidth: 2, color: 'var(--g-text)' }}>
                        <span className="font-heading text-[15px] font-extrabold lowercase leading-tight">{label(e)}</span>
                        <span className="text-[11.5px] font-semibold" style={{ opacity: 0.75 }}>{new Date(`${String(e.date).slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long' })}</span>
                    </Link>
                );
            })}
        </div>
    );
};

/* The places a trip goes to: a photo each, in a row you can swipe. */
export const TripPlaces = ({ places }) => (
    <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {places.map((p, i) => (
            <li key={i} className="relative aspect-[4/5] w-40 shrink-0 snap-start overflow-hidden rounded-3xl sm:w-44" style={{ background: 'var(--g-cobalt)', border: '2px solid var(--g-edge)', boxShadow: '4px 4px 0 var(--g-edge)' }}>
                {isPresent(p.image) && <img src={sizedImage(p.image, 480)} alt="" loading="lazy" className="h-full w-full object-cover" />}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-3 pt-10 font-heading text-[22px] font-extrabold lowercase leading-none tracking-tight text-white">{p.name}</span>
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
                        <li key={i} className={cn('rounded-2xl p-3.5', items.length % 2 === 1 && i === items.length - 1 && 'col-span-2')} style={STICKER}>
                            <p className="flex items-center gap-1.5 font-heading text-[16px] font-extrabold lowercase leading-tight tracking-tight">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ background: LIME, color: INK }}><Check size={13} strokeWidth={3} /></span>
                                {it.title}
                            </p>
                            {isPresent(it.text) && <p className="mt-1 text-[13px] leading-snug" style={{ color: 'var(--g-muted)' }}>{it.text}</p>}
                        </li>
                    ))}
                </ul>
            )}
            {notIncluded.length > 0 && (
                <div className="rounded-2xl border-2 border-dashed px-4 py-3" style={{ borderColor: 'var(--g-line)' }}>
                    <p className="mb-1.5 font-heading text-[13px] font-extrabold lowercase" style={{ color: 'var(--g-muted)' }}>{t('not included')}</p>
                    <ul className="space-y-1.5">
                        {notIncluded.map((line, i) => <li key={i} className="flex gap-2 text-[14px] leading-snug" style={{ color: 'var(--g-muted)' }}><X size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {line}</li>)}
                    </ul>
                </div>
            )}
        </div>
    );
};

/* The plan, day by day: a numbered badge, the date, a title, the photo and a line or two. */
export const TripPlan = ({ days, startDate }) => {
    const t = useT();
    const dateOf = (i) => {
        if (!/^\d{4}-\d{2}-\d{2}/.test(String(startDate || ''))) return '';
        const d = new Date(`${String(startDate).slice(0, 10)}T12:00:00`);
        d.setDate(d.getDate() + i);
        return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    };
    return (
        <ol className="overflow-hidden rounded-3xl" style={{ background: INK, color: '#FFF6E8', border: '2px solid var(--g-edge)' }}>
            {days.map((d, i) => (
                <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-dotted p-4 last:border-0" style={{ borderColor: 'rgba(212,255,63,0.35)' }}>
                    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full font-heading leading-none"
                        style={{ background: i === days.length - 1 && days.length > 1 ? PINK : LIME, color: INK }} aria-hidden="true">
                        <span className="text-[9px] font-extrabold lowercase">{t('day')}</span>
                        <span className="text-[17px] font-black tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-bold lowercase" style={{ color: LIME }}><span className="sr-only">{t('Day {n}', { n: i + 1 })}: </span>{dateOf(i)}</p>
                        <h3 className="font-heading text-[18px] font-extrabold lowercase leading-tight tracking-tight">{d.title || t('Day {n}', { n: i + 1 })}</h3>
                    </div>
                    {isPresent(d.image) && <img src={sizedImage(d.image, 320)} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded-xl object-cover sm:h-20 sm:w-32" style={{ border: '2px solid #FFF6E8' }} />}
                    {isPresent(d.text) && <p className="basis-full whitespace-pre-line text-[14px] leading-snug" style={{ color: 'rgba(255,246,232,0.78)' }}>{d.text}</p>}
                </li>
            ))}
        </ol>
    );
};

/* A package's inclusions (ticks) and exclusions (crosses). Nothing when both are empty. Also used in the booking sheet. */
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
                        <li key={i} className="flex gap-2 text-[14px] leading-snug"><Check size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--g-accent, #059669)' }} aria-hidden="true" /> {line}</li>
                    ))}
                </ul>
            )}
            {outs.length > 0 && (
                <div>
                    <p className="mb-1.5 text-[11px] font-black uppercase tracking-widest opacity-60">{t('Not included')}</p>
                    <ul className="space-y-1.5">
                        {outs.map((line, i) => <li key={i} className="flex gap-2 text-[14px] leading-snug opacity-70"><X size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {line}</li>)}
                    </ul>
                </div>
            )}
        </div>
    );
};

/* The packages on the trip page: name, how long, the price per person, what's in and out, what holds a spot, and Book. */
export const TripPackages = ({ tiers, canBook, onBook, partPay = false }) => {
    const t = useT();
    return (
        <div className="space-y-3">
            {tiers.map((tier) => (
                <article key={tier.id} className="overflow-hidden rounded-3xl" style={STICKER}>
                    {isPresent(tier.image) && <img src={sizedImage(tier.image, 960)} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />}
                    <div className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <h3 className="font-heading text-[19px] font-extrabold lowercase leading-tight tracking-tight">{tier.name}</h3>
                                    {isPresent(tier.badge) && <span className="rounded-full px-2 py-0.5 text-[11px] font-extrabold lowercase" style={{ background: PINK, color: INK }}>{t(tier.badge)}</span>}
                                </div>
                            </div>
                            <p className="shrink-0 text-right">
                                {tier.originalPrice && <span className="block text-[12.5px] font-bold line-through tabular-nums" style={{ color: 'var(--g-muted)' }}>{rupees(tier.originalPrice)}</span>}
                                <span className="inline-block rounded-xl px-2.5 py-1 font-heading text-[19px] font-black leading-tight tabular-nums" style={{ background: LIME, color: INK, border: `2px solid ${INK}` }}>{tier.price > 0 ? rupees(tier.price) : t('Free')}</span>
                                {tier.price > 0 && <span className="mt-1 block text-[11.5px] font-semibold" style={{ color: 'var(--g-muted)' }}>{tier.admits > 1 ? t('for {n} people', { n: tier.admits }) : t('per person')}</span>}
                            </p>
                        </div>
                        {/* Under the name and price, not beside the price: there it wrapped with the clock floating between the lines. */}
                        {(isPresent(tier.duration) || tier.admits > 1) && (
                            <p className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] font-semibold" style={{ color: 'var(--g-muted)' }}>
                                {isPresent(tier.duration) && <span className="inline-flex gap-1"><Clock size={13} className="icon-first-line" aria-hidden="true" /> {tier.duration}</span>}
                                {tier.admits > 1 && <span className="inline-flex gap-1"><Users size={13} className="icon-first-line" aria-hidden="true" /> {t('For {n} people', { n: tier.admits })}</span>}
                            </p>
                        )}
                        {isPresent(tier.description) && <p className="text-[14px] leading-snug" style={{ color: 'var(--g-muted)' }}>{tier.description}</p>}
                        <PackageLists tier={tier} />
                        {partPay && tier.bookingAmount > 0 && tier.bookingAmount < tier.price && (
                            <p className="rounded-xl px-3 py-2 text-[13px] font-bold" style={{ background: 'var(--g-soft)' }}>{t('Book with {amount} now, the rest later', { amount: rupees(tier.bookingAmount) })}</p>
                        )}
                        {/* A long package name doesn't fit a button on one line; it's the card's own title, so the button needn't repeat it. */}
                        {canBook && <Button variant="secondary" className="w-full" aria-label={t('Book {name}', { name: tier.name })} onClick={() => onBook(tier.id)}>{tier.name.length <= 18 ? t('Book {name}', { name: tier.name }) : t('Book this package')}</Button>}
                    </div>
                </article>
            ))}
        </div>
    );
};
