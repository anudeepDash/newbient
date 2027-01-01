import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CalendarDays from '../../icons/calendar-days';
import MapPin from '../../icons/map-pin';
import Navigation from '../../icons/navigation';
import QrCode from '../../icons/qr-code';
import Shuffle from '../../icons/shuffle';
import Ticket from '../../icons/ticket';
import { Button, SmoothImage } from '../../components/app';
import { useGlowColor } from '../../components/app/AmbientBackdrop';
import BrandLayers, { BRAND_GLASS } from '../../components/app/BrandLayers';
import { brandThumb, isBrandThumb } from '../../lib/brandThumbs';
import { sizedImage } from '../../lib/image';
import { cn } from '../../lib/utils';
import { isNear } from '../../lib/cityGeo';
import { UNFADE_FRAMED } from '../../components/app/SmoothImage';
import { appPath } from '../host';
import { venueLine } from '../passes/passParts';
import { whenLabel } from '../explore/exploreItems';
import { dayText, passDayLine } from './homeRows';
import { reasonText } from './ForYou';
import { useT } from '../../i18n';

/*
 * The one big thing at the top of Home: whatever matters most to you right now
 * (homeRows.leadFor decides). A ticket for today or tomorrow, with its QR one tap
 * away; else a task that's due or came back; else everything featured, one after
 * another, with "Another one" to go on by hand. On phones it's kept short, so the week shows under it. The poster is never covered: words
 * and buttons sit under it on phones and beside it on bigger screens.
 */

/* A little smaller on phones, where the lead shares the first screen with the week. */
export const LeadButton = ({ className, ...rest }) => <Button {...rest} className={cn('max-sm:h-10 max-sm:px-4 max-sm:text-[13.5px]', className)} />;

/*
 * The poster's colour carrying on out of its edge into the words, as one even wash that
 * thins out: downwards on phones, to the right on bigger screens. Never a spot of light
 * of its own (that's what the cards' PosterGlow does, for a picture on top).
 */
const Wash = ({ hsl }) => {
    const [h, s, l] = hsl;
    const c = a => `hsla(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%, ${a})`;
    return (
        <>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 lg:hidden" style={{ background: `linear-gradient(to bottom, ${c(0.6)} 0%, ${c(0.6)} 48%, ${c(0.26)} 72%, ${c(0.08)} 100%)` }} />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden lg:block" style={{ background: `linear-gradient(to right, ${c(0.62)} 0%, ${c(0.62)} 44%, ${c(0.4)} 60%, ${c(0.2)} 78%, ${c(0.08)} 100%)` }} />
        </>
    );
};

/* The lead's panel; Campus uses it too (campus/CampusLead).
 * corner: a small action beside the label, phones only. quiet: no row of buttons on phones.
 * steady: room kept for two lines of title and every line under it, so one show after another is the same height. */
export const Frame = ({ image, color, title, eyebrow, tone, to, state, lines, why, corner, quiet = false, steady = false, children }) => {
    const src = image || brandThumb(title);
    const glow = useGlowColor(src, color);
    return (
        <section aria-label={eyebrow} className={cn(steady && 'h-full', 'rounded-[2rem] max-sm:backdrop-blur-none', BRAND_GLASS)}>
            <BrandLayers mark="small" from="bottom" glow={!glow} />
            {glow && <Wash hsl={glow} />}
            <div className="relative lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-stretch">
                <Link to={to} state={state} tabIndex={-1} aria-hidden="true" className={cn(UNFADE_FRAMED, 'relative block aspect-video overflow-hidden max-lg:[mask-image:linear-gradient(to_bottom,#000_58%,rgba(0,0,0,0.78)_70%,rgba(0,0,0,0.38)_84%,rgba(0,0,0,0.12)_94%,transparent)] lg:aspect-auto lg:min-h-[23rem] lg:[mask-image:linear-gradient(to_right,#000_58%,rgba(0,0,0,0.78)_70%,rgba(0,0,0,0.38)_84%,rgba(0,0,0,0.12)_94%,transparent)]')}>
                    <SmoothImage
                        key={src}
                        src={sizedImage(src, window.innerWidth < 640 ? 960 : 1280)}
                        placeholder={sizedImage(src, 160)}
                        alt=""
                        whole
                        fade="lead"
                        fetchPriority="high"
                        className={cn('h-full w-full', isBrandThumb(src) ? 'object-contain' : 'object-cover')}
                    />
                </Link>
                <div className={cn('flex flex-col gap-2 px-4 pb-4 pt-2 sm:gap-3 sm:p-7 sm:pt-4 lg:justify-center lg:p-9', steady ? 'min-h-[10.25rem] sm:min-h-[19.5rem]' : 'justify-center')}>
                    <div className="flex min-h-[26px] items-center justify-between gap-3">
                    <p className={cn('rounded-full px-2.5 py-1 text-[11.5px] font-bold leading-none sm:px-3 sm:py-1.5 sm:text-[12px]', tone === 'warn' ? 'bg-amber-400 text-black' : 'bg-neon-green text-black')}>{eyebrow}</p>
                    {corner && <span className="sm:hidden">{corner}</span>}
                    </div>
                    <Link to={to} state={state} className="block">
                        <h2 className={cn('line-clamp-2 font-heading text-[21px] font-extrabold leading-[1.12] sm:leading-[1.08] tracking-[-0.035em] sm:text-[32px] lg:text-[38px]', !steady && 'sm:line-clamp-3')}>{title}</h2>
                    </Link>
                    <div className={cn('space-y-1 sm:space-y-1.5', steady && '[&_p]:truncate')}>
                        {/* Phones: when and where on one line. */}
                        <p className="truncate text-[14px] font-semibold text-gray-700 dark:text-zinc-300 sm:hidden">{lines.map(l => l?.text).filter(Boolean).join(' · ')}</p>
                        {lines.filter(l => l?.text).map(({ icon: Icon, text }) => (
                            <p key={text} className="hidden gap-2 text-[15px] font-semibold sm:flex leading-snug text-gray-700 dark:text-zinc-300"><Icon size={16} className="icon-first-line text-emerald-600 dark:text-neon-green" /><span className={cn('min-w-0', steady && 'truncate')}>{text}</span></p>
                        ))}
                        {why && <p className="text-[13.5px] text-gray-600 dark:text-zinc-400 sm:text-[14px]">{why}</p>}
                    </div>
                    <div className={cn('flex-wrap gap-2 pt-1 sm:flex sm:gap-2.5 sm:pt-1.5', quiet ? 'hidden' : 'flex')}>{children}</div>
                </div>
            </div>
        </section>
    );
};

const TicketLead = ({ row }) => {
    const t = useT();
    const from = useLocation();
    const { pass, title, days } = row;
    const to = appPath(`/p/${pass.ref}`);
    const state = { backgroundLocation: from };
    const qr = pass.qr !== false && pass.mode !== 'rsvp';
    const map = /^https:\/\//i.test(String(pass.event?.mapUrl || '')) ? pass.event.mapUrl : null;
    return (
        <Frame
            image={pass.event?.image} color={pass.event?.ambientColor} title={title} to={to} state={state}
            eyebrow={days === 0 ? t('Your ticket is for today') : t('Your ticket is for tomorrow')}
            lines={[{ icon: CalendarDays, text: passDayLine(pass.event, days, t) }, { icon: MapPin, text: venueLine(pass.event) }]}
        >
            <LeadButton to={to} state={state} icon={qr ? QrCode : Ticket}>{qr ? t('Show QR') : t('Open ticket')}</LeadButton>
            {map && <LeadButton variant="secondary" href={map} target="_blank" rel="noopener noreferrer" icon={Navigation}>{t('Directions')}</LeadButton>}
        </Frame>
    );
};

const TaskLead = ({ row }) => {
    const t = useT();
    const from = useLocation();
    const to = appPath(`/c/${row.campaign.id}`);
    const state = { backgroundLocation: from };
    const days = row.dueIn;
    const due = days === null ? null : days < 0 ? t('Was due {date}', { date: dayText(row.due) }) : days === 0 ? t('Due today') : days === 1 ? t('Due tomorrow') : t('Due {date}', { date: dayText(row.due) });
    const fix = row.turn === 'fix';
    return (
        <Frame
            tone="warn" image={row.image} color={row.campaign.ambientColor} title={row.title} to={to} state={state}
            eyebrow={fix ? t('The team asked for changes') : due || t('Waiting on you')}
            lines={[{ icon: CalendarDays, text: [row.tasks === 1 ? t('1 task to send') : t('{n} tasks to send', { n: row.tasks }), fix ? due : null].filter(Boolean).join(' · ') }]}
        >
            <LeadButton to={to} state={state}>{fix ? t('See what to fix') : t('Send it now')}</LeadButton>
        </Frame>
    );
};

const ShowSlide = ({ ranked, near, another }) => {
    const t = useT();
    const { item, reason } = ranked;
    const why = reasonText(t, ranked);
    const where = item.city || item.heldIn;
    return (
        <Frame
            image={item.image} color={item.ambientColor} title={item.title} to={item.to} state={item.linkState}
            eyebrow={(item.ours || item.featured) && !item.promoted ? t('Featured') : item.promoted ? t('Promoted') : reason ? t('Picked for you') : near && item.city && isNear(item.city, near) ? t('On near you') : t('Start here')}
            lines={[{ icon: CalendarDays, text: whenLabel(item, { plain: true }) }, { icon: MapPin, text: [item.venue, where && !String(item.venue || '').includes(where) ? where : null].filter(Boolean).join(', ') }]}
            why={[why, item.priceLabel].filter(Boolean).join(' · ')}
            // On a phone the card itself opens the show, so it needs no row of buttons.
            quiet
            steady={Boolean(another)}
            corner={another && <button type="button" data-another onClick={another} className="-my-2 flex h-10 items-center gap-1.5 text-[13.5px] font-bold text-gray-700 dark:text-zinc-200"><Shuffle size={15} /> {t('Another one')}</button>}
        >
            <LeadButton to={item.to} state={item.linkState}>{item.kind === 'trips' ? t('See the trip') : t('See show')}</LeadButton>
            {another && <LeadButton variant="secondary" icon={Shuffle} data-another onClick={another}>{t('Another one')}</LeadButton>}
        </Frame>
    );
};

/*
 * The shows, a new one every 4 seconds (owner, 2027-01-02; 2 was too quick), cross-fading. It waits while
 * someone is on it (a mouse over it, the keyboard in it, a few seconds after a touch), while
 * it's off screen or a sheet is open, and never moves for people who ask for reduced motion.
 * Only the one showing, the one leaving and the next are on the page, so the next poster is
 * already loaded when its turn comes.
 */
const ROTATE_MS = 4000;
const TOUCH_HOLD_MS = 6000;
const ShowLead = ({ pool, near }) => {
    const [{ at, prev }, setTurn] = useState({ at: 0, prev: null });
    const root = useRef(null);
    const heldUntil = useRef(0);
    const count = pool.length;
    const next = useCallback(() => setTurn(turn => ({ at: (turn.at + 1) % count, prev: turn.at })), [count]);
    useEffect(() => {
        if (count < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
        const mouse = window.matchMedia?.('(hover: hover)').matches;
        const id = setInterval(() => {
            const el = root.current;
            if (!el || document.hidden || Date.now() < heldUntil.current || (mouse && el.matches(':hover')) || el.querySelector(':focus-visible')) return;
            const box = el.getBoundingClientRect();
            if (box.bottom < 120 || box.top > window.innerHeight - 120 || document.querySelector('[role="dialog"]')) return;
            next();
        }, ROTATE_MS);
        return () => clearInterval(id);
    }, [count, at, next]);
    const now = at % count;
    const another = (e) => {
        next();
        // With the keyboard, stay on the button: it's the next slide's now.
        if (e.detail === 0) setTimeout(() => [...(root.current?.querySelectorAll('[data-on] [data-another]') || [])].find(b => b.offsetParent)?.focus(), 60);
    };
    const shown = [...new Set([now, prev === null ? now : prev % count, (now + 1) % count])].sort((a, b) => a - b);
    return (
        <div ref={root} className="grid" onPointerDownCapture={(e) => { if (e.pointerType !== 'mouse') heldUntil.current = Date.now() + TOUCH_HOLD_MS; }}>
            {shown.map(i => (
                <div key={pool[i].item.key} data-on={i === now ? '' : undefined} inert={i !== now}
                    className={cn('min-w-0 transition-[opacity,visibility] duration-500 ease-out [grid-area:1/1] motion-reduce:transition-none', i === now ? 'opacity-100' : 'invisible opacity-0')}>
                    <ShowSlide ranked={pool[i]} near={near} another={count > 1 ? another : null} />
                </div>
            ))}
        </div>
    );
};

const Spotlight = ({ lead, near }) => {
    if (!lead) return null;
    if (lead.kind === 'ticket') return <TicketLead row={lead.row} />;
    if (lead.kind === 'task') return <TaskLead row={lead.row} />;
    return <ShowLead key={lead.pool[0].item.key} pool={lead.pool} near={near} />;
};

export const SpotlightSkeleton = () => (
    <div className="overflow-hidden rounded-[2rem] bg-black/[0.04] dark:bg-white/[0.04]" aria-hidden="true">
        <div className="aspect-video animate-pulse bg-black/[0.05] dark:bg-white/[0.05] lg:aspect-auto lg:h-[23rem]" />
        <div className="h-[132px] space-y-3 px-4 py-3 sm:h-[230px] sm:p-7 lg:hidden"><div className="h-6 w-28 rounded-full bg-black/[0.06] dark:bg-white/[0.06]" /><div className="h-6 w-4/5 rounded-full bg-black/[0.06] dark:bg-white/[0.06]" /><div className="h-4 w-3/5 rounded-full bg-black/[0.05] dark:bg-white/[0.05]" /></div>
    </div>
);

export default Spotlight;
