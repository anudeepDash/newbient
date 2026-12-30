import { useEffect, useSyncExternalStore } from 'react';
import { showsApi } from './showsApi';
import { artistKey, cleanLineup, spotifyArtistId } from './artists';

/*
 * Artists saved once to use again (api/_lib/savedArtists.js), for the admin's
 * line-up editor: listed shows, ticket sales and campaigns. Read once per page
 * load. If it can't be read, the editor works as before without it.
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
/* Is there something here worth keeping that isn't saved as it is? */
export const canSave = (row, saved) => {
    if (!artistKey(row.name)) return false;
    const r = clean(row);
    if (!(r.image || r.bio || r.instagram || r.spotify || r.songs.length)) return false;
    return !saved || JSON.stringify(r) !== JSON.stringify(clean(saved));
};
