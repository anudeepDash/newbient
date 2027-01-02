import React from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import Check from '../../icons/check';
import CircleAlert from '../../icons/circle-alert';
import Sticker from '../../components/brand/Sticker';
import { SmoothImage } from '../../components/app';
import { useGlowColor } from '../../components/app/AmbientBackdrop';
import newbiIcon from '../../assets/logo/newbi-icon.svg';
import { sizedImage } from '../../lib/image';
import { brandThumb } from '../../lib/brandThumbs';
import { cn } from '../../lib/utils';
import { reasonText } from '../home/ForYou';
import { useT } from '../../i18n';
import { CARD, DASH, FILL, GREEN, HEAD, LINE, SUB, bookable, lineOf, linkOf, rupees } from './askLook';
import { BookButton, GoingBar } from './AskGoing';

const TAP = { WebkitTapHighlightColor: 'transparent' };

/*
 * What Ask Newbi's answers are made of (owner-approved look, Jan 2027): the talking N.,
 * the person's pink bubble, a headline with a sticker word, and cards cut like tickets.
 * Every card is a link to the thing's own page; nothing is bought or sent from the chat.
 */

/* Why it is here for them in particular: someone they follow, or what their taste says (home/ForYou reasonText). */
const mineText = (t, thing, me) => (me?.why === 'follows' ? t('You follow {name}', { name: String(me.tag).slice(7) }) : reasonText(t, { item: thing, reason: me }));

/* The person: their photo or initial on a tilted pink tile, as in every page's headline. */
export const Face = ({ name, photo, size = 26, tilt = -6, className }) => (
    <span
        aria-hidden="true"
        className={cn('flex shrink-0 items-center justify-center overflow-hidden border-black bg-neon-pink font-heading font-extrabold leading-none text-black dark:border-white', className)}
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), borderWidth: size > 24 ? 2 : 1.5, transform: `rotate(${tilt}deg)`, fontSize: Math.round(size * 0.52) }}
    >
        {photo ? <img src={sizedImage(photo, 160)} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : (name || '?').trim().charAt(0).toUpperCase()}
    </span>
);

/*
 * The N. on a black disc with a sticker bubble talking out of it: the button, and the
 * same mark at the top of the sheet. `count` swaps the green "Ask" for a small pink
 * "2 new" (things waiting on them), back and forth.
 */
export const TalkingN = ({ size = 60, count = 0, still = false, className }) => {
    const t = useT();
    const f = size / 60;
    const bubble = (text, bg, cls) => (
        <span
            className={cn('absolute flex items-center whitespace-nowrap border-black font-heading font-extrabold leading-none tracking-[-0.02em] text-black', cls)}
            style={{ right: 25 * f, top: -17 * f, height: 28 * f, padding: `0 ${10 * f}px`, borderRadius: 14 * f, background: bg, borderWidth: 2 * f, borderStyle: 'solid', boxShadow: `0 0 0 ${2 * f}px #fff`, fontSize: 16 * f, rotate: '-9deg', transformOrigin: '85% 120%' }}
        >
            {text}
            <span className="absolute rotate-45 border-b border-r border-black" style={{ right: 11 * f, bottom: -5.5 * f, width: 9 * f, height: 9 * f, background: bg, borderRightWidth: 2 * f, borderBottomWidth: 2 * f }} />
        </span>
    );
    return (
        <span aria-hidden="true" className={cn('relative block shrink-0', className)} style={{ width: size, height: size }}>
            <span className="absolute inset-0 rounded-full bg-[#08090b]" style={{ border: `${2.5 * f}px solid #fff`, boxShadow: `0 0 0 ${2 * f}px #000, 0 ${8 * f}px ${22 * f}px -4px rgba(0,0,0,0.55)` }} />
            {!still && <span className="nb-ask-ping absolute inset-0 rounded-full border-neon-green opacity-0" style={{ borderWidth: 2 * f, borderStyle: 'solid' }} />}
            <img src={newbiIcon} alt="" className="absolute left-1/2 top-[51%] h-auto w-[56%] -translate-x-1/2 -translate-y-1/2" />
            {bubble(t('Ask'), '#39ff14', count > 0 && !still ? 'nb-ask-b1' : '')}
            {count > 0 && !still && bubble(t('{n} new', { n: count > 9 ? '9+' : count }), '#ff4f8b', 'nb-ask-b2 opacity-0')}
        </span>
    );
};

/* What the person asked: a pink sticker bubble on the right, its tail pointing down at their face. */
export const Mine = ({ children, name, photo }) => (
    <div className="my-1 flex shrink-0 items-end justify-end gap-5">
        <p className="relative m-0 max-w-[74%] rounded-[18px_18px_0_18px] border-2 border-black bg-neon-pink px-3.5 py-2 text-[15px] font-semibold leading-5 text-black shadow-[0_0_0_2px_#fff,0_0_0_3.5px_#000] dark:shadow-[0_0_0_2px_#fff]">
            <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" className="absolute -bottom-1 -right-[18px] overflow-visible">
                <path d="M4 20 H18.5 L4 3 Z" fill="#fff" />
                <path d="M2 17 H14 L2 6 Z" fill="#ff4f8b" />
                <path d="M2.5 17 H14 L3 6" fill="none" stroke="#000" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <span className="relative break-words">{children}</span>
        </p>
        <Face name={name} photo={photo} size={26} tilt={6} />
    </div>
);

/* An answer's headline: plain words, then the ones that matter as a sticker; a line under it. */
export const Title = ({ lead, word, after, text, children }) => (
    <div className="shrink-0">
        <h2 className={cn(HEAD, 'text-[30px] leading-[35px] [word-spacing:0.06em]')}>
            {lead}{lead && word ? ' ' : ''}{word && <Sticker subtle>{word}</Sticker>}{after}
        </h2>
        {text && <p className={cn('mt-2 text-[15px] leading-[22px]', SUB)}>{text}</p>}
        {children}
    </div>
);

/* Things to ask next. Two at most under an answer, so they stay a nudge and not a menu. */
export const Chips = ({ items = [], onPick }) => (items.length ? (
    <div className="flex shrink-0 flex-wrap gap-2">
        {items.map(text => (
            <button key={text} type="button" onClick={() => onPick(text)} style={TAP} className={cn('flex min-h-[40px] items-center rounded-full border px-4 text-left text-[14px] font-semibold transition-transform active:scale-[0.97]', LINE)}>
                {text}
            </button>
        ))}
    </div>
) : null);

/* Newbi is working it out: three bars, like a level meter. */
export const Thinking = ({ label }) => (
    <div role="status" aria-label={label} className="flex h-9 shrink-0 items-end gap-1.5 pl-1">
        {[0, 1, 2, 3].map(i => <span key={i} className="nb-ask-bar w-1.5 rounded-full bg-neon-green" style={{ animationDelay: `${i * 0.14}s` }} />)}
    </div>
);

/* The personal reason, beside their face: "You like Indie". */
export const ForYou = ({ children, who, size = 20, className }) => (
    <p className={cn('flex items-center gap-2 text-[13px] leading-[18px]', className)}>
        <Face {...who} size={size} /><span className="min-w-0">{children}</span>
    </p>
);

/* A thing's picture, always 16:9: a tall poster is hung whole on a wash of its own colours. */
export const Pic = ({ thing, radius = 16, width = 960, className }) => {
    const src = thing.image || thing.card?.image || brandThumb(thing.title);
    return (
        <span className={cn('relative block aspect-video w-full overflow-hidden bg-[#0b0d12]', className)} style={{ borderRadius: radius }}>
            <SmoothImage src={sizedImage(src, width)} placeholder={sizedImage(src, 160)} alt="" loading="lazy" whole className="h-full w-full object-cover" />
        </span>
    );
};

/* The date, like a ticket's stub. A thing with no day of its own shows the day it closes. */
const Stub = ({ thing, big = false }) => {
    const t = useT();
    const date = thing.when || thing.closes || null;
    if (!date) return null;
    return (
        <span className={cn('block shrink-0 text-center', big ? 'w-[50px]' : 'w-[34px]')}>
            <span className={cn('block font-semibold leading-[14px]', SUB, big ? 'text-[12px]' : 'text-[11px]')}>{thing.when ? format(date, 'EEE') : t('By')}</span>
            <span className={cn(HEAD, 'block', big ? 'text-[34px] leading-[34px]' : 'text-[22px] leading-6')}>{format(date, 'd')}</span>
            <span className={cn('block font-bold leading-[14px]', GREEN, big ? 'text-[12px]' : 'text-[11px]')}>{format(date, 'MMM')}</span>
        </span>
    );
};

/* A card's own colour, from its picture, running down into it. */
const useSpill = (thing, { angle = 180, stop = 64 } = {}) => {
    const hsl = useGlowColor(thing.image || thing.card?.image || null, thing.ambientColor || null);
    if (!hsl) return undefined;
    const [h, s, l] = hsl;
    return { backgroundImage: `linear-gradient(${angle}deg, hsl(${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}% / 0.3), transparent ${stop}%)` };
};

/* Where it is from: ours says so with the N., anything else names the app that sells it. */
const Source = ({ thing }) => {
    const t = useT();
    const ours = {
        campaign: thing.isNew ? t('Newbi campaign · new') : t('Newbi campaign · open now'),
        task: thing.by ? t('Campus task · {by}', { by: thing.by }) : t('Campus task'),
        program: t('Campus · open to students'),
        trips: t('On Newbi · Ghumi Ghumi India'),
        guestlist: t('On Newbi · guestlist'),
        giveaway: t('On Newbi · giveaway'),
    }[thing.kind] || (thing.ours ? t('On Newbi') : null);
    if (ours) return <span className={cn('flex items-center gap-1.5 text-[12px] font-bold leading-4', GREEN)}><img src={newbiIcon} alt="" className="h-auto w-[15px]" />{ours}</span>;
    const other = thing.kind === 'price' ? t('Student price') : thing.platform ? t('Tickets on {app}', { app: thing.platform }) : t('Tickets on another app');
    return <span className={cn('block text-[12px] font-semibold leading-4', SUB)}>{other}</span>;
};

/* What it costs or gives, for a ticket's foot: { pre, amount, post }. */
const priceOf = (t, thing) => {
    if (thing.kind === 'campaign') return { pre: t('You get'), amount: thing.reward || t('See the brief'), long: true };
    if (thing.kind === 'task') return { pre: t('You earn'), amount: thing.points ? t('{n} points', { n: thing.points }) : thing.gets || t('A reward'), long: !thing.points };
    if (thing.kind === 'program') return { pre: t('You get'), amount: thing.gets || t('See what’s on offer'), long: true };
    if (thing.kind === 'price') return { pre: t('Student price'), amount: rupees(thing.price), post: thing.was ? t('Usually {was}', { was: rupees(thing.was) }) : null };
    if (thing.kind === 'trips') return { pre: t('Per person'), amount: thing.price ? rupees(thing.price) : t('See prices'), post: /₹/.test(thing.priceLabel || '') && !/per person/i.test(thing.priceLabel) ? thing.priceLabel : null };
    if (thing.kind === 'guestlist') return { pre: t('Entry'), amount: t('Free') };
    if (thing.kind === 'giveaway') return { pre: t('To enter'), amount: t('Free') };
    if (thing.free) return { pre: t('Entry'), amount: t('Free') };
    if (thing.price) return { pre: t('From'), amount: rupees(thing.price) };
    return { pre: t('Tickets'), amount: thing.onSale === false ? t('Not on sale') : t('On sale') };
};

const ctaOf = (t, thing) => ({
    campaign: t('View brief'), task: t('Do it'), program: t('See it'), price: t('Get the price'), trips: t('Book this trip'), guestlist: t('Get on the list'), giveaway: t('Enter'),
}[thing.kind] || (thing.held ? t('See the show') : thing.onSale === false ? t('See details') : thing.ours ? t('Get tickets') : t('See tickets')));

export const Go = ({ thing, children, quiet = false, className }) => (
    <Link {...linkOf(thing)} style={TAP} className={cn('flex min-h-[44px] shrink-0 items-center justify-center rounded-full px-5 text-[14px] font-bold transition-transform active:scale-[0.97]', quiet ? cn(FILL, 'text-gray-900 dark:text-white') : 'bg-neon-green text-black', className)}>
        {children}
    </Link>
);

const Notch = ({ className }) => <span className={cn('absolute h-5 w-5 rounded-full bg-white dark:bg-[#08090b]', className)} />;
/* Where a ticket tears: a dashed line with a bite out of each edge. */
export const Perf = ({ className }) => (
    <div aria-hidden="true" className={cn('relative -mx-2.5 h-0 border-t-2 border-dashed', DASH, className)}>
        <Notch className="-left-2.5 -top-[11px]" /><Notch className="-right-2.5 -top-[11px]" />
    </div>
);

const Foot = ({ thing, t }) => {
    const price = priceOf(t, thing);
    return (
        <div className="flex items-center justify-between gap-3 px-1.5 pb-1 pt-3">
            <p className={cn('min-w-0 text-[12px] leading-4', SUB)}>
                {price.pre}
                <span className={cn(HEAD, 'block text-gray-900 dark:text-white', price.long ? 'line-clamp-2 text-[18px] leading-[22px]' : 'text-[24px] leading-7')}>{price.amount}</span>
                {price.post}
            </p>
            {bookable(thing) ? <BookButton thing={thing}>{thing.kind === 'trips' ? t('Book this trip') : t('Book now')}</BookButton> : <Go thing={thing}>{ctaOf(t, thing)}</Go>}
        </div>
    );
};

/* Why a campaign does or doesn't fit them. Worked out on the phone; the AI never sees it. */
const Checks = ({ checks = [] }) => (checks.length ? (
    <ul className="mx-1.5 mb-3.5 flex flex-col gap-1.5">
        {checks.map(c => (
            <li key={c.text} className="flex items-start gap-2 text-[14px] leading-5">
                {c.ok ? <Check size={18} strokeWidth={2.6} variant="line" className={cn('mt-px shrink-0', GREEN)} /> : <CircleAlert size={18} variant="line" className="mt-px shrink-0 text-amber-600 dark:text-amber-300" />}
                <span>{c.text}</span>
            </li>
        ))}
    </ul>
) : null);

/* The first pick, big: the poster, the date on a stub, why it's here, and a stub to tear off with the price. */
export const Ticket = ({ card, who }) => {
    const t = useT();
    const { thing, why, me } = card;
    const spill = useSpill(thing);
    const mine = mineText(t, thing, me);
    return (
        <article className={cn('relative shrink-0 overflow-hidden rounded-[26px] p-2.5', CARD)} style={spill}>
            <Link {...linkOf(thing)} style={TAP} className="block">
                <Pic thing={thing} radius={18} />
                <div className="flex gap-3.5 px-1.5 py-3.5">
                    <Stub thing={thing} big />
                    <div className="min-w-0 flex-1">
                        <Source thing={thing} />
                        <h3 className={cn(HEAD, 'mt-[3px] text-[22px] leading-[26px]')}>{thing.title}</h3>
                        <p className={cn('mt-1 text-[14px] leading-5', SUB)}>{lineOf(t, thing)}</p>
                        {why && <p className={cn('mt-1.5 text-[14px] font-semibold leading-[19px]', GREEN)}>{why}</p>}
                        {mine && <ForYou who={who} className="mt-2.5">{mine}</ForYou>}
                    </div>
                </div>
            </Link>
            {thing.kind === 'campaign' && <Checks checks={thing.checks} />}
            <Perf />
            <Foot thing={thing} t={t} />
            <GoingBar thing={thing} />
        </article>
    );
};

const Last = ({ card, who }) => {
    const t = useT();
    const mine = mineText(t, card.thing, card.me);
    if (mine) return <span className="mt-[3px] flex items-center gap-1.5 text-[13px] leading-[18px]"><Face {...who} size={16} /><span className="min-w-0">{mine}</span></span>;
    return card.why ? <span className={cn('block text-[13px] font-semibold leading-[18px]', GREEN)}>{card.why}</span> : null;
};

/* The other picks, side by side in a row you can swipe. */
export const MiniTicket = ({ card, who, width = 236 }) => {
    const t = useT();
    const { thing } = card;
    const spill = useSpill(thing, { stop: 70 });
    return (
        <Link {...linkOf(thing)} style={{ ...TAP, ...spill, width }} className={cn('block shrink-0 snap-start rounded-[22px] p-2 pb-3 transition-transform active:scale-[0.98]', CARD)}>
            <Pic thing={thing} radius={14} width={480} />
            <span className="mt-2.5 flex gap-2.5 px-1">
                <Stub thing={thing} />
                <span className="block min-w-0">
                    <span className={cn(HEAD, 'line-clamp-2 text-[15px] leading-[18px]')}>{thing.title}</span>
                    <span className={cn('mt-[3px] block text-[13px] leading-[18px]', SUB)}>{lineOf(t, thing, { short: true })}</span>
                    <Last card={card} who={who} />
                </span>
            </span>
        </Link>
    );
};

/* A pick as one row: for a follow-up's shorter answer. */
export const RowCard = ({ card, who }) => {
    const t = useT();
    const { thing } = card;
    const spill = useSpill(thing, { angle: 100, stop: 72 });
    return (
        <Link {...linkOf(thing)} style={{ ...TAP, ...spill }} className={cn('flex shrink-0 items-center gap-3 rounded-[22px] p-2 transition-transform active:scale-[0.98]', CARD)}>
            <span className="block w-[112px] shrink-0 min-[390px]:w-[128px]"><Pic thing={thing} radius={14} width={480} /></span>
            <Stub thing={thing} />
            <span className="block min-w-0 flex-1">
                <span className={cn(HEAD, 'line-clamp-2 text-[15px] leading-[18px]')}>{thing.title}</span>
                <span className={cn('mt-[3px] block text-[13px] leading-[18px]', SUB)}>{[thing.timeLabel, thing.free ? t('Free') : thing.price ? rupees(thing.price) : null, thing.venue].filter(Boolean).slice(0, 3).join(' · ') || lineOf(t, thing)}</span>
                <Last card={card} who={who} />
            </span>
        </Link>
    );
};

/* A row of cards that runs off the edge of the sheet. */
export const Row = ({ children, className }) => (
    <div className={cn('-mx-5 flex shrink-0 snap-x gap-3 overflow-x-auto scroll-px-5 px-5 [scrollbar-width:none] sm:-mx-7 sm:scroll-px-7 sm:px-7 [&::-webkit-scrollbar]:hidden', className)} data-sheet-no-drag="">
        {children}
    </div>
);
