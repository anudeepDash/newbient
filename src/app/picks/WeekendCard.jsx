import React, { useEffect, useRef, useState } from 'react';
import X from '../../icons/x';
import { Button, WhatsAppBadge } from '../../components/app';
import { cn } from '../../lib/utils';
import { useAppStore } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAuthGate } from '../auth/AuthGate';
import { useNearCity } from '../explore/useNearCity';
import { GLASS } from '../pages/parts';
import { useT } from '../../i18n';
import PicksSheet from './PicksSheet';
import { usePicks } from './usePicks';
import { saidLater, sayLater, useHasVerifiedPhone, useTurnOnWeekend, useWeekendWish } from './weekendNote';

/* Home's one-tap weekend note, until it's on (or for a month after "not now"). Without a verified number the tap asks for one first. */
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
                <section aria-label={t('The weekend on WhatsApp')} className={cn('flex items-center gap-3.5 rounded-[1.75rem] p-4 pr-2', GLASS)}>
                    <WhatsAppBadge size={44} />
                    <span className="min-w-0 flex-1">
                        <span className="block font-heading text-[16px] font-extrabold leading-tight tracking-[-0.02em]">{t('The weekend on WhatsApp')}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-gray-600 dark:text-zinc-400">
                            {wished && !verified ? t('Verify your number and it’s on.')
                                : city ? t('Up to three shows in {city}, every Thursday.', { city }) : t('Up to three shows near you, every Thursday.')}
                        </span>
                    </span>
                    <Button size="sm" className="shrink-0" onClick={tap} loading={busy}>{verified ? t('Turn on') : t('Verify')}</Button>
                    <button type="button" onClick={() => { sayLater(); setLater(true); }} aria-label={t('Not now')} className="-ml-2 flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-gray-500 dark:text-zinc-400"><X size={17} /></button>
                </section>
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
