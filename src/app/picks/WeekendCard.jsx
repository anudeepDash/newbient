import React, { useEffect, useRef, useState } from 'react';
import X from '../../icons/x';
import { useAppStore } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAuthGate } from '../auth/AuthGate';
import { useNearCity } from '../explore/useNearCity';
import { useT } from '../../i18n';
import PicksSheet from './PicksSheet';
import { usePicks } from './usePicks';
import { saidLater, sayLater, useHasVerifiedPhone, useTurnOnWeekend, useWeekendWish } from './weekendNote';

/* Home's one-tap weekend note: one quiet line of text, no logo or panel (owner, 2027-01-01), until it's on (or for a month after "not now"). Without a verified number the tap asks for one first. */
const WeekendCard = ({ city }) => {
    const t = useT();
    const { picks, stopped } = usePicks();
    const wished = useWeekendWish();
    const verified = useHasVerifiedPhone();
    const { run } = useAuthGate();
    const { turnOn, busy } = useTurnOnWeekend();
    const [later, setLater] = useState(saidLater);
    const [sheet, setSheet] = useState(false);
    const hide = !picks || picks.note || stopped || (later && !wished);
    const tap = () => (city ? run(null, () => turnOn(city), { require: ['phoneVerified'] }) : setSheet(true));
    return (
        <>
            {!hide && (
                <div className="flex items-start gap-1 text-[14px] leading-5 text-gray-600 dark:text-zinc-400">
                    <p className="min-w-0 py-3">
                        {t('Weekly show picks on WhatsApp.')}{' '}
                        <button type="button" onClick={tap} disabled={busy} className="-my-3 whitespace-nowrap py-3 font-semibold text-gray-900 underline decoration-black/25 underline-offset-4 disabled:opacity-60 dark:text-white dark:decoration-white/30">
                            {busy ? t('Turning on…') : verified ? t('Turn on') : t('Verify')}
                        </button>
                    </p>
                    <button type="button" onClick={() => { sayLater(); setLater(true); }} aria-label={t('Not now')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-500 dark:text-zinc-400"><X size={15} /></button>
                </div>
            )}
            <PicksSheet open={sheet} onClose={() => setSheet(false)} startNote />
        </>
    );
};

/* Finishes a yes given at sign-in, wherever they landed, once the number is verified and we know the city. Draws nothing. */
const Finish = () => {
    const { picks } = usePicks();
    const verified = useHasVerifiedPhone();
    const profileCity = useAppStore(s => s.profile?.city || '');
    const { city } = useNearCity(picks?.city || profileCity);
    const signingIn = useLegacyStore(s => s.isAuthOpen);
    const { turnOn } = useTurnOnWeekend();
    const tried = useRef(false);
    const ready = Boolean(picks && verified && city && !signingIn);
    useEffect(() => {
        if (!ready || tried.current) return;
        tried.current = true;
        turnOn(city);
    }, [ready, city, turnOn]);
    return null;
};
export const WeekendWish = () => {
    const wished = useWeekendWish();
    const uid = useAppStore(s => s.authUser?.uid);
    return wished && uid ? <Finish key={uid} /> : null;
};

export default WeekendCard;
