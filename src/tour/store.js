import { useSyncExternalStore } from 'react';

/*
 * The live tour's state: which tour is running and the step it's on, and which tours
 * someone has finished. Kept on this device only (the running tour in sessionStorage, so
 * it carries across a page load; the finished ones in localStorage). Nothing is sent
 * anywhere or tied to an account, so none of it needs consent.
 */
const RUNNING = 'nb-tour';
const SEEN = 'nb-tour-seen';
const QUIET = 'nb-tour-quiet';
const EMPTY = new Set();
const subs = new Set();
let running; // undefined until read; then null or { id, i, dir }
let seen = null;

const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const tell = () => subs.forEach(fn => fn());

const readRunning = () => {
    if (running !== undefined) return running;
    try { running = JSON.parse(window.sessionStorage.getItem(RUNNING) || 'null'); } catch { running = null; }
    return running;
};
const setRunning = (next) => {
    running = next;
    try {
        if (next) window.sessionStorage.setItem(RUNNING, JSON.stringify(next));
        else window.sessionStorage.removeItem(RUNNING);
    } catch { /* private mode: the tour just doesn't survive a reload */ }
    tell();
};

/* Starts a tour (at a step, for a link that answers one question). */
export const startTour = (id, i = 0) => setRunning({ id, i, dir: 1 });
/* Moves by `delta` steps; `dir` remembers which way, so a step that can't be shown is passed over that way. */
export const stepTour = (delta) => {
    const at = readRunning();
    if (at) setRunning({ ...at, i: Math.max(0, at.i + delta), dir: delta < 0 ? -1 : 1 });
};
export const stopTour = () => { if (readRunning()) setRunning(null); };

/* The running tour, or null: { id, i, dir }. */
export const useTour = () => useSyncExternalStore(subscribe, readRunning, () => null);

const readSeen = () => {
    if (seen) return seen;
    try { seen = new Set(JSON.parse(window.localStorage.getItem(SEEN) || '[]')); } catch { seen = new Set(); }
    return seen;
};
export const markTourSeen = (id) => {
    if (readSeen().has(id)) return;
    seen = new Set(readSeen()).add(id);
    try { window.localStorage.setItem(SEEN, JSON.stringify([...seen])); } catch { /* it just isn't remembered */ }
    tell();
};
/* The ids of the tours someone has finished. */
export const useSeenTours = () => useSyncExternalStore(subscribe, readSeen, () => EMPTY);

const isQuiet = () => { try { return window.localStorage.getItem(QUIET) === '1'; } catch { return true; } };
export const hushTourNote = () => { try { window.localStorage.setItem(QUIET, '1'); } catch { /* nothing to do */ } tell(); };
/* Whether to show Home's one-line pointer to the tour: until it's waved away or a tour has been finished. */
export const useTourNote = () => useSyncExternalStore(subscribe, () => !isQuiet() && readSeen().size === 0 && !readRunning(), () => false);
