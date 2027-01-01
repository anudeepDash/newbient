import React from 'react';
import ChevronRight from '../../icons/chevron-right';
import { useT } from '../../i18n';
import { openPoints, streakState, useNbPoints } from './useNbPoints';

/* Your points and streak as one line of text under your name on You. Opens the points sheet. */
const PointsRow = () => {
    const t = useT();
    const points = useNbPoints();
    if (!points.signedIn || !points.loaded) return null;
    const { current } = streakState(points.streak);
    const balance = points.balance.toLocaleString('en-IN');
    return (
        <button type="button" onClick={openPoints} style={{ WebkitTapHighlightColor: 'transparent' }} className="group -my-1 flex min-h-11 items-center gap-1.5 text-left text-[15px] text-gray-600 transition-opacity active:opacity-60 dark:text-zinc-400">
            <span className="tabular-nums underline-offset-4 group-hover:underline group-hover:decoration-1">
                <b className="font-bold text-gray-950 dark:text-white">{balance}</b> {t('NB points')}
                {current > 0 && <> · <b className="font-bold text-gray-950 dark:text-white">{current}</b> {t('day streak')}</>}
            </span>
            <ChevronRight size={16} className="shrink-0 text-gray-400" />
        </button>
    );
};

export default PointsRow;
