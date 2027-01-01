import React, { useCallback, useEffect, useState } from 'react';
import { safeLocalStorage } from '../../lib/storage';
import { isScrollLocked } from '../../hooks/useBodyScrollLock';
import { hasPlayed, markPlayed, newYearFor, REPLAY } from './season';

const splashUp = () => { const el = document.getElementById('nb-splash'); return Boolean(el && !el.hidden); };

/*
 * The New Year celebration (1 to 7 January). It shows nothing until it plays.
 * `auto` is true on pages where it may start by itself.
 */
const NewYear = ({ auto }) => {
    const [year] = useState(() => newYearFor());
    const [play, setPlay] = useState(null); // { id, Show }

    // Only downloaded when it's about to play. If that fails there's simply no show.
    const start = useCallback(() => {
        import('./NewYearShow').then(({ default: Show }) => {
            markPlayed(safeLocalStorage, year);
            setPlay({ id: Date.now(), Show });
        }).catch(() => {});
    }, [year]);

    // Once per device: when the page is on screen and nothing is open over it.
    useEffect(() => {
        if (!year || !auto || hasPlayed(safeLocalStorage, year)) return undefined;
        const timer = setInterval(() => {
            if (splashUp() || document.hidden || isScrollLocked()) return;
            clearInterval(timer);
            start();
        }, 700);
        return () => clearInterval(timer);
    }, [year, auto, start]);

    // Played again from its row on You.
    useEffect(() => {
        if (!year) return undefined;
        const again = () => start();
        window.addEventListener(REPLAY, again);
        return () => window.removeEventListener(REPLAY, again);
    }, [year, start]);

    return play ? <play.Show key={play.id} year={year} onDone={() => setPlay(null)} /> : null;
};

export default NewYear;
