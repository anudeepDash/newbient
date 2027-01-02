import { useEffect, useSyncExternalStore } from 'react';
import { getJson } from '../../lib/earlyFetch';
import { ARTIST_TYPES, artistKey } from '../../lib/artists';

/*
 * The artists on the Artists page (api/_lib/artistDirectory.js), read once per
 * page load from the edge-cached list. The list as it was last time shows at once
 * while the new one arrives.
 *
 *   useArtists() → { artists, loaded }
 */

let state = { artists: [], loaded: false };
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const snapshot = () => state;

/* Dev server only: sample artists kept in this tab, to look at the screens without saving anything. */
const devSamples = () => {
    if (!import.meta.env.DEV) return [];
    try { return JSON.parse(sessionStorage.getItem('nb-sample-artists') || '[]').map(a => ({ key: artistKey(a.name), size: 'medium', type: '', bio: '', spotify: '', instagram: '', image: '', ...a })); } catch { return []; }
};

const LAST = 'nb-artists';
const readLast = () => {
    try {
        const { at, artists } = JSON.parse(localStorage.getItem(LAST) || '{}');
        return Array.isArray(artists) && Date.now() - at < 7 * 86400000 ? artists : null;
    } catch { return null; }
};
const keepLast = (artists) => { try { localStorage.setItem(LAST, JSON.stringify({ at: Date.now(), artists })); } catch { /* blocked or full */ } };

let asked = false;
const load = () => {
    if (asked) return;
    asked = true;
    const last = readLast();
    if (last?.length) set({ artists: [...devSamples(), ...last], loaded: true });
    getJson('/api/forms?type=shows&action=artists').then((d) => {
        if (!d?.artists) {
            asked = false;
            if (!last?.length) set({ artists: devSamples(), loaded: true });
            return;
        }
        keepLast(d.artists);
        set({ artists: [...devSamples(), ...d.artists], loaded: true });
    });
};

export const useArtists = () => {
    const s = useSyncExternalStore(subscribe, snapshot, snapshot);
    useEffect(load, []);
    return s;
};

/* Big names first, then by name. */
export const bySize = (a, b) => (a.size === b.size ? a.name.localeCompare(b.name) : a.size === 'big' ? -1 : 1);

/* The kinds of music that have someone, in our own order. */
export const typesIn = (artists) => ARTIST_TYPES.filter(type => artists.some(a => a.type === type));

/* Typed text against the name, however it's spelt ("krsna" finds KR$NA; "ap dhil" finds AP Dhillon). */
export const matchesArtist = (a, query) => {
    const q = artistKey(query);
    if (!q) return true;
    return artistKey(a.name).includes(q) || artistKey(a.name.replace(/\$/g, 's')).includes(q);
};

/* Shows with this artist in the line-up. items: Explore's items, each with `lineup` (names). */
export const playsIn = (artist, items) => {
    const key = artistKey(artist?.name);
    return key ? items.filter(i => (i.lineup || []).some(n => artistKey(typeof n === 'string' ? n : n?.name) === key)) : [];
};

/* The artists a sentence names ("is seedhe maut playing this week?"). Short names are left out: "King" is in too many sentences. */
export const namedIn = (artists, text) => {
    const q = artistKey(text);
    return q ? artists.filter((a) => { const k = artistKey(a.name); return k.length >= 4 && q.includes(k); }) : [];
};
