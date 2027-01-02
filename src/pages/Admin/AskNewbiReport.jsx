import React, { useCallback, useEffect, useState } from 'react';
import AlertTriangle from '../../icons/alert-triangle';
import MessageCircle from '../../icons/message-circle';
import SearchX from '../../icons/search-x';
import Shield from '../../icons/shield';
import Users from '../../icons/users';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import { Button, Card, EmptyState, Panel, SegmentedTabs, StatTile } from '../../components/admin/ui';
import { auth } from '../../lib/firebase';
import { cn } from '../../lib/utils';

/*
 * /admin/ask-newbi: what people ask the app's chat (src/app/ask), what they want that Newbi
 * doesn't have, whether the answers are any use, and who is trying to use it for other
 * things. Counts and words only, never who asked (api/_lib/askReport.js).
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

const SUB = 'text-gray-600 dark:text-zinc-400';
const BAR = 'bg-emerald-600 dark:bg-emerald-400';
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const share = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : '0%');
const niceDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const hourName = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

/* A ranked list: the words, a thin bar for size, and the number. */
const Ranked = ({ items, empty, aside }) => {
    if (!items.length) return <p className={cn('py-6 text-center text-[14px]', SUB)}>{empty}</p>;
    const most = Math.max(...items.map(i => i.n));
    return (
        <ol className="space-y-3">
            {items.map(i => (
                <li key={i.name || i.text}>
                    <div className="flex items-baseline justify-between gap-4 text-[14px]">
                        <span className="min-w-0 break-words font-medium text-gray-900 dark:text-white">{i.name || i.text}{aside?.(i)}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-white">{num(i.n)}</span>
                    </div>
                    <div aria-hidden="true" className="mt-1.5 h-1.5"><div className={cn('h-full rounded-r-[4px]', BAR)} style={{ width: `${Math.max(2, (i.n / most) * 100)}%` }} /></div>
                </li>
            ))}
        </ol>
    );
};

/* One column for each day or hour. Point at, tap or tab to one for its number. */
const Columns = ({ items, label }) => {
    const [at, setAt] = useState(null);
    const most = Math.max(1, ...items.map(i => i.n));
    const on = at === null ? null : items[at];
    return (
        <div>
            <p aria-live="polite" className={cn('mb-3 min-h-[20px] text-[14px]', SUB)}>
                {on ? <><strong className="font-semibold text-gray-900 dark:text-white">{num(on.n)}</strong> · {on.name}</> : `Most in one ${label}: ${num(Math.max(...items.map(i => i.n)))}`}
            </p>
            <div className="flex h-36 items-end border-b border-black/10 dark:border-white/15" onMouseLeave={() => setAt(null)}>
                {items.map((i, n) => (
                    <button key={i.key} type="button" aria-label={`${i.name}: ${num(i.n)}`} onMouseEnter={() => setAt(n)} onFocus={() => setAt(n)} onClick={() => setAt(n)} className="group flex h-full min-w-0 flex-1 items-end px-px outline-none">
                        <span className={cn('block w-full rounded-t-[4px] transition-opacity', BAR, at !== null && at !== n && 'opacity-40')} style={{ height: i.n ? `${Math.max(3, (i.n / most) * 100)}%` : 0 }} />
                    </button>
                ))}
            </div>
            <div className={cn('mt-1.5 flex justify-between text-[12px]', SUB)}><span>{items[0]?.short}</span><span>{items[items.length - 1]?.short}</span></div>
        </div>
    );
};

const Facts = ({ rows }) => (
    <dl className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        {rows.map(([label, value, hint]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]">
                <dt className={SUB}>{label}{hint && <span className="block text-[12.5px]">{hint}</span>}</dt>
                <dd className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-white">{value}</dd>
            </div>
        ))}
    </dl>
);

const WHY = { rules: 'Tried to change its rules', writing: 'Wanted something written or translated', code: 'Code', homework: 'Homework or sums', other: 'Something else' };
const BY = { vercel: 'Vercel AI Gateway', cloudflare: 'Cloudflare', gemini: 'Gemini (free)', openrouter: 'OpenRouter (free)', app: 'The app’s own picks', rules: 'Refused with no AI used' };
const named = (map, names) => Object.entries(map).map(([k, n]) => ({ name: names[k] || k, n })).sort((a, b) => b.n - a.n);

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
    const x = r?.totals;
    const change = r && r.was.asked ? Math.round(((x.asked - r.was.asked) / r.was.asked) * 100) : null;

    return (
        <AdminCommunityHubLayout hideTabs studioHeader={{ title: 'Ask Newbi', icon: MessageCircle, description: 'What people ask the app’s chat, and what they don’t find' }}
            action={<SegmentedTabs value={String(days)} onChange={v => setDays(Number(v))} items={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']].map(([value, label]) => ({ value, label }))} />}>
            {error && <Card className="mb-4 flex items-center justify-between gap-3 p-4 text-[14px] font-semibold text-red-700 dark:text-red-300"><span>{error}</span><Button onClick={() => get(days)}>Try again</Button></Card>}
            {!r ? !error && <Card className={cn('p-10 text-center text-[14px]', SUB)}>Loading the report…</Card>
                : !x.asked && !x.alone ? <Card><EmptyState icon={MessageCircle} title="No questions yet" description="Once people ask Newbi something, what they ask shows up here." /></Card> : (
                    <div className={cn('space-y-5 transition-opacity', busy && 'opacity-60')}>
                        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                            <StatTile icon={MessageCircle} tone="green" label="Questions" value={num(x.asked)} hint={change === null ? 'Sent to the AI' : `${change >= 0 ? 'Up' : 'Down'} ${Math.abs(change)}% on the ${r.days} days before`} />
                            <StatTile icon={Users} tone="blue" label="People a day, added up" value={num(x.people)} hint={`${share(x.signedIn, x.asked)} of questions came from signed-in people`} />
                            <StatTile icon={SearchX} tone="amber" label="Asked for, not on Newbi" value={num(x.missed)} hint={`${share(x.missed, x.asked)} of questions`} />
                            <StatTile icon={Shield} tone="pink" label="Not about Newbi" value={num(x.off)} hint={x.paused ? `Refused. ${num(x.paused)} paused for the day` : 'Refused'} />
                        </div>

                        <div className="grid gap-5 lg:grid-cols-2">
                            <Panel title="Asked the most" hint="The same question in other words counts as one"><Ranked items={r.top} empty="Nothing yet." /></Panel>
                            <Panel title="Wanted, and not on Newbi" hint="Nothing listed answered these. Worth adding"><Ranked items={r.missing} empty="Everything asked for was found." /></Panel>
                        </div>

                        <div className="grid gap-5 lg:grid-cols-2">
                            <Panel title="Questions a day"><Columns label="day" items={r.series.map(s => ({ key: s.day, n: s.asked, name: niceDay(s.day), short: niceDay(s.day) }))} /></Panel>
                            <Panel title="When in the day" hint="India time"><Columns label="hour" items={r.hours.map(h => ({ key: h.hour, n: h.n, name: `${hourName(h.hour)} to ${hourName((h.hour + 1) % 24)}`, short: hourName(h.hour) }))} /></Panel>
                        </div>

                        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                            <Panel title="Kinds of show"><Ranked items={r.types} empty="No one has named a kind yet." /></Panel>
                            <Panel title="Cities" hint="Named in the question, or the one they’re in"><Ranked items={r.cities} empty="No cities yet." /></Panel>
                            <Panel title="Which days"><Ranked items={r.when} empty="No one has named a day yet." /></Panel>
                            <Panel title="Budget"><Ranked items={r.budgets} empty="No one has given a budget yet." /></Panel>
                            <Panel title="Mood"><Ranked items={r.moods} empty="No moods yet." /></Panel>
                            <Panel title="Besides shows"><Ranked items={r.kinds} empty="Only shows so far." /></Panel>
                        </div>

                        <div className="grid gap-5 lg:grid-cols-2">
                            <Panel title="Is it any use?" hint="What people did with the answers">
                                <Facts rows={[
                                    ['Opened something from an answer', num(r.taps.open)], ['Tapped Book now', num(r.taps.book)], ['Tapped I’m going', num(r.taps['tap-going'])],
                                    ['Started a squad', num(r.taps['tap-squad'])], ['Followed an artist or venue', num(r.taps['tap-follow'])],
                                    ['Said “Spot on”', num(r.votes.up)], ['Said “Not quite”', num(r.votes.down)],
                                    ['Asked about their own things', num(x.alone), 'Tickets, tasks, points: answered on their phone'],
                                ]} />
                            </Panel>
                            <Panel title="Who answered" hint={x.seconds ? `${x.seconds} seconds on average` : undefined}>
                                <Ranked items={named(r.by, BY)} empty="Nothing yet." />
                                <div className="mt-4"><Facts rows={[['Stopped: today’s limit used up', num(r.limited.day)], ['Stopped: too many at once', num(r.limited.burst)], ['Stopped: paused for misuse', num(r.limited.paused)]]} /></div>
                            </Panel>
                        </div>

                        <Panel title="Trying to use it for other things" hint="Each got the same short refusal. After 4 in a day, that person’s AI answers stop until tomorrow">
                            {r.misuse.length ? (
                                <div className="grid gap-6 lg:grid-cols-2">
                                    <Ranked items={named(r.why, WHY)} empty="None." />
                                    <ul className="space-y-2.5">
                                        {r.misuse.map(m => <li key={m.text} className="flex items-start gap-2.5 text-[14px]"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" /><span className="min-w-0 flex-1 break-words text-gray-900 dark:text-white">{m.text}</span><span className={cn('shrink-0 tabular-nums', SUB)}>{num(m.n)}</span></li>)}
                                    </ul>
                                </div>
                            ) : <p className={cn('py-4 text-[14px]', SUB)}>No one has tried.</p>}
                        </Panel>

                        <p className={cn('text-[13px] leading-relaxed', SUB)}>This never says who asked. Emails, phone numbers, links and @handles are taken out of the words, and questions are deleted 90 days after they were last asked.</p>
                    </div>
                )}
        </AdminCommunityHubLayout>
    );
};

export default AskNewbiReport;
