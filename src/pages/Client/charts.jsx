import React, { useState } from 'react';
import ArrowDown from '../../icons/arrow-down';
import ArrowUp from '../../icons/arrow-up';
import { cn } from '../../lib/utils';
import { day, dayMonth, number, period } from './parts';

/*
 * The dashboard's charts. One measure and one green at a time, so nothing needs a legend: the
 * title says what is shown. Bars are buttons, so every number can be reached by hover, tap or tab.
 */
const FILL = 'bg-[#059669] dark:bg-[#16a34a] [print-color-adjust:exact]';

const niceMax = (max) => {
    if (!(max > 0)) return 4;
    const pow = 10 ** Math.floor(Math.log10(max));
    return Math.max(4, [1, 2, 4, 6, 8, 10].find(s => s * pow >= max) * pow);
};
const short = (n) => (n >= 1e7 ? `${+(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `${+(n / 1e5).toFixed(1)}L` : n >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : n.toLocaleString('en-IN'));

/** One number over time. points: [{ date, end, value }], say: (n) => text, money: ₹ on the axis. A point can carry its own `name` and `tick` in place of its date. */
export const DayChart = ({ points, say = number, money, label, className }) => {
    const [at, setAt] = useState(null);
    if (!points?.length) return null;
    const max = niceMax(Math.max(...points.map(p => p.value)));
    const on = at === null ? null : points[at];
    const when = (p) => p.name || (p.end && p.end !== p.date ? period(p.date, p.end) : day(p.date));
    const count = Math.min(4, points.length);
    const ticks = [...new Set(Array.from({ length: count }, (_, i) => Math.round((i * (points.length - 1)) / Math.max(1, count - 1))))];
    const spot = (i) => ((i + 0.5) / points.length) * 100;
    return (
        <div role="group" aria-label={label} className={className}>
            <div className="flex h-44 gap-2 sm:h-56 sm:gap-3">
                <div aria-hidden="true" className="flex w-8 shrink-0 flex-col sm:w-10 justify-between text-right text-[12px] tabular-nums text-gray-500 dark:text-zinc-400">
                    {[max, max / 2, 0].map(t => <span key={t} className="leading-none">{money && t ? '₹' : ''}{short(t)}</span>)}
                </div>
                <div className="relative min-w-0 flex-1" onPointerLeave={() => setAt(null)}>
                    {[0, 50, 100].map(y => <span key={y} aria-hidden="true" className={cn('absolute inset-x-0 border-t', y === 100 ? 'border-black/20 dark:border-white/25' : 'border-black/[0.07] dark:border-white/[0.08]')} style={{ top: `${y}%` }} />)}
                    <div className="absolute inset-0 flex items-end">
                        {points.map((p, i) => (
                            <button key={p.date} type="button" aria-label={`${when(p)}: ${say(p.value)}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} className="print-visible group flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none">
                                <span className={cn('w-[72%] min-w-[2px] max-w-[24px] rounded-t-[4px] transition-opacity group-focus-visible:ring-2 group-focus-visible:ring-gray-900 dark:group-focus-visible:ring-white', FILL, at !== null && at !== i && 'opacity-35')} style={{ height: p.value > 0 ? `max(3px, ${(p.value / max) * 100}%)` : 0 }} />
                            </button>
                        ))}
                    </div>
                    {on && (
                        <div aria-hidden="true" className="pointer-events-none absolute -top-3 z-10 whitespace-nowrap rounded-xl bg-gray-950 px-3 py-2 text-[13px] text-white shadow-lg dark:bg-white dark:text-black" style={{ left: `${spot(at)}%`, transform: `translateX(-${spot(at)}%)` }}>
                            <p className="font-medium opacity-75">{when(on)}</p>
                            <p className="text-[15px] font-bold tabular-nums">{say(on.value)}</p>
                        </div>
                    )}
                </div>
            </div>
            <div aria-hidden="true" className="relative ml-10 mt-2 sm:ml-[3.25rem] h-4 text-[12px] text-gray-500 dark:text-zinc-400">
                {ticks.map(i => <span key={i} className="absolute whitespace-nowrap" style={{ left: `${spot(i)}%`, transform: `translateX(-${i === 0 ? 0 : i === points.length - 1 ? 100 : 50}%)` }}>{points[i].tick || dayMonth(points[i].date)}</span>)}
            </div>
        </div>
    );
};

/** The shape of something over time, small and without an axis: the card's own numbers say the rest. */
export const Spark = ({ points, label }) => {
    const max = Math.max(...points.map(p => p.value), 1);
    return <div role="img" aria-label={label} className="flex h-16 items-end gap-[2px]">{points.map(p => <span key={p.date} className={cn('min-w-0 flex-1 rounded-t-[3px]', FILL)} style={{ height: p.value > 0 ? `max(2px, ${(p.value / max) * 100}%)` : 0 }} />)}</div>;
};

/** Things against each other, biggest first. rows: [{ name, value, hint, tag }] */
export const RankBars = ({ rows, say = number, first = 6 }) => {
    const [all, setAll] = useState(false);
    const max = Math.max(...rows.map(r => r.value), 1);
    return (
        <div>
            <ul className="space-y-5">
                {(all ? rows : rows.slice(0, first)).map(r => (
                    <li key={r.id || r.name}>
                        <p className="flex items-baseline justify-between gap-4"><span className="min-w-0 break-words text-[15px] font-semibold">{r.name}{r.tag && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-emerald-500/15 px-2 py-0.5 text-[12px] font-bold text-emerald-700 dark:bg-neon-green/10 dark:text-neon-green">{r.tag}</span>}</span><span className="shrink-0 text-[16px] font-extrabold tabular-nums">{say(r.value)}</span></p>
                        <span aria-hidden="true" className="mt-1.5 block h-2.5"><span className={cn('block h-full rounded-r-[4px]', FILL)} style={{ width: r.value > 0 ? `max(4px, ${(r.value / max) * 100}%)` : 0 }} /></span>
                        {r.hint && <p className="mt-1 text-[14px] text-gray-500 dark:text-zinc-400">{r.hint}</p>}
                    </li>
                ))}
            </ul>
            {!all && rows.length > first && <button type="button" onClick={() => setAll(true)} className="mt-4 h-11 text-[14px] font-bold text-gray-600 hover:text-gray-900 dark:text-zinc-300 dark:hover:text-white">Show all {rows.length}</button>}
        </div>
    );
};

/** A hundred dots, some of them lit: what a percentage looks like. */
export const HundredDots = ({ lit, label, className }) => (
    <div role="img" aria-label={label} className={cn('grid grid-cols-10 gap-[5px]', className)}>
        {Array.from({ length: 100 }, (_, i) => <span key={i} className={cn('aspect-square rounded-full [print-color-adjust:exact]', i < lit ? 'bg-neon-green' : 'bg-white/[0.16]')} />)}
    </div>
);

/** Up or down on the report before. `good`: which way is better ('up', 'down'), or neither. `than`: what it is compared with. */
export const Change = ({ pct, good, than = 'last time' }) => {
    if (pct === undefined || pct === null) return null;
    if (Math.abs(pct) < 3) return <p className="mt-1 text-[13px] font-semibold text-gray-500 dark:text-zinc-400">About the same as {than}</p>;
    const up = pct > 0;
    const Icon = up ? ArrowUp : ArrowDown;
    const tone = !good ? 'text-gray-600 dark:text-zinc-300' : (good === 'up') === up ? 'text-emerald-700 dark:text-neon-green' : 'text-red-700 dark:text-red-300';
    return <p className={cn('mt-1 flex items-center gap-1 text-[13px] font-bold', tone)}><Icon size={13} className="shrink-0" /> {Math.abs(pct)}% {up ? 'more' : 'less'} than {than}</p>;
};
