import React from 'react';
import { Link } from 'react-router-dom';
import Instagram from '../../icons/instagram';
import Ticket from '../../icons/ticket';
import ListChecks from '../../icons/list-checks';
import Briefcase from '../../icons/briefcase';
import Gift from '../../icons/gift';
import ClipboardList from '../../icons/clipboard-list';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import BrandLayers, { BRAND_GLASS } from './BrandLayers';
import { PosterGlow } from './AmbientBackdrop';
import { sizedImage } from '../../lib/image';
import SmoothImage, { UNFADE_FRAMED } from './SmoothImage';
import { brandThumb } from '../../lib/brandThumbs';

/*
 * The one card for the app: a poster that fades into the body, then only what
 * someone needs to pick it, as plain words. No pills, tiles or icons in the body
 * (owner, 2027-01-02: "too many badge and things in all cards"); the rest is on
 * the page it opens.
 *
 *   Applied · Sat 13 Feb · 2:00 PM        one quiet line: mark, badges, eyebrow, meta
 *   Johnnie&Co Music Festival             title
 *   Mahalaxmi Race Course    From ₹4,499  chips and plain stats, then the accent stat
 *
 *   <Card
 *     type="event" image={poster} title="Varun Jain Live"
 *     mark={{ label: 'Featured', tone: 'accent' }}
 *     meta={[{ label: 'Sat 26 Sep' }, { label: '12 spots left', tone: 'warn' }]}
 *     chips={[{ label: 'Blue Frog, Mumbai' }]}
 *     stats={[{ value: 'From ₹499', tone: 'accent' }]}
 *     to="/community/g/abc"
 *   />
 *
 * Every slot drops empty values (lib/present.js), so a sparse document never
 * shows "—", "0+" or "Universal". Also: `progress` (a strip along the top),
 * `brand` (a partner's logo at the end of the first line), `cta` (a custom
 * button node) and `children` (a line under the title, such as why it's here).
 */

export const CARD_TYPES = {
    campaign: { icon: Instagram, label: 'Campaign', cta: 'View opportunity' },
    // A show is a ticket (its date pill already carries the calendar); a guestlist is a list, as on Explore's tiles.
    event: { icon: Ticket, label: 'Event', cta: 'View event' },
    guestlist: { icon: ListChecks, label: 'Guestlist', cta: 'Get on the list' },
    gig: { icon: Briefcase, label: 'Gig', cta: 'View gig' },
    giveaway: { icon: Gift, label: 'Giveaway', cta: 'Enter giveaway' },
    form: { icon: ClipboardList, label: 'Form', cta: 'Open form' },
};

const TONES = {
    default: 'bg-black/[0.02] text-gray-600 border-black/[0.06] dark:bg-white/[0.04] dark:text-zinc-400 dark:border-white/[0.07]',
    accent: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-neon-green/10 dark:text-neon-green dark:border-neon-green/20',
    warn: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-400',
    danger: 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400',
};

/* Chips over a picture: solid enough to read on any poster, bright or dark (a see-through chip turns muddy on a light one). */
const GLASS_TONES = {
    default: 'bg-[#0b0d12]/90 text-white border-white/15',
    accent: 'bg-neon-green text-black border-black/20',
    warn: 'bg-amber-400 text-black border-black/20',
    danger: 'bg-red-500 text-white border-black/20',
};

/* Set by Card around its badges: they sit in the body, so a GlassChip there draws as plain words. */
const InCardBody = React.createContext(false);

const WORD_TONES = {
    default: '',
    accent: 'text-emerald-700 dark:text-neon-green',
    warn: 'text-amber-700 dark:text-amber-400',
    danger: 'text-red-600 dark:text-red-400',
};

/* One thing on a card's first line. The line puts the dots between them. */
const Word = ({ label, tone = 'default' }) => (isPresent(label) ? <span className={cn('max-w-full truncate', WORD_TONES[tone])}>{label}</span> : null);

/* A glass chip over a hero image (plain words when it's in a card's body). Renders nothing without a label. */
export const GlassChip = ({ icon: Icon, label, tone = 'default', className }) => {
    const inBody = React.useContext(InCardBody);
    if (!isPresent(label) && !Icon) return null;
    const iconOnly = !isPresent(label);
    if (inBody) return <Word label={label} tone={tone} />;
    return (
        <span className={cn(
            // One height for every chip, with or without a label, so a row of them lines up.
            'flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-xl border font-mono text-[10px] font-black uppercase leading-none tracking-widest shadow-lg transform-gpu',
            iconOnly ? 'w-7 justify-center' : 'px-2.5',
            GLASS_TONES[tone] || GLASS_TONES.default,
            className
        )}>
            {Icon && <Icon size={iconOnly ? 14 : 12} className={cn('shrink-0', tone === 'default' && 'text-neon-green')} />}
            {!iconOnly && <span className="truncate">{label}</span>}
        </span>
    );
};

/* A pill on a page (spots left, a date); cards use plain words. iconOnly: just the icon (the card type's mark). */
export const MetaPill = ({ icon: Icon, label, tone = 'default', iconOnly = false, className }) => {
    if (!isPresent(label) && !(iconOnly && Icon)) return null;
    return (
        <span className={cn('flex h-6 shrink-0 items-center gap-1.5 rounded-lg border font-mono text-[9px] font-black uppercase leading-none tracking-widest', iconOnly ? 'w-6 justify-center' : 'px-2.5', TONES[tone] || TONES.default, className)}>
            {Icon && <Icon size={iconOnly ? 13 : 11} className={cn('shrink-0', tone === 'default' && 'text-emerald-600 dark:text-neon-green')} />}
            {!iconOnly && <span className="truncate">{label}</span>}
        </span>
    );
};

const Card = ({
    type = 'event',
    image: imageProp,
    imageAlt,
    /* A square or tall poster is hung whole in the hero rather than cropped to it (SmoothImage). */
    wholeImage = true,
    /* Shorter, for Explore's deck: a one-line title and less room around it. */
    compact = false,
    /* The glow colour behind the poster (lib/ambientColor.js); blank samples the poster. */
    ambientColor,
    title,
    eyebrow,
    eyebrowLogo,
    /* Featured or Promoted: { label, tone }, first on the line. */
    mark,
    /* A partner's logo at the end of the first line (a trip's Ghumi Ghumi logo). */
    brand,
    chips = [],
    badges,
    meta = [],
    stats = [],
    progress = null,
    cta,
    children,
    to,
    /* Router state for `to` links (e.g. { backgroundLocation } to open a page as a sheet over this list). */
    linkState,
    href,
    onClick,
    className,
}) => {
    const kind = CARD_TYPES[type] || CARD_TYPES.event;
    // No picture yet: Newbi logo artwork (lib/brandThumbs), the same one for the same title.
    const image = imageProp || brandThumb(title);
    // chips are where it is (a city, a venue).
    const places = (chips || []).filter(c => c && isPresent(c.label));
    const shownMeta = (meta || []).filter(m => m && isPresent(m.label));
    const allStats = (stats || []).filter(s => s && isPresent(s.value, { allowZero: s.allowZero }));
    const mainStat = allStats.find(s => s.tone === 'accent') || null;
    const valueOf = (st) => (st.format ? st.format(st.value) : st.value);
    const facts = [...places.map(p => p.label), ...allStats.filter(s => s !== mainStat).map(valueOf)].join(' · ');
    // A long one ("Free passes + ₹500") gets its own line rather than squeezing the place out.
    const longMain = mainStat && String(valueOf(mainStat)).length > 16;
    const hasProgress = typeof progress === 'number' && Number.isFinite(progress);
    const ctaNode = React.isValidElement(cta) ? cta : null;

    const Root = to ? Link : href ? 'a' : onClick ? 'button' : 'div';
    // Only a card that opens something lifts and presses.
    const interactive = Boolean(to || href || onClick);
    const rootProps = to ? { to, state: linkState } : href ? { href } : onClick ? { type: 'button', onClick } : {};

    return (
        <Root
            {...rootProps}
            style={{ WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation' }}
            className={cn(
                // Pressed: in quickly; released: back out gently.
                'group flex h-full w-full select-none flex-col rounded-[1.75rem] text-left transition-[transform,box-shadow] duration-300 ease-out active:duration-100',
                BRAND_GLASS,
                // Hover only where there is a pointer: on a phone a tap left the card lifted.
                interactive && 'cursor-pointer active:scale-[0.975] [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:ring-emerald-500/40 dark:[@media(hover:hover)]:hover:ring-neon-green/40',
                className
            )}
        >
            {/* The Newbi surface, behind everything; the glow rises from the bottom corner, under the body. */}
            <BrandLayers mark={false} from="bottom" />
            {/* The poster's colours glow out behind it and spill into the body. */}
            <PosterGlow image={image} color={ambientColor} height="92%" strength={0.85} />

            {/* Progress strip */}
            {hasProgress && (
                <div className="absolute left-0 top-0 z-30 h-[3px] w-full overflow-hidden bg-black/5 dark:bg-white/5">
                    <div
                        className="h-full bg-neon-green shadow-[0_0_12px_rgba(57,255,20,0.8)] transition-[width] duration-700 ease-out"
                        style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
                    />
                </div>
            )}

            {/* Hero with the mask fade */}
            <div className="relative aspect-video w-full shrink-0 overflow-hidden transform-gpu">
                <div
                    className={cn('pointer-events-none absolute inset-0 transform-gpu', UNFADE_FRAMED)}
                    style={{
                        WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 62%, transparent 100%)',
                        maskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 62%, transparent 100%)',
                    }}
                >
                    {image ? (
                        <>
                            <SmoothImage
                                src={sizedImage(image, 960)}
                                placeholder={sizedImage(image, 160)}
                                alt={imageAlt || title || ''}
                                loading="lazy"
                                whole={wholeImage}
                                fade
                                className={cn('relative z-10 h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out', interactive && 'sm:group-hover:scale-105')}
                            />
                            <div className="[img[data-framed]~&]:hidden absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_center,_transparent_50%,_rgba(0,0,0,0.4)_100%)]" />
                        </>
                    ) : (
                        <div className="flex h-full w-full items-center justify-center">
                            {/* No poster: the card type's mark, so the hero isn't a blank box */}
                            <kind.icon size={56} strokeWidth={1.25} className="text-emerald-600/25 dark:text-neon-green/20" />
                        </div>
                    )}
                </div>

            </div>

            {/* Body */}
            <div className={cn('relative z-10 flex flex-1 flex-col px-4 sm:px-5', compact ? 'pb-3.5 pt-1' : 'pb-4 pt-3')}>

                {/* One line: a thing that doesn't fit wraps out of it and is hidden, so the status (first) always shows. */}
                <div className="mb-1 flex min-w-0 items-center gap-3 [&:not(:has(span,img))]:hidden">
                    <div className="nb-card-line flex h-[18px] min-w-0 flex-1 flex-wrap items-center gap-y-2 overflow-hidden text-[13px] font-semibold leading-[18px] text-gray-600 dark:text-zinc-400">
                        {mark && <Word {...mark} />}
                        {badges && <InCardBody.Provider value>{badges}</InCardBody.Provider>}
                        {isPresent(eyebrow) && (
                            <span className="flex min-w-0 max-w-full items-center">
                                {eyebrowLogo && <img src={sizedImage(eyebrowLogo, 96)} alt="" className="mr-1.5 h-4 w-4 shrink-0 rounded bg-white object-contain" />}
                                <span className="truncate">{eyebrow}</span>
                            </span>
                        )}
                        {shownMeta.map((m, i) => <Word key={`m${i}`} label={m.label} tone={m.tone} />)}
                    </div>
                    {brand}
                </div>

                {isPresent(title) && (
                    <h3 className={cn('min-w-0 font-heading text-[18px] font-extrabold leading-snug tracking-[-0.025em] text-gray-900 transition-colors duration-300 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-neon-green', compact ? 'line-clamp-1' : 'line-clamp-2')}>
                        {title}
                    </h3>
                )}
                {children}

                {/* Where, and how much; along the bottom, so cards in a row line up. */}
                {(facts || mainStat) && (
                    <div className={cn('mt-auto flex min-w-0 pt-1 text-[14px] leading-snug', longMain ? 'flex-col gap-0.5' : 'items-baseline justify-between gap-3')}>
                        <p className="min-w-0 truncate text-gray-600 dark:text-zinc-400">{facts}</p>
                        {mainStat && <p className={cn('font-bold text-emerald-700 dark:text-neon-green', longMain ? 'line-clamp-2' : 'shrink-0')}>{valueOf(mainStat)}</p>}
                    </div>
                )}
                {ctaNode && <div className="relative z-10 mt-3">{ctaNode}</div>}
            </div>
        </Root>
    );
};

export default Card;
