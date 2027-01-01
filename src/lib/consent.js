import { useSyncExternalStore } from 'react';
import { safeLocalStorage } from './storage';

/*
 * Cookie and tracking consent: one choice for newbi.live and the app.
 *
 * Essential storage is always on, because the site can't work without it: keeping
 * you signed in, your language and theme, the "signed in" hint the landing reads,
 * offline copies of passes and unfinished form drafts.
 *
 * There is no banner asking on arrival (owner, 2027-01-01). Optional, off until the
 * visitor turns it on in "Cookie settings" (footers, and You in the app):
 *   media  Videos embedded from YouTube, Vimeo and Instagram, which set their
 *          own cookies. Without it a cover image shows instead.
 * On until the visitor turns it off there:
 *   music  Spotify's artist player, in a frame without lasting storage where the
 *          browser has one (components/app/ArtistLineup). Off, it waits for a tap.
 *
 * A browser that sends Global Privacy Control (Brave does by default) gets no videos.
 * Spotify's player still shows there (owner, 2027-01-02), but only where its frame can't
 * keep cookies, unless the visitor used the Spotify switch: their own choice wins.
 * The choice is kept in localStorage and a cookie shared across *.newbi.live (so the
 * landing site and the app agree), with the date and the policy version it was given
 * under. A new VERSION forgets the old choices.
 *
 * Visit analytics (Vercel) was removed on 25 Dec 2026 to save quota. To bring it back,
 * it needs a yes first, under a new VERSION: nobody has been asked.
 *
 *   getConsent() → { media, music, at, v } | null
 *   setConsent({ media, music }) · useConsent() · openConsentSettings()
 */

export const CONSENT_VERSION = 1;
const KEY = 'nb_consent';
const OPEN_EVENT = 'nb:consent-settings';
const MAX_AGE = 60 * 60 * 24 * 180; // forgotten after six months

const listeners = new Set();
let cached;

const cookieDomain = () => {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return /(^|\.)newbi\.live$/i.test(host) ? '; domain=.newbi.live' : '';
};

/* The browser can load a frame that keeps no cookies or storage (the "credentialless" one). */
const hasStoragelessFrames = () => typeof HTMLIFrameElement !== 'undefined' && 'credentialless' in HTMLIFrameElement.prototype;

export const sendsGlobalPrivacyControl = () => typeof navigator !== 'undefined' && navigator.globalPrivacyControl === true;

const parse = (raw) => {
    try {
        const c = JSON.parse(raw);
        if (!c || c.v !== CONSENT_VERSION || typeof c.at !== 'number') return null;
        if (Date.now() - c.at > MAX_AGE * 1000) return null;
        // Older choices only asked about videos, so only Spotify's own switch turns Spotify off.
        return { media: c.media === true, music: c.music !== false, musicSet: typeof c.music === 'boolean', at: c.at, v: c.v };
    } catch {
        return null;
    }
};

function read() {
    if (typeof window === 'undefined') return null;
    let saved = parse(safeLocalStorage.getItem(KEY));
    if (!saved) {
        try {
            const m = document.cookie.match(/(?:^|;\s*)nb_consent=([^;]+)/);
            if (m) saved = parse(decodeURIComponent(m[1]));
        } catch { /* cookies blocked */ }
    }
    // Global Privacy Control is a "no" to anything that sets cookies, whatever was saved before.
    if (sendsGlobalPrivacyControl()) return { media: false, music: saved?.musicSet ? saved.music : hasStoragelessFrames(), at: saved?.at || 0, v: CONSENT_VERSION, gpc: true };
    return saved;
}

export function getConsent() {
    if (cached === undefined) cached = read();
    return cached;
}

export function setConsent({ media = false, music = false } = {}) {
    const value = { media: Boolean(media), music: Boolean(music), at: Date.now(), v: CONSENT_VERSION };
    const raw = JSON.stringify(value);
    safeLocalStorage.setItem(KEY, raw);
    try {
        const secure = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${KEY}=${encodeURIComponent(raw)}; path=/; max-age=${MAX_AGE}; SameSite=Lax${secure}${cookieDomain()}`;
    } catch { /* cookies blocked */ }
    cached = read();
    listeners.forEach((l) => l());
}

const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};

/* The current choice (null until one is made); re-renders when it changes. */
export function useConsent() {
    return useSyncExternalStore(subscribe, getConsent, () => null);
}

/* Opens the cookie settings (components/consent/CookieSettings), e.g. from a footer link. */
export function openConsentSettings() {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_EVENT));
}

export const onOpenConsentSettings = (fn) => {
    window.addEventListener(OPEN_EVENT, fn);
    return () => window.removeEventListener(OPEN_EVENT, fn);
};
