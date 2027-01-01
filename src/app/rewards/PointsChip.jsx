import React, { useRef } from 'react';
import Flame from '../../icons/flame';
import Coins from '../../icons/coins';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { useAppStore } from '../../lib/store/appStore';
import { openPoints, streakState, useNbPoints } from './useNbPoints';
import StreakNote from './StreakNote';

/*
 * Your streak and NB points in the top bar, the same on every page. Tapping it opens the
 * points sheet: this week, today's claim, how to earn. The dot means today isn't claimed yet;
 * once a day a small note under it says so too (StreakNote, where `note` allows it).
 */
const short = (n) => (n < 10000 ? n.toLocaleString('en-IN') : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n));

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
            aria-label={s.claimedToday ? words : `${words}. ${t('Today isn’t claimed yet')}`}
            className={cn('group flex h-11 items-center', className)}
        >
            <span className="relative flex h-9 items-center gap-2.5 rounded-full bg-white/70 px-3 font-heading text-[14px] font-bold tabular-nums text-gray-900 ring-1 ring-inset ring-black/[0.08] transition-colors group-hover:bg-white dark:bg-white/[0.08] dark:text-white dark:ring-white/15 dark:group-hover:bg-white/[0.12]">
                <span className="flex items-center gap-1"><Flame size={16} className={s.current ? 'text-orange-500' : 'text-gray-400 dark:text-zinc-500'} />{s.current}</span>
                <span className="flex items-center gap-1"><Coins size={16} className="text-emerald-600 dark:text-neon-green" />{short(points.balance)}</span>
                {!s.claimedToday && <span aria-hidden="true" className="absolute right-0.5 top-0 h-2.5 w-2.5 rounded-full bg-orange-500 ring-2 ring-[#f4f4f1] dark:ring-[#050608]" />}
            </span>
        </button>
        <StreakNote key={uid} uid={uid} button={button} auto={note} />
        </>
    );
};

export default PointsChip;
