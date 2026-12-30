import { useCallback, useState, useSyncExternalStore } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { t } from '../../i18n';
import { savePicks, usePicks } from './usePicks';

/*
 * The weekend note in one tap: from the sign-in sheet's box, and from Home's card.
 *
 * It's a WhatsApp message people have to ask for (Meta's rule for business numbers,
 * and consent under India's data law), so the box starts empty and nothing here turns
 * it on without a tap. The server keeps the time they asked (api/_lib/weekendNote.js).
 *
 * A yes at sign-in waits here, in this tab, until the account has a verified number;
 * WeekendWish (WeekendCard.jsx) then turns the note on.
 */

const KEY = 'nb-want-weekend';
const listeners = new Set();
const read = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
let wish = typeof window !== 'undefined' && read();
export const wantWeekend = (on) => {
    wish = on;
    try { if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch { /* blocked: kept for this page */ }
    listeners.forEach(fn => fn());
};
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const useWeekendWish = () => useSyncExternalStore(subscribe, () => wish, () => false);

/* turnOn(city) → true once it's on. Keeps the types they already picked. */
export const useTurnOnWeekend = () => {
    const { picks } = usePicks();
    const [busy, setBusy] = useState(false);
    const turnOn = useCallback(async (city) => {
        setBusy(true);
        const r = await savePicks({ city, types: picks?.types || [], note: true });
        setBusy(false);
        const toast = useLegacyStore.getState().addToast;
        if (!r.ok) { toast?.(r.error, 'error'); return false; }
        wantWeekend(false);
        toast?.(r.data.stopped
            ? t('Saved. You told Newbi to stop WhatsApp messages: reply START in our chat to get the note.')
            : t('Done. Shows in {city}, every Thursday. Reply STOP any time.', { city: r.data.picks.city }), 'success');
        return true;
    }, [picks?.types]);
    return { turnOn, busy };
};

/* "Not now" on Home's card: asked again after a month. */
const LATER = 'nb-weekend-later';
export const saidLater = () => { try { return Date.now() - Number(localStorage.getItem(LATER) || 0) < 30 * 86400000; } catch { return false; } };
export const sayLater = () => { try { localStorage.setItem(LATER, String(Date.now())); } catch { /* blocked */ } };

export const useHasVerifiedPhone = () => useAppStore(s => Boolean(s.profile?.phoneVerified));
