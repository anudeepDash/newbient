import React from 'react';
import { Link } from 'react-router-dom';
import ArrowRight from '../../icons/arrow-right';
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
 * The one card for the app: an aspect-video hero that fades into the body,
 * glass chips over the image, stat tiles and the CTA pill, on the Newbi
 * surface (liquid glass, a neon corner glow and the dot grid), like the app's notice
 * panels but without the N. mark.
 *
 *   <Card
 *     type="guestlist"
 *     image={poster} title="Varun Jain Live" eyebrow="Newbi Presents"
 *     chips={[{ icon: MapPin, label: city }]}
 *     meta={[{ icon: Users, label: '12 spots left', tone: 'warn' }]}
 *     stats={[{ label: 'Date', value: 'Sat 26 Sep' }, { label: 'Entry', value: 'Free', tone: 'accent' }]}
 *     to="/community/g/abc"
 *   />
 *
 * Every slot drops empty values (lib/present.js), so a sparse document never
 * shows "—", "0+" or "Universal". Slots: `chips` (the type mark and city),
 * `meta` and `badges` (status: applied, new, few left), all in one row of pills
 * under the picture, so nothing covers a face or the poster's text; then
 * `stats`, `progress`, `cta`, and `children` (extra body content above the stats).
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

/*
 * Stat tile widths: short values ("3", "₹500") keep their size and a long one
 * (a venue) takes the rest of the row and wraps, so tiles never squeeze into
 * each other. With nothing long, the first tile takes the rest.
 */
const statColumns = (stats) => {
    const cols = stats.map((st) => {
        const v = st.format ? st.format(st.value) : st.value;
        return (typeof v === 'string' || typeof v === 'number') && String(v).length > 10 ? 'minmax(0,1fr)' : 'auto';
    });
    if (!cols.includes('minmax(0,1fr)')) cols[0] = 'minmax(0,1fr)';
    return cols.join(' ');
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

const stripHtml = (html) => String(html || '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>|<script[^>]*>[\s\S]*?<\/script>|<[^>]+>/gi, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ').trim();

/* Set by Card around its badges: they sit in the body, so a GlassChip there draws as a body pill. */
const InCardBody = React.createContext(false);

/* A glass chip over a hero image (a pill when it's in a card's body). Renders nothing without a label. */
export const GlassChip = ({ icon: Icon, label, tone = 'default', className }) => {
    const inBody = React.useContext(InCardBody);
    if (!isPresent(label) && !Icon) return null;
    const iconOnly = !isPresent(label);
    if (inBody) return <MetaPill icon={Icon} label={label} tone={tone} iconOnly={iconOnly} className={className} />;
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

/* A pill in the card body (followers, spots left, date). iconOnly: just the icon (the card type's mark). */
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
    /* Shorter, for Explore's deck: no stat tiles or eyebrow; the main number (the price) sits beside the place. */
    compact = false,
    /* The glow colour behind the poster (lib/ambientColor.js); blank samples the poster. */
    ambientColor,
    title,
    eyebrow,
    eyebrowLogo,
    /* A partner's badge at the start of the eyebrow line (a trip's Ghumi Ghumi logo). */
    brand,
    description,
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
    const text = stripHtml(description);
    // chips are where it is (a city, a venue): one line under the title, not a pill beside the type mark.
    const places = (chips || []).filter(c => c && isPresent(c.label));
    const shownMeta = (meta || []).filter(m => m && isPresent(m.label));
    const allStats = (stats || []).filter(s => s && isPresent(s.value, { allowZero: s.allowZero }));
    const shownStats = compact ? [] : allStats;
    const mainStat = compact ? allStats.find(s => s.tone === 'accent') || allStats[0] : null;
    const hasProgress = typeof progress === 'number' && Number.isFinite(progress);
    const ctaConfig = cta === false ? null : { label: kind.cta, icon: ArrowRight, ...(cta && typeof cta === 'object' && !React.isValidElement(cta) ? cta : {}) };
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
                // Phones: no live blur per card (lists of them are heavy on iPhone Safari); a near-solid tint instead.
                'max-sm:backdrop-blur-none max-sm:backdrop-saturate-100 max-sm:bg-white/85 dark:max-sm:bg-[#101219]',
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

                {/*
                  * The type mark, status and meta as pills, under the picture rather than
                  * over it, on one line: the status always shows, and a meta pill that doesn't
                  * fit wraps out of the one-line box and is hidden.
                  */}
                <div className={cn('relative z-10 flex min-w-0 items-center gap-1.5 overflow-hidden [&_span]:tracking-wider', compact ? 'mb-2' : 'mb-2.5')}>
                    <MetaPill icon={kind.icon} iconOnly />
                    {badges && <InCardBody.Provider value>{badges}</InCardBody.Provider>}
                    {shownMeta.length > 0 && (
                        <div className="flex h-6 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-4 overflow-hidden">
                            {/* The first (the date) shortens rather than being cut off. */}
                            {shownMeta.map((m, i) => <MetaPill key={`m${i}`} {...m} className={i === 0 ? 'min-w-0 max-w-full shrink' : undefined} />)}
                        </div>
                    )}
                </div>

                <div className={cn('relative z-10', !compact && 'mb-3.5')}>
                    {!compact && (isPresent(eyebrow) || eyebrowLogo || brand) && (
                        <div className={cn('mb-1.5 flex min-w-0 items-center', brand ? 'gap-2' : 'gap-1.5')}>
                            {brand}
                            {eyebrowLogo && <img src={sizedImage(eyebrowLogo, 96)} alt="" className="h-4 w-4 shrink-0 rounded border border-black/10 bg-white object-contain p-0.5 dark:border-white/10 dark:bg-zinc-800" />}
                            {isPresent(eyebrow) && <span className="truncate text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-neon-green">{eyebrow}</span>}
                        </div>
                    )}
                    {isPresent(title) && (
                        <div className="flex items-start justify-between gap-3">
                        <h3 className={cn('mb-1 min-w-0 font-heading text-[18px] font-extrabold leading-snug tracking-[-0.025em] text-gray-900 transition-colors duration-300 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-neon-green', compact && 'line-clamp-1')}>
                            {title}
                        </h3>
                            {ctaConfig && !ctaNode && !compact && (
                                <span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-gray-700 transition-colors duration-300 group-hover:bg-neon-green group-hover:text-black dark:bg-white/[0.08] dark:text-zinc-200">
                                    <ArrowRight size={15} className="transition-transform duration-300 group-hover:translate-x-0.5" />
                                </span>
                            )}
                        </div>
                    )}
                    {compact && (places.length > 0 || mainStat) && (
                        <div className="flex min-w-0 items-center justify-between gap-3 text-[13px] font-semibold">
                            <p className="flex min-w-0 items-center gap-1.5 text-gray-700 dark:text-zinc-300">
                                {places[0]?.icon && React.createElement(places[0].icon, { size: 13, className: 'shrink-0 text-emerald-600 dark:text-neon-green' })}
                                <span className="min-w-0 truncate">{places.map(p => p.label).join(', ')}</span>
                            </p>
                            {mainStat && <span className="shrink-0 font-bold text-emerald-700 dark:text-neon-green">{mainStat.format ? mainStat.format(mainStat.value) : mainStat.value}</span>}
                        </div>
                    )}
                    {!compact && places.map((place, i) => (
                        <p key={`p${i}`} className="mb-1 flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-gray-700 dark:text-zinc-300">
                            {place.icon && <place.icon size={13} className="shrink-0 text-emerald-600 dark:text-neon-green" />}
                            <span className="min-w-0 truncate">{place.label}</span>
                        </p>
                    ))}
                    {!compact && isPresent(text) && <p className="line-clamp-2 text-[13px] leading-relaxed text-gray-600 dark:text-zinc-400">{text}</p>}
                    {children}
                </div>

                {/* The key numbers as tiles (Reward, Tasks, Min. followers…). A custom CTA node sits under them. */}
                {shownStats.length > 0 && (
                    <div className="relative z-10 mt-auto grid gap-2" style={{ gridTemplateColumns: statColumns(shownStats.slice(0, 3)) }}>
                        {shownStats.slice(0, 3).map((st, i) => (
                            // Content centred, so a short value next to a two-line one never leaves a gap.
                            <div key={st.label || i} className="flex min-w-[3.75rem] flex-col justify-center rounded-xl bg-white/60 px-2.5 py-2 ring-1 ring-inset ring-black/[0.06] dark:bg-white/[0.04] dark:ring-white/[0.08]">
                                <p className="flex min-w-0 items-center gap-1 whitespace-nowrap text-[9px] font-bold uppercase tracking-[0.06em] text-gray-600 dark:text-zinc-400">
                                    {/* Only the highlighted tile keeps its icon, so labels fit on narrow cards. */}
                                    {st.icon && st.tone === 'accent' && <st.icon size={10} className="shrink-0 text-emerald-600 dark:text-neon-green" />}
                                    <span className="truncate">{st.label}</span>
                                </p>
                                <p className={cn('mt-0.5 line-clamp-2 break-words text-[13px] font-bold leading-tight', st.tone === 'accent' ? 'text-emerald-700 dark:text-neon-green' : 'text-gray-900 dark:text-white')}>
                                    {st.format ? st.format(st.value) : st.value}
                                </p>
                            </div>
                        ))}
                    </div>
                )}
                {ctaNode && <div className={cn('relative z-10', shownStats.length ? 'mt-3' : 'mt-auto')}>{ctaNode}</div>}
            </div>
        </Root>
    );
};

export default Card;
