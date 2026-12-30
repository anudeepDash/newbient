import React, { useState } from 'react';
import { format } from 'date-fns';
import ChevronDown from '../../icons/chevron-down';
import { Sheet } from '../../components/app';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { daysAway } from './exploreItems';

/*
 * Explore's one filter line: words that swipe sideways and stay under the top
 * bar while the page scrolls. The one in use is filled, the rest are plain.
 * "Date" opens a sheet with every day that has something on, so the days don't
 * take room on the page.
 */

const Word = ({ on, onClick, children, ...rest }) => (
    <button
        type="button"
        onClick={onClick}
        aria-pressed={on}
        style={{ WebkitTapHighlightColor: 'transparent' }}
        className={cn(
            'flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-[15px] font-semibold transition-colors duration-200',
            on ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'
        )}
        {...rest}
    >
        {children}
    </button>
);

/* words: [{ key, label, on, onClick }]; days: exploreItems.daysWithItems(). */
export const FilterLine = ({ words, days, day, dayLabel, onDay }) => {
    const t = useT();
    const [open, setOpen] = useState(false);
    const pick = (key) => { onDay(key); setOpen(false); };
    return (
        <>
            <nav aria-label={t('What to show')} className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-4 bg-[#f4f4f1]/90 backdrop-blur-xl sm:-mx-6 lg:top-[4.5rem] lg:-mx-8 dark:bg-[#050608]/90">
                <div className="flex gap-0.5 overflow-x-auto px-2 py-2 [scrollbar-width:none] sm:px-4 lg:px-5 [&::-webkit-scrollbar]:hidden">
                    {words.slice(0, 1).map(w => <Word key={w.key} on={w.on} onClick={w.onClick}>{w.label}</Word>)}
                    {days.length > 1 && <Word on={Boolean(dayLabel)} onClick={() => setOpen(true)} aria-haspopup="dialog">{dayLabel || t('Date')} <ChevronDown size={14} /></Word>}
                    {words.slice(1).map(w => <Word key={w.key} on={w.on} onClick={w.onClick}>{w.label}</Word>)}
                </div>
            </nav>
            <Sheet open={open} onClose={() => setOpen(false)} title={t('Pick a day')}>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {days.map((d) => {
                        const away = daysAway(d.date);
                        const on = day === d.key;
                        return (
                            <button
                                key={d.key}
                                type="button"
                                onClick={() => pick(on ? 'all' : d.key)}
                                aria-pressed={on}
                                aria-label={format(d.date, 'EEEE d MMMM')}
                                className={cn('flex h-[72px] flex-col items-center justify-center rounded-2xl leading-none transition-transform active:scale-95', on ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.04] dark:bg-white/[0.06]')}
                            >
                                <span className="text-[11px] font-semibold opacity-70">{away === 0 ? t('Today') : format(d.date, 'EEE')}</span>
                                <span className="mt-1 font-heading text-[20px] font-extrabold tracking-[-0.03em]">{format(d.date, 'd')}</span>
                                <span className="mt-1 text-[11px] font-semibold opacity-70">{format(d.date, 'MMM')}</span>
                            </button>
                        );
                    })}
                </div>
                <button type="button" onClick={() => pick('all')} className="mt-4 h-11 w-full text-[15px] font-semibold text-gray-600 dark:text-zinc-400">{t('Any day')}</button>
            </Sheet>
        </>
    );
};
