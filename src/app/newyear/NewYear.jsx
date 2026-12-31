import React, { useCallback, useEffect, useState } from 'react';
import PartyPopper from '../../icons/party-popper';
import { safeLocalStorage } from '../../lib/storage';
import { isScrollLocked } from '../../hooks/useBodyScrollLock';
import { useT } from '../../i18n';
import { hasPlayed, markPlayed, newYearFor } from './season';

const splashUp = () => { const el = document.getElementById('nb-splash'); return Boolean(el && !el.hidden); };

/*
 * The party popper in the top bar (1 to 7 January), and the celebration it plays.
 * `auto` is true on pages where it may start by itself.
 */
const NewYear = ({ auto }) => {
    const t = useT();
    const [year] = useState(() => newYearFor());
    const [play, setPlay] = useState(null); // { id, from, Show }

    // Only downloaded when it's about to play. If that fails there's simply no show.
    const start = useCallback((from) => {
        import('./NewYearShow').then(({ default: Show }) => {
            markPlayed(safeLocalStorage, year);
            setPlay({ id: Date.now(), from, Show });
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

    if (!year) return null;

    const tap = (e) => {
        const box = e.currentTarget.getBoundingClientRect();
        start({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    };

    return (
        <>
            <button
                type="button"
                onClick={tap}
                aria-label={t('Play the New Year fireworks')}
                className="flex h-11 w-11 items-center justify-center rounded-xl transition-transform hover:bg-black/[0.04] active:scale-90 dark:hover:bg-white/[0.06]"
            >
                <PartyPopper size={24} variant="sticker" accent="#39FF14" />
            </button>
            {play && <play.Show key={play.id} year={year} from={play.from} onDone={() => setPlay(null)} />}
        </>
    );
};

export default NewYear;
