import React from 'react';
import { Link } from 'react-router-dom';
import CalendarDays from '../../icons/calendar-days';
import MapPin from '../../icons/map-pin';
import CircleCheck from '../../icons/circle-check';
import Ban from '../../icons/ban';
import { CARD_TYPES, PosterGlow } from '../../components/app';
import { isPresent } from '../../lib/present';
import { cn } from '../../lib/utils';
import { appPath } from '../host';
import { isUpcomingPass } from './passCards';
import { passWhen, venueLine, whenUnbroken } from './passParts';
import { useT } from '../../i18n';
import { sizedImage } from '../../lib/image';

/*
 * A pass in a list, drawn as a ticket: the poster on top, the show, then a
 * perforated tear line with a notch cut out of each edge, and the stub
 * (admit and the pass code). Tapping it opens the pass, where the
 * QR code for the gate is.
 * Used wherever passes are listed (Tickets, Home, Community).
 */

// Where the tear line sits, measured up from the bottom edge (the stub's height).
const STUB = 96;
const NOTCH = 13;
// Two half-masks, each cutting one notch, so no mask-composite is needed.
const ticketMask = (() => {
    const at = `calc(100% - ${STUB}px)`;
    const half = (side) => `radial-gradient(circle ${NOTCH}px at ${side === 'left' ? '0' : '100%'} ${at}, transparent 98%, #000 100%) ${side} / 51% 100% no-repeat`;
    const value = `${half('left')}, ${half('right')}`;
    return { WebkitMask: value, mask: value };
})();

const kindOf = (pass) => {
    if (pass.source === 'campaign') return { type: 'campaign', label: pass.qr === false && !pass.externalTicket ? 'Confirmation' : 'Creator ticket' };
    if (pass.source === 'sheet') return { type: 'event', label: 'Ticket' };
    if (pass.source === 'order') return { type: 'event', label: pass.event?.trip ? 'Trip booking' : pass.mode === 'guestlist' ? 'Guestlist' : pass.mode === 'confirmation' ? 'Confirmation' : 'Ticket' };
    return { type: 'guestlist', label: pass.mode === 'rsvp' ? 'Guestlist' : 'Guestlist pass' };
};

const StubCell = ({ label, value, className }) => (
    <div className={cn('min-w-0', className)}>
        <p className="whitespace-nowrap text-[9px] font-black uppercase tracking-[0.18em] text-gray-600 dark:text-zinc-400">{label}</p>
        <p className="mt-0.5 truncate text-[15px] font-black leading-tight text-gray-900 dark:text-white">{value}</p>
    </div>
);

const PassTicket = ({ pass, from = null, className }) => {
    const t = useT();
    const event = pass.event || {};
    const kind = kindOf(pass);
    const KindIcon = CARD_TYPES[kind.type]?.icon || CARD_TYPES.guestlist.icon;
    const revoked = pass.status === 'revoked';
    const checkedIn = pass.status === 'checked_in';
    const past = !revoked && !isUpcomingPass(pass);
    const faded = revoked || past;
    const qty = Math.max(1, Number(pass.qty) || 1);
    const tier = pass.tier || pass.externalTicket?.tier;
    const hasQr = pass.qr !== false && pass.mode !== 'rsvp';
    const title = event.title || pass.campaignTitle || t('Your pass');
    const venue = venueLine(event);
    const when = whenUnbroken(passWhen(event));

    // One label: what it is, and where it stands when that matters.
    const state = revoked ? t('Cancelled') : checkedIn ? t('Checked in') : past ? t('Ended') : null;
    const StateIcon = revoked ? Ban : checkedIn ? CircleCheck : null;

    return (
        <Link
            to={appPath(`/p/${pass.ref}`)}
            state={from ? { backgroundLocation: from } : undefined}
            aria-label={t('Open {title}', { title })}
            style={{ WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation' }}
            className={cn(
                'group block h-full w-full select-none transition-transform duration-300 active:scale-[0.985] hover:-translate-y-0.5',
                // The shadow follows the notched outline (a box-shadow would be cut off by the mask).
                // Kept tight: a drop-shadow's blur spreads about twice as far as a box-shadow's, and a
                // wide one was cut off by the swipeable row it sits in, leaving a grey band around the tickets.
                '[filter:drop-shadow(0_12px_12px_rgba(0,0,0,0.16))] dark:[filter:drop-shadow(0_12px_14px_rgba(0,0,0,0.5))]',
                className
            )}
        >
            {/* Dark: a step lighter than the panels it sits in (#101219), or its edges and notches disappear. */}
            <article style={ticketMask} className={cn('relative flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white dark:bg-[#1b1f2a]', faded && 'opacity-60 grayscale')}>
                <PosterGlow image={event.image} color={event.ambientColor} height="70%" strength={0.8} />

                {/* The poster, fading into the ticket. */}
                <div className="relative aspect-video w-full shrink-0 overflow-hidden">
                    {isPresent(event.image) ? (
                        <img
                            src={sizedImage(event.image, 960)}
                            alt=""
                            decoding="async"
                            loading="lazy"
                            className="h-full w-full object-cover"
                            style={{ WebkitMaskImage: 'linear-gradient(to bottom, #000 55%, transparent)', maskImage: 'linear-gradient(to bottom, #000 55%, transparent)' }}
                        />
                    ) : (
                        <div className="flex h-full w-full items-center justify-center"><KindIcon size={48} strokeWidth={1.25} className="text-emerald-600/25 dark:text-neon-green/20" /></div>
                    )}
                    <p className="absolute left-3.5 top-3.5 flex max-w-[calc(100%-1.75rem)] items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[13px] font-semibold leading-none text-white backdrop-blur-md">
                        {StateIcon && <StateIcon size={14} aria-hidden="true" className="shrink-0" />}
                        <span className="truncate leading-[1.2]">{t(kind.label)}{state && ` · ${state}`}</span>
                    </p>
                </div>

                {/* The show */}
                <div className="relative -mt-6 flex-1 space-y-1.5 px-5 pb-4">
                    {when && (
                        <p className="flex gap-1.5 font-mono text-[11px] font-bold uppercase leading-snug tracking-[0.1em] text-emerald-700 dark:text-neon-green">
                            <CalendarDays size={12} className="icon-first-line" /> <span className="min-w-0">{when}</span>
                        </p>
                    )}
                    <h3 className="line-clamp-2 font-heading text-[19px] font-extrabold leading-[1.15] tracking-[-0.02em] text-gray-900 dark:text-white">{title}</h3>
                    {venue && (
                        <p className="flex gap-1.5 text-[13px] font-semibold leading-snug text-gray-600 dark:text-zinc-400">
                            <MapPin size={13} className="icon-first-line" /> <span className="line-clamp-2 min-w-0">{venue}</span>
                        </p>
                    )}
                    {/* The tier sits here, not in the stub: beside the pass code it was cut to "Ge…" on phones and had no room at all in a narrow column. */}
                    {tier && (
                        <p className="pt-1">
                            <span className="inline-block max-w-full rounded-lg bg-emerald-500/10 px-2 py-1 text-[11px] font-black uppercase leading-tight tracking-[0.06em] text-emerald-700 dark:bg-neon-green/10 dark:text-neon-green">
                                <span className="line-clamp-2 break-words">{tier}</span>
                            </span>
                        </p>
                    )}
                </div>

                {/* Tear line, between the two notches */}
                <div className="relative mx-[18px] shrink-0 border-t-2 border-dashed border-black/[0.12] dark:border-white/[0.14]" aria-hidden="true" />

                {/* The stub: admit and the pass code */}
                <div className="relative flex shrink-0 items-center justify-between gap-3 px-5" style={{ height: STUB - 2 }}>
                    <StubCell label={t('Admit')} value={qty} className="shrink-0" />
                    <div className="min-w-0 text-right">
                        <p className="whitespace-nowrap text-[9px] font-black uppercase tracking-[0.18em] text-gray-600 dark:text-zinc-400">{hasQr ? t('Pass code') : t('Reference')}</p>
                        <p className="mt-0.5 truncate font-mono text-[13px] font-black leading-[1.45] tracking-[0.1em] text-gray-900 dark:text-white">{pass.ref}</p>
                    </div>
                </div>
            </article>
        </Link>
    );
};

export default PassTicket;
