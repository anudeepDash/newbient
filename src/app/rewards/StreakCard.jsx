import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Flame from 'lucide-react/dist/esm/icons/flame';
import Coins from 'lucide-react/dist/esm/icons/coins';
import Gift from 'lucide-react/dist/esm/icons/gift';
import Check from 'lucide-react/dist/esm/icons/check';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import { Button } from '../../components/app';
import { useAuthGate } from '../auth/AuthGate';
import { GLASS } from '../pages/parts';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { useNbPoints, streakState, STREAK_WEEK, DAILY_POINTS, WEEK_BONUS } from './useNbPoints';
import PointsSheet from './PointsSheet';

/*
 * The daily streak on Home: one tap a day for NB points, a week strip with
 * the 7th-day bonus, your balance, and the way into the points sheet (how to
 * earn, your history, vouchers coming soon). Nothing is claimed on its own:
 * the person taps, the server decides the day and the points.
 */

const WeekStrip = ({ done, claimedToday }) => {
    const t = useT();
    return (
        <ol aria-label={t('{done} of {total} days this week', { done, total: STREAK_WEEK })} className="flex items-center gap-1.5">
            {Array.from({ length: STREAK_WEEK }, (_, i) => {
                const filled = i < done;
                const today = claimedToday ? i === done - 1 : i === done;
                const bonus = i === STREAK_WEEK - 1;
                return (
                    <li
                        key={i}
                        className={cn(
                            'flex h-7 flex-1 items-center justify-center rounded-lg text-[11px] font-black transition-colors',
                            filled
                                ? 'bg-neon-green text-black shadow-[0_0_10px_rgba(57,255,20,0.45)]'
                                : 'bg-black/[0.05] text-gray-400 dark:bg-white/[0.07] dark:text-zinc-500',
                            today && !filled && 'ring-2 ring-inset ring-emerald-500/60 dark:ring-neon-green/60'
                        )}
                    >
                        {bonus ? <Gift size={13} strokeWidth={2.4} aria-label={t('Bonus day')} /> : filled ? <Check size={13} strokeWidth={3} /> : i + 1}
                    </li>
                );
            })}
        </ol>
    );
};

const StreakCard = () => {
    const t = useT();
    const { requestSignIn } = useAuthGate();
    const points = useNbPoints();
    const [burst, setBurst] = useState(null);
    const [error, setError] = useState('');
    const [sheetOpen, setSheetOpen] = useState(false);

    // Signed out: what it is, and a way in.
    if (!points.signedIn) {
        return (
            <section className={cn('flex items-center gap-4 rounded-[1.75rem] p-4', GLASS)}>
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-neon-green text-black shadow-[0_8px_24px_-10px_rgba(57,255,20,0.8)]"><Flame size={22} strokeWidth={2.3} /></span>
                <span className="min-w-0 flex-1">
                    <span className="block font-heading text-[16px] font-extrabold tracking-[-0.02em]">{t('Daily streak')}</span>
                    <span className="block text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{t('Check in every day for NB points. Vouchers from partner brands are coming soon.')}</span>
                </span>
                <Button size="sm" onClick={() => requestSignIn()}>{t('Sign in')}</Button>
            </section>
        );
    }
    if (!points.loaded) return <div className={cn('h-[188px] animate-pulse rounded-[1.75rem]', GLASS)} aria-hidden="true" />;

    const s = streakState(points.streak);
    const done = s.claimedToday ? ((s.current - 1) % STREAK_WEEK) + 1 : s.current % STREAK_WEEK;
    const nextIsBonus = !s.claimedToday && s.next % STREAK_WEEK === 0;
    const todayPoints = DAILY_POINTS + (nextIsBonus ? WEEK_BONUS : 0);

    const claim = async () => {
        setError('');
        const res = await points.claim();
        if (!res.ok) { setError(res.error); return; }
        if (res.data.gained) setBurst({ key: Date.now(), gained: res.data.gained, welcome: res.data.welcome });
    };

    const title = s.claimedToday
        ? (s.current === 1 ? t('Day 1. Streak started') : t('{count} days in a row', { count: s.current }))
        : s.alive ? t('Keep your {count}-day streak going', { count: s.current }) : t('Start your daily streak');
    const line = s.claimedToday
        ? t('Done for today. Come back tomorrow for {points} more.', { points: (s.current + 1) % STREAK_WEEK === 0 ? DAILY_POINTS + WEEK_BONUS : DAILY_POINTS })
        : nextIsBonus ? t('Today is bonus day: {points} points.', { points: todayPoints }) : t('{daily} points a day, +{bonus} on every 7th day in a row.', { daily: DAILY_POINTS, bonus: WEEK_BONUS });

    return (
        <section aria-label={t('Daily streak')} className={cn('space-y-4 rounded-[1.75rem] p-5', GLASS)}>
            <div className="flex items-start gap-4">
                <span className={cn(
                    'relative flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl',
                    s.alive && s.current > 0 ? 'bg-neon-green text-black shadow-[0_8px_24px_-10px_rgba(57,255,20,0.8)]' : 'bg-emerald-500/10 text-emerald-700 dark:bg-neon-green/10 dark:text-neon-green'
                )}>
                    <Flame size={20} strokeWidth={2.3} />
                    <span className="font-heading text-[15px] font-black leading-none tabular-nums">{s.current}</span>
                </span>
                <div className="min-w-0 flex-1">
                    <p className="font-heading text-[17px] font-extrabold leading-tight tracking-[-0.02em]">{title}</p>
                    <p className="mt-0.5 text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{line}</p>
                </div>
            </div>

            <WeekStrip done={done} claimedToday={s.claimedToday} />

            <div className="relative flex items-center gap-3">
                <button
                    type="button"
                    onClick={() => setSheetOpen(true)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl border border-emerald-500/15 bg-gradient-to-br from-white/90 to-emerald-50/80 py-1.5 pl-1.5 pr-3 text-left transition-transform active:scale-[0.98] dark:border-neon-green/15 dark:from-white/[0.06] dark:to-neon-green/[0.06]"
                >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neon-green text-black" aria-hidden="true"><Coins size={16} strokeWidth={2.2} /></span>
                    <span className="min-w-0 flex-1">
                        <span className="block font-heading text-[17px] font-extrabold leading-none tabular-nums">{points.balance.toLocaleString('en-IN')}</span>
                        <span className="mt-1 block truncate text-[10px] font-bold uppercase tracking-[0.14em] text-gray-500 dark:text-zinc-400">{t('NB points')}</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-gray-400" />
                </button>
                {s.claimedToday ? (
                    <span className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-black/[0.05] px-4 text-[13px] font-bold text-gray-600 dark:bg-white/[0.07] dark:text-zinc-300"><Check size={15} strokeWidth={2.6} /> {t('Claimed')}</span>
                ) : (
                    <Button size="sm" loading={points.claiming} onClick={claim} className="shrink-0">{t('Claim +{points}', { points: todayPoints })}</Button>
                )}
                <AnimatePresence>
                    {burst && (
                        <motion.span
                            key={burst.key}
                            initial={{ opacity: 0, y: 6, scale: 0.9 }}
                            animate={{ opacity: 1, y: -34, scale: 1 }}
                            exit={{ opacity: 0, y: -48 }}
                            transition={{ duration: 0.5, ease: 'easeOut' }}
                            onAnimationComplete={() => setTimeout(() => setBurst(null), 1400)}
                            className="pointer-events-none absolute right-2 top-0 rounded-full bg-neon-green px-3 py-1 text-[13px] font-black text-black shadow-[0_0_16px_rgba(57,255,20,0.6)]"
                            role="status"
                        >
                            {burst.welcome ? t('+{points} points, welcome bonus included', { points: burst.gained }) : t('+{points} points', { points: burst.gained })}
                        </motion.span>
                    )}
                </AnimatePresence>
            </div>

            {error && <p role="alert" className="text-[13px] font-medium text-red-600 dark:text-red-400">{error}</p>}

            <button type="button" onClick={() => setSheetOpen(true)} className="flex w-full items-center gap-2 text-left text-[13px] font-bold text-gray-600 dark:text-zinc-400">
                <Gift size={15} className="shrink-0 text-emerald-600 dark:text-neon-green" />
                <span className="min-w-0 flex-1">{t('Swap points for partner-brand vouchers. Coming soon.')}</span>
                <ChevronRight size={15} className="shrink-0 text-gray-400" />
            </button>

            <PointsSheet open={sheetOpen} onClose={() => setSheetOpen(false)} points={points} />
        </section>
    );
};

export default StreakCard;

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
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neon-green text-black" aria-hidden="true"><Coins size={19} strokeWidth={2.2} /></span>
                <span className="min-w-0 flex-1">
                    <span className="block font-heading text-[18px] font-extrabold leading-none tabular-nums">{points.balance.toLocaleString('en-IN')} <span className="text-[12px] font-bold uppercase tracking-[0.12em] text-gray-500 dark:text-zinc-400">{t('NB points')}</span></span>
                    <span className="mt-1 flex items-center gap-1 text-[13px] text-gray-600 dark:text-zinc-400"><Flame size={13} /> {s.claimedToday ? t('{count}-day streak, claimed today', { count: s.current }) : s.alive ? t('{count}-day streak, claim today on Home', { count: s.current }) : t('Check in on Home to start a streak')}</span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-gray-400" />
            </button>
            <PointsSheet open={open} onClose={() => setOpen(false)} points={points} />
        </>
    );
};
