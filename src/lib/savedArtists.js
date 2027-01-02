import { useEffect, useSyncExternalStore } from 'react';
import { showsApi } from './showsApi';
import { artistKey, cleanLineup, spotifyArtistId } from './artists';

/*
 * Artists saved once to use again (api/_lib/savedArtists.js), for the admin's
 * line-up editor: listed shows, ticket sales and campaigns. Saving any of those
 * keeps its artists by itself; there's nothing to press. Read once per page load. If it can't be read, the editor works as before without it.
 */
const FIELDS = ['role', 'image', 'instagram', 'spotify', 'bio'];
let state = { artists: [], loaded: false, error: '' };
let asked = false;
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const put = (artist, removed) => set({ artists: [...state.artists.filter(a => a.key !== artist?.key && a.key !== removed), ...(artist ? [artist] : [])].sort((a, b) => a.name.localeCompare(b.name)) });

export const loadSavedArtists = async () => {
    asked = true;
    const res = await showsApi('admin-saved', {});
    if (res.ok) set({ artists: res.data.artists, loaded: true, error: '' });
    else { asked = false; set({ loaded: true, error: res.error }); }
};

export const useSavedArtists = () => {
    const s = useSyncExternalStore(subscribe, () => state, () => state);
    useEffect(() => { if (!asked) loadSavedArtists(); }, []);
    return s;
};

/* → the server's answer: { artist, shows } holds listed shows that changed with it. */
export const saveArtist = async (artist, key) => {
    const res = await showsApi('admin-saved-save', { artist, key }, { timeoutMs: 30000 });
    if (res.ok) put(res.data.artist, res.data.removed);
    return res;
};
export const removeSavedArtist = async (key) => {
    const res = await showsApi('admin-saved-remove', { key });
    if (res.ok) put(null, res.data.removed);
    return res;
};

export const savedFor = (artists, name) => { const key = artistKey(name); return key ? artists.find(a => a.key === key) || null : null; };
const clean = (a) => cleanLineup([{ ...a, name: a.name || '-' }])[0];
/* What the saved artist has that this row doesn't. null when there's nothing to add. */
export const missingFrom = (row, saved) => {
    if (!saved) return null;
    const [r, s] = [clean(row), clean(saved)];
    const patch = Object.fromEntries(FIELDS.filter(k => !r[k] && s[k]).map(k => [k, s[k]]));
    if (!r.songs.length && s.songs.length && !spotifyArtistId(r.spotify || s.spotify)) patch.songs = s.songs;
    return Object.keys(patch).length ? patch : null;
};
/* Nothing filled in but the name, so everything saved can go in without asking. */
export const isBare = (row) => { const r = clean(row); return !(FIELDS.some(k => r[k]) || r.songs.length); };

/* After a ticket sale or campaign is saved: keeps its artists for next time. Quiet, since the save itself went fine. */
export const keepArtists = async (rows) => {
    const artists = cleanLineup(rows);
    if (!artists.length) return;
    const res = await showsApi('admin-saved-keep', { artists }, { timeoutMs: 30000 });
    if (res.ok) loadSavedArtists();
    else console.warn('Artists not kept:', res.error);
};

/*
 * A pasted list for the Artists page → the entries, or a sentence saying what's wrong with it.
 * Accepts Claude's answer as it comes: a JSON list, or { "artists": [...] }, with or without a code fence.
 */
export const readArtistList = (text) => {
    const raw = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    if (!raw) return { artists: [], error: 'Paste the list first.' };
    let data;
    try { data = JSON.parse(raw); } catch { return { artists: [], error: 'That isn’t a list we can read. Paste the whole answer, from [ to ].' }; }
    const artists = (Array.isArray(data) ? data : Array.isArray(data?.artists) ? data.artists : []).filter(a => a && typeof a === 'object' && String(a.name || '').trim());
    return artists.length ? { artists, error: '' } : { artists: [], error: 'There are no artists with a name in that list.' };
};

/* Adds a list to the Artists page, a hundred at a time. → { ok, error, added, updated, same, skipped } with names in each. */
export const addArtistList = async (artists) => {
    const out = { ok: true, error: '', added: [], updated: [], same: [], skipped: [], shows: 0 };
    for (let i = 0; i < artists.length; i += 100) {
        const res = await showsApi('admin-artist-list', { artists: artists.slice(i, i + 100) }, { timeoutMs: 60000 });
        if (!res.ok) { out.ok = false; out.error = res.error; break; }
        ['added', 'updated', 'same', 'skipped'].forEach(k => out[k].push(...(res.data[k] || [])));
        out.shows += res.data.shows || 0;
    }
    if (out.added.length || out.updated.length) loadSavedArtists();
    return out;
};
