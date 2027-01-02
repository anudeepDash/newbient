import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ChevronRight from '../../../icons/chevron-right';
import Check from '../../../icons/check';
import { cn } from '../../../lib/utils';
import { sizedImage } from '../../../lib/image';
import { Avatar, Badge, Card } from '../../../components/admin/ui';
import { Meter } from '../../../components/admin/ticketing/kit';
import { CREATIVE_STATUSES, WORK_STATUSES, adHeadline, adMetric, adSeries, adTotals, clientTodos, clientUpdates, countWords, daysToGo, fillDays, hasAdNumbers, rupees, ticketsOver } from '../../../lib/clientDashboard';
import { Big, CreativeThumb, Heading, day, dayMonth, number, period, Swipe } from '../parts';
import { DayChart, Spark } from '../charts';
import { Tile } from '../icons';
import { ContactButtons } from './Chat';

const TODO_ICON = { invoice: 'billing', contract: 'sign', proposal: 'proposal', creative: 'creatives', post: 'posts' };
const FIRST = 3;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const more = 'inline-flex h-11 items-center gap-1 text-[14px] font-bold text-gray-600 hover:text-gray-900 dark:text-zinc-300 dark:hover:text-white';

/* What each section has to show, or null: the first of their type is the big card, the rest are small ones. */
const RESULTS = {
    tickets: (view) => {
        if (!view.tickets.length) return null;
        const e = view.tickets.find(x => !ticketsOver(x)) || view.tickets[view.tickets.length - 1];
        const left = daysToGo(e);
        return {
            kicker: left > 0 ? `In ${left} ${left === 1 ? 'day' : 'days'}` : left === 0 ? 'Today' : day(e.date), title: e.title, image: e.image,
            numbers: [[number(e.sold), e.capacity ? `of ${number(e.capacity)} tickets sold` : 'tickets sold'], [rupees(e.revenue), 'collected']],
            bar: e.capacity ? <Meter segments={[{ value: e.sold, tone: 'green' }]} max={e.capacity} className="h-2.5" label={`${e.sold} of ${e.capacity} sold`} /> : null,
            chart: 'Tickets sold each day', points: fillDays(e.days, 'tickets'), say: (n) => `${number(n)} ${n === 1 ? 'ticket' : 'tickets'}`,
        };
    },
    ads: (view) => {
        const r = view.reports.find(hasAdNumbers);
        if (!r) return view.reports[0] ? { kicker: 'Ads report', title: view.reports[0].title, line: 'Ready to read and download.' } : null;
        const t = adTotals(r);
        const m = adMetric(r);
        return {
            kicker: `Ads, ${period(r.from, r.to)}`, title: adHeadline(r),
            numbers: [[rupees(t.spend), 'spent on ads'], m.cost ? [rupees(m.cost), `for each ${m.one}`] : null].filter(Boolean),
            chart: `${cap(m.word)} over time`, points: m.total ? adSeries(r, m.key).points : [], say: (n) => `${number(n)} ${n === 1 ? m.one : m.word}`,
        };
    },
    creators: (view) => {
        const people = view.campaigns.flatMap(c => c.creators);
        if (!people.length) return null;
        const live = people.flatMap(p => Object.values(p.work)).filter(w => w.status === 'approved').length;
        return {
            kicker: 'Creators', title: view.campaigns.length === 1 ? view.campaigns[0].title : `${view.campaigns.length} campaigns`, people,
            numbers: [[number(people.length), people.length === 1 ? 'creator' : 'creators'], [number(live), live === 1 ? 'post approved' : 'posts approved']],
            line: `Together they have ${countWords(people.reduce((a, p) => a + (p.followers || 0), 0))} followers.`,
        };
    },
};

const Lead = ({ to, r }) => (
    <Card className="flex h-full flex-col p-5 sm:p-7">
        <Link to={to} className="group flex items-start gap-3.5 sm:gap-4">
            {r.image && <img src={sizedImage(r.image, 320)} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover sm:aspect-video sm:h-auto sm:w-36 sm:rounded-xl" />}
            <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold text-gray-500 dark:text-zinc-400">{r.kicker}</span><span className="mt-0.5 block text-balance text-[20px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[26px]">{r.title}</span></span>
            <ChevronRight size={20} className="mt-1 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5" />
        </Link>
        {r.numbers?.length > 0 && <div className="mt-5 grid grid-cols-2 gap-4">{r.numbers.map(([value, label]) => <Big key={label} value={value} label={label} />)}</div>}
        {r.bar && <div className="mt-4">{r.bar}</div>}
        {r.line && <p className="mt-4 text-[15px] text-gray-600 dark:text-zinc-300">{r.line}</p>}
        {/* On phones only the shape: the days and numbers are one tap away, in the report. */}
        {r.points?.length > 1 && <Link to={to} className="mt-5 block sm:hidden"><p className="mb-2 text-[14px] font-semibold text-gray-500 dark:text-zinc-400">{r.chart}</p><Spark points={r.points} label={r.chart} /></Link>}
        {r.points?.length > 1 && <div className="mt-auto hidden pt-7 sm:block"><p className="mb-5 text-[14px] font-bold">{r.chart}</p><DayChart points={r.points} say={r.say} label={r.chart} /></div>}
    </Card>
);

const Small = ({ to, r }) => (
    <Link to={to} className="block">
        <Card className="flex h-full flex-col p-5 transition-colors hover:border-black/15 dark:hover:border-white/20 sm:p-6">
            <p className="flex items-center justify-between gap-2 text-[14px] font-semibold text-gray-500 dark:text-zinc-400">{r.kicker}<ChevronRight size={18} className="shrink-0 text-gray-400" /></p>
            <p className="mt-1 text-[18px] font-extrabold leading-snug tracking-[-0.02em]">{r.title}</p>
            {r.points?.length > 1 && <div className="mt-4"><Spark points={r.points} label={r.chart} /></div>}
            {r.people && <div className="mt-4 flex -space-x-2.5">{r.people.slice(0, 6).map(p => <Avatar key={p.key} src={p.photo} name={p.name || p.instagram} size={44} className="ring-2 ring-white dark:ring-[#111316]" />)}{r.people.length > 6 && <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-950 text-[13px] font-bold text-white ring-2 ring-white dark:bg-white dark:text-black dark:ring-[#111316]">+{r.people.length - 6}</span>}</div>}
            {r.line && <p className="mt-3 text-[14px] text-gray-600 dark:text-zinc-300">{r.line}</p>}
            {r.numbers?.length > 0 && <div className="mt-auto flex flex-wrap gap-x-8 gap-y-2 pt-5">{r.numbers.map(([value, label]) => <p key={label}><span className="block text-[20px] font-extrabold leading-tight tracking-[-0.02em]">{value}</span><span className="text-[14px] text-gray-500 dark:text-zinc-400">{label}</span></p>)}</div>}
        </Card>
    </Link>
);

const Home = ({ view, base }) => {
    const [all, setAll] = useState(false);
    const todos = clientTodos(view);
    const results = view.sections.map(s => [s, RESULTS[s]?.(view)]).filter(([, r]) => r);
    const [lead, ...rest] = results;
    const work = ['doing', 'next', 'done'].flatMap(s => view.work.filter(w => w.status === s));
    const done = work.filter(w => w.status === 'done').length;
    const open = work.length > done;
    const updates = clientUpdates(view, 5);
    const pics = view.creatives.slice(0, 5);
    const first = (view.me.name || '').split(' ')[0];
    const nothing = !lead && !work.length && !updates.length;
    const todoCard = (
        <section className="flex min-w-0 flex-col">
            <Heading>For you to do</Heading>
            {todos.length > 0 ? (
                <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                    {(all ? todos : todos.slice(0, FIRST)).map(t => (
                        <Link key={t.id} to={`${base}/${t.section}`} className="flex min-h-[4.25rem] items-center gap-3.5 px-4 py-2.5 sm:min-h-[5.25rem] sm:py-3 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                            <Tile name={TODO_ICON[t.kind]} />
                            <span className="min-w-0 flex-1">
                                <span className="block text-[16px] font-bold">{t.title}</span>
                                <span className={cn('block truncate text-[14px]', t.urgent ? 'font-semibold text-red-600 dark:text-red-300' : 'text-gray-500 dark:text-zinc-400')}>{t.hint}</span>
                            </span>
                            <ChevronRight size={18} className="shrink-0 text-gray-400" />
                        </Link>
                    ))}
                    {!all && todos.length > FIRST && <button type="button" onClick={() => setAll(true)} className="h-12 w-full text-[14px] font-semibold text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white">Show {todos.length - FIRST} more</button>}
                </Card>
            ) : <Card className="flex items-center gap-3.5 p-4"><Tile name="done" /><p className="text-[16px] font-bold">You’re all caught up</p></Card>}
        </section>
    );
    const workCard = work.length > 0 && (
        <section className="min-w-0">
            <Heading action={done > 0 && <span className="text-[14px] text-gray-500 dark:text-zinc-400">{done} of {work.length} done</span>}>We’re working on</Heading>
            <Card className="px-5 py-1.5">
                <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {work.slice(0, 6).map(w => (
                        <li key={w.id} className={cn('flex gap-3 py-3.5', open && w.status === 'done' && 'max-sm:hidden')}>
                            <span aria-hidden="true" className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', w.status === 'done' ? 'border-emerald-600 bg-emerald-600 text-white' : w.status === 'doing' ? 'border-emerald-600' : 'border-black/20 dark:border-white/25')}>{w.status === 'done' ? <Check size={12} /> : w.status === 'doing' ? <span className="h-2 w-2 rounded-full bg-emerald-600" /> : null}</span>
                            <span className="min-w-0 flex-1"><span className={cn('block text-[15px] font-semibold', w.status === 'done' && 'text-gray-500 dark:text-zinc-400')}>{w.title}</span>{w.note && <span className="block text-[14px] text-gray-500 dark:text-zinc-400">{w.note}</span>}</span>
                            <span className="shrink-0 text-[14px] text-gray-500 dark:text-zinc-400">{w.due && w.status !== 'done' ? `by ${day(w.due)}` : WORK_STATUSES[w.status].label}</span>
                        </li>
                    ))}
                </ul>
            </Card>
        </section>
    );
    return (
        <div className="space-y-7 sm:space-y-9 lg:space-y-11">
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
                <div className="min-w-0">
                    <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[40px]">{first ? `Hi ${first}` : view.name}</h1>
                    <p className="mt-0.5 whitespace-pre-line text-[15px] text-gray-600 sm:mt-1 sm:text-[16px] dark:text-zinc-300">{view.intro || 'Here’s where everything stands.'}</p>
                </div>
                {view.contact.name && <div className="hidden items-center gap-3 sm:flex"><Avatar name={view.contact.name} size={44} /><p className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{view.contact.name}</span><span className="block text-[13px] text-gray-500 dark:text-zinc-400">Your contact at Newbi</span></p><ContactButtons contact={view.contact} /></div>}
            </div>

            {lead ? (
                <div className="grid gap-7 sm:gap-9 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
                    <div className="space-y-9 lg:order-2">{todoCard}<div className="hidden lg:block">{workCard}</div></div>
                    <section className="flex min-w-0 flex-col lg:order-1"><Heading>How it’s going</Heading><div className="flex-1"><Lead to={`${base}/${lead[0]}`} r={lead[1]} /></div></section>
                </div>
            ) : <div className="grid gap-7 sm:gap-9 lg:grid-cols-2 lg:gap-6">{todoCard}{workCard}</div>}

            {rest.length > 0 && <Swipe label="More results" item="max-sm:[&>*]:w-[88%]" className={cn('sm:grid sm:gap-4 lg:gap-6', rest.length > 1 && 'md:grid-cols-2')}>{rest.map(([s, r]) => <Small key={s} to={`${base}/${s}`} r={r} />)}</Swipe>}
            {lead && workCard && <div className="lg:hidden">{workCard}</div>}

            {pics.length > 0 && (
                <section>
                    <Heading action={<Link to={`${base}/creatives`} className={more}>See all {view.creatives.length} <ChevronRight size={16} /></Link>}>Made for you</Heading>
                    <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-4 lg:px-0">
                        {pics.map(c => (
                            <Link key={c.id} to={`${base}/creatives?open=${c.id}`} className="w-32 shrink-0 snap-start sm:w-40 lg:w-auto">
                                <CreativeThumb creative={c} className="aspect-[4/5] w-full rounded-2xl" />
                                <span className="mt-2.5 block truncate text-[15px] font-bold">{c.title}</span>
                                <Badge tone={CREATIVE_STATUSES[c.status].tone} className="mt-1">{CREATIVE_STATUSES[c.status].label}</Badge>
                            </Link>
                        ))}
                    </div>
                </section>
            )}

            {updates.length > 0 && (
                <section>
                    <Heading>Latest updates</Heading>
                    <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                        {updates.map((u, i) => (
                            <Link key={u.id} to={`${base}/${u.section}${u.open ? `?${u.open}` : ''}`} className={cn('flex min-h-[4.25rem] items-center gap-3.5 px-4 py-2.5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]', i > 2 && 'max-sm:hidden')}>
                                <Tile name={u.kind} />
                                <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{u.title}</span><span className="block truncate text-[14px] text-gray-500 dark:text-zinc-400">{u.hint}</span></span>
                                <span className="shrink-0 text-[14px] text-gray-500 dark:text-zinc-400">{dayMonth(u.at)}</span>
                            </Link>
                        ))}
                    </Card>
                </section>
            )}
            {/* Phones get their contact last: Chat is always one tap away in the menu. */}
            {view.contact.name && <div className="flex items-center gap-3 sm:hidden"><Avatar name={view.contact.name} size={44} /><p className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{view.contact.name}</span><span className="block text-[13px] text-gray-500 dark:text-zinc-400">Your contact at Newbi</span></p><ContactButtons contact={view.contact} small /></div>}
            {nothing && <p className="text-[15px] text-gray-500 dark:text-zinc-400">We’re setting things up. Results, creatives and reports will show here as they’re ready.</p>}
        </div>
    );
};

export default Home;
