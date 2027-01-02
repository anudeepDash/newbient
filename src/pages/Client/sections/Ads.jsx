import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Download from '../../../icons/download';
import ChevronRight from '../../../icons/chevron-right';
import { cn } from '../../../lib/utils';
import { Button, Card, SegmentedTabs } from '../../../components/admin/ui';
import { Spinner } from '../../../components/admin/campaigns/parts';
import { formatBytes } from '../../../components/admin/uploads/UploadKit';
import {
    AD_BREAKDOWNS, AD_EXTRAS, AD_PLATFORMS, adFunnel, adGoals, adHeadline, adHighlights, adMetric, adSeries, adTotals, adsByCampaign, campaignNames, compareAds, countWords,
    hasAdNumbers, previousReport, resultWord, rupees,
} from '../../../lib/clientDashboard';
import { Empty, Heading, day, downloadFile, number, period, Swipe } from '../parts';
import { RankBars } from '../charts';
import { Highlights, KeepCopy, ReportHero, ReportTitle, Series, Stats, block } from '../report';
import { Tile } from '../icons';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The finished reports the team added, to download. */
const ReportFiles = ({ files }) => {
    const [busy, setBusy] = useState('');
    const save = async (f) => { setBusy(f.id); await downloadFile(f, f.name); setBusy(''); };
    return (
        <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
            {files.map(f => (
                <div key={f.id} className="flex items-center gap-3.5 p-4">
                    <Tile name="proposal" />
                    <span className="min-w-0 flex-1"><span className="block break-words text-[16px] font-bold">{f.name}</span><span className="block text-[14px] text-gray-500 dark:text-zinc-400">{['Full report', formatBytes(f.size)].filter(Boolean).join(' · ')}</span></span>
                    <Button onClick={() => save(f)} disabled={busy === f.id} aria-label={`Download ${f.name}`}>{busy === f.id ? <Spinner /> : <Download size={16} />} <span className="hidden sm:inline">Download</span></Button>
                </div>
            ))}
        </Card>
    );
};

const OF = { impressions: 'views', clicks: 'clicks', landingViews: 'visits', carts: 'carts', checkouts: 'checkouts' };
/* Each step from seeing an ad to buying, with how many carried on. Not drawn to scale: the last steps would be too small to see. */
const Journey = ({ steps }) => (
    <Swipe inCard label="Steps, from first to last" item="max-sm:[&>*]:w-[42%]" className="sm:grid sm:grid-flow-col sm:gap-2 sm:[grid-auto-columns:minmax(0,1fr)]">
        {steps.map((s, i) => {
            const before = steps[i - 1];
            const oneIn = before ? before.value / s.value : 0;
            return (
                <div key={s.key} className={cn('rounded-2xl bg-black/[0.035] p-4 [print-color-adjust:exact] dark:bg-white/[0.05] lg:p-5', i === steps.length - 1 && 'bg-emerald-500/[0.12] dark:bg-neon-green/[0.1]')}>
                    <span className="min-w-0"><span className="block text-[14px] font-semibold text-gray-600 dark:text-zinc-300">{s.label}</span><span className="mt-0.5 block text-[24px] font-extrabold leading-tight tracking-[-0.03em] lg:text-[28px]">{countWords(s.value)}</span></span>
                    <span className="mt-2 block text-[14px] text-gray-600 dark:text-zinc-300">{!before ? 'The start' : oneIn < 1.95 ? `${Math.round(100 / oneIn)}% of ${OF[before.key]}` : `1 in every ${number(Math.round(oneIn))} ${OF[before.key]}`}</span>
                </div>
            );
        })}
    </Swipe>
);

/* ₹1 in, and what came back, to scale. */
const MoneyBack = ({ totals: t }) => {
    const top = Math.max(1, t.returnPerRupee);
    return (
        <Card className={cn('p-5 sm:p-6', block)}>
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">What the money did</h2>
            <p className="mt-1 text-[14px] text-gray-500 dark:text-zinc-400">{rupees(t.spend)} on ads brought {rupees(t.value)} in sales.</p>
            {[['You put in', 1, 'bg-gray-400 dark:bg-zinc-500'], ['Sales that came back', t.returnPerRupee, 'bg-[#059669] dark:bg-[#16a34a]']].map(([label, v, fill]) => (
                <div key={label} className="mt-5">
                    <p className="flex items-baseline justify-between gap-3"><span className="text-[14px] font-semibold">{label}</span><span className="text-[22px] font-extrabold tracking-[-0.02em]">{rupees(v)}</span></p>
                    <span aria-hidden="true" className="mt-1.5 block h-5"><span className={cn('block h-full rounded-r-[4px] [print-color-adjust:exact]', fill)} style={{ width: `${(v / top) * 100}%` }} /></span>
                </div>
            ))}
        </Card>
    );
};

/* Campaigns that were after different things: each kind of result with its own price. */
const Goals = ({ goals }) => (
    <section className={block}>
        <Heading>What the ads brought</Heading>
        <Swipe label="What the ads brought" className={cn('sm:grid sm:grid-cols-2 sm:gap-3', { 1: 'sm:grid-cols-1', 2: '', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' }[goals.length] ?? 'lg:grid-cols-3')}>
            {goals.map(g => (
                <Card key={g.kind} className="p-5 sm:p-6">
                    <p className="text-[30px] font-extrabold leading-none tracking-[-0.03em] sm:text-[36px]">{countWords(g.results)}</p>
                    <p className="mt-1.5 text-[16px] font-bold">{cap(g.kind)}</p>
                    <p className="mt-3 text-[15px] text-gray-600 dark:text-zinc-300"><b className="font-extrabold text-gray-900 dark:text-white">{rupees(g.cost)}</b> each</p>
                    <p className="text-[14px] text-gray-500 dark:text-zinc-400">From {g.campaigns} {g.campaigns === 1 ? 'campaign' : 'campaigns'} made for this, {rupees(g.spend)} spent</p>
                </Card>
            ))}
        </Swipe>
    </section>
);

const Compare = ({ report, metric: m }) => {
    const campaigns = adsByCampaign(report);
    const labels = campaignNames(campaigns.map(c => c.campaign));
    const mixed = adGoals(report).length > 0;
    const lists = {
        campaign: campaigns.map(c => {
            const { name, started } = labels.get(c.campaign);
            // Campaigns with their own goals say what they were after.
            const goal = mixed && c.kind && c.results > 0 && c.kind !== 'link clicks' ? `${countWords(c.results)} ${c.kind}, ${rupees(c.spend / c.results)} each` : '';
            return { ...c, id: c.campaign, name, more: [goal, started ? `started ${day(started)}` : ''] };
        }),
        ...report.breakdowns,
    };
    const keys = Object.keys(lists).filter(k => lists[k]?.length > 1 && lists[k].some(r => r[m.key] > 0));
    const [picked, setPicked] = useState('');
    if (!keys.length) return null;
    const at = keys.includes(picked) ? picked : keys[0];
    const label = (k) => AD_BREAKDOWNS[k]?.label || 'Campaigns';
    const rows = (k) => {
        const list = [...lists[k]].sort((a, b) => (k === 'age' ? a.name.localeCompare(b.name) : b[m.key] - a[m.key]));
        const most = Math.max(...list.map(r => r[m.key]));
        return list.map(r => ({ id: r.id || r.name, name: r.name, value: r[m.key], tag: r[m.key] === most ? 'Most' : '', hint: [r.spend ? `${rupees(r.spend)} spent` : '', r.spend && r[m.key] && !r.more?.[0] ? `${rupees(r.spend / r[m.key])} for each ${m.one}` : '', ...(r.more || [])].filter(Boolean).join(' · ') }));
    };
    return (
        <Card className={cn('p-5 sm:p-6', block)}>
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">Where the {m.word} came from</h2>
            {keys.length > 1 && <div className="print-hidden -mx-5 mt-4 overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-6 sm:px-6"><SegmentedTabs value={at} onChange={setPicked} items={keys.map(k => ({ value: k, label: label(k) }))} /></div>}
            {/* On paper every split is there, one after another. */}
            {keys.map(k => <div key={k} className={cn('mt-6', k !== at && 'hidden print:block')}><p className="mb-3 hidden text-[15px] font-bold print:block">{label(k)}</p><RankBars rows={rows(k)} /></div>)}
        </Card>
    );
};

const OneReport = ({ report: r, previous }) => {
    const t = adTotals(r);
    const m = adMetric(r);
    const change = compareAds(r, previous);
    // Clicks are already counted for the whole report.
    const goals = adGoals(r).filter(g => g.kind !== 'link clicks');
    const highlights = adHighlights(r);
    const funnel = adFunnel(r);
    const extras = Object.entries(r.extras || {}).filter(([k, n]) => n > 0 && !funnel.some(s => s.key === k));
    const measures = [
        t.results > 0 && { value: 'results', label: cap(resultWord(r)), say: (n) => `${number(n)} ${resultWord(r, n)}` },
        t.clicks > 0 && { value: 'clicks', label: 'Clicks', say: (n) => `${number(n)} ${n === 1 ? 'click' : 'clicks'}` },
        t.impressions > 0 && { value: 'impressions', label: 'Times shown', say: (n) => `Shown ${number(n)} times` },
        t.spend > 0 && { value: 'spend', label: 'Spent', say: rupees, money: true },
    ].filter(Boolean);
    const rate = m.key === 'results' && t.clicks > t.results ? Math.round((t.results / t.clicks) * 100) : 0;
    const stats = [
        t.spend > 0 && { label: 'Spent on ads', value: rupees(t.spend), pct: change.spend },
        t.costPerResult && { label: `Cost of each ${resultWord(r, 1)}`, value: rupees(t.costPerResult), pct: change.costPerResult, good: 'down' },
        t.clicks > 0 && t.results > 0 && { label: 'Clicks', value: countWords(t.clicks), pct: change.clicks, good: 'up' },
        t.costPerClick && { label: 'Cost of each click', value: rupees(t.costPerClick), pct: change.costPerClick, good: 'down' },
    ].filter(Boolean);
    const plan = (r.next || '').split('\n').map(s => s.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
    return (
        <div className="space-y-5">
            <ReportHero
                kicker={[AD_PLATFORMS[r.platform], period(r.from, r.to)].join(' · ')}
                headline={adHeadline(r)}
                lit={rate < 90 ? rate : 0}
                caption={<>Out of every 100 clicks, about <b className="font-extrabold text-white">{rate}</b> {rate === 1 ? 'turned into one of the' : 'turned into'} {m.word}.</>}
            />
            <Stats items={stats} />

            {goals.length > 0 && <Goals goals={goals} />}

            {(r.note || plan.length > 0) && (
                <Card className={cn('grid gap-6 p-5 sm:p-6', r.note && plan.length > 0 && 'md:grid-cols-2 md:gap-10', block)}>
                    {r.note && <div><h2 className="text-[18px] font-extrabold tracking-[-0.02em]">What we think</h2><p className="mt-3 whitespace-pre-line text-[16px] leading-relaxed text-gray-700 dark:text-zinc-200">{r.note}</p></div>}
                    {plan.length > 0 && <div><h2 className="text-[18px] font-extrabold tracking-[-0.02em]">What we’ll do next</h2><ol className="mt-3 space-y-2.5">{plan.map((s, i) => <li key={s} className="flex gap-3 text-[16px] leading-snug"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-950 [print-color-adjust:exact] text-[13px] font-bold text-white dark:bg-white dark:text-black">{i + 1}</span>{s}</li>)}</ol></div>}
                </Card>
            )}

            {funnel.length > 1 && <Card className={cn('p-5 sm:p-6', block)}><h2 className="mb-4 text-[18px] font-extrabold tracking-[-0.02em]">How views turned into {funnel[funnel.length - 1].key === 'results' ? resultWord(r) : funnel[funnel.length - 1].label.toLowerCase()}</h2><Journey steps={funnel} /></Card>}

            <Series measures={measures} read={(key) => adSeries(r, key)} />
            <Highlights items={highlights} />

            <div className={cn('grid grid-cols-[minmax(0,1fr)] items-start gap-5', (t.returnPerRupee || extras.length > 0) && 'lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]')}>
                <Compare report={r} metric={m} />
                <div className="grid gap-5 empty:hidden">
                    {t.returnPerRupee && <MoneyBack totals={t} />}
                    {extras.length > 0 && <Card className={cn('p-5 sm:p-6', block)}><h2 className="text-[18px] font-extrabold tracking-[-0.02em]">People also did this</h2><dl className="mt-2 divide-y divide-black/[0.06] dark:divide-white/[0.07]">{extras.map(([k, n]) => <div key={k} className="flex items-baseline justify-between gap-4 py-3"><dt className="text-[15px] text-gray-600 dark:text-zinc-300">{cap(AD_EXTRAS[k])}</dt><dd className="text-[17px] font-extrabold tabular-nums">{countWords(n)}</dd></div>)}</dl></Card>}
                </div>
            </div>
        </div>
    );
};

const Ads = ({ view }) => {
    const [params, setParams] = useSearchParams();
    const r = view.reports.find(x => x.id === params.get('report')) || view.reports[0];
    if (!r) return <Empty icon="ads" title="No reports yet">Your first ads report will show here, in plain words.</Empty>;
    const files = r.files || [];
    const numbers = hasAdNumbers(r);
    const canPrint = numbers && !view.me.preview;
    const others = view.reports.filter(x => x.id !== r.id);
    const open = (id) => { setParams({ report: id }); window.scrollTo({ top: 0 }); };
    return (
        <div className="space-y-6">
            <ReportTitle title={r.title} client={view.name} picker={others.length > 0 && { label: 'Report', value: r.id, onChange: open, options: view.reports.map(x => ({ value: x.id, label: `${x.title} · ${period(x.from, x.to)}` })) }} />
            {numbers ? <OneReport key={r.id} report={r} previous={previousReport(view.reports, r)} /> : (r.note || r.next) && <Card className="space-y-4 p-5 text-[16px] leading-relaxed sm:p-6">{[r.note, r.next].filter(Boolean).map(x => <p key={x} className="whitespace-pre-line">{x}</p>)}</Card>}
            {(files.length > 0 || r.link || canPrint) && (
                <KeepCopy canPrint={canPrint}>
                    {files.length > 0 && <ReportFiles files={files} />}
                    {r.link && <Button as="a" href={r.link} target="_blank" rel="noopener noreferrer" className={files.length ? 'mt-3' : ''}>Open the linked report</Button>}
                </KeepCopy>
            )}
            {others.length > 0 && (
                <section className="print-hidden pt-2">
                    <Heading>Earlier and other reports</Heading>
                    <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                        {others.map(x => {
                            const t = adTotals(x);
                            const m = adMetric(x);
                            return (
                                <button key={x.id} type="button" onClick={() => open(x.id)} className="flex min-h-[4.75rem] w-full items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                                    <span className="min-w-0 flex-1"><span className="block break-words text-[16px] font-bold leading-snug">{x.title}</span><span className="block text-[14px] text-gray-500 dark:text-zinc-400">{period(x.from, x.to)}</span></span>
                                    {hasAdNumbers(x) ? <span className="shrink-0 text-right"><span className="block text-[16px] font-extrabold tabular-nums">{countWords(m.total)} {m.word}</span><span className="block text-[14px] text-gray-500 dark:text-zinc-400">{rupees(t.spend)} spent</span></span> : <span className="shrink-0 text-[14px] text-gray-500 dark:text-zinc-400">File to download</span>}
                                    <ChevronRight size={18} className="shrink-0 text-gray-400" />
                                </button>
                            );
                        })}
                    </Card>
                </section>
            )}
        </div>
    );
};

export default Ads;
