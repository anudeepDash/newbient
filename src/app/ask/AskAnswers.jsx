import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import ChevronRight from '../../icons/chevron-right';
import Lock from '../../icons/lock';
import QrCode from '../../icons/qr-code';
import CalendarPlus from '../../icons/calendar-plus';
import Navigation from '../../icons/navigation';
import Sticker from '../../components/brand/Sticker';
import { cn } from '../../lib/utils';
import { appPath } from '../host';
import { useAuthGate } from '../auth/AuthGate';
import { greetingFor } from '../pages/greeting';
import { openPoints, streakState, todayWorth, useNbPoints } from '../rewards/useNbPoints';
import { forgetTaste, logOpen, savePicks, setLearning } from '../picks/usePicks';
import { TASTES } from '../../lib/showListings';
import { setGuestLikes } from './askLikes';
import { useAppStore } from '../../lib/store/appStore';
import CitySheet from '../explore/CitySheet';
import { Button } from '../../components/app/controls';
import { startTour } from '../../tour/store';
import { closeAsk } from './askStore';
import { guideIn } from './readAsk';
import { rankForHome } from '../../lib/taste';
import { useT } from '../../i18n';
import { planOf, versusOf } from './localAnswer';
import { icsHref } from './askCalendar';
import { sendFeedback } from './askApi';
import { FollowChip, FollowRow } from './AskFollow';
import Instagram from '../../icons/instagram';
import SpotifyLogo from '../../components/app/SpotifyLogo';
import ArtistFace from '../artists/ArtistFace';
import { useArtists } from '../artists/useArtists';
import { showsOf } from './askArtist';
import { followKeyOf } from './useFollows';
import { artistKey } from '../../lib/artists';
import { GoingTip } from './AskGoing';
import { Chips, Face, ForYou, Go, MiniTicket, Perf, Pic, Row, RowCard, Ticket, Title } from './AskParts';
import { CARD, FILL, GREEN, HEAD, LINE, SUB, bookable, goingFor, linkOf, rupees } from './askLook';

/*
 * Ask Newbi's answers, one block per layout (./localAnswer for the shape):
 *   picks     the first as a big ticket, the rest in a row
 *   plan      a day or a weekend stop by stop, with what it adds up to
 *   compare   two side by side
 *   detail    one show they asked about by name: the answer, its facts, directions and a calendar file
 *   brief     what is waiting on them, from their own account (never from the AI)
 *   points    a student's quickest points
 *   knows     what the app uses to choose for them, and how to change or clear it
 *   tune      tapping the kinds of night they like
 *   follow    being told when an artist or a venue announces
 *   artist    someone they asked after by name: who they are, their links, a follow, and their shows
 *   squads, going   how those two work, step by step, with a ticket to try it on
 *   none      words only: how something works, or a question that isn't about Newbi
 * and the greeting the sheet opens on.
 */

const TAP = { WebkitTapHighlightColor: 'transparent' };
const dayText = (d) => format(d, 'EEE d MMM');

/* ── Picks ── */

const Picks = ({ answer, who, first }) => {
    const { cards } = answer;
    if (!cards.length) return null;
    // A follow-up ("only Saturday?") with two or three gets rows. A new question, a trip, a campaign or one of
    // our own shows gets the big ticket, which is where the buttons are.
    const rows = !first && answer.ask?.follow === true && cards.length <= 3 && !['campaign', 'trips'].includes(cards[0].thing.kind) && !bookable(cards[0].thing);
    if (rows) return <div className="flex shrink-0 flex-col gap-2.5">{cards.map(c => <RowCard key={c.thing.key} card={c} who={who} />)}</div>;
    return (
        <>
            <Ticket card={cards[0]} who={who} />
            <GoingTip thing={cards[0].thing} />
            {cards.length > 1 && <Row>{cards.slice(1).map(c => <MiniTicket key={c.thing.key} card={c} who={who} />)}</Row>}
        </>
    );
};

/* ── A plan, with the bill ── */

const Plan = ({ answer }) => {
    const t = useT();
    const plan = useMemo(() => planOf(t, answer.cards), [t, answer.cards]);
    const [shared, setShared] = useState(false);
    const share = async () => {
        const lines = plan.days.flatMap(d => [d.date ? format(d.date, 'EEEE d MMMM') : '', ...d.stops.map(s => `${s.time ? `${s.time} ${s.ap} · ` : ''}${s.card.thing.title}${s.card.thing.venue ? ` (${s.card.thing.venue})` : ''}`), '']);
        const text = [`${[answer.lead, answer.word].filter(Boolean).join(' ')}`, '', ...lines, plan.total ? t('From {amount} each', { amount: rupees(plan.total) }) : ''].join('\n').trim();
        try {
            if (navigator.share) await navigator.share({ text, url: 'https://app.newbi.live' });
            else { await navigator.clipboard.writeText(`${text}\nhttps://app.newbi.live`); setShared(true); setTimeout(() => setShared(false), 2200); }
        } catch { /* they closed the share sheet */ }
    };
    const count = answer.cards.length;
    const people = answer.ask?.people > 1 ? answer.ask.people : 0;
    const ics = useMemo(() => icsHref(answer.cards.map(c => c.thing)), [answer.cards]);
    return (
        <>
            <div className="flex shrink-0 flex-col gap-3.5">
                {plan.days.map(day => (
                    <React.Fragment key={day.key}>
                        {day.date && <h3 className={cn(HEAD, 'text-[18px] leading-[22px]')}>{format(day.date, 'EEEE d MMMM')}</h3>}
                        <ol className="flex flex-col">
                            {day.stops.map(({ card, time, ap, gap }) => (
                                <li key={card.thing.key}>
                                    <Link {...linkOf(card.thing)} style={TAP} className="grid grid-cols-[46px_minmax(0,1fr)_96px] items-start gap-x-3 min-[390px]:grid-cols-[46px_minmax(0,1fr)_112px]">
                                        <span className="block text-right">
                                            <span className={cn(HEAD, 'block text-[20px] leading-[22px]')}>{time || '–'}</span>
                                            {ap && <span className={cn('block text-[12px] font-bold leading-[14px]', GREEN)}>{ap}</span>}
                                        </span>
                                        <span className="block min-w-0">
                                            <span className={cn(HEAD, 'block text-[17px] leading-[21px]')}>{card.thing.title}</span>
                                            <span className={cn('mt-1 block text-[13px] leading-[18px]', SUB)}>{[card.thing.venue, card.thing.free ? t('Free') : card.thing.price ? rupees(card.thing.price) : null].filter(Boolean).join(' · ')}</span>
                                            {card.why && <span className={cn('mt-0.5 block text-[13px] font-semibold leading-[18px]', GREEN)}>{card.why}</span>}
                                        </span>
                                        <Pic thing={card.thing} radius={12} width={480} />
                                    </Link>
                                    {gap && (
                                        <p className={cn('my-3 flex items-center gap-2.5 text-[12px] leading-4', SUB)}>
                                            <span className="flex-1 border-t-2 border-dashed border-black/20 dark:border-white/20" />{gap}<span className="flex-1 border-t-2 border-dashed border-black/20 dark:border-white/20" />
                                        </p>
                                    )}
                                    {!gap && <div className="h-3.5" />}
                                </li>
                            ))}
                        </ol>
                    </React.Fragment>
                ))}
            </div>
            <section aria-label={t('What it costs')} className={cn('relative shrink-0 overflow-hidden rounded-[22px] px-4 py-3', CARD)}>
                {plan.bill.map(b => (
                    <p key={b.key} className={cn('flex items-baseline gap-2 text-[14px] leading-[26px]', SUB)}>
                        <span className="min-w-0 truncate">{b.title}</span>
                        <span aria-hidden="true" className="min-w-[16px] flex-1 -translate-y-[5px] border-b-2 border-dotted border-black/20 dark:border-white/20" />
                        <span className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-white">{b.label}</span>
                    </p>
                ))}
                <Perf className="-mx-4 mt-2.5" />
                <div className="flex items-center justify-between gap-3 pt-3">
                    <p className={cn('text-[12px] leading-4', SUB)}>
                        {count === 2 ? t('Both, per person') : t('All {n}, per person', { n: count })}
                        <span className={cn(HEAD, 'block text-[24px] leading-7 text-gray-900 dark:text-white')}>{plan.total ? t('From {amount}', { amount: rupees(plan.total) }) : t('Free')}</span>
                        {people > 0 && plan.total > 0 && <span className="block font-semibold text-gray-900 dark:text-white">{t('{amount} for the {n} of you', { amount: rupees(plan.total * people), n: people })}</span>}
                        {plan.open > 0 && t('Plus the ones without a price here')}
                    </p>
                    <button type="button" onClick={share} style={TAP} className="flex min-h-[44px] shrink-0 items-center rounded-full bg-neon-green px-5 text-[14px] font-bold text-black transition-transform active:scale-[0.97]">
                        {shared ? t('Copied') : t('Share plan')}
                    </button>
                </div>
                {ics && (
                    <a href={ics} download="newbi-plan.ics" style={TAP} className={cn('mt-3 flex min-h-[44px] items-center justify-center gap-2 rounded-full text-[14px] font-bold', FILL)}>
                        <CalendarPlus size={17} />{t('Add all {n} to my calendar', { n: count })}
                    </a>
                )}
            </section>
        </>
    );
};

/* ── One show, and what they asked about it ── */

const Detail = ({ answer, who }) => {
    const t = useT();
    const card = answer.cards[0];
    const { thing } = card;
    const place = [thing.venue, thing.heldIn || thing.city].filter(Boolean).filter((x, i, all) => all.indexOf(x) === i).join(', ');
    const map = thing.mapUrl || (thing.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null);
    const ics = icsHref([thing]);
    const names = (thing.lineup || []).map(a => (typeof a === 'string' ? a : a?.name)).filter(Boolean);
    const facts = [
        [t('When'), thing.when ? [format(thing.when, 'EEEE d MMMM'), thing.timeLabel].filter(Boolean).join(' · ') : null],
        [t('Gates open'), thing.gates],
        [t('Where'), place || null],
        [t('On the bill'), names.length ? names.slice(0, 8).join(', ') : null],
        [t('Tickets'), thing.free ? t('Free entry') : thing.price ? (thing.priceTo > thing.price ? t('{from} to {to}', { from: rupees(thing.price), to: rupees(thing.priceTo) }) : t('From {from}', { from: rupees(thing.price) })) : null],
        [t('Age'), thing.age],
        [t('Going'), thing.goingCount >= 3 ? t('{n} people', { n: thing.goingCount.toLocaleString('en-IN') }) : null],
    ].filter(([, v]) => v);
    return (
        <>
            <Ticket card={card} who={who} />
            {facts.length > 0 && (
                <dl className={cn('shrink-0 rounded-[22px] px-4 py-1', CARD)}>
                    {facts.map(([label, value], i) => (
                        <div key={label} className={cn('flex gap-4 py-2.5', i > 0 && 'border-t', LINE)}>
                            <dt className={cn('w-[84px] shrink-0 text-[13px] leading-5', SUB)}>{label}</dt>
                            <dd className="min-w-0 flex-1 text-[15px] font-semibold leading-5">{value}</dd>
                        </div>
                    ))}
                </dl>
            )}
            <FollowRow thing={thing} />
            {(map || ics) && (
                <div className="flex shrink-0 gap-2">
                    {map && <a href={map} target="_blank" rel="noopener noreferrer" style={TAP} className={cn('flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full text-[14px] font-bold', FILL)}><Navigation size={16} />{t('Directions')}</a>}
                    {ics && <a href={ics} download="newbi-show.ics" style={TAP} className={cn('flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full text-[14px] font-bold', FILL)}><CalendarPlus size={17} />{t('Add to calendar')}</a>}
                </div>
            )}
        </>
    );
};

/* ── Was that right? ── */

/*
 * One tap under an answer. "Spot on" teaches their taste from the first pick (when they let the
 * app learn). "Not quite" offers the usual ways it was off, each a follow-up. Only a count goes
 * to the server, never the question (api/_lib/askNewbi.js handleAskFeedback).
 */
const Feedback = ({ answer, onAsk, onRedo }) => {
    const t = useT();
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const [said, setSaid] = useState(null);
    const say = (good) => {
        setSaid(good ? 'good' : 'off');
        sendFeedback({ good, by: answer.by === 'ai' ? answer.via : 'app' });
        // The app answered this one by itself: the AI has a go at it, there and then.
        if (!good && onRedo) onRedo();
        if (good && uid && answer.cards[0]) logOpen(uid, answer.cards[0].thing);
    };
    const quiet = 'flex min-h-[44px] items-center text-[13px] font-semibold underline underline-offset-4';
    if (said === 'good') return <p role="status" className={cn('shrink-0 text-[13px] font-semibold leading-[18px]', GREEN)}>{t('Good. More like that next time.')}</p>;
    if (said === 'off') {
        return (
            <div className="flex shrink-0 flex-col gap-2">
                <p className={cn('text-[13px] leading-[18px]', SUB)}>{t('What was off?')}</p>
                <Chips items={[t('Cheaper ones'), t('Something different'), t('What about next weekend?')].filter(x => !(answer.next || []).includes(x))} onPick={onAsk} />
            </div>
        );
    }
    return (
        <p className={cn('-my-2 flex shrink-0 items-center gap-4', SUB)}>
            <span className="text-[13px] leading-[18px]">{t('Did I get it right?')}</span>
            <button type="button" onClick={() => say(true)} style={TAP} className={quiet}>{t('Spot on')}</button>
            <button type="button" onClick={() => say(false)} style={TAP} className={quiet}>{t('Not quite')}</button>
        </p>
    );
};

/* ── Two, side by side ── */

const Versus = ({ answer }) => {
    const t = useT();
    const [a, b] = answer.cards;
    const rows = useMemo(() => versusOf(t, [a, b]), [t, a, b]);
    return (
        <section className={cn('shrink-0 rounded-[26px] p-2.5', CARD)}>
            <div className="relative grid grid-cols-2 gap-2">
                <Pic thing={a.thing} radius={14} width={480} /><Pic thing={b.thing} radius={14} width={480} />
                <span aria-hidden="true" className="absolute left-1/2 top-1/2 flex h-[42px] w-[42px] -translate-x-1/2 -translate-y-1/2 -rotate-[8deg] items-center justify-center rounded-full bg-black font-heading text-[19px] font-extrabold leading-none text-neon-green shadow-[0_0_0_3px_#f1f2ee] dark:shadow-[0_0_0_3px_#14161c]">vs</span>
            </div>
            <div className="grid grid-cols-2 gap-2 px-1.5 pb-3 pt-3.5">
                <h3 className={cn(HEAD, 'text-[17px] leading-[21px]')}>{a.thing.title}</h3>
                <h3 className={cn(HEAD, 'text-right text-[17px] leading-[21px]')}>{b.thing.title}</h3>
            </div>
            <dl>
                {rows.map(r => (
                    <div key={r.label} className={cn('grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t px-1.5 py-2.5', LINE)}>
                        <dd className={cn('text-[15px] font-semibold leading-5', r.best === 'a' && GREEN)}>{r.a}{r.best === 'a' && ` · ${t('cheaper')}`}</dd>
                        <dt className={cn('px-1 text-center text-[12px] leading-4', SUB)}>{r.label}</dt>
                        <dd className={cn('text-right text-[15px] font-semibold leading-5', r.best === 'b' && GREEN)}>{r.b}{r.best === 'b' && ` · ${t('cheaper')}`}</dd>
                    </div>
                ))}
            </dl>
            <div className="grid grid-cols-2 gap-2 pt-1.5">
                <Go thing={a.thing} quiet className="px-2">{t('See this one')}</Go>
                <Go thing={b.thing} quiet className="px-2">{t('See this one')}</Go>
            </div>
        </section>
    );
};

/* ── What needs them ── */

const List = ({ children }) => <ul className={cn('shrink-0 rounded-[22px] px-4 py-0.5', CARD)}>{children}</ul>;

/* One thing to do: what it is, when, and either the one green button or an arrow. */
const Todo = ({ title, line, due, lead, cta, to, state, onClick, end, first }) => {
    const body = (
        <>
            {lead}
            <span className="block min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-5">{title}</span>
                {(due || line) && <span className={cn('mt-0.5 block text-[13px] leading-[18px]', SUB)}>{due && <span className="font-bold text-amber-700 dark:text-amber-300">{due}</span>}{due && line ? ' · ' : ''}{line}</span>}
            </span>
            {end || (cta
                ? <span className="flex min-h-[40px] shrink-0 items-center rounded-full bg-neon-green px-4 text-[14px] font-bold text-black">{cta}</span>
                : <ChevronRight size={18} className={cn('shrink-0', SUB)} />)}
        </>
    );
    const cls = 'flex min-h-[44px] w-full items-center gap-3 py-3.5 text-left';
    return (
        <li className={cn(!first && 'border-t', LINE)}>
            {onClick ? <button type="button" onClick={onClick} style={TAP} className={cls}>{body}</button> : <Link to={to} state={state} style={TAP} className={cls}>{body}</Link>}
        </li>
    );
};

const dueOf = (t, m) => {
    if (m.kind === 'campusTask' && m.day) return m.again ? t('Sent back') : t('Ends {date}', { date: dayText(new Date(`${m.day}T00:00:00`)) });
    if (m.kind === 'campusBrand' && m.day) return t('Apply by {date}', { date: dayText(new Date(`${m.day}T00:00:00`)) });
    if (!m.due) return null;
    return m.late ? t('Was due {date}', { date: dayText(m.due) }) : m.inDays === 0 ? t('Due today') : m.inDays === 1 ? t('Due tomorrow') : t('Due {date}', { date: dayText(m.due) });
};

/* A waiting thing in plain words: { title, line, cta }. */
const wordsOf = (t, m) => {
    switch (m.kind) {
        case 'pay': return { title: t('{amount} left to pay', { amount: rupees(m.amount) }), line: m.title, cta: t('Pay') };
        case 'fix': return { title: t('One more take'), line: m.title, cta: t('See') };
        case 'post': return { title: m.count === 1 ? t('Send your task') : t('Send {n} tasks', { n: m.count }), line: m.title, cta: t('Send') };
        case 'payout': return { title: t('Add your payout details'), line: t('So we can pay you for {title}', { title: m.title }), cta: t('Add') };
        case 'travellers': return { title: t('Add who’s coming'), line: m.title, cta: t('Add') };
        case 'campusTask': return { title: m.title, line: m.points > 0 ? t('{n} points', { n: m.points }) : m.extra || null, cta: m.again ? t('Fix') : t('Start') };
        case 'campusBrand': return { title: m.title, line: m.gets || null, cta: t('See') };
        default: return null;
    }
};

const briefRows = (t, data) => {
    const moves = data.brief.moves.map(m => ({ m, words: wordsOf(t, m) })).filter(r => r.words);
    const fresh = data.things.filter(x => x.kind === 'campaign' && x.isNew && x.open).slice(0, 2);
    // Their next night out: a pass, or a show they said they're going to.
    const ticket = data.tickets.find(r => (r.pass || r.show) && r.days !== null && r.days <= 30) || null;
    return { moves, fresh, ticket };
};

const Brief = ({ data, onAsk, opening = false }) => {
    const t = useT();
    const { requestSignIn } = useAuthGate();
    const { moves, fresh, ticket } = useMemo(() => briefRows(t, data), [t, data]);
    const { isCreator, isStudent } = data.brief;
    if (!data.signedIn) {
        return (
            <>
                <Title lead={t('Sign in to see')} word={t('what needs you')} text={t('Your tickets, tasks and payouts are in your account. I can only show them to you once you’re signed in.')} />
                <button type="button" onClick={() => requestSignIn()} style={TAP} className="flex min-h-[48px] shrink-0 items-center justify-center self-start rounded-full bg-neon-green px-6 text-[15px] font-bold text-black">{t('Sign in')}</button>
            </>
        );
    }
    const n = moves.length;
    const first = moves[0];
    const firstDue = first ? dueOf(t, first.m) : null;
    const about = !n
        ? (fresh.length ? t('Nothing is waiting on you. There’s a new campaign open to you, though.') : ticket ? t('Nothing is waiting on you. Your next night out is below.') : t('Nothing is waiting on you right now.'))
        : [firstDue ? t('{what}: {due}.', { what: first.words.title, due: firstDue.charAt(0).toLowerCase() + firstDue.slice(1) }) : t('{what} is first.', { what: first.words.title }), fresh.length ? t('There’s a new campaign open to you too.') : null].filter(Boolean).join(' ');
    const rows = n + fresh.length + (ticket ? 1 : 0);
    const next = [
        isCreator ? t('Any campaigns for me?') : null,
        isStudent ? t('How do I earn more points?') : null,
        t('What’s on this weekend'),
        isCreator ? t('How do I get paid?') : t('Something free near me'),
    ].filter(Boolean).slice(0, 2);
    return (
        <>
            {n
                ? <Title lead={data.name ? `${data.name},` : t('Heads up,')} word={n === 1 ? t('1 thing') : t('{n} things', { n })} after={n === 1 ? ` ${t('needs you')}` : ` ${t('need you')}`} text={about} />
                : <Title lead={data.name ? t('{name}, you’re', { name: data.name }) : t('You’re')} word={t('all caught up')} text={about} />}
            {rows > 0 && (
                <List>
                    {moves.map(({ m, words }, i) => (
                        <Todo key={m.key} first={i === 0} title={words.title} line={words.line} due={dueOf(t, m)} cta={i === 0 ? words.cta : null} to={appPath(m.path)} state={m.sheet ? { backgroundLocation: data.location } : undefined} />
                    ))}
                    {fresh.map((x, i) => (
                        <Todo key={x.key} first={!n && i === 0} title={x.title} line={<><span className={cn('font-bold', GREEN)}>{t('New')}</span>{` · ${t('open to you')}${x.reward ? ` · ${x.reward}` : ''}`}</>} {...linkOf(x)} />
                    ))}
                    {ticket && (
                        <Todo
                            first={!n && !fresh.length}
                            title={ticket.title}
                            line={<><span className={cn('font-bold', GREEN)}>{ticket.days === 0 ? t('You’re going · today') : ticket.days === 1 ? t('You’re going · tomorrow') : t('You’re going · in {n} days', { n: ticket.days })}</span>{ticket.when ? ` · ${dayText(ticket.when)}` : ''}</>}
                            {...(ticket.pass ? { to: appPath(`/p/${ticket.pass.ref}`), state: { backgroundLocation: data.location } } : linkOf(ticket.show))}
                            end={ticket.pass ? <span role="img" aria-label={t('Open your pass')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-black ring-1 ring-black/10"><QrCode size={22} /></span> : undefined}
                        />
                    )}
                </List>
            )}
            {!opening && <Chips items={next} onPick={onAsk} />}
        </>
    );
};

/* ── A student's points ── */

const Points = ({ data, onAsk }) => {
    const t = useT();
    const points = useNbPoints();
    const streak = streakState(points.streak);
    const tasks = data.things.filter(x => x.kind === 'task' && x.points > 0).sort((a, b) => (a.closes?.getTime() ?? Infinity) - (b.closes?.getTime() ?? Infinity)).slice(0, 3);
    const gain = tasks.reduce((sum, x) => sum + x.points, 0) + (streak.claimedToday ? 0 : todayWorth(streak));
    const now = Number(points.balance) || 0;
    if (!data.signedIn) return <Brief data={data} onAsk={onAsk} />;
    return (
        <>
            {gain > 0
                ? <Title lead={t('Your fastest')} word={t('{n} points', { n: gain })} text={tasks.length ? t('What you can finish this week, the one that closes soonest first.') : t('Today’s check-in is the quickest way to add to them.')} />
                : <Title lead={t('You have')} word={t('{n} points', { n: now.toLocaleString('en-IN') })} text={t('Nothing more to earn today. Come back tomorrow to keep your streak going.')} />}
            {(tasks.length > 0 || !streak.claimedToday) && (
                <List>
                    {!streak.claimedToday && (
                        <Todo first title={t('Check in today')} line={streak.alive && streak.current > 0 ? t('Day {n} of your streak', { n: streak.next }) : t('Start a streak')} cta={t('Claim')} onClick={openPoints}
                            lead={<span className={cn(HEAD, 'w-[52px] shrink-0 text-[22px] leading-[26px]', GREEN)}>+{todayWorth(streak)}</span>} />
                    )}
                    {tasks.map((x, i) => (
                        <Todo key={x.key} first={streak.claimedToday && i === 0} title={x.title} line={x.by} due={x.closes ? t('Ends {date}', { date: dayText(x.closes) }) : null} cta={streak.claimedToday && i === 0 ? t('Start') : null} {...linkOf(x)}
                            lead={<span className={cn(HEAD, 'w-[52px] shrink-0 text-[22px] leading-[26px]', GREEN)}>+{x.points}</span>} />
                    ))}
                </List>
            )}
            {gain > 0 && (
                <section aria-label={t('Your NB points')} className={cn('shrink-0 rounded-[22px] px-4 pb-4 pt-3.5', CARD)}>
                    <div className="flex justify-between">
                        <p className={cn('text-[12px] leading-4', SUB)}>{t('Now')}<span className={cn(HEAD, 'block text-[26px] leading-[30px] text-gray-900 dark:text-white')}>{now.toLocaleString('en-IN')}</span></p>
                        <p className={cn('text-right text-[12px] leading-4', SUB)}>{t('After these')}<span className={cn(HEAD, 'block text-[26px] leading-[30px]', GREEN)}>{(now + gain).toLocaleString('en-IN')}</span></p>
                    </div>
                    <div aria-hidden="true" className={cn('mt-3 flex h-2.5 overflow-hidden rounded-full', FILL)}>
                        <span className="bg-neon-green" style={{ width: `${Math.max(6, Math.round((now / (now + gain)) * 100))}%` }} />
                        <span className="flex-1 [background:repeating-linear-gradient(115deg,rgba(57,255,20,0.55)_0_5px,rgba(57,255,20,0.2)_5px_10px)]" />
                    </div>
                </section>
            )}
            <Chips items={[data.brief.isStudent ? t('Cheap shows for students') : t('What’s on this weekend'), t('What’s pending for me?')]} onPick={onAsk} />
        </>
    );
};

/* ── What it knows about them ── */

const Fact = ({ label, children, action, first }) => (
    <li className={cn('flex min-h-[44px] items-center gap-3 py-2.5', !first && 'border-t', LINE)}>
        <div className="min-w-0 flex-1">
            <p className={cn('text-[12px] leading-4', SUB)}>{label}</p>
            <div className="mt-[3px] flex flex-wrap gap-1.5 text-[15px] font-semibold leading-5">{children}</div>
        </div>
        {action}
    </li>
);

const Knows = ({ data, onAsk }) => {
    const t = useT();
    const [cityOpen, setCityOpen] = useState(false);
    const [cleared, setCleared] = useState(false);
    const likes = data.likes;
    const learning = data.learned ? data.learned.on !== false : true;
    const learnedSome = Object.keys(data.learned?.tags || {}).length > 0;
    const going = data.tickets[0]?.title || null;
    const act = 'flex min-h-[44px] shrink-0 items-center text-[14px] font-semibold';
    return (
        <>
            <Title lead={t('What I know about')} word={t('you')} text={t('It’s how your cards get picked and ordered. Change or clear it any time.')} />
            <ul className={cn('shrink-0 rounded-[22px] px-4 py-1', CARD)}>
                <Fact first label={t('Your city')} action={<button type="button" onClick={() => setCityOpen(true)} className={cn(act, GREEN)}>{t('Change')}</button>}>
                    {data.city || t('Not set, so I show every city')}
                </Fact>
                <Fact label={t('You like')} action={<button type="button" onClick={() => onAsk(t('Change what I like'))} className={cn(act, GREEN)}>{likes.length ? t('Edit') : t('Choose')}</button>}>
                    {likes.length ? likes.map(x => <span key={x} className={cn('flex h-[30px] items-center rounded-full px-[11px] text-[13px] font-semibold', FILL)}>{x}</span>) : t('Nothing picked yet')}
                </Fact>
                {data.follows.length > 0 && (
                    <Fact label={t('You follow (tap to stop)')}>
                        {data.follows.slice(0, 12).map(f => <FollowChip key={`${f.kind}:${f.key}`} kind={f.kind} name={f.name} />)}
                    </Fact>
                )}
                {going && <Fact label={t('You’re going to')}>{going}</Fact>}
                {data.brief.isCreator && <Fact label={t('Creator')}>{t('So I can match campaigns to your city, followers and niche')}</Fact>}
                {data.brief.isStudent && <Fact label={t('Student')}>{t('So I can show Campus tasks and student prices')}</Fact>}
                {data.signedIn && (
                    <Fact
                        label={t('Learn from the shows I open')}
                        action={(
                            <button type="button" role="switch" aria-checked={learning} aria-label={t('Learn from the shows I open')} onClick={() => setLearning(!learning)} className="flex h-11 shrink-0 items-center">
                                <span className={cn('relative h-7 w-[46px] rounded-full transition-colors', learning ? 'bg-neon-green' : 'bg-black/20 dark:bg-white/20')}>
                                    <span className={cn('absolute top-[3px] h-[22px] w-[22px] rounded-full bg-black transition-[left]', learning ? 'left-[21px]' : 'left-[3px] bg-white')} />
                                </span>
                            </button>
                        )}
                    >
                        {learning ? t('On') : t('Off')}
                    </Fact>
                )}
            </ul>
            <p className={cn('flex shrink-0 gap-2.5 text-[13px] leading-[19px]', SUB)}>
                <Lock size={18} variant="line" className="mt-px shrink-0" />
                <span>{t('The AI never gets your name, number, passes, tasks or payouts. It gets your question, your city, the public listings, and which of them suit you. The personal part is done on your phone. This chat is kept on this phone only, for a week, so you can pick it up again.')}</span>
            </p>
            {data.signedIn && learnedSome && !cleared && (
                <button type="button" onClick={async () => { await forgetTaste(); setCleared(true); }} className="flex min-h-[44px] shrink-0 items-center self-start text-[14px] font-semibold underline underline-offset-4">{t('Forget what you’ve learned')}</button>
            )}
            {cleared && <p role="status" className={cn('shrink-0 text-[14px] font-semibold', GREEN)}>{t('Done. I’ve forgotten what you opened.')}</p>}
            <Chips items={[t('What’s on this weekend'), t('What’s pending for me?')]} onPick={onAsk} />
            <CitySheet open={cityOpen} onClose={() => setCityOpen(false)} near={data.near} cities={[]} />
        </>
    );
};

/* ── How "I'm going" and squads work ── */

const HOW = {
    squads: {
        lead: 'Going with', word: 'friends',
        text: 'A squad is one link for your group chat. It shows who’s in, so nobody has to keep count.',
        steps: [
            ['Open any show, event or trip', 'Or tap Go with friends on a ticket right here.'],
            ['Start a squad', 'It takes one tap. You get a link that is only for your group.'],
            ['Share it', 'There’s a WhatsApp button. Up to 30 people can join.'],
            ['Friends tap “I’m in”', 'Everyone sees first names only, and the show is saved for each of them.'],
        ],
        next: ['How does I’m going work?', 'What’s on this weekend'],
    },
    going: {
        lead: 'How', word: 'I’m going', after: 'works',
        text: 'It’s for shows sold on other apps, so Newbi still knows your plans.',
        steps: [
            ['Tap I’m going', 'On a show’s page, or on a ticket right here.'],
            ['It’s saved for you', 'Under Your tickets on Home, and I use it to pick better for you.'],
            ['Turn on Remind me', 'On the show’s page. You get a reminder the day before, and a note if the date, time or venue changes.'],
            ['Bring people', 'Start a squad from the same page to get your friends in.'],
        ],
        next: ['How do squads work?', 'What’s on this weekend'],
    },
};

const How = ({ topic, data, onAsk }) => {
    const t = useT();
    const who = { name: data.name, photo: data.photo };
    const how = HOW[topic];
    // A few to try it on: shows that have the buttons, the ones that suit them first.
    const tryOn = useMemo(() => rankForHome(data.things.filter(x => !x.held && goingFor(x) && (topic === 'squads' || goingFor(x).listing)), { taste: data.taste, city: data.city, max: 3 }).map(r => ({ thing: r.item, why: '', me: r.reason })), [data.things, data.taste, data.city, topic]);
    return (
        <>
            <Title lead={t(how.lead)} word={t(how.word)} after={how.after ? ` ${t(how.after)}` : null} text={t(how.text)} />
            <ol className={cn('shrink-0 rounded-[22px] px-4 py-1', CARD)}>
                {how.steps.map(([title, line], i) => (
                    <li key={title} className={cn('flex gap-3.5 py-3', i > 0 && 'border-t', LINE)}>
                        <span className={cn(HEAD, 'w-6 shrink-0 text-[22px] leading-[26px]', GREEN)}>{i + 1}</span>
                        <span className="min-w-0">
                            <span className="block text-[15px] font-semibold leading-5">{t(title)}</span>
                            <span className={cn('mt-0.5 block text-[13px] leading-[18px]', SUB)}>{t(line)}</span>
                        </span>
                    </li>
                ))}
            </ol>
            {tryOn.length > 0 && (
                <>
                    <h3 className={cn('shrink-0 text-[13px] font-semibold leading-4', SUB)}>{t('Try it on one of these')}</h3>
                    <Ticket card={tryOn[0]} who={who} />
                    {tryOn.length > 1 && <Row>{tryOn.slice(1).map(c => <MiniTicket key={c.thing.key} card={c} who={who} />)}</Row>}
                </>
            )}
            <Chips items={how.next.map(x => t(x))} onPick={onAsk} />
        </>
    );
};

/* ── "Show me around", "how do I apply to a campaign" ── */

/* The live guides (src/tour), started from the chat: it closes, and the N. goes and shows them. No AI. */
const GUIDE = {
    around: { lead: 'Sure,', word: 'follow me.', text: 'I’ll take you round the whole app. It’s quick.' },
    explore: { lead: 'Booking is', word: 'easy.', text: 'I’ll open a real show and point at what to tap.' },
    creator: { lead: 'Let’s get you', word: 'picked.', text: 'I’ll open a campaign and show you what it asks for.' },
    campus: { lead: 'Campus,', word: 'this way.', text: 'I’ll show you how to verify and what you get for it.' },
    you: { lead: 'It’s all in', word: 'You.', text: 'I’ll show you your passes, the QR and your settings.' },
};
const Guide = ({ id, onAsk }) => {
    const t = useT();
    const guide = GUIDE[id] || GUIDE.around;
    return (
        <>
            <Title lead={t(guide.lead)} word={t(guide.word)} text={t(guide.text)} />
            <Button size="lg" className="shrink-0 self-start" onClick={() => { closeAsk(); setTimeout(() => startTour(GUIDE[id] ? id : 'around'), 340); }}>{t('Show me')}</Button>
            <Chips items={[t('How do I book a show?'), t('How do I get into a campaign?'), t('Show me around')].filter(x => guideIn(x) !== id)} onPick={onAsk} />
        </>
    );
};

/* ── "Tell me when they announce" ── */

/* Who they meant, spelt the way the listings spell it: an act on a bill, a venue, or what they typed. */
const whoIs = (typed, things) => {
    const key = artistKey(typed);
    const acts = things.flatMap(x => (x.lineup || []).map(a => (typeof a === 'string' ? a : a?.name))).filter(Boolean);
    const act = acts.find(n => artistKey(n) === key) || (key.length >= 4 ? acts.find(n => artistKey(n).includes(key)) : null);
    if (act) return { kind: 'artist', name: act };
    const venues = things.map(x => (x.venue ? String(x.venue).split(',')[0].trim() : '')).filter(Boolean);
    const venue = venues.find(v => followKeyOf('venue', v) === key) || (key.length >= 4 ? venues.find(v => followKeyOf('venue', v).includes(key)) : null);
    if (venue) return { kind: 'venue', name: venue };
    return { kind: 'artist', name: String(typed).replace(/\b\p{L}/gu, c => c.toUpperCase()) };
};

const Follow = ({ answer, data, onAsk }) => {
    const t = useT();
    const who = { name: data.name, photo: data.photo };
    const target = useMemo(() => whoIs(answer.ask?.followName || '', data.things), [answer.ask, data.things]);
    const key = followKeyOf(target.kind, target.name);
    // What of theirs is on already.
    const now = useMemo(() => data.things.filter(x => (target.kind === 'venue' ? followKeyOf('venue', x.venue) === key : (x.lineup || []).some(a => artistKey(typeof a === 'string' ? a : a?.name) === key))).slice(0, 3).map(thing => ({ thing, why: '', me: null })), [data.things, target.kind, key]);
    return (
        <>
            <Title lead={t('I’ll tell you when')} word={target.name} after={target.kind === 'venue' ? ` ${t('lists a show')}` : ` ${t('announces')}`}
                text={now.length ? t('You’ll get a notification the day a new show is listed. Here’s what is on already.') : t('We haven’t listed a show of theirs on Newbi yet. You’ll get a notification the day we do.')} />
            <div className="flex shrink-0"><FollowChip kind={target.kind} name={target.name} big /></div>
            {now.length > 0 && <div className="flex shrink-0 flex-col gap-2.5">{now.map(c => <RowCard key={c.thing.key} card={c} who={who} />)}</div>}
            <Chips items={[t('Who do I follow?'), t('What’s on this weekend')]} onPick={onAsk} />
        </>
    );
};

/* ── An artist they asked after ── */

/*
 * From the artists we list (app/artists): the face, our few lines about them, their own
 * Spotify and Instagram, a tap to be told when they announce, and what of theirs is on.
 * With none of their shows listed here it says that, and only that: they may well be playing
 * somewhere we haven't listed (owner, 2 Jan 2027), so it never says they have no shows.
 */
const LINK = 'flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[14px] font-bold transition-transform active:scale-[0.97]';
const Artist = ({ answer, data, onAsk }) => {
    const t = useT();
    const who = { name: data.name, photo: data.photo };
    const { artists } = useArtists();
    const artist = artists.find(a => a.key === answer.ask?.artistKey) || null;
    const name = artist?.name || answer.ask?.artistName || '';
    const shows = useMemo(() => (artist ? showsOf(artist, data.things).slice(0, 3).map(thing => ({ thing, why: '', me: null })) : []), [artist, data.things]);
    const ig = artist?.instagram ? `https://instagram.com/${artist.instagram}` : null;
    // A kind of music that is also a kind of show can be asked for next.
    const more = artist?.type && TASTES.includes(artist.type) ? t('{type} near me', { type: artist.type }) : t('What’s on this weekend');
    return (
        <>
            <Title lead={shows.length ? t('On Newbi:') : t('Here’s')} word={name} text={artist?.bio || ''} />
            {artist && (
                <div className="flex shrink-0 items-center gap-3.5">
                    <Link to={appPath(`/artists/${encodeURIComponent(artist.key)}`)} state={{ backgroundLocation: data.location }} style={TAP} aria-label={t('{name}’s page', { name })} className="shrink-0">
                        <ArtistFace artist={artist} px={320} eager className="h-[76px] w-[76px] text-[26px]" />
                    </Link>
                    <div className="flex min-w-0 flex-wrap gap-2">
                        {artist.spotify && <a href={artist.spotify} target="_blank" rel="noopener noreferrer" style={TAP} className={cn(LINK, 'bg-neon-green text-black')}><SpotifyLogo size={16} /> Spotify</a>}
                        {ig && <a href={ig} target="_blank" rel="noopener noreferrer" style={TAP} className={cn(LINK, FILL)}><Instagram size={16} /> Instagram</a>}
                    </div>
                </div>
            )}
            {name && <div className="flex shrink-0"><FollowChip kind="artist" name={name} big /></div>}
            {shows.length > 0
                ? <div className="flex shrink-0 flex-col gap-2.5">{shows.map(c => <RowCard key={c.thing.key} card={c} who={who} />)}</div>
                : <p className={cn('shrink-0 text-[14px] leading-5', SUB)}>{t('We haven’t listed a show of theirs on Newbi yet. They may still be playing somewhere. Follow them and you’ll get a notification the day we list one.')}</p>}
            <Chips items={[more, t('Who do I follow?')]} onPick={onAsk} />
        </>
    );
};

/* ── What are you into? ── */

/*
 * The quick way to make the chat theirs: tap the kinds of night they like. With an account
 * and a city it is saved as their picks (the same ones Home uses); otherwise it stays on
 * this device. Picks count most of all in how cards are ordered (lib/taste).
 */
const Tune = ({ data, compact = false, onAsk }) => {
    const t = useT();
    const [chosen, setChosen] = useState(data.likes);
    const [state, setState] = useState('idle');
    const toggle = (type) => { setChosen(c => (c.includes(type) ? c.filter(x => x !== type) : [...c, type])); setState('idle'); };
    const city = data.picks?.city || data.city || '';
    const save = async () => {
        setState('saving');
        const r = data.signedIn && city ? await savePicks({ city, types: chosen, note: Boolean(data.picks?.note) }) : { ok: false };
        // No account or no city yet: kept on this phone, and still used at once.
        setGuestLikes(chosen);
        setState(r.ok || !data.signedIn || !city ? 'saved' : 'kept');
    };
    const changed = chosen.length !== data.likes.length || chosen.some(x => !data.likes.includes(x));
    return (
        <>
            {compact
                ? <h3 className={cn(HEAD, 'shrink-0 text-[20px] leading-6')}>{t('What are you into?')}</h3>
                : <Title lead={t('What are you')} word={t('into?')} text={t('Tap the nights you like. They come first in everything I pick for you.')} />}
            <div className="flex shrink-0 flex-wrap gap-2">
                {TASTES.map((type) => {
                    const on = chosen.includes(type);
                    return (
                        <button key={type} type="button" aria-pressed={on} onClick={() => toggle(type)} style={TAP}
                            className={cn('flex min-h-[44px] items-center rounded-full border-2 px-4 text-[15px] font-bold transition-transform active:scale-[0.96]', on ? 'border-black bg-neon-green text-black shadow-[0_0_0_2px_#fff]' : cn('border-transparent', FILL))}>
                            {type}
                        </button>
                    );
                })}
            </div>
            <div className="flex shrink-0 items-center gap-3">
                <button type="button" onClick={save} disabled={!changed || state === 'saving'} style={TAP} className="flex min-h-[44px] items-center rounded-full bg-neon-green px-6 text-[14px] font-bold text-black transition-opacity disabled:opacity-40">
                    {state === 'saving' ? t('Saving…') : t('Save')}
                </button>
                <p role="status" className={cn('min-w-0 text-[13px] leading-[18px]', state === 'idle' ? SUB : GREEN)}>
                    {state === 'saved' ? (data.signedIn && city ? t('Saved to your picks.') : t('Saved on this phone. Sign in to keep it everywhere.'))
                        : state === 'kept' ? t('Kept on this phone. It didn’t reach your account just now.')
                            : chosen.length ? (chosen.length === 1 ? t('1 picked') : t('{n} picked', { n: chosen.length })) : t('Pick as many as you like')}
                </p>
            </div>
            {!compact && state !== 'idle' && state !== 'saving' && <Chips items={[t('What’s on this weekend'), t('Surprise me')]} onPick={onAsk} />}
        </>
    );
};

/* ── The greeting the sheet opens on ── */

export const Greeting = ({ data, onAsk }) => {
    const t = useT();
    const who = { name: data.name, photo: data.photo };
    const waiting = data.brief.moves.length > 0;
    // In a different city from last time they chatted: say so, and offer it first.
    const [lastCity] = useState(() => { try { return localStorage.getItem('nb-ask-city') || ''; } catch { return ''; } });
    useEffect(() => { if (data.city) { try { localStorage.setItem('nb-ask-city', data.city); } catch { /* private mode */ } } }, [data.city]);
    const moved = Boolean(lastCity && data.city && lastCity !== data.city);
    const greet = useMemo(() => greetingFor({ name: data.name, city: data.city, signedIn: data.signedIn }), [data.name, data.city, data.signedIn]);
    const picked = useMemo(() => rankForHome(data.things.filter(x => !x.held && ['shows', 'trips', 'guestlist', 'giveaway'].includes(x.kind)), { taste: data.taste, city: data.city, max: 4 }).map(r => ({ thing: r.item, why: r.item.ours ? t('On Newbi') : '', me: r.reason })), [data.things, data.taste, data.city, t]);
    const { isCreator, isStudent } = data.brief;
    // What to ask depends on when they opened it and what they like.
    const now = new Date();
    const top = Object.entries(data.taste).filter(([tag]) => tag.startsWith('type:')).sort((a, b) => b[1].weight - a[1].weight)[0]?.[0].slice(5) || null;
    const chips = [
        moved ? t('What’s on in {city}', { city: data.city }) : null,
        now.getHours() >= 15 ? t('Anything on tonight?') : [4, 5, 6, 0].includes(now.getDay()) ? t('What’s on this weekend') : t('What’s on this week'),
        isCreator ? t('Any campaigns for me?') : null,
        isStudent ? t('How do I earn more points?') : null,
        // Few people have found squads, so the chat offers to explain them.
        t('How do squads work?'),
        top && top !== 'Group trips' ? t('{type} near me', { type: top }) : null,
        t('Surprise me'),
        t('Something free near me'),
        data.things.some(x => x.kind === 'trips') ? t('A trip I can book') : null,
        t('Plan my weekend'),
    ].filter(Boolean).slice(0, 4);
    return (
        <>
            {waiting ? <Brief data={data} onAsk={onAsk} opening /> : (
                <h2 className={cn(HEAD, 'shrink-0 text-[32px] leading-[39px] [word-spacing:0.06em]')}>
                    <span className="block text-zinc-500 dark:text-zinc-400">
                        {data.signedIn && <Face {...who} size={30} className="relative -top-[3px] mr-2.5 inline-flex align-middle" />}
                        {greet.hello}{greet.name ? `, ${greet.name}.` : '.'}
                    </span>
                    {moved ? <>{t('You’re in')} <Sticker subtle>{data.city}</Sticker> {t('now')}</> : <>{t('Ask me for')} <Sticker subtle>{t('anything')}</Sticker></>}
                </h2>
            )}
            {/* Nothing picked yet: the quickest way to make it theirs, before anything else. */}
            {!waiting && !data.likes.length && <Tune data={data} compact onAsk={onAsk} />}
            {picked.length > 0 && (
                <div className="flex shrink-0 flex-col gap-2.5">
                    <h3 className={cn('text-[13px] font-semibold leading-4', SUB)}>{Object.keys(data.taste).length ? t('Picked for you') : data.city ? t('On near {city}', { city: data.city }) : t('Coming up')}</h3>
                    <Row>{picked.map(c => <MiniTicket key={c.thing.key} card={c} who={who} width={204} />)}</Row>
                </div>
            )}
            <Chips items={chips} onPick={onAsk} />
        </>
    );
};

/* ── One answer ── */

export const Answer = ({ onRedo, answer, data, onAsk, first, last }) => {
    const t = useT();
    const who = { name: data.name, photo: data.photo };
    if (answer.layout === 'brief') return <Brief data={data} onAsk={onAsk} />;
    if (answer.layout === 'knows') return <Knows data={data} onAsk={onAsk} />;
    if (answer.layout === 'guide') return <Guide id={answer.ask?.guide} onAsk={onAsk} />;
    if (answer.layout === 'points') return <Points data={data} onAsk={onAsk} />;
    if (answer.layout === 'tune') return <Tune data={data} onAsk={onAsk} />;
    if (answer.layout === 'follow') return <Follow answer={answer} data={data} onAsk={onAsk} />;
    if (answer.layout === 'artist') return <Artist answer={answer} data={data} onAsk={onAsk} />;
    if (answer.layout === 'squads' || answer.layout === 'going') return <How topic={answer.layout} data={data} onAsk={onAsk} />;
    const personal = answer.layout === 'plan' && data.tickets.length === 0 && data.signedIn ? t('You have nothing else booked on these days.') : null;
    return (
        <>
            <Title lead={answer.lead} word={answer.word} text={answer.text} />
            {personal && <ForYou who={who} className="-mt-2 shrink-0">{personal}</ForYou>}
            {answer.layout === 'plan' && <Plan answer={answer} />}
            {answer.layout === 'compare' && <Versus answer={answer} />}
            {answer.layout === 'picks' && <Picks answer={answer} who={who} first={first} />}
            {answer.layout === 'detail' && <Detail answer={answer} who={who} />}
            {answer.note && <p className={cn('shrink-0 text-[13px] leading-[18px]', SUB)}>{answer.note}</p>}
            {answer.points > 0 && <p className={cn('shrink-0 text-[13px] font-semibold leading-[18px]', GREEN)}>{t('+{n} NB points for asking today', { n: answer.points })}</p>}
            <Chips items={answer.next} onPick={onAsk} />
            {last && answer.cards.length > 0 && <Feedback key={answer.lead + answer.word} onRedo={onRedo} answer={answer} onAsk={onAsk} />}
        </>
    );
};
