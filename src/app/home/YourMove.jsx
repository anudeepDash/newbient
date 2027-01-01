import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import Wallet from '../../icons/wallet';
import Clapperboard from '../../icons/clapperboard';
import HandCoins from '../../icons/hand-coins';
import Users from '../../icons/users';
import MapPin from '../../icons/map-pin';
import Smile from '../../icons/smile';
import RefreshCw from '../../icons/refresh-cw';
import ClipboardCheck from '../../icons/clipboard-check';
import Megaphone from '../../icons/megaphone';
import { cn } from '../../lib/utils';
import { appPath } from '../host';
import { dayText } from './homeRows';
import { useT } from '../../i18n';
import ClaimCard, { useClaimMove, useRailStart } from '../rewards/ClaimCard';

/*
 * "Your move": everything waiting on you, as a short row of bright cards, each with the
 * one tap that sorts it (homeRows.movesFor decides what's in it, most pressing first).
 * Money left to pay, a task to send or redo, details someone needs from you, and today's
 * check-in (rewards/ClaimCard), after whatever has a deadline or money in it. It's gone
 * when there's nothing to do. The name is on purpose: never "needs attention".
 */

const LOOK = {
    pay: { icon: Wallet, box: 'bg-[#ff5fa2] text-black', accent: '#FFFFFF' },
    fix: { icon: RefreshCw, box: 'bg-[#ffb21f] text-black', accent: '#FFFFFF' },
    post: { icon: Clapperboard, box: 'bg-[#ffd83d] text-black', accent: '#FFFFFF' },
    payout: { icon: HandCoins, box: 'bg-neon-green text-black', accent: '#FFFFFF' },
    travellers: { icon: Users, box: 'bg-[#6fdcff] text-black', accent: '#FFFFFF' },
    city: { icon: MapPin, box: 'bg-[#b9a6ff] text-black', accent: '#FFFFFF' },
    // From Campus, for a verified student.
    campusTask: { icon: ClipboardCheck, box: 'bg-[#ffd83d] text-black', accent: '#FFFFFF' },
    campusBrand: { icon: Megaphone, box: 'bg-[#6fdcff] text-black', accent: '#FFFFFF' },
    about: { icon: Smile, box: 'bg-[#b9a6ff] text-black', accent: '#FFFFFF' },
};

const niceDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

const wordsFor = (t, m) => {
    const by = m.due ? (m.late ? t('was due {date}', { date: dayText(m.due) }) : m.inDays === 0 ? t('due today') : m.inDays === 1 ? t('due tomorrow') : t('by {date}', { date: dayText(m.due) })) : null;
    const line = (...parts) => parts.filter(Boolean).join(' · ');
    switch (m.kind) {
        case 'pay': return { big: t('{amount} to go', { amount: rupees(m.amount) }), small: line(m.title, by), cta: t('Pay now') };
        case 'fix': return { big: t('One more take'), small: line(m.title, by), cta: t('See what to fix') };
        case 'post': return { big: m.count === 1 ? t('1 task to send') : t('{n} tasks to send', { n: m.count }), small: line(m.title, by), cta: t('Send it') };
        case 'payout': return { big: t('Get paid'), small: t('Tell us where to send your money for {title}', { title: m.title }), cta: t('Add details') };
        case 'travellers': return { big: t('Who’s coming?'), small: line(m.title, by), cta: t('Add travellers') };
        case 'campusTask': return { big: m.title, small: line(m.points > 0 ? t('+{n} NB points', { n: m.points }) : m.extra, t('ends {date}', { date: niceDay(m.day) })), cta: t('Do it') };
        case 'campusBrand': return { big: m.title, small: line(m.gets, t('apply by {date}', { date: niceDay(m.day) })), cta: t('See it') };
        case 'about': return { big: t('One quick tap'), small: t('Your gender helps us match campaigns. You can choose not to say.'), cta: t('Answer') };
        default: return { big: t('Where are you based?'), small: t('So the shows here are near you.'), cta: t('Add city') };
    }
};

const YourMove = ({ moves, onCity }) => {
    const t = useT();
    const from = useLocation();
    const claim = useClaimMove();
    const pressing = moves.filter(m => m.rank < 4).length;
    const cards = claim.show ? [...moves.slice(0, pressing), { key: 'claim', kind: 'claim' }, ...moves.slice(pressing)] : moves;
    const rail = useRailStart(cards.map(m => m.key).join());
    if (!cards.length) return null;
    const total = moves.length + (claim.waiting ? 1 : 0);
    const one = cards.length === 1;
    const size = one ? 'w-full sm:w-[22rem]' : 'w-[66%] max-w-[270px]';
    return (
        <section aria-label={t('Your move')} className="space-y-3">
            <h2 className="flex items-center gap-2.5 font-heading text-[22px] font-extrabold tracking-[-0.03em] lg:text-[28px]">
                {t('Your move')}
                {total > 1 && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-gray-950 px-1.5 text-[13px] font-bold tracking-normal text-white dark:bg-white dark:text-black">{total}</span>}
            </h2>
            <ul {...rail} className="-mx-4 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                {cards.map((m) => {
                    if (m.kind === 'claim') return <li key={m.key} className={cn('flex shrink-0 snap-start', size)}><ClaimCard move={claim} className="min-h-[136px]" /></li>;
                    const { icon: Icon, box, accent } = LOOK[m.kind];
                    const { big, small, cta } = wordsFor(t, m);
                    const body = (
                        <>
                            <Icon size={64} variant="sticker" accent={accent} className="pointer-events-none absolute -bottom-2.5 -right-1.5 -rotate-6" />
                            <span className="line-clamp-3 font-heading text-[19px] font-extrabold leading-[1.1] tracking-[-0.03em]">{big}</span>
                            <span className="mb-3 mt-1 line-clamp-2 text-[13px] font-semibold leading-snug text-black/75">{small}</span>
                            <span className="mt-auto flex h-8 items-center self-start rounded-full bg-black px-3.5 text-[13px] font-bold text-white">{cta}</span>
                        </>
                    );
                    const cls = cn('relative flex min-h-[136px] w-full flex-col overflow-hidden rounded-[1.5rem] p-4 text-left transition-transform duration-200 active:scale-[0.97]', box);
                    const tap = { WebkitTapHighlightColor: 'transparent' };
                    return (
                        <li key={m.key} className={cn('flex shrink-0 snap-start', size)}>
                            {m.kind === 'city'
                                ? <button type="button" onClick={onCity} style={tap} className={cls}>{body}</button>
                                : <Link to={appPath(m.path)} state={m.sheet ? { backgroundLocation: from } : undefined} style={tap} className={cls}>{body}</Link>}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

export default YourMove;
