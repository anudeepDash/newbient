import { useEffect, useSyncExternalStore } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { showsApi } from '../../lib/showsApi';

/*
 * What you picked for shows: your city, the types you like, and whether you
 * want the Thursday note on WhatsApp. Read once per sign-in and saved through
 * the server (api/_lib/weekendNote.js), which keeps the record of your choice.
 *   usePicks() → { picks: { city, types, note, saved } | null, phone, stopped }
 */
const EMPTY = { uid: null, picks: null, phone: null, stopped: false };
let state = EMPTY;
const listeners = new Set();
const set = (next) => { state = next; listeners.forEach(fn => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const get = () => state;

const load = async (uid) => {
    const r = await showsApi('picks', null, { method: 'GET' });
    if (r.ok && state.uid === uid) set({ uid, picks: r.data.picks, phone: r.data.phone, stopped: r.data.stopped });
};

export const usePicks = () => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const s = useSyncExternalStore(subscribe, get, get);
    useEffect(() => {
        if (state.uid === uid) return;
        set({ ...EMPTY, uid });
        if (uid) load(uid);
    }, [uid]);
    return s;
};

export const savePicks = async (picks) => {
    const r = await showsApi('picks', picks);
    if (r.ok) set({ uid: state.uid, picks: r.data.picks, phone: r.data.phone, stopped: r.data.stopped });
    return r;
};
