import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import { Card } from '../../../components/admin/ui';
import { Meter } from '../../../components/admin/ticketing/kit';
import { WORK_STATUSES, adTotals, clientTodos, countWords, resultWord, rupees } from '../../../lib/clientDashboard';
import { Big, Heading, day, number } from '../parts';
import { Tile } from '../icons';

const TODO_ICON = { invoice: 'billing', contract: 'sign', proposal: 'proposal', creative: 'creatives', post: 'posts' };
const FIRST = 3;

/* The one result this client cares about most: the first section of their type that has something to show. */
const RESULTS = {
    tickets: (view) => {
        if (!view.tickets.length) return null;
        const e = view.tickets.find(x => x.date >= new Date().toISOString().slice(0, 10)) || view.tickets[view.tickets.length - 1];
        return {
            title: e.title,
            numbers: [[number(e.sold), e.capacity ? `of ${number(e.capacity)} tickets sold` : 'tickets sold'], [rupees(e.revenue), 'collected']],
            bar: e.capacity ? <Meter segments={[{ value: e.sold, tone: 'orange' }]} max={e.capacity} className="mt-4 h-2.5" label={`${e.sold} of ${e.capacity} sold`} /> : null,
        };
    },
    ads: (view) => {
        const r = view.reports[0];
        if (!r) return null;
        const t = adTotals(r);
        return {
            title: r.title,
            numbers: [t.results ? [countWords(t.results), resultWord(r, t.results)] : [countWords(t.reach || t.impressions), t.reach ? 'people reached' : 'times shown'], [rupees(t.spend), 'spent on ads']],
        };
    },
    creators: (view) => {
        const people = view.campaigns.flatMap(c => c.creators);
        if (!people.length) return null;
        const live = people.flatMap(p => Object.values(p.work)).filter(w => w.status === 'approved').length;
        return { title: view.campaigns.length === 1 ? view.campaigns[0].title : 'Your creators', numbers: [[number(people.length), people.length === 1 ? 'creator' : 'creators'], [number(live), live === 1 ? 'post approved' : 'posts approved']] };
    },
    creatives: (view) => {
        if (!view.creatives.length) return null;
        return { title: 'Creatives', numbers: [[number(view.creatives.length), 'made for you'], [number(view.creatives.filter(c => c.status === 'approved').length), 'approved']] };
    },
};

const Home = ({ view, base }) => {
    const [all, setAll] = useState(false);
    const todos = clientTodos(view);
    const lead = view.sections.find(s => RESULTS[s]?.(view));
    const result = lead && RESULTS[lead](view);
    const work = ['doing', 'next'].flatMap(s => view.work.filter(w => w.status === s)).slice(0, 4);
    const first = (view.me.name || '').split(' ')[0];
    return (
        <div className="space-y-8">
            <div>
                <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-[34px]">{first ? `Hi ${first}` : view.name}</h1>
                {view.intro && <p className="mt-1 whitespace-pre-line text-[15px] text-gray-500 dark:text-zinc-400">{view.intro}</p>}
            </div>

            {todos.length > 0 ? (
                <section>
                    <Heading>For you to do</Heading>
                    <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                        {(all ? todos : todos.slice(0, FIRST)).map(t => (
                            <Link key={t.id} to={`${base}/${t.section}`} className="flex min-h-[4.75rem] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                                <Tile name={TODO_ICON[t.kind]} />
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[16px] font-bold">{t.title}</span>
                                    <span className={`block truncate text-[14px] ${t.urgent ? 'font-semibold text-red-600 dark:text-red-300' : 'text-gray-500 dark:text-zinc-400'}`}>{t.hint}</span>
                                </span>
                                <ChevronRight size={18} className="shrink-0 text-gray-400" />
                            </Link>
                        ))}
                        {!all && todos.length > FIRST && <button type="button" onClick={() => setAll(true)} className="h-12 w-full text-[14px] font-semibold text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white">Show {todos.length - FIRST} more</button>}
                    </Card>
                </section>
            ) : (
                <Card className="flex items-center gap-3.5 p-4"><Tile name="done" /><p className="text-[16px] font-bold">Nothing for you to do right now</p></Card>
            )}

            {result && (
                <section>
                    <Heading>How it’s going</Heading>
                    <Link to={`${base}/${lead}`} className="block">
                        <Card className="p-5 transition-colors hover:border-black/15 dark:hover:border-white/20">
                            <p className="mb-3 flex items-center justify-between gap-2 text-[15px] font-bold"><span className="truncate">{result.title}</span><ChevronRight size={18} className="shrink-0 text-gray-400" /></p>
                            <div className="grid grid-cols-2 gap-4">{result.numbers.map(([value, label]) => <Big key={label} value={value} label={label} />)}</div>
                            {result.bar}
                        </Card>
                    </Link>
                </section>
            )}

            {work.length > 0 && (
                <section>
                    <Heading>We’re working on</Heading>
                    <Card className="divide-y divide-black/[0.05] px-4 dark:divide-white/[0.06]">
                        {work.map(w => (
                            <div key={w.id} className="py-3.5">
                                <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-[15px] font-semibold">{w.title}</span><span className="shrink-0 text-[14px] text-gray-500 dark:text-zinc-400">{w.due ? `by ${day(w.due)}` : WORK_STATUSES[w.status].label}</span></p>
                                {w.note && <p className="text-[14px] text-gray-500 dark:text-zinc-400">{w.note}</p>}
                            </div>
                        ))}
                    </Card>
                </section>
            )}
        </div>
    );
};

export default Home;
