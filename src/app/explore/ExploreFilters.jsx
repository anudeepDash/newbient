import React, { useCallback, useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import ChevronDown from '../../icons/chevron-down';
import ChevronLeft from '../../icons/chevron-left';
import ChevronRight from '../../icons/chevron-right';
import { Sheet } from '../../components/app';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { daysAway } from './exploreItems';

/*
 * Explore's one filter line: chips that swipe sideways and stay under the top
 * bar while the page scrolls. The one in use is filled. When there are more than
 * fit, the line fades at that edge, with an arrow for anyone on a mouse.
 *
 * On the page it has no background of its own. Once it sticks, it takes the page's
 * colour from edge to edge (like the top bar above it) and the posters fade out
 * under it. "Date" opens a sheet with every day that has something on, so the days
 * don't take room on the page.
 */

const Word = ({ on, onClick, children, ...rest }) => (
    <button
        type="button"
        onClick={onClick}
        aria-pressed={on}
        style={{ WebkitTapHighlightColor: 'transparent' }}
        className={cn(
            'flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-4 text-[14.5px] font-semibold transition-colors duration-200',
            on ? 'bg-gray-900 text-white dark:bg-white dark:text-black'
                : 'bg-black/[0.05] text-gray-800 hover:bg-black/[0.09] dark:bg-white/[0.08] dark:text-zinc-200 dark:hover:bg-white/[0.14]'
        )}
        {...rest}
    >
        {children}
    </button>
);

/* What's hidden past each end of a sideways list, and whether the bar has stuck to the top. */
const useBar = (count) => {
    const bar = useRef(null);
    const line = useRef(null);
    const [state, setState] = useState({ left: false, right: false, stuck: false });
    const look = useCallback(() => {
        if (!bar.current || !line.current) return;
        const { scrollLeft, clientWidth, scrollWidth } = line.current;
        const next = {
            left: scrollLeft > 4,
            right: scrollLeft + clientWidth < scrollWidth - 4,
            stuck: bar.current.getBoundingClientRect().top <= parseFloat(getComputedStyle(bar.current).top) + 0.5,
        };
        setState(now => (Object.keys(next).every(k => now[k] === next[k]) ? now : next));
    }, []);
    useEffect(() => {
        look();
        const opts = { passive: true };
        const el = line.current;
        window.addEventListener('scroll', look, opts);
        window.addEventListener('resize', look, opts);
        el?.addEventListener('scroll', look, opts);
        return () => { window.removeEventListener('scroll', look); window.removeEventListener('resize', look); el?.removeEventListener('scroll', look); };
    }, [look, count]);
    return { bar, line, ...state };
};

const Arrow = ({ side, onClick, label }) => {
    const Icon = side === 'left' ? ChevronLeft : ChevronRight;
    return (
        <button type="button" onClick={onClick} aria-label={label} tabIndex={-1}
            className={cn('absolute top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-gray-900 shadow-md ring-1 ring-black/[0.06] dark:bg-zinc-800 dark:text-white dark:ring-white/10 lg:flex', side === 'left' ? 'left-5' : 'right-5')}>
            <Icon size={17} />
        </button>
    );
};

/* words: [{ key, label, on, onClick }]; days: exploreItems.daysWithItems(). */
export const FilterLine = ({ words, days, day, dayLabel, onDay }) => {
    const t = useT();
    const [open, setOpen] = useState(false);
    const pick = (key) => { onDay(key); setOpen(false); };
    const { bar, line, left, right, stuck } = useBar(words.length);
    const move = (way) => line.current?.scrollBy({ left: way * line.current.clientWidth * 0.7, behavior: 'smooth' });
    const fade = `linear-gradient(to right, transparent, #000 ${left ? '72px' : '0px'}, #000 calc(100% - ${right ? '72px' : '0px'}), transparent)`;
    return (
        <>
            {/* before: the page's colour, carried to both edges of the screen by a wide shadow clipped above and below, so the page never scrolls sideways. after: the fade under it. */}
            <nav ref={bar} aria-label={t('What to show')}
                className={cn(
                    'sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-4 sm:-mx-6 lg:top-[4.5rem] lg:-mx-8',
                    'before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:bg-[#f4f4f1] before:shadow-[0_0_0_100vmax_#f4f4f1] before:transition-opacity before:duration-200 before:[clip-path:inset(0_-100vmax)] dark:before:bg-[#050608] dark:before:shadow-[0_0_0_100vmax_#050608]',
                    'after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-gradient-to-b after:from-[#f4f4f1] after:to-transparent after:transition-opacity after:duration-200 dark:after:from-[#050608]',
                    stuck ? 'before:opacity-100 after:opacity-100' : 'before:opacity-0 after:opacity-0'
                )}>
                <div ref={line} style={left || right ? { WebkitMaskImage: fade, maskImage: fade } : undefined}
                    className="flex gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] sm:px-6 lg:px-8 [&::-webkit-scrollbar]:hidden">
                    {words.slice(0, 1).map(w => <Word key={w.key} on={w.on} onClick={w.onClick}>{w.label}</Word>)}
                    {days.length > 1 && <Word on={Boolean(dayLabel)} onClick={() => setOpen(true)} aria-haspopup="dialog">{dayLabel || t('Date')} <ChevronDown size={14} /></Word>}
                    {words.slice(1).map(w => <Word key={w.key} on={w.on} onClick={w.onClick}>{w.label}</Word>)}
                </div>
                {left && <Arrow side="left" onClick={() => move(-1)} label={t('Show earlier filters')} />}
                {right && <Arrow side="right" onClick={() => move(1)} label={t('Show more filters')} />}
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
