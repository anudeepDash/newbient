import { useEffect, useSyncExternalStore } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { showsApi } from '../../lib/showsApi';
import { sendsGlobalPrivacyControl } from '../../lib/consent';
import { learn, tagsOf } from '../../lib/taste';

/*
 * What you picked for shows (your city, the types you like, the Thursday note on
 * WhatsApp) and what Home has learned from the shows you open. Both live with your
 * account, so every phone you sign in on has them. Read once per sign-in, and saved
 * through the server (api/_lib/weekendNote.js, api/_lib/showTaste.js).
 *   usePicks() → { picks: { city, types, note, saved } | null, phone, stopped, taste: { on, told, tags, seen } | null, ready }
 *   savePicks(picks) · setLearning(on) · forgetTaste() · markTold() · logOpen(uid, item)
 */
const EMPTY = { uid: null, picks: null, phone: null, stopped: false, taste: null, ready: false };
let state = EMPTY;
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const get = () => state;

const load = async (uid) => {
    const r = await showsApi('picks', null, { method: 'GET' });
    if (state.uid !== uid) return;
    // ready: asked and answered, even if the answer never came, so nothing waits on it for good.
    if (!r.ok) { set({ ready: true }); return; }
    set({ picks: r.data.picks, phone: r.data.phone, stopped: r.data.stopped, taste: r.data.taste || null, ready: true });
    flush();
};

/* Reads this account's, once. */
const ensure = (uid) => {
    if (state.uid === uid) return;
    // Someone else's shows never count for the next person on this phone.
    if (state.uid) waiting = [];
    set({ ...EMPTY, uid });
    if (uid) load(uid);
};

export const usePicks = () => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const s = useSyncExternalStore(subscribe, get, get);
    useEffect(() => { ensure(uid); }, [uid]);
    return s;
};

export const savePicks = async (picks) => {
    const r = await showsApi('picks', picks);
    if (r.ok) set({ picks: r.data.picks, phone: r.data.phone, stopped: r.data.stopped });
    return r;
};

/* ── What Home learns ── */

const saveTaste = async (body, now) => {
    const { uid, taste: before } = state;
    if (now) set({ taste: { ...before, ...now } });
    const r = await showsApi('taste', body);
    if (state.uid === uid) set({ taste: r.ok ? r.data.taste : before });
    return r;
};
export const setLearning = (on) => { if (!on) waiting = []; return saveTaste({ on }, on ? { on, told: true } : { on, tags: {}, seen: {} }); };
export const forgetTaste = () => saveTaste({ forget: true }, { tags: {}, seen: {} });

/*
 * Shows opened but not saved yet: signed out, before the account's settings are in, or
 * before Home has said that it learns. Kept in memory only, so for someone who never
 * signs in nothing is stored, and what a guest looked at counts once they do.
 */
let waiting = [];
const flush = () => {
    const { uid, taste } = state;
    if (!uid || !taste || !waiting.length) return;
    if (!taste.on) { waiting = []; return; }
    if (!taste.told) return;
    const opened = waiting.filter(i => learn(taste, i) !== taste);
    waiting = [];
    if (opened.length) saveTaste({ opened });
};
export const markTold = async () => {
    if (!state.taste || state.taste.told) return;
    await saveTaste({ told: true }, { told: true });
    flush();
};

export const logOpen = (uid, item) => {
    // The browser says no to everything optional, so shows opened in it don't count.
    if (sendsGlobalPrivacyControl() || !tagsOf(item).length) return;
    ensure(uid);
    waiting = [...waiting.filter(i => i.key !== item.key), item].slice(-20);
    flush();
};
