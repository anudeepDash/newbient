import React from 'react';
import { useSearchParams } from 'react-router-dom';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import { Button, Card, Select } from '../../../components/admin/ui';
import { AD_PLATFORMS, adTotals, adsByCampaign, adsByDay, countWords, explainAds, fillDays, previousReport, resultWord, rupees } from '../../../lib/clientDashboard';
import { Big, DayBars, Empty, Heading, day, number } from '../parts';

const Ads = ({ view }) => {
    const [params, setParams] = useSearchParams();
    const r = view.reports.find(x => x.id === params.get('report')) || view.reports[0];
    if (!r) return <Empty icon="ads" title="No reports yet">Your first ads report will show here, in plain words.</Empty>;
    const t = adTotals(r);
    const days = adsByDay(r);
    const campaigns = adsByCampaign(r);
    const lines = explainAds(r, previousReport(view.reports, r), { brief: true });
    const metric = t.results ? 'results' : 'clicks';
    const word = t.results ? resultWord(r) : 'clicks';
    return (
        <div className="space-y-8">
            {view.reports.length > 1 && <Select label="Report" value={r.id} onChange={(id) => setParams({ report: id }, { replace: true })} options={view.reports.map(x => ({ value: x.id, label: `${x.title} · ${day(x.from)} to ${day(x.to)}` }))} className="w-full" />}
            <Card className="p-5">
                <h1 className="text-[20px] font-extrabold tracking-tight">{r.title}</h1>
                <p className="text-[14px] text-gray-500 dark:text-zinc-400">{[AD_PLATFORMS[r.platform], `${day(r.from)} to ${day(r.to)}`].filter(Boolean).join(' · ')}</p>
                <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
                    <Big value={rupees(t.spend)} label="spent" />
                    <Big value={countWords(t.reach || t.impressions)} label={t.reach ? 'people saw the ads' : 'times shown'} />
                    {t.clicks > 0 && <Big value={countWords(t.clicks)} label={t.clicks === 1 ? 'tap on the ads' : 'taps on the ads'} hint={`${rupees(t.costPerClick)} each`} />}
                    {t.results > 0 && <Big value={countWords(t.results)} label={resultWord(r, t.results)} hint={`${rupees(t.costPerResult)} each`} />}
                </div>
                {(lines.length > 0 || r.note) && (
                    <div className="mt-5 space-y-2 border-t border-black/[0.06] pt-4 text-[15px] leading-relaxed dark:border-white/[0.07]">
                        {lines.map(s => <p key={s} className="font-semibold">{s}</p>)}
                        {r.note && <p className="whitespace-pre-line text-gray-600 dark:text-zinc-300">{r.note}</p>}
                    </div>
                )}
            </Card>
            {days.length > 1 && t[metric] > 0 && (
                <section>
                    <Heading>{word.charAt(0).toUpperCase() + word.slice(1)} each day</Heading>
                    <Card className="p-5"><DayBars data={fillDays(days, metric)} format={number} label={word} /></Card>
                </section>
            )}
            {(campaigns.length > 1 || r.link) && (
                <Card>
                    <details className="group">
                        <summary className="flex h-14 cursor-pointer list-none items-center justify-between px-5 text-[15px] font-bold [&::-webkit-details-marker]:hidden">More detail <ChevronDown size={18} className="text-gray-400 transition-transform group-open:rotate-180" /></summary>
                        <div className="divide-y divide-black/[0.05] border-t border-black/[0.05] px-5 dark:divide-white/[0.06] dark:border-white/[0.06]">
                            {campaigns.map(c => (
                                <div key={c.campaign} className="flex items-center justify-between gap-4 py-4">
                                    <span className="min-w-0"><span className="block break-words text-[15px] font-semibold">{c.campaign}</span><span className="block text-[14px] text-gray-500 dark:text-zinc-400">{c.results ? `${countWords(c.results)} ${resultWord(r, c.results)}, ${rupees(c.spend / c.results)} each` : `${countWords(c.clicks)} clicks`}</span></span>
                                    <span className="shrink-0 text-[16px] font-bold tabular-nums">{rupees(c.spend)}</span>
                                </div>
                            ))}
                            {r.link && <div className="py-4"><Button as="a" href={r.link} target="_blank" rel="noopener noreferrer">Open the full report</Button></div>}
                        </div>
                    </details>
                </Card>
            )}
        </div>
    );
};

export default Ads;
