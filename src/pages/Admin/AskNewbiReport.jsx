import React, { useCallback, useEffect, useState } from 'react';
import MessageCircle from '../../icons/message-circle';
import Printer from '../../icons/printer';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import { Button, Card, EmptyState, SegmentedTabs } from '../../components/admin/ui';
import { auth } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import { askChange, askFound, askHeadline, askHighlights, askSeries, askSteps, hourName } from '../../lib/askReportWords';
import { Change, DayChart, HundredDots, RankBars } from '../Client/charts';
import { Heading, Swipe, number, period } from '../Client/parts';

/*
 * /admin/ask-newbi: what people ask the app's chat (src/app/ask), what they want that Newbi
 * doesn't have, whether the answers are any use, and who is trying to use it for other
 * things. Drawn like the client dashboard's ad reports (pages/Client/sections/Ads), with the
 * same charts. Counts and words only, never who asked (api/_lib/askReport.js).
 */
const load = async (days) => {
    try {
        const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
        const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ action: 'ask-report', days }) });
        const data = await res.json().catch(() => null);
        return res.ok && data?.success ? { report: data.report } : { error: data?.error || 'The report didn’t load. Try again.' };
    } catch {
        return { error: 'Check your connection and try again.' };
    }
};

/* The page as a PDF, through the browser's own print window. Always on white paper. */
const savePdf = () => {
    const root = document.documentElement;
    const dark = root.classList.contains('dark');
    const back = () => { if (dark) root.classList.add('dark'); window.removeEventListener('afterprint', back); };
    window.addEventListener('afterprint', back);
    root.classList.remove('dark');
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
};

const SUB = 'text-gray-600 dark:text-zinc-400';
const TITLE = 'text-[18px] font-extrabold tracking-[-0.02em]';
const block = 'break-inside-avoid';
const Box = ({ className, ...rest }) => <Card className={cn('p-5 sm:p-6', block, className)} {...rest} />;

/* The whole report in one look: the sentence, and out of a hundred questions how many Newbi had something for. */
const Hero = ({ r }) => {
    const { share, about } = askFound(r);
    const words = askHeadline(r).split(/(\d[\d,]*%?)/);
    return (
        <section className={cn('relative isolate overflow-hidden rounded-[1.75rem] bg-[#0b0d10] p-6 text-white [print-color-adjust:exact] dark:ring-1 dark:ring-inset dark:ring-white/10 sm:p-9', block)}>
            <div aria-hidden="true" className="absolute inset-0 -z-10 [print-color-adjust:exact]" style={{ background: 'radial-gradient(55% 90% at 100% 0%, rgba(57,255,20,0.22), transparent 70%), radial-gradient(50% 80% at 0% 100%, rgba(255,79,139,0.18), transparent 70%)' }} />
            <div className={cn('grid items-center gap-8', about > 0 && 'md:grid-cols-[1fr_210px] lg:gap-14')}>
                <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-white/70">Ask Newbi · {period(r.from, r.to)}</p>
                    <h2 className="mt-3 text-balance text-[30px] font-extrabold leading-[1.15] tracking-[-0.03em] sm:text-[44px]">{words.map((w, i) => (i % 2 ? <span key={i} className="whitespace-nowrap text-neon-green">{w}</span> : w))}</h2>
                </div>
                {about > 0 && (
                    <figure className="flex items-center gap-5 md:block">
                        <HundredDots lit={share} label={`${share} of 100 dots lit`} className="w-28 shrink-0 md:w-full" />
                        <figcaption className="text-[14px] leading-snug text-white/75 md:mt-4">Out of every 100 questions, <b className="font-extrabold text-white">{share}</b> found something. The rest are shows to add.</figcaption>
                    </figure>
                )}
            </div>
        </section>
    );
};

const Stat = ({ label, value, hint, pct, good }) => (
    <div className="min-w-0 bg-white p-5 dark:bg-[#111316] sm:p-6">
        <p className={cn('text-[14px] font-semibold', SUB)}>{label}</p>
        <p className="mt-1 truncate text-[28px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[34px]">{value}</p>
        {pct === undefined ? hint && <p className={cn('mt-1 text-[13px]', SUB)}>{hint}</p> : <Change pct={pct} good={good} />}
    </div>
);

/* What people wanted and Newbi didn't have: the most useful list here, so it reads like one. */
const ToAdd = ({ items }) => (
    <Box>
        <h2 className={TITLE}>Add these next</h2>
        <p className={cn('mt-1 text-[14px]', SUB)}>People asked, and nothing on Newbi answered.</p>
        {items.length ? (
            <ol className="mt-5 space-y-3.5">
                {items.slice(0, 8).map((m, i) => (
                    <li key={m.text} className="flex items-baseline gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-full bg-gray-950 text-[13px] font-bold text-white [print-color-adjust:exact] dark:bg-white dark:text-black">{i + 1}</span>
                        <span className={cn('min-w-0 flex-1 break-words font-extrabold leading-snug tracking-[-0.02em] first-letter:uppercase', i < 3 ? 'text-[20px]' : 'text-[16px]')}>{m.text}</span>
                        <span className={cn('shrink-0 text-[14px]', SUB)}>{number(m.n)} {m.n === 1 ? 'time' : 'times'}</span>
                    </li>
                ))}
            </ol>
        ) : <p className="mt-5 text-[16px] font-bold">Nothing missing. Everything they asked for was there.</p>}
    </Box>
);

const Journey = ({ steps }) => (
    <Swipe inCard label="From asking to booking" item="max-sm:[&>*]:w-[56%]" className="sm:grid sm:grid-cols-4 sm:gap-2">
        {steps.map((s, i) => (
            <div key={s.key} className={cn('rounded-2xl bg-black/[0.035] p-4 [print-color-adjust:exact] dark:bg-white/[0.05] lg:p-5', i === steps.length - 1 && 'bg-emerald-500/[0.12] dark:bg-neon-green/[0.1]')}>
                <span className="block text-[14px] font-semibold leading-snug text-gray-600 dark:text-zinc-300 sm:min-h-[2.5rem]">{s.label}</span>
                <span className="mt-0.5 block text-[24px] font-extrabold leading-tight tracking-[-0.03em] lg:text-[30px]">{number(s.value)}</span>
                <span className="mt-2 block text-[14px] text-gray-600 dark:text-zinc-300">{s.hint}</span>
            </div>
        ))}
    </Swipe>
);

const rows = (list) => list.map((x, i) => ({ name: x.name, value: x.n, tag: i === 0 && list.length > 1 ? 'Most' : '' }));

/* What the questions were about, one way at a time; on paper, all of them. */
const About = ({ r }) => {
    const lists = [['types', 'Kinds of show'], ['cities', 'Cities'], ['when', 'Days'], ['budgets', 'Budget'], ['moods', 'Mood'], ['kinds', 'Besides shows']].filter(([k]) => r[k].length);
    const [picked, setPicked] = useState('');
    if (!lists.length) return null;
    const at = lists.some(([k]) => k === picked) ? picked : lists[0][0];
    return (
        <Box>
            <h2 className={TITLE}>What they asked about</h2>
            {lists.length > 1 && <div className="print-hidden -mx-5 mt-4 overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-6 sm:px-6"><SegmentedTabs value={at} onChange={setPicked} items={lists.map(([value, label]) => ({ value, label }))} /></div>}
            {lists.map(([k, label]) => <div key={k} className={cn('mt-6', k !== at && 'hidden print:block')}><p className="mb-3 hidden text-[15px] font-bold print:block">{label}</p><RankBars key={k} rows={rows(r[k])} /></div>)}
        </Box>
    );
};

const Lines = ({ items }) => (
    <dl className="mt-2 divide-y divide-black/[0.06] dark:divide-white/[0.07]">
        {items.map(([label, value, hint]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-[15px] text-gray-600 dark:text-zinc-300">{label}{hint && <span className={cn('block text-[13px]', SUB)}>{hint}</span>}</dt>
                <dd className="text-[17px] font-extrabold tabular-nums">{value}</dd>
            </div>
        ))}
    </dl>
);

const WHY = { rules: 'Tried to change its rules', writing: 'Wanted writing or translating', code: 'Wanted code', homework: 'Homework or sums', other: 'Something else' };
const BY = { vercel: 'Vercel AI Gateway', cloudflare: 'Cloudflare', gemini: 'Gemini, free', openrouter: 'OpenRouter, free', app: 'The app itself, no AI' };
/* Of every question that got an answer, how many cost nothing. 'rules': refused before any AI was asked. */
const withoutAi = (by) => { const all = Object.values(by).reduce((a, b) => a + b, 0); return all ? Math.round((((by.app || 0) + (by.rules || 0)) / all) * 100) : 0; };
const named = (map, names) => Object.entries(map).filter(([k]) => names[k]).map(([k, n]) => ({ name: names[k], n })).sort((a, b) => b.n - a.n);

const Misuse = ({ r }) => {
    const n = r.totals.off;
    return (
        <Box>
            <h2 className={TITLE}>{n ? `${number(n)} ${n === 1 ? 'question wasn’t' : 'questions weren’t'} about Newbi` : 'No one tried to misuse it'}</h2>
            <p className={cn('mt-1 text-[14px]', SUB)}>{n ? `All refused. ${r.totals.paused ? `${number(r.totals.paused)} ${r.totals.paused === 1 ? 'person was' : 'people were'} paused for the day after four.` : 'Four in a day pauses someone until tomorrow.'}` : 'Essays, code and homework are refused here.'}</p>
            {n > 0 && (
                <div className="mt-6 grid gap-7 md:grid-cols-2 md:gap-10">
                    <RankBars rows={named(r.why, WHY).map(x => ({ name: x.name, value: x.n }))} />
                    <ul className="space-y-2.5">
                        {r.misuse.slice(0, 6).map(m => <li key={m.text} className="w-fit max-w-full break-words rounded-[18px_18px_18px_4px] bg-black/[0.045] px-4 py-2.5 text-[15px] leading-snug [print-color-adjust:exact] dark:bg-white/[0.07]">{m.text}{m.n > 1 && <span className={cn('ml-2 whitespace-nowrap text-[13px] font-bold', SUB)}>{number(m.n)} times</span>}</li>)}
                    </ul>
                </div>
            )}
        </Box>
    );
};

const Report = ({ r }) => {
    const x = r.totals;
    const series = askSeries(r);
    const highlights = askHighlights(r);
    const hours = r.hours.map(h => ({ date: `h${h.hour}`, name: `${hourName(h.hour)} to ${hourName((h.hour + 1) % 24)}`, tick: hourName(h.hour), value: h.n }));
    const say = n => `${number(n)} ${n === 1 ? 'question' : 'questions'}`;
    const votes = (r.votes.up || 0) + (r.votes.down || 0);
    return (
        <div className="space-y-5">
            <style>{'@media print { @page { margin: 11mm; } html, body, #root, #root div:has(> main), main { background: #fff !important; } .fixed { display: none !important; } }'}</style>
            <Hero r={r} />
            <div className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-[1.5rem] border border-black/[0.06] bg-black/[0.06] dark:border-white/[0.08] dark:bg-white/[0.08] lg:grid-cols-4', block)}>
                <Stat label="Questions" value={number(x.asked)} pct={askChange(x.asked, r.was.asked)} good="up" hint="Asked in the chat" />
                <Stat label="People" value={number(x.people)} pct={askChange(x.people, r.was.people)} good="up" hint="Counted once a day" />
                <Stat label="Cards opened" value={number(r.taps.open)} pct={askChange(r.taps.open || 0, r.was.open)} good="up" hint="From an answer" />
                <Stat label="Time to answer" value={x.seconds ? `${x.seconds} s` : '–'} pct={x.seconds ? askChange(x.seconds, r.was.seconds) : undefined} good="down" hint="On average" />
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
                <ToAdd items={r.missing} />
                <Box><h2 className={TITLE}>Asked the most</h2><p className={cn('mb-5 mt-1 text-[14px]', SUB)}>The same question in other words counts as one.</p>{r.top.length ? <RankBars rows={r.top.map(t => ({ name: t.text, value: t.n }))} /> : <p className={SUB}>Nothing yet.</p>}</Box>
            </div>

            <Box><h2 className={cn('mb-4', TITLE)}>From asking to booking</h2><Journey steps={askSteps(r)} /></Box>

            {highlights.length > 0 && (
                <section className={block}>
                    <Heading>What stood out</Heading>
                    <Swipe label="What stood out" className={cn('sm:grid sm:grid-cols-2 sm:gap-3', { 1: 'sm:grid-cols-1', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' }[highlights.length])}>
                        {highlights.map(h => <Card key={h.id} className="p-5"><p className="break-words text-[17px] font-extrabold leading-snug tracking-[-0.02em]">{h.title}</p><p className="mt-2 text-[15px] leading-snug text-gray-600 dark:text-zinc-300">{h.text}</p></Card>)}
                    </Swipe>
                </section>
            )}

            <Box><h2 className={cn('mb-7', TITLE)}>Questions, {series.unit} by {series.unit}</h2><DayChart points={series.points} say={say} label={`Questions, ${series.unit} by ${series.unit}`} /></Box>

            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <About r={r} />
                <Box><h2 className={TITLE}>What they did next</h2><Lines items={[['Tapped Book now', number(r.taps.book)], ['Said they’re going', number(r.taps['tap-going'])], ['Started a squad', number(r.taps['tap-squad'])], ['Followed someone', number(r.taps['tap-follow'])], ...(votes ? [['Said “Spot on”', `${Math.round(((r.votes.up || 0) / votes) * 100)}%`, `Of ${number(votes)} who said`]] : []), ['Asked about their own things', number(x.alone), 'Answered on their phone']]} /></Box>
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <Box><h2 className={cn('mb-7', TITLE)}>When in the day</h2><DayChart points={hours} say={say} label="Questions by hour, India time" /></Box>
                <Box><h2 className={TITLE}>Who answered</h2><p className={cn('mb-5 mt-1 text-[14px]', SUB)}>{withoutAi(r.by)}% of questions used no AI.</p><RankBars rows={named(r.by, BY).map(b => ({ name: b.name, value: b.n }))} /><Lines items={[['Hit today’s limit', number(r.limited.day)], ['Asked too fast', number(r.limited.burst)]]} /></Box>
            </div>

            <Misuse r={r} />

            <p className={cn('text-[13px] leading-relaxed', SUB)}>This never says who asked. Emails, phone numbers, links and @handles are taken out of the words, and questions are deleted 90 days after they were last asked.</p>
            <div className="print-hidden"><Button onClick={savePdf}><Printer size={16} /> Save this page as PDF</Button></div>
        </div>
    );
};

const AskNewbiReport = () => {
    const [days, setDays] = useState(30);
    const [state, setState] = useState({ report: null, error: '', busy: true });
    const get = useCallback(async (span) => {
        setState(s => ({ ...s, busy: true, error: '' }));
        const r = await load(span);
        setState(s => ({ report: r.report || s.report, error: r.error || '', busy: false }));
    }, []);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { get(days); }, [days, get]);
    const { report: r, error, busy } = state;
    return (
        <AdminCommunityHubLayout hideTabs studioHeader={{ title: 'Ask Newbi', icon: MessageCircle, description: 'What people ask the app’s chat, and what they don’t find' }}
            action={<div className="print-hidden"><SegmentedTabs value={String(days)} onChange={v => setDays(Number(v))} items={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']].map(([value, label]) => ({ value, label }))} /></div>}>
            {error && <Card className="mb-4 flex items-center justify-between gap-3 p-4 text-[14px] font-semibold text-red-700 dark:text-red-300"><span>{error}</span><Button onClick={() => get(days)}>Try again</Button></Card>}
            {!r ? !error && <Card className={cn('p-10 text-center text-[14px]', SUB)}>Loading the report…</Card>
                : !r.totals.asked && !r.totals.alone ? <Card><EmptyState icon={MessageCircle} title="No questions yet" description="Once people ask Newbi something, what they ask shows up here." /></Card>
                    : <div className={cn('transition-opacity', busy && 'opacity-60')}><Report key={r.days} r={r} /></div>}
        </AdminCommunityHubLayout>
    );
};

export default AskNewbiReport;
