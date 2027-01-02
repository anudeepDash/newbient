import React, { useRef } from 'react';
import Flame from '../../icons/flame';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { useAppStore } from '../../lib/store/appStore';
import { openPoints, streakState, useNbPoints } from './useNbPoints';
import StreakNote from './StreakNote';

/*
 * Your streak in the top bar, the same on every page: just a flame and the number. Tapping it
 * opens the points sheet: your points, this week, today's claim, how to earn. The flame is an
 * outline until today is claimed, then filled; once a day a small note under it says so too
 * (StreakNote, where `note` allows it).
 */

const PointsChip = ({ className, note = false }) => {
    const t = useT();
    const button = useRef(null);
    const uid = useAppStore(s => s.authUser?.uid);
    const points = useNbPoints();
    if (!points.signedIn || !points.loaded) return null;
    const s = streakState(points.streak);
    const words = t('{count}-day streak, {points} NB points', { count: s.current, points: points.balance.toLocaleString('en-IN') });
    return (
        <>
        <button
            ref={button}
            type="button"
            onClick={openPoints}
            data-tour="streak"
            aria-label={s.claimedToday ? words : `${words}. ${t('Today isn’t claimed yet')}`}
            className={cn('flex h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-2 font-heading text-[16px] font-bold tabular-nums text-gray-900 transition-colors hover:bg-black/[0.04] active:bg-black/5 dark:text-white dark:hover:bg-white/[0.06] dark:active:bg-white/10', className)}
        >
            <Flame size={20} variant={s.claimedToday ? 'solid' : 'line'} className={s.current || s.claimedToday ? 'text-orange-500' : 'text-gray-500 dark:text-zinc-400'} />
            {s.current}
        </button>
        <StreakNote key={uid} uid={uid} button={button} auto={note} />
        </>
    );
};

export default PointsChip;
