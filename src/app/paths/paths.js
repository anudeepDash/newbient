import { useSyncExternalStore } from 'react';

/*
 * What someone is here for, beyond shows. Everyone gets Home, Explore and You; the
 * Creator and Campus tabs join the bar only for a creator, a verified student, or someone
 * who says "that's me" (the welcome film and the two cards on Home, the rows on You).
 *
 *   seen     the welcome film (Welcome.jsx) has played, or wasn't needed
 *   picked   { creator, campus }: tabs they asked for
 *   closed   { creator, campus }: cards on Home they closed ("Not me")
 *   since    when they first got here (ms): the two cards are on Home for the first
 *            three days only, then they are the rows on You (owner, 2027-01-02)
 *
 *   replay   dev only, never saved: play the film again whatever was seen before
 *
 * Kept on this phone, and for someone signed in on their account too (useWelcome.js), so
 * the film plays once for a person and not again on their next phone. It holds a choice
 * they made and the day they arrived, nothing we watched them do.
 */
const KEY = 'nb-paths';
const EMPTY = { seen: false, picked: {}, closed: {}, since: null };

/* How long the creator and student cards stay on Home, counted from the first visit. */
export const CARD_DAYS = 3;
export const cardsOpen = (since, now = Date.now()) => !since || now - since < CARD_DAYS * 86400000;

const read = () => {
    try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return EMPTY; }
};

let state = typeof window === 'undefined' ? EMPTY : read();
const listeners = new Set();
const write = (next) => {
    state = next;
    try { localStorage.setItem(KEY, JSON.stringify({ ...next, replay: undefined })); } catch { /* storage blocked: it holds for this visit */ }
    listeners.forEach(l => l());
};
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

export const usePaths = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);
export const pickPath = (id, on = true) => { if (Boolean(state.picked[id]) !== on) write({ ...state, picked: { ...state.picked, [id]: on } }); };
export const closePath = (id) => write({ ...state, closed: { ...state.closed, [id]: true } });
export const markPathsSeen = () => write({ ...state, seen: true, replay: false, since: state.since || Date.now() });
/* Their account says the film has played (on another phone): this phone takes that as seen, from that day. */
export const adoptPaths = ({ since } = {}) => write({ ...state, seen: true, since: Math.min(state.since || Infinity, since || Date.now()) });
/* Starts the three days for someone who never had the film (a phone that blocked storage before, say). */
export const startPathsClock = () => { if (!state.since) write({ ...state, since: Date.now() }); };
/* Back to a first visit (the "Play the first visit again" row on You, dev only). */
export const resetPaths = () => write({ ...EMPTY, replay: true });

/*
 * Whether the welcome film plays now: the team has it switched on (welcomeOn.js), we know
 * who they are, and neither this phone nor their account has seen it. Everyone gets it once,
 * creators and students too.
 */
export const welcomeDue = ({ on, known, seen, onAccount, replay }) => Boolean(on === true && known && (replay || (!seen && !onAccount)));
/* Tabs picked here that their account doesn't have yet, and the other way round. Picks are only ever added. */
export const picksToSave = (picked = {}, saved = {}) => ['creator', 'campus'].filter(id => picked[id] && !saved[id]);
export const picksToAdopt = (picked = {}, saved = {}) => ['creator', 'campus'].filter(id => saved[id] && !picked[id]);

/*
 * The tabs for the bar, out of every tab the shell could show (modules.js visibleTabs, which
 * marks a tab `locked` when they don't hold its capability). A locked tab is left out unless
 * they picked it or are on one of its pages, so a shared campaign link still has its tab lit.
 */
export const shownTabs = (tabs, picked = {}, activeId = null) => tabs.filter(({ module, locked }) => !locked || Boolean(picked[module.id]) || module.id === activeId);

/* Starting to apply as a creator, or to verify as a student, is saying "that's me". */
export const pathForPage = (path = '') => (/^\/creator\/apply(\/|$)/.test(path) ? 'creator' : /^\/campus\/verify(\/|$)/.test(path) ? 'campus' : null);

/*
 * The cards under "I'm here for shows" on the welcome film's last screen. Creator and student
 * are always both there, so nobody is left looking at one card: what someone already is comes
 * ticked and can't be unticked (`held`), and the other is theirs to add. Campus only when it
 * can be seen at all.
 */
export const choiceCards = ({ isCreator = false, isStudent = false, campus = true } = {}) => [
    { id: 'creator', held: Boolean(isCreator) },
    campus && { id: 'campus', held: Boolean(isStudent) },
].filter(Boolean);

/* The two paths, in the words used everywhere they're offered. */
export const PATHS = {
    creator: { id: 'creator', to: '/creator', label: 'Join as creator', tab: 'Creator', text: 'Passes and paid work for posting about shows.' },
    campus: { id: 'campus', to: '/campus', label: 'I’m a student', tab: 'Campus', text: 'Student prices, and tasks that earn points.' },
};

/*
 * The picked thing flies down into the tab bar as a green dot, where its tab pops in
 * (nb-tab-in, index.css). `from` is the thing picked, or where it was on screen (the
 * welcome film has gone by then). Transform and opacity only.
 */
export function flyToTab(from, id) {
    if (!from || typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (from.getBoundingClientRect) from = from.getBoundingClientRect();
    // Two frames on: the new tab is in the bar by then.
    requestAnimationFrame(() => requestAnimationFrame(() => {
        const tab = [...document.querySelectorAll(`[data-tab="${id}"]`)].find(el => el.offsetParent !== null);
        if (!tab) return;
        const to = tab.getBoundingClientRect();
        const dot = document.createElement('span');
        dot.setAttribute('aria-hidden', 'true');
        dot.style.cssText = 'position:fixed;left:0;top:0;z-index:60;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:9999px;background:#39FF14;border:2px solid #000;box-shadow:0 8px 20px -6px rgba(57,255,20,0.7);pointer-events:none;will-change:transform,opacity';
        document.body.appendChild(dot);
        const x0 = from.left + from.width / 2;
        const y0 = from.top + from.height / 2;
        // A tab that is still growing in measures zero wide: aim where its middle will be.
        const x1 = to.left + Math.max(to.width, 48) / 2;
        const y1 = to.top + to.height / 2;
        const at = (x, y, s) => `translate3d(${x}px, ${y}px, 0) scale(${s})`;
        const flight = dot.animate([
            { transform: at(x0, y0, 0.4), opacity: 0 },
            { transform: at(x0 + (x1 - x0) * 0.25, y0 - 46, 1.15), opacity: 1, offset: 0.28 },
            { transform: at(x1, y1, 0.75), opacity: 1, offset: 0.92 },
            { transform: at(x1, y1, 0.2), opacity: 0 },
        ], { duration: 620, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' });
        flight.onfinish = flight.oncancel = () => dot.remove();
    }));
}
