import React, { useLayoutEffect, useRef, useState } from 'react';
import Flame from '../../icons/flame';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { openPoints, streakState, todayWorth, useNbPoints, WEEK_BONUS } from './useNbPoints';

/*
 * Today's check-in as one of the bright "Your move" cards (Home and Campus). Nothing is
 * claimed on its own: the person taps, the server decides the day and the points. Once
 * claimed it stays, saying so, until they leave the page, so nothing jumps under their thumb.
 */
export const useClaimMove = () => {
    const points = useNbPoints();
    const s = streakState(points.streak);
    const waiting = points.signedIn && points.loaded && !s.claimedToday;
    const [seen, setSeen] = useState(false);
    if (waiting && !seen) setSeen(true);
    return { points, s, waiting, show: points.signedIn && points.loaded && (waiting || seen) };
};

/*
 * The cards load at different moments, and a snapping row follows the card it was on when one
 * arrives before it. So until someone scrolls it, the row goes back to its first card.
 */
export const useRailStart = (order) => {
    const rail = useRef(null);
    const moved = useRef(false);
    useLayoutEffect(() => { if (!moved.current && rail.current) rail.current.scrollLeft = 0; }, [order]);
    const touch = () => { moved.current = true; };
    return { ref: rail, onPointerDown: touch, onWheel: touch, onKeyDown: touch };
};

const ClaimCard = ({ move, className }) => {
    const t = useT();
    const [error, setError] = useState('');
    const { points, s, waiting } = move;
    const worth = todayWorth(s);
    const claim = async () => {
        setError('');
        const res = await points.claim();
        if (!res.ok) setError(res.error);
    };
    const big = !waiting ? t('Day {n}, done', { n: s.current }) : s.next > 1 ? t('Day {n} of your streak', { n: s.next }) : t('Start a streak');
    const small = error || (!waiting ? t('You have {n} NB points. See you tomorrow.', { n: points.balance.toLocaleString('en-IN') })
        : worth > WEEK_BONUS ? t('Seven days in a row, so today pays extra.') : t('Check in every day. Every 7th day pays {n} more.', { n: WEEK_BONUS }));
    return (
        <button
            type="button"
            data-claim-card
            onClick={waiting ? claim : openPoints}
            disabled={points.claiming}
            style={{ WebkitTapHighlightColor: 'transparent' }}
            className={cn('relative flex w-full flex-col overflow-hidden rounded-[1.5rem] bg-[#ff8f4a] p-4 text-left text-black transition-transform duration-200 active:scale-[0.97]', className)}
        >
            <Flame size={64} variant="sticker" accent="#FFFFFF" className="pointer-events-none absolute -bottom-2.5 -right-1.5 -rotate-6" />
            <span className="font-heading text-[19px] font-extrabold leading-[1.1] tracking-[-0.03em]">{big}</span>
            <span role={error ? 'alert' : 'status'} className="mb-3 mt-1 line-clamp-3 text-[13px] font-semibold leading-snug text-black/75">{small}</span>
            <span className="mt-auto flex h-8 items-center self-start rounded-full bg-black px-3.5 text-[13px] font-bold text-white">{points.claiming ? t('Claiming…') : waiting ? t('Claim +{points}', { points: worth }) : t('See your points')}</span>
        </button>
    );
};

export default ClaimCard;
