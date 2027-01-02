import { useSyncExternalStore } from 'react';

/*
 * The live tour's state: which tour is running and the step it's on, and which tours
 * someone has finished. Kept on this device only (the running tour in sessionStorage, so
 * it carries across a page load; the finished ones in localStorage). Nothing is sent
 * anywhere or tied to an account, so none of it needs consent.
 */
const RUNNING = 'nb-tour';
const SEEN = 'nb-tour-seen';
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

/*
 * The N. offering to help: { tour, title, body, path, wait }. After the welcome film it offers
 * the way around; after that, each tab's own guide the first time they open it. In memory
 * only, for the page (`path`) it was made on. Each is offered once on this phone, whatever they
 * answer (owner, 2027-01-02: "make sure this doesn't show up again without people asking");
 * after that the tours are on You and in Ask Newbi.
 */
const NEW = 'nb-tour-new';
const ASKED = 'nb-tour-asked';
let offer = null;
export const offerTour = (next) => { offer = next; tell(); };
export const dropOffer = () => { if (offer) { offer = null; tell(); } };
export const useTourOffer = () => useSyncExternalStore(subscribe, () => offer, () => null);

const keep = (key, value) => { try { window.localStorage.setItem(key, value); } catch { /* private mode: it just isn't remembered */ } };
const kept = (key) => { try { return window.localStorage.getItem(key); } catch { return null; } };
/* They met Newbi through the welcome film on this phone: new, so the tabs' guides are offered. */
export const markNew = () => keep(NEW, '1');
/* Whether to offer a guide: to someone new, once each, and not one they've finished. */
export const canOffer = (id) => kept(NEW) === '1' && !(kept(ASKED) || '').split(',').includes(id) && !readSeen().has(id);
export const markAsked = (id) => keep(ASKED, [...new Set([...(kept(ASKED) || '').split(',').filter(Boolean), id])].join());

/* Starts a tour (at a step, for a link that answers one question). However it was started, it isn't offered after that. */
export const startTour = (id, i = 0) => { offer = null; markAsked(id); setRunning({ id, i, dir: 1 }); };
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
