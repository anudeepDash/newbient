import { useEffect, useSyncExternalStore } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { showsApi } from '../../lib/showsApi';
import { artistKey } from '../../lib/artists';

/*
 * The artists and venues someone follows, to be told when a new show of theirs is listed
 * (api/_lib/showFollows.js). Kept with their account and read once per sign-in.
 *   useFollows() → { list: [{ kind: 'artist' | 'venue', key, name }], ready }
 *   setFollow(kind, name, on) → the server's answer; the list changes at once and goes back if it says no
 */
let state = { uid: null, list: null };
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const get = () => state;
const NONE = [];

/* The same key the server files a follow under: the name without spaces or punctuation; a venue by its name before the comma. */
export const followKeyOf = (kind, name) => artistKey(kind === 'venue' ? String(name || '').split(',')[0] : name);
export const isFollowing = (list, kind, name) => { const key = followKeyOf(kind, name); return Boolean(key) && list.some(f => f.kind === kind && f.key === key); };

export const useFollows = () => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const s = useSyncExternalStore(subscribe, get, get);
    useEffect(() => {
        if (state.uid === uid) return;
        set({ uid, list: null });
        if (uid) showsApi('follows', null, { method: 'GET' }).then((r) => { if (state.uid === uid) set({ list: r.ok ? r.data.follows || [] : [] }); });
    }, [uid]);
    return { list: (s.uid === uid && s.list) || NONE, ready: !uid || (s.uid === uid && s.list !== null) };
};

export const setFollow = async (kind, name, on) => {
    const before = state.list || [];
    const key = followKeyOf(kind, name);
    const shown = kind === 'venue' ? String(name).split(',')[0].trim() : String(name).trim();
    set({ list: on ? [{ kind, key, name: shown }, ...before.filter(f => !(f.kind === kind && f.key === key))] : before.filter(f => !(f.kind === kind && f.key === key)) });
    const r = await showsApi('follow', { kind, name: shown, on });
    set({ list: r.ok ? r.data.follows || [] : before });
    return r;
};

/* Which followed name a thing carries (an act on its bill, or its venue), or null. */
export const followedOn = (thing, list) => {
    if (!list.length) return null;
    const artists = new Map(list.filter(f => f.kind === 'artist').map(f => [f.key, f.name]));
    const act = (thing.lineup || []).map(a => (typeof a === 'string' ? a : a?.name)).find(n => artists.has(artistKey(n)));
    if (act) return act;
    const venue = list.find(f => f.kind === 'venue' && f.key === followKeyOf('venue', thing.venue));
    return venue && thing.venue ? venue.name : null;
};
