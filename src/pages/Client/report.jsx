import React, { useState } from 'react';
import Printer from '../../icons/printer';
import { cn } from '../../lib/utils';
import { Button, Card, SegmentedTabs, Select } from '../../components/admin/ui';
import { Heading, Swipe } from './parts';
import { Change, DayChart, HundredDots } from './charts';

/*
 * What every report on the dashboard is made of (sections/Ads.jsx, sections/Tickets.jsx), so they
 * read and print as one: a sentence, the numbers, the days, what stood out, and a copy to keep.
 */
export const block = 'break-inside-avoid';

/* The page as a PDF, through the browser's own print window. Always on white paper. */
const savePdf = () => {
    const root = document.documentElement;
    const dark = root.classList.contains('dark');
    const back = () => { if (dark) root.classList.add('dark'); window.removeEventListener('afterprint', back); };
    window.addEventListener('afterprint', back);
    root.classList.remove('dark');
    // Let the page repaint light first.
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
};

/** The report's name, and the others to switch to. With nothing but a name, phones show only the picker, which says it too. */
export const ReportTitle = ({ title, hint, client, image, picker }) => (
    <div className={cn('flex flex-wrap items-center justify-between gap-3', picker && !hint && 'max-sm:gap-0')}>
        <style>{'@media print { @page { margin: 11mm; } }'}</style>
        <div className={cn('flex min-w-0 items-center gap-4', picker && !hint && 'max-sm:sr-only print:!not-sr-only')}>
            {image}
            <div className="min-w-0">
                <h1 className="break-words text-[22px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[28px]">{title}</h1>
                {hint && <p className="mt-0.5 text-[14px] text-gray-500 dark:text-zinc-400">{hint}</p>}
                <p className="hidden text-[14px] text-gray-600 print:block">{client}</p>
            </div>
        </div>
        {picker && <div className="print-hidden w-full sm:w-auto"><Select {...picker} className="w-full sm:w-72" /></div>}
    </div>
);

/** The report in one look: a sentence, and a share of a hundred as dots (`lit`, none when 0). */
export const ReportHero = ({ kicker, headline, lit = 0, caption }) => {
    // The numbers are the loud part of the sentence.
    const words = headline.split(/(₹?\d[\d,.]*\d(?: lakh| crore)?|\d+(?: lakh| crore)?)/);
    return (
        <section className={cn('relative isolate overflow-hidden rounded-[1.75rem] bg-[#0b0d10] p-5 text-white [print-color-adjust:exact] dark:ring-1 dark:ring-inset dark:ring-white/10 sm:p-9', block)}>
            <div aria-hidden="true" className="absolute inset-0 -z-10 [print-color-adjust:exact]" style={{ background: 'radial-gradient(55% 90% at 100% 0%, rgba(57,255,20,0.22), transparent 70%), radial-gradient(50% 80% at 0% 100%, rgba(56,189,248,0.16), transparent 70%)' }} />
            <div className={cn('grid items-center gap-6 sm:gap-8', lit > 0 && 'md:grid-cols-[1fr_210px] lg:gap-14')}>
                <div className="min-w-0">
                    {kicker && <p className="text-[14px] font-semibold text-white/70">{kicker}</p>}
                    <h2 className="mt-2 text-balance text-[27px] font-extrabold leading-[1.15] tracking-[-0.03em] sm:mt-3 sm:text-[44px]">{words.map((w, i) => (i % 2 ? <span key={i} className="whitespace-nowrap text-neon-green">{w}</span> : w))}</h2>
                </div>
                {lit > 0 && (
                    <figure className="flex items-center gap-5 md:block">
                        <HundredDots lit={lit} label={`${lit} of 100 dots lit`} className="w-24 shrink-0 md:w-full" />
                        <figcaption className="text-[14px] leading-snug text-white/75 md:mt-4">{caption}</figcaption>
                    </figure>
                )}
            </div>
        </section>
    );
};

/* On phones the number comes first, so two side by side line up however long their labels are. */
const Stat = ({ label, value, pct, good, than }) => (
    <div className="flex min-w-0 flex-col bg-white p-4 dark:bg-[#111316] sm:p-6">
        <p className="text-[14px] font-semibold leading-snug text-gray-500 dark:text-zinc-400">{label}</p>
        <p className="truncate text-[25px] font-extrabold leading-tight tracking-[-0.03em] max-sm:order-first sm:mt-1 sm:text-[34px]">{value}</p>
        <Change pct={pct} good={good} than={than} />
    </div>
);
/** Up to four numbers: [{ label, value, pct, good, than }] */
export const Stats = ({ items }) => items.length > 0 && (
    <div className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-[1.5rem] border border-black/[0.06] bg-black/[0.06] dark:border-white/[0.08] dark:bg-white/[0.08]', items.length === 4 && 'lg:grid-cols-4', items.length === 3 && 'lg:grid-cols-3 [&>:last-child]:max-lg:col-span-2', items.length === 1 && 'grid-cols-1', block)}>{items.map(s => <Stat key={s.label} {...s} />)}</div>
);

/** One number at a time, day by day. measures: [{ value, label, say, money }], read: (key) => { unit, points } */
export const Series = ({ measures, read }) => {
    const [picked, setPicked] = useState('');
    const measure = measures.find(x => x.value === picked) || measures[0];
    const series = measure ? read(measure.value) : { points: [] };
    if (series.points.length < 2) return null;
    const title = `${measure.label}, ${series.unit} by ${series.unit}`;
    return (
        <Card className={cn('p-5 sm:p-6', block)}>
            <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">{title}</h2>
                {measures.length > 1 && <div className="print-hidden -mx-5 max-w-[calc(100%+2.5rem)] overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:max-w-full sm:px-0"><SegmentedTabs value={measure.value} onChange={setPicked} items={measures} /></div>}
            </div>
            <DayChart key={measure.value} points={series.points} say={measure.say} money={measure.money} label={title} />
        </Card>
    );
};

/** What stood out: [{ id, title, text }] */
export const Highlights = ({ items }) => items.length > 0 && (
    <section className={block}>
        <Heading>What stood out</Heading>
        <Swipe label="What stood out" className={cn('sm:grid sm:grid-cols-2 sm:gap-3', items.length === 1 && 'sm:grid-cols-1', items.length === 4 && 'lg:grid-cols-4', items.length === 3 && 'lg:grid-cols-3')}>
            {items.map(h => <Card key={h.id} className="p-5"><p className="break-words text-[17px] font-extrabold leading-snug tracking-[-0.02em]">{h.title}</p><p className="mt-2 text-[15px] leading-snug text-gray-600 dark:text-zinc-300">{h.text}</p></Card>)}
        </Swipe>
    </section>
);

/** Always below the report, never on top. */
export const KeepCopy = ({ canPrint, children }) => (
    <section className="print-hidden">
        <Heading>Keep a copy</Heading>
        {children}
        {canPrint && <Button onClick={savePdf} className={cn('h-12 max-sm:w-full', children && 'mt-3')}><Printer size={16} /> Save this page as PDF</Button>}
    </section>
);
