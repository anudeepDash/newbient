import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../../lib/utils';
import { SURFACE, SegmentedTabs } from '../ui';

/*
 * The dashboard's chart: one measure at a time, one colour. Hover, tap or tab to a bar
 * for its exact numbers; a screen reader gets the same as a table.
 * views: [{ id, label, title, total, note, to, link, bars, say, say2 }]
 */
const niceMax = (max) => {
    if (!(max > 0)) return 4;
    const pow = 10 ** Math.floor(Math.log10(max));
    const step = [1, 2, 4, 6, 8, 10].find(s => s * pow >= max) * pow;
    return Math.max(4, step);
};
const short = (n) => (n >= 1e7 ? `${+(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `${+(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}k` : String(Math.round(n)));

const Bars = ({ bars, say, say2 }) => {
    const [at, setAt] = useState(null);
    const max = niceMax(Math.max(...bars.map(b => b.value)));
    const on = at === null ? null : bars[at];
    return (
        <div className="flex min-h-[220px] flex-1 flex-col">
            <div className="flex flex-1 gap-3">
                <div aria-hidden="true" className="flex w-9 shrink-0 flex-col justify-between text-right text-[12px] tabular-nums text-gray-500 dark:text-zinc-400">
                    {[max, max / 2, 0].map(t => <span key={t} className="leading-none">{short(t)}</span>)}
                </div>
                <div className="relative min-w-0 flex-1" onPointerLeave={() => setAt(null)}>
                    {[0, 50, 100].map(y => <span key={y} aria-hidden="true" className={cn('absolute inset-x-0 border-t', y === 100 ? 'border-black/20 dark:border-white/25' : 'border-black/[0.07] dark:border-white/[0.08]')} style={{ top: `${y}%` }} />)}
                    <div className="absolute inset-0 flex items-end">
                        {bars.map((b, i) => (
                            <button
                                key={b.key}
                                type="button"
                                aria-label={`${b.full}: ${say(b)}`}
                                onPointerEnter={() => setAt(i)}
                                onFocus={() => setAt(i)}
                                onBlur={() => setAt(null)}
                                onClick={() => setAt(i)}
                                className="flex h-full min-w-0 flex-1 items-end justify-center outline-none"
                            >
                                <span className={cn('w-[58%] max-w-[26px] rounded-t-[4px] bg-[#059669] transition-opacity dark:bg-[#16a34a]', at !== null && at !== i && 'opacity-40')} style={{ height: b.value > 0 ? `max(3px, ${(b.value / max) * 100}%)` : 0 }} />
                            </button>
                        ))}
                    </div>
                    {on && (
                        <div aria-hidden="true" className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded-xl bg-gray-950 px-3 py-2 text-[13px] text-white shadow-lg dark:bg-white dark:text-black" style={{ left: `${((at + 0.5) / bars.length) * 100}%`, transform: `translateX(-${((at + 0.5) / bars.length) * 100}%)` }}>
                            <p className="font-medium opacity-75">{on.full}</p>
                            <p className="text-[15px] font-bold tabular-nums">{say(on)}</p>
                            {say2 && on.value > 0 && <p className="font-medium tabular-nums opacity-75">{say2(on)}</p>}
                        </div>
                    )}
                </div>
            </div>
            <div aria-hidden="true" className="mt-2 flex pl-12 text-[12px] tabular-nums text-gray-500 dark:text-zinc-400">
                {bars.map((b, i) => <span key={b.key} className={cn('min-w-0 flex-1 text-center', at === i && 'font-bold text-gray-950 dark:text-white')}>{b.label}</span>)}
            </div>
        </div>
    );
};

const SalesCard = ({ views, className }) => {
    const [picked, setPicked] = useState(views[0].id);
    const view = views.find(v => v.id === picked) || views[0];
    return (
        <section aria-label="Sales" className={cn(SURFACE, 'flex min-w-0 flex-col p-5 sm:p-7', className)}>
            <div className="mb-7 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
                <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-gray-600 dark:text-zinc-400">{view.title}</p>
                    <p className="mt-1 text-[40px] font-extrabold leading-none tracking-[-0.04em] sm:text-[52px]">{view.total}</p>
                    <p className="mt-2 text-[14px] text-gray-600 dark:text-zinc-400">{view.note} <Link to={view.to} className="whitespace-nowrap font-bold text-gray-950 underline decoration-black/25 underline-offset-4 hover:decoration-current dark:text-white dark:decoration-white/30">{view.link}</Link></p>
                </div>
                {views.length > 1 && <SegmentedTabs value={view.id} onChange={setPicked} items={views.map(v => ({ value: v.id, label: v.label }))} />}
            </div>
            <Bars key={view.id} bars={view.bars} say={view.say} say2={view.say2} />
        </section>
    );
};

export default SalesCard;
