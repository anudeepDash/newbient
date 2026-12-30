import { songsByIds, songsByName } from '../../../lib/songLookup';
import { playsMusic, spotifyByName } from '../../../lib/spotifyMatch';
import { spotifyArtistId } from '../../../lib/artists';
import { showsApi } from '../../../lib/showsApi';

/*
 * Finds who the artists on a listed show are, and saves it (admin-artists in
 * api/_lib/showListings.js). Their Spotify page is what matters: the show's page
 * then has their photo and top songs from Spotify by itself. It comes from the
 * ticket page or the list, else by name (spotifyMatch.js).
 *
 * Only someone with no Spotify page gets songs from Apple Music. Found by name
 * alone, those are saved as unsure and stay off the page until a person listens and
 * agrees. Runs in the admin's browser: Apple limits how often one place can ask.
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

/* No songs yet, or only a guess by name for someone whose Apple Music page we now know. */
const needsSongs = (a) => !a.songs?.length || Boolean(a.unsure && a.appleId);

export const artistsOf = (s) => (s.artists?.length ? s.artists : (s.lineup || []).map(name => ({ name })));

/* One show. → { ok, show, missed } or { ok: false, error }. Throws when Apple turns us away, so the caller stops there. */
export const fillArtists = async (show) => {
    const music = !NO_SONGS.includes(show.type);
    const artists = [];
    let missed = false; // The directory turned us away: this show is offered again later.
    for (const a of artistsOf(show)) {
        let spotify = a.spotify || '';
        if (!spotify && !missed && music && playsMusic(a.role)) spotify = await spotifyByName(a.name).catch(() => { missed = true; return ''; });
        artists.push({ ...a, spotify });
    }
    const left = artists.filter(a => !spotifyArtistId(a.spotify) && playsMusic(a.role));
    const ids = left.filter(a => a.appleId && needsSongs(a)).map(a => a.appleId);
    const known = ids.length ? await songsByIds(ids) : new Map();
    const found = [];
    for (const a of artists) {
        let songs = left.includes(a) && needsSongs(a) ? known.get(a.appleId) || [] : [];
        let unsure = false;
        if (music && left.includes(a) && !songs.length && !a.songs?.length && !a.appleId) {
            songs = await searchName(a.name);
            unsure = songs.length > 0;
        }
        if (songs.length || a.spotify) found.push({ name: a.name, spotify: a.spotify, songs, unsure });
    }
    const res = await showsApi('admin-artists', { id: show.id, artists: found, missed }, { timeoutMs: 30000 });
    return res.ok ? { ok: true, show: res.data.show, missed } : res;
};
