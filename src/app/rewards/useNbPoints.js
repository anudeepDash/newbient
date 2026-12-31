import { useCallback, useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAppStore } from '../../lib/store/appStore';
import { callCreatorApi } from '../creator/api';

/*
 * Your NB points and daily streak: nb_balances/{uid}, written only by the
 * server (api/_lib/nbPoints.js), read live here. claim() is the once-a-day
 * check-in; the server decides the day (India time) and the points.
 */

/** "2026-12-08" in India time, the same day the server counts in. */
export const istToday = (date = new Date()) => new Date(date.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);

const dayBefore = (day) => {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
};

/*
 * Where the streak stands today: claimed already, still alive (claimed
 * yesterday), or gone (a day was missed, so the next claim starts at 1).
 */
export const streakState = (streak, today = istToday()) => {
    const last = streak?.lastDay || null;
    const current = Number(streak?.current) || 0;
    if (last === today) return { claimedToday: true, alive: true, current, next: current };
    if (last && last === dayBefore(today)) return { claimedToday: false, alive: true, current, next: current + 1 };
    return { claimedToday: false, alive: false, current: 0, next: 1 };
};

export const STREAK_WEEK = 7;
export const DAILY_POINTS = 10;
export const WEEK_BONUS = 50;

export function useNbPoints() {
    const uid = useAppStore(s => s.authUser?.uid);
    const [state, setState] = useState({ uid: null, data: null, loaded: false });
    const [claiming, setClaiming] = useState(false);

    useEffect(() => {
        if (!uid || !db) return undefined;
        // Dev server only: the sample account's made-up balance (src/dev/previewData.js).
        if (import.meta.env.DEV && window.__nbPreviewPoints) {
            setState({ uid, data: window.__nbPreviewPoints, loaded: true });
            return undefined;
        }
        return onSnapshot(
            doc(db, 'nb_balances', uid),
            snap => setState({ uid, data: snap.exists() ? snap.data() : null, loaded: true }),
            (error) => {
                console.warn('[app/points]', error?.code || error);
                setState({ uid, data: null, loaded: true });
            }
        );
    }, [uid]);

    const claim = useCallback(async () => {
        setClaiming(true);
        const res = await callCreatorApi('nb-streak-claim');
        setClaiming(false);
        // Show the result straight away; the listener catches up with the same numbers.
        if (res.ok) setState(s => ({ ...s, data: { ...(s.data || {}), balance: res.data.balance, streak: res.data.streak } }));
        return res;
    }, []);

    const mine = state.uid === uid ? state : { data: null, loaded: false };
    return {
        signedIn: Boolean(uid),
        loaded: mine.loaded,
        balance: Number(mine.data?.balance) || 0,
        streak: mine.data?.streak || null,
        recent: mine.data?.recent || [],
        hasBalance: Boolean(mine.data),
        welcomeGranted: Boolean(mine.data?.welcomeGranted),
        claim,
        claiming,
    };
}
