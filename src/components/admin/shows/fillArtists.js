import { songsByIds, songsByName } from '../../../lib/songLookup';
import { lookupSpotify } from '../../../lib/spotifyLookup';
import { showsApi } from '../../../lib/showsApi';
import { useStore } from '../../../lib/store';

/*
 * Finds songs and photos for the artists on listed shows, and saves them
 * (admin-artists in api/_lib/showListings.js). An artist whose Apple Music page
 * the ticket site names gets those songs straight away. One found only by name
 * is saved as unsure and stays off the page until a person listens and agrees,
 * since two artists can share a name. Photos come from their Spotify page, as in
 * the line-up editor. Runs in the admin's browser: Apple limits how often one
 * place can ask.
 */
const NO_SONGS = ['Comedy', 'Theatre'];
const GAP_MS = 3200; // Apple allows about 20 searches a minute.
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const byName = new Map(); // The same artist can be on several shows.
let lastSearch = 0;

const searchName = async (name) => {
    const key = name.toLowerCase();
    if (byName.has(key)) return byName.get(key);
    await wait(Math.max(0, lastSearch + GAP_MS - Date.now()));
    lastSearch = Date.now();
    const songs = await songsByName(name);
    byName.set(key, songs);
    return songs;
};

const photoOf = async (link) => {
    try {
        const { file } = await lookupSpotify(link);
        return file ? await useStore.getState().uploadFile(file) || '' : '';
    } catch { return ''; }
};

/* No songs yet, or only a guess by name for someone whose Apple Music page we now know. */
const needsSongs = (a) => !a.songs?.length || Boolean(a.unsure && a.appleId);

export const artistsOf = (s) => (s.artists?.length ? s.artists : (s.lineup || []).map(name => ({ name })));

/* One show. → { ok, show } or { ok: false, error }. Throws when Apple turns us away, so the caller stops there. */
export const fillArtists = async (show) => {
    const artists = artistsOf(show);
    const ids = artists.filter(a => a.appleId && needsSongs(a)).map(a => a.appleId);
    const known = ids.length ? await songsByIds(ids) : new Map();
    const found = [];
    for (const a of artists) {
        let songs = needsSongs(a) ? known.get(a.appleId) || [] : [];
        let unsure = false;
        if (!songs.length && !a.songs?.length && !a.appleId && !NO_SONGS.includes(show.type)) {
            songs = await searchName(a.name);
            unsure = songs.length > 0;
        }
        const image = !a.image && /\/artist\//.test(a.spotify || '') ? await photoOf(a.spotify) : '';
        if (songs.length || image) found.push({ name: a.name, songs, unsure, image });
    }
    const res = await showsApi('admin-artists', { id: show.id, artists: found }, { timeoutMs: 30000 });
    return res.ok ? { ok: true, show: res.data.show } : res;
};
