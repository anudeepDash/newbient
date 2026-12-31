import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Flame from '../../icons/flame';
import Coins from '../../icons/coins';
import Gift from '../../icons/gift';
import Check from '../../icons/check';
import Loader2 from '../../icons/loader-2';
import ChevronRight from '../../icons/chevron-right';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { useNbPoints, streakState, STREAK_WEEK, DAILY_POINTS, WEEK_BONUS } from './useNbPoints';
import PointsSheet from './PointsSheet';

/*
 * The daily streak, as a row of small pills beside Home's greeting (like the
 * badge shelf on the creator hero): the streak with this week's seven days as
 * badge-coloured dots, your NB points (opens the points sheet: how to earn,
 * history, vouchers coming soon), and the claim. Nothing is claimed on its
 * own: the person taps, the server decides the day and the points.
 * Signed out, it shows nothing (the greeting already offers sign-in).
 */

/* One colour per day of the week, from the badge families (BadgeMedal); day 7 is the rainbow bonus. */
const DAY_COLORS = [
    ['#7bff57', '#1f9a08'],
    ['#7ff3ff', '#1279e0'],
    ['#ff9ad6', '#9333ea'],
    ['#ffe372', '#f4620f'],
    ['#b9a6ff', '#4325a8'],
    ['#fff7c9', '#f5c33b'],
];
const RAINBOW = 'conic-gradient(from 200deg, #ff7ad9, #b07cff, #6fa8ff, #5ef0ff, #7dff5c, #fff36b, #ff9d5c, #ff7ad9)';

const PILL = 'flex h-12 items-center rounded-2xl border border-black/[0.05] bg-white/75 dark:border-white/[0.07] dark:bg-white/[0.04]';

/* This week's seven days: filled ones in their colour, today ringed, the 7th the bonus. */
const DayDots = ({ done, claimedToday }) => {
    const t = useT();
    return (
        <span className="flex items-center gap-[5px]" role="img" aria-label={t('{done} of {total} days this week', { done, total: STREAK_WEEK })}>
            {Array.from({ length: STREAK_WEEK }, (_, i) => {
                const filled = i < done;
                const today = claimedToday ? i === done - 1 : i === done;
                const bonus = i === STREAK_WEEK - 1;
                const [hi, lo] = DAY_COLORS[i] || [];
                return (
                    <span
                        key={i}
                        className={cn(
                            'relative flex shrink-0 items-center justify-center rounded-full',
                            bonus ? 'h-[18px] w-[18px]' : 'h-3 w-3',
                            !filled && 'bg-black/[0.07] dark:bg-white/[0.1]',
                            today && 'ring-2 ring-offset-1 ring-emerald-500/70 ring-offset-white dark:ring-neon-green/70 dark:ring-offset-[#0c0e12]'
                        )}
                        style={filled ? {
                            background: bonus ? RAINBOW : `radial-gradient(circle at 32% 28%, ${hi}, ${lo})`,
                            boxShadow: `0 0 8px ${bonus ? 'rgba(176,124,255,0.6)' : `${lo}99`}`,
                        } : undefined}
                    >
                        {bonus && <Gift size={10} strokeWidth={2.6} className={filled ? 'text-white drop-shadow' : 'text-gray-400 dark:text-zinc-500'} />}
                    </span>
                );
            })}
        </span>
    );
};

/* compact: one line under Home's greeting, without the label; the week's dots show where there's room. */
const StreakStrip = ({ className, compact = false }) => {
    const t = useT();
    const points = useNbPoints();
    const [burst, setBurst] = useState(null);
    const [error, setError] = useState('');
    const [sheetOpen, setSheetOpen] = useState(false);

    if (!points.signedIn || !points.loaded) return null;

    const s = streakState(points.streak);
    const done = s.claimedToday ? ((s.current - 1) % STREAK_WEEK) + 1 : s.current % STREAK_WEEK;
    const nextIsBonus = !s.claimedToday && s.next % STREAK_WEEK === 0;
    const todayPoints = DAILY_POINTS + (nextIsBonus ? WEEK_BONUS : 0);
    const lit = s.alive && s.current > 0;

    const claim = async () => {
        setError('');
        const res = await points.claim();
        if (!res.ok) { setError(res.error); return; }
        if (res.data.gained) setBurst({ key: Date.now(), gained: res.data.gained });
    };

    return (
        <div className={cn('relative space-y-2.5', className)}>
            {!compact && (
                <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-600 dark:text-zinc-400">
                    <Flame size={12} className="text-orange-500" /> {t('Your daily streak')}
                </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
                {/* The streak: flame with the day count, and this week's dots. */}
                <button
                    type="button"
                    onClick={() => setSheetOpen(true)}
                    className={cn(PILL, 'gap-2.5 pl-1.5 pr-3 transition-colors hover:bg-white dark:hover:bg-white/[0.07]', compact && 'max-sm:pr-1.5')}
                    aria-label={s.claimedToday ? t('{count}-day streak, claimed today', { count: s.current }) : t('Daily streak')}
                >
                    <span
                        className={cn('flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl leading-none', lit ? 'text-black' : 'bg-black/[0.06] text-gray-600 dark:bg-white/[0.08] dark:text-zinc-400')}
                        style={lit ? { background: 'linear-gradient(160deg, #fff36b 0%, #ff9d5c 45%, #ff4f8b 100%)', boxShadow: '0 0 12px rgba(255,157,92,0.45)' } : undefined}
                    >
                        <Flame size={14} strokeWidth={2.4} />
                        <span className="mt-0.5 font-heading text-[11px] font-black tabular-nums">{s.current}</span>
                    </span>
                    <span className={compact ? 'hidden sm:block' : undefined}><DayDots done={done} claimedToday={s.claimedToday} /></span>
                </button>

                {/* Your points: opens the points sheet. */}
                <button
                    type="button"
                    onClick={() => setSheetOpen(true)}
                    className="flex h-12 items-center gap-2.5 rounded-2xl border border-emerald-500/15 bg-gradient-to-br from-white/90 to-emerald-50/80 pl-1.5 pr-3 transition-colors dark:border-neon-green/15 dark:from-white/[0.06] dark:to-neon-green/[0.06]"
                >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neon-green text-black shadow-[0_0_12px_rgba(57,255,20,0.4)]" aria-hidden="true">
                        <Coins size={16} strokeWidth={2.2} />
                    </span>
                    <span className="flex flex-col text-left">
                        <span className="font-heading text-[17px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{points.balance.toLocaleString('en-IN')}</span>
                        <span className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.14em] text-gray-600 dark:text-zinc-400">{t('NB points')}</span>
                    </span>
                    <ChevronRight size={15} className="shrink-0 text-gray-400" />
                </button>

                {/* Today's claim. The "+60 points" pop floats over it, so the row never grows and shrinks. */}
                <span className="relative flex">
                    {s.claimedToday ? (
                        <span className={cn(PILL, 'gap-1.5 px-3.5 text-[13px] font-bold text-gray-600 dark:text-zinc-300')}>
                            <Check size={15} strokeWidth={2.6} className="text-emerald-600 dark:text-neon-green" /> {t('Claimed')}
                        </span>
                    ) : (
                        <button
                            type="button"
                            onClick={claim}
                            disabled={points.claiming}
                            className="flex h-12 items-center gap-1.5 rounded-2xl bg-neon-green px-4 font-heading text-[14px] font-bold text-black shadow-[0_8px_24px_-10px_rgba(57,255,20,0.8)] transition-transform active:scale-95 disabled:opacity-60"
                        >
                            {points.claiming ? <Loader2 size={15} className="animate-spin" /> : <Flame size={15} strokeWidth={2.4} />}
                            {t('Claim +{points}', { points: todayPoints })}
                        </button>
                    )}
                    <span className="pointer-events-none absolute inset-x-0 -top-5 z-10 flex justify-center">
                        <AnimatePresence>
                            {burst && (
                                <motion.span
                                    key={burst.key}
                                    initial={{ opacity: 0, y: 10, scale: 0.9 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: -12 }}
                                    transition={{ duration: 0.45, ease: 'easeOut' }}
                                    onAnimationComplete={() => setTimeout(() => setBurst(null), 1400)}
                                    className="whitespace-nowrap rounded-full bg-neon-green px-3 py-1 text-[13px] font-black text-black shadow-[0_0_16px_rgba(57,255,20,0.6)]"
                                    role="status"
                                >
                                    {t('+{points} points', { points: burst.gained })}
                                </motion.span>
                            )}
                        </AnimatePresence>
                    </span>
                </span>
            </div>

            {error && <p role="alert" className="text-[13px] font-medium text-red-600 dark:text-red-400">{error}</p>}

            <PointsSheet open={sheetOpen} onClose={() => setSheetOpen(false)} points={points} />
        </div>
    );
};

/*
 * Your NB points as one row (You): balance and streak; tapping opens the
 * points sheet. The claim itself stays on Home.
 */
export const PointsRow = () => {
    const t = useT();
    const points = useNbPoints();
    const [open, setOpen] = useState(false);
    if (!points.signedIn) return null;
    const s = streakState(points.streak);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="flex w-full items-center gap-3 rounded-2xl border border-emerald-500/15 bg-gradient-to-br from-white/90 to-emerald-50/80 p-2 pr-4 text-left transition-transform active:scale-[0.99] dark:border-neon-green/15 dark:from-white/[0.06] dark:to-neon-green/[0.06]"
            >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center" aria-hidden="true"><Coins size={36} variant="sticker" accent="#FACC15" /></span>
                <span className="min-w-0 flex-1">
                    <span className="block font-heading text-[18px] font-extrabold leading-none tabular-nums">{points.balance.toLocaleString('en-IN')} <span className="text-[12px] font-bold uppercase tracking-[0.12em] text-gray-600 dark:text-zinc-400">{t('NB points')}</span></span>
                    <span className="mt-1 flex items-center gap-1 text-[13px] text-gray-600 dark:text-zinc-400"><Flame size={13} className="icon-first-line" /> {s.claimedToday ? t('{count}-day streak, claimed today', { count: s.current }) : s.alive ? t('{count}-day streak, claim today on Home', { count: s.current }) : t('Check in on Home to start a streak')}</span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-gray-400" />
            </button>
            <PointsSheet open={open} onClose={() => setOpen(false)} points={points} />
        </>
    );
};

export default StreakStrip;
