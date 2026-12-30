import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { showsApi } from '../../lib/showsApi';

/*
 * Shows sold on other apps, read once per page load from the edge-cached list,
 * and the ones you've said you're going to.
 *
 *   useShowListings() → { shows, loaded }
 *   useGoing(show)    → { going, count, busy, toggle }
 */

let state = { shows: [], loaded: false, mine: null, mineFor: null, counts: {} };
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const snapshot = () => state;

/* Dev server only: sample listings kept in this tab, to look at the screens without saving anything. */
const devSamples = () => {
    if (!import.meta.env.DEV) return [];
    try { return JSON.parse(sessionStorage.getItem('nb-sample-listings') || '[]'); } catch { return []; }
};

let asked = false;
const load = () => {
    if (asked) return;
    asked = true;
    fetch('/api/forms?type=shows')
        .then(r => (r.ok ? r.json() : null))
        .then(d => set({ shows: [...devSamples(), ...(d?.shows || [])], loaded: true }))
        .catch(() => { asked = false; set({ shows: devSamples(), loaded: true }); });
};

export const useShowListings = () => {
    const s = useSyncExternalStore(subscribe, snapshot, snapshot);
    useEffect(load, []);
    return { shows: s.shows, loaded: s.loaded };
};

export const useGoing = (show) => {
    const s = useSyncExternalStore(subscribe, snapshot, snapshot);
    const uid = useAppStore(st => st.authUser?.uid) || null;
    useEffect(() => {
        if (state.mineFor === uid) return;
        set({ mineFor: uid, mine: null });
        if (uid) showsApi('mine', null, { method: 'GET' }).then((r) => { if (state.mineFor === uid) set({ mine: r.ok ? r.data.ids : [] }); });
    }, [uid]);
    const id = show?.id;
    const going = Boolean(uid && s.mine?.includes(id));
    const count = s.counts[id] ?? show?.going ?? 0;
    /* on: true or false. Shows at once, and goes back if the server says no. */
    const setGoing = useCallback(async (on) => {
        const before = { mine: state.mine, counts: state.counts };
        const now = state.counts[id] ?? show?.going ?? 0;
        const was = Boolean(state.mine?.includes(id));
        set({
            mine: on ? [...new Set([...(state.mine || []), id])] : (state.mine || []).filter(x => x !== id),
            counts: { ...state.counts, [id]: Math.max(0, now + (on === was ? 0 : on ? 1 : -1)) },
        });
        const res = await showsApi('going', { id, on });
        if (res.ok) set({ counts: { ...state.counts, [id]: res.data.count } });
        else set(before);
        return res;
    }, [id, show?.going]);
    return { going, count, setGoing };
};
