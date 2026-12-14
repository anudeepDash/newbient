import { safeSessionStorage } from './storage';

/*
 * Keeps open tabs and Home Screen apps on the live build. A page that stays open (or an
 * installed app that is only ever resumed) never asks the server for HTML again, so it
 * would keep running the build it started with for days.
 *
 * Every build writes its id to /version.json (vite.config.js). The page compares that with
 * the id it was built with: when it comes back to the front, every few minutes while in
 * view, and when moving between pages. On a newer build it reloads at a moment that costs
 * the person nothing: on return to the tab, or on the next move to another page. Never
 * while a form on the page has been typed into.
 */
// eslint-disable-next-line no-undef
export const BUILD_ID = typeof __NB_BUILD__ === 'string' ? __NB_BUILD__ : 'dev';

const RELOADED_FOR = 'nb-reloaded-for';
const CHECK_EVERY_MS = 5 * 60 * 1000;
const MIN_GAP_MS = 30 * 1000;

// What to do with the id the server reports. One reload per new build at most, so a
// deploy that is still settling (or a stale copy somewhere) can't loop the page.
export function isNewerBuild({ current, latest, reloadedFor }) {
    if (!latest || typeof latest !== 'string') return false;
    if (!current || current === 'dev') return false;
    if (latest === current) return false;
    return latest !== reloadedFor;
}

let latest = null;
let stale = false;
let dirty = false;
let lastCheck = 0;
let reloading = false;

function reloadNow() {
    if (reloading) return;
    reloading = true;
    safeSessionStorage.setItem(RELOADED_FOR, latest);
    window.location.reload();
}

async function check() {
    if (stale) return true;
    const now = Date.now();
    if (now - lastCheck < MIN_GAP_MS) return false;
    lastCheck = now;
    try {
        const res = await fetch(`/version.json?t=${now}`, { cache: 'no-store' });
        if (!res.ok) return false;
        const data = await res.json();
        latest = data && data.build;
        stale = isNewerBuild({ current: BUILD_ID, latest, reloadedFor: safeSessionStorage.getItem(RELOADED_FOR) });
    } catch {
        // Offline (a pass at the gate) or a hiccup: the page carries on as it is.
    }
    return stale;
}

// Back in front, or back online: the moment least likely to interrupt anything.
async function onReturn() {
    if (document.visibilityState !== 'visible') return;
    if (await check() && !dirty) reloadNow();
}

export function watchBuildVersion() {
    if (typeof window === 'undefined' || BUILD_ID === 'dev') return;

    // Typing into anything on this page holds the reload back until the person moves on.
    document.addEventListener('input', () => { dirty = true; }, true);

    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    window.addEventListener('online', onReturn);
    window.addEventListener('pageshow', (event) => { if (event.persisted) onReturn(); });
    setInterval(() => { if (document.visibilityState === 'visible') check(); }, CHECK_EVERY_MS);

    // Moving to another page: let the address change, then load that page from the live
    // build instead of drawing it with the old one. Sheets and filters that only change
    // the query string are left alone.
    const { pushState } = window.history;
    window.history.pushState = function patchedPushState(...args) {
        const from = window.location.pathname;
        const result = pushState.apply(this, args);
        if (window.location.pathname !== from) {
            dirty = false;
            if (stale) reloadNow();
            else check();
        }
        return result;
    };

    // The service worker asks each open page whether it runs a build that looks after
    // itself (public/firebase-messaging-sw.js). Answering keeps it from reloading this one.
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', (event) => {
            if (!event.data || event.data.type !== 'nb-build-ping') return;
            if (event.ports && event.ports[0]) event.ports[0].postMessage({ build: BUILD_ID });
            lastCheck = 0;
            onReturn();
        });
    }
}
