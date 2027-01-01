import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Flame from '../../icons/flame';
import X from '../../icons/x';
import { isScrollLocked } from '../../hooks/useBodyScrollLock';
import { safeLocalStorage } from '../../lib/storage';
import { useT } from '../../i18n';
import { istToday, openPoints, STREAK_WEEK, streakState, todayWorth, useNbPoints, WEEK_BONUS } from './useNbPoints';
import { noteClaimed, noteDue, noteShown } from './noteTiming';

/*
 * Once a day, a small note drops from the streak button when today isn't claimed: what it's
 * worth, and the claim. It leaves by itself, never covers the page and never takes the focus.
 * It waits its turn: not over a sheet, the cookie or privacy card, the splash or the New Year
 * show, and not when the claim card in Your move is already on screen (noteTiming: how often).
 */
const STAY_MS = 9000;
const DONE_MS = 2200;
const WIDTH = 300;

const busy = () => {
    const splash = document.getElementById('nb-splash');
    return Boolean(document.hidden || isScrollLocked() || (splash && !splash.hidden) || document.querySelector('[data-takes-turn]'));
};
const cardOnScreen = () => [...document.querySelectorAll('[data-claim-card]')].some((el) => {
    const box = el.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= window.innerHeight - 80 && box.left < window.innerWidth;
});

const Note = ({ button, points, s, onGone }) => {
    const t = useT();
    const box = useRef(null);
    const [error, setError] = useState('');
    const [held, setHeld] = useState(false);
    const [place, setPlace] = useState(null);
    const done = s.claimedToday;

    // Under the button, kept inside the screen, with its point at the button's middle.
    useEffect(() => {
        const put = () => {
            const at = button.getBoundingClientRect();
            const wide = document.documentElement.clientWidth;
            const width = Math.min(WIDTH, wide - 24);
            const middle = at.left + at.width / 2;
            const left = Math.max(12, Math.min(middle - width / 2, wide - width - 12));
            setPlace({ top: at.bottom + 6, left, width, point: middle - left });
        };
        put();
        window.addEventListener('resize', put);
        return () => window.removeEventListener('resize', put);
    }, [button]);

    const leave = useCallback(() => {
        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const a = !calm && box.current?.animate?.([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px) scale(0.96)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
        if (a) a.onfinish = onGone; else onGone();
    }, [onGone]);

    useEffect(() => {
        if ((held && !done) || points.claiming) return undefined;
        const timer = setTimeout(leave, done ? DONE_MS : STAY_MS);
        return () => clearTimeout(timer);
    }, [held, done, points.claiming, leave]);

    const shown = Boolean(place);
    useEffect(() => {
        if (!shown || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        box.current?.animate?.([{ opacity: 0, transform: 'translateY(-10px) scale(0.94)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' });
    }, [shown]);

    const claim = async () => {
        setError('');
        const res = await points.claim();
        if (!res.ok) setError(res.error);
    };
    if (!place) return null;
    const bonusIn = STREAK_WEEK - (s.next % STREAK_WEEK || STREAK_WEEK);
    const title = done ? t('Day {n}, done', { n: s.current }) : s.next > 1 ? t('Keep your {n}-day streak', { n: s.current }) : t('Start a streak');
    const line = error || (done ? t('You have {n} NB points.', { n: points.balance.toLocaleString('en-IN') })
        : bonusIn === 0 ? t('Day 7 pays extra today.')
            : bonusIn === 1 ? t('{n} more points tomorrow.', { n: WEEK_BONUS })
                : t('Earn points every day.'));
    return createPortal(
        <div
            ref={box}
            role="status"
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            style={{ top: place.top, left: place.left, width: place.width, transformOrigin: `${place.point}px 0` }}
            className="fixed z-[45] rounded-[1.25rem] bg-[#ff8f4a] p-3.5 text-black shadow-[0_14px_40px_-10px_rgba(0,0,0,0.55)]"
        >
            <span aria-hidden="true" style={{ left: place.point - 7 }} className="absolute -top-1.5 h-3.5 w-3.5 rotate-45 rounded-[3px] bg-[#ff8f4a]" />
            <div className="relative flex items-start gap-2.5">
                <Flame size={38} variant="sticker" accent="#FFFFFF" className="shrink-0 -rotate-6" />
                <button type="button" onClick={() => { openPoints(); onGone(); }} className="min-w-0 flex-1 text-left">
                    <span className="block font-heading text-[17px] font-extrabold leading-tight tracking-[-0.02em]">{title}</span>
                    <span className="mt-0.5 block text-[13px] font-semibold leading-snug text-black/75">{line}</span>
                </button>
                <button type="button" onClick={leave} aria-label={t('Close')} className="-mr-2.5 -mt-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-black/70 hover:text-black"><X size={16} strokeWidth={2.6} /></button>
            </div>
            {!done && (
                <button type="button" onClick={claim} disabled={points.claiming} className="relative mt-2.5 flex h-11 w-full items-center justify-center rounded-full bg-black font-heading text-[15px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60">
                    {points.claiming ? t('Claiming…') : t('Claim +{points}', { points: todayWorth(s) })}
                </button>
            )}
        </div>,
        document.body
    );
};

/* `auto` is true on a tab's own first page, never over a checkout, a form or a ticket. */
const StreakNote = ({ uid, button, auto }) => {
    const points = useNbPoints();
    const s = streakState(points.streak);
    const [up, setUp] = useState(false);
    const waiting = points.loaded && !s.claimedToday;

    useEffect(() => { if (points.loaded && s.claimedToday) noteClaimed(safeLocalStorage, uid); }, [points.loaded, s.claimedToday, uid]);

    useEffect(() => {
        if (!auto || !waiting || up || !noteDue(safeLocalStorage, uid, istToday())) return undefined;
        let clear = 0;
        // A moment of quiet first, so it never lands on top of something that just closed.
        const timer = setInterval(() => {
            clear = busy() ? 0 : clear + 1;
            if (clear < 4) return;
            clearInterval(timer);
            noteShown(safeLocalStorage, uid, istToday());
            if (!cardOnScreen()) setUp(true);
        }, 700);
        return () => clearInterval(timer);
    }, [auto, waiting, up, uid]);

    const gone = useCallback(() => setUp(false), []);
    return up && auto && button.current ? <Note button={button.current} points={points} s={s} onGone={gone} /> : null;
};

export default StreakNote;
