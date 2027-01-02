import { useSyncExternalStore } from 'react';

/*
 * The kinds of show someone tapped in Ask Newbi's "what are you into" step, before they
 * have an account (or a city) to keep them with. Kept on this device only. With an
 * account and a city they are saved as their picks instead (app/picks/usePicks).
 */
const KEY = 'nb-ask-likes';
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 20) : []; } catch { return []; } };
let likes = read();
const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const setGuestLikes = (types) => {
    likes = [...new Set(types)].slice(0, 20);
    try { localStorage.setItem(KEY, JSON.stringify(likes)); } catch { /* private mode */ }
    listeners.forEach(fn => fn());
};
export const useGuestLikes = () => useSyncExternalStore(subscribe, () => likes, () => likes);
