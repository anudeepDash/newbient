import { useEffect } from 'react';
import { create } from 'zustand';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAppStore } from '../../lib/store/appStore';
import { callCreatorApi } from '../creator/api';

/*
 * Your NB points and daily streak: nb_balances/{uid}, written only by the
 * server (api/_lib/nbPoints.js), read live here. claim() is the once-a-day
 * check-in; the server decides the day (India time) and the points.
 * Shared: the top bar, the claim card and You all read the one listener, so a
 * claim shows everywhere at once.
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
/* For the first question asked in Ask Newbi each day (api/_lib/nbPoints.js ASK_POINTS). */
export const ASK_POINTS = 5;

const usePointsStore = create(() => ({ uid: null, data: null, loaded: false, claiming: false, sheetOpen: false }));
const { setState: set, getState: get } = usePointsStore;

export const openPoints = () => set({ sheetOpen: true });
export const closePoints = () => set({ sheetOpen: false });
export const usePointsOpen = () => usePointsStore(s => s.sheetOpen);

let readers = 0;
let stop = null;
const listen = (uid) => {
    stop?.();
    stop = null;
    if (get().uid !== uid) set({ uid, data: null, loaded: false });
    // Dev server only: the sample account's made-up balance (src/dev/previewData.js).
    if (import.meta.env.DEV && window.__nbPreviewPoints) {
        set({ data: window.__nbPreviewPoints, loaded: true });
        return;
    }
    stop = onSnapshot(
        doc(db, 'nb_balances', uid),
        snap => set({ data: snap.exists() ? snap.data() : null, loaded: true }),
        (error) => {
            console.warn('[app/points]', error?.code || error);
            set({ data: null, loaded: true });
        }
    );
};

const claim = async () => {
    const { uid, claiming } = get();
    if (claiming) return { ok: false, error: '' };
    set({ claiming: true });
    const res = await callCreatorApi('nb-streak-claim');
    set({ claiming: false });
    // Show the result straight away; the listener catches up with the same numbers.
    if (res.ok && get().uid === uid) set(s => ({ data: { ...(s.data || {}), balance: res.data.balance, streak: res.data.streak } }));
    return res;
};

export function useNbPoints() {
    const uid = useAppStore(s => s.authUser?.uid);
    const state = usePointsStore();

    useEffect(() => {
        if (!uid || !db) return undefined;
        readers += 1;
        if (readers === 1 || get().uid !== uid) listen(uid);
        return () => {
            readers -= 1;
            if (!readers) { stop?.(); stop = null; }
        };
    }, [uid]);

    const mine = uid && state.uid === uid ? state : { data: null, loaded: false };
    return {
        signedIn: Boolean(uid),
        loaded: mine.loaded,
        balance: Number(mine.data?.balance) || 0,
        streak: mine.data?.streak || null,
        recent: mine.data?.recent || [],
        welcomeGranted: Boolean(mine.data?.welcomeGranted),
        claim,
        claiming: state.claiming,
    };
}

/** What today's check-in is worth: the daily points, and the bonus on every 7th day. */
export const todayWorth = (s) => DAILY_POINTS + (!s.claimedToday && s.next % STREAK_WEEK === 0 ? WEEK_BONUS : 0);
/** How many of this week's seven days are done. */
export const weekDone = (s) => (s.claimedToday ? ((s.current - 1) % STREAK_WEEK) + 1 : s.current % STREAK_WEEK);
