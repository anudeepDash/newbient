import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { showsApi } from '../../lib/showsApi';
import { getJson } from '../../lib/earlyFetch';
import { lastDay } from '../../lib/showListings';

/*
 * Shows sold on other apps, read once per page load from the edge-cached list,
 * and the ones you've said you're going to.
 *
 *   useShowListings() → { shows, loaded }
 *   useShowDetails(id) → { show, done }: one show with its artists, songs and what to know
 *   useMyShows()      → the ids of the shows you're going to
 *   useGoing(show)    → { going, count, setGoing, remind, setRemind }
 */

let state = { shows: [], loaded: false, mine: null, reminders: [], mineFor: null, counts: {} };
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const snapshot = () => state;

/* Dev server only: sample listings kept in this tab, to look at the screens without saving anything. */
const devSamples = () => {
    if (!import.meta.env.DEV) return [];
    try { return JSON.parse(sessionStorage.getItem('nb-sample-listings') || '[]'); } catch { return []; }
};

const todayInIndia = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

/* The list as it was last time (public, a day at most), so coming back shows it at once while the new one arrives. */
const LAST = 'nb-shows';
const readLast = () => {
    try {
        const { at, shows } = JSON.parse(localStorage.getItem(LAST) || '{}');
        if (!Array.isArray(shows) || Date.now() - at > 86400000) return null;
        return shows;
    } catch { return null; }
};
const keepLast = (shows) => { try { localStorage.setItem(LAST, JSON.stringify({ at: Date.now(), shows })); } catch { /* blocked or full */ } };

let asked = false;
const load = () => {
    if (asked) return;
    asked = true;
    const last = readLast();
    if (last?.length) set({ shows: [...devSamples(), ...last], loaded: true });
    getJson('/api/forms?type=shows').then((d) => {
        if (!d?.shows) {
            asked = false;
            if (!last?.length) set({ shows: devSamples(), loaded: true });
            return;
        }
        keepLast(d.shows);
        set({ shows: [...devSamples(), ...d.shows], loaded: true });
    });
};

export const useShowListings = () => {
    const s = useSyncExternalStore(subscribe, snapshot, snapshot);
    useEffect(load, []);
    // The list can be a few minutes old, or the app left open overnight: a show that's over goes either way.
    const today = todayInIndia();
    const shows = useMemo(() => s.shows.filter(x => lastDay(x) >= today), [s.shows, today]);
    return { shows, loaded: s.loaded };
};

/* The full page of one show. The list leaves this out, since songs for every show would make Explore slow to open. */
export const useShowDetails = (id) => {
    const [found, setFound] = useState({ id: null, show: null });
    useEffect(() => {
        let alive = true;
        const sample = devSamples().find(s => s.id === id);
        if (sample) { setFound({ id, show: sample }); return undefined; }
        fetch(`/api/forms?${new URLSearchParams({ type: 'shows', action: 'show', id })}`)
            .then(r => (r.ok ? r.json() : null))
            .catch(() => null)
            .then(d => { if (alive) setFound({ id, show: d?.show || null }); });
        return () => { alive = false; };
    }, [id]);
    return { show: found.id === id ? found.show : null, done: found.id === id };
};

/* Reads what you're going to, once per sign-in. */
const useMine = () => {
    const s = useSyncExternalStore(subscribe, snapshot, snapshot);
    const uid = useAppStore(st => st.authUser?.uid) || null;
    useEffect(() => {
        if (state.mineFor === uid) return;
        set({ mineFor: uid, mine: null, reminders: [] });
        if (uid) showsApi('mine', null, { method: 'GET' }).then((r) => { if (state.mineFor === uid) set({ mine: r.ok ? r.data.ids : [], reminders: (r.ok && r.data.remind) || [] }); });
    }, [uid]);
    return { s, uid };
};

const NONE = [];
export const useMyShows = () => { const { s, uid } = useMine(); return (uid && s.mine) || NONE; };

export const useGoing = (show) => {
    const { s, uid } = useMine();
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
    const setRemind = useCallback(async (on) => {
        const before = state.reminders;
        set({ reminders: on ? [...new Set([...before, id])] : before.filter(x => x !== id) });
        const res = await showsApi('remind', { id, on });
        if (!res.ok) set({ reminders: before });
        return res;
    }, [id]);
    return { going, count, setGoing, remind: going && s.reminders.includes(id), setRemind };
};
