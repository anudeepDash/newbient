import React from 'react';
import ChevronRight from '../../icons/chevron-right';
import { useT } from '../../i18n';
import { openPoints, streakState, useNbPoints } from './useNbPoints';

/* Your points and streak as the foot of the profile card on You (always dark). Opens the points sheet. */
const Stat = ({ value, label }) => (
    <span className="min-w-0 flex-1">
        <span className="block font-heading text-[22px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{value}</span>
        <span className="mt-1.5 block text-[13px] font-medium leading-none text-zinc-400">{label}</span>
    </span>
);

const PointsRow = () => {
    const t = useT();
    const points = useNbPoints();
    if (!points.signedIn || !points.loaded) return null;
    const s = streakState(points.streak);
    return (
        <button type="button" onClick={openPoints} className="relative -mx-6 -mb-6 mt-5 flex w-[calc(100%+3rem)] items-center gap-4 border-t border-white/10 px-6 py-4 text-left transition-colors hover:bg-white/[0.05] active:bg-white/[0.08] lg:-mx-7 lg:-mb-7 lg:w-[calc(100%+3.5rem)] lg:px-7">
            <Stat value={points.balance.toLocaleString('en-IN')} label={t('NB points')} />
            <Stat value={s.current} label={t('Day streak')} />
            <ChevronRight size={18} className="shrink-0 text-zinc-500" />
        </button>
    );
};

export default PointsRow;
