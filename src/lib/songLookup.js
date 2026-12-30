import { MAX_SONGS, cleanSongs, parseAppleArtist } from './artists';

/*
 * An artist's popular songs, from Apple's public iTunes lookup (no account or
 * key). Each comes with a 30-second preview Apple hosts for playing on other
 * sites next to a link to the song. Only the admin editor calls this, on a tap;
 * the songs picked are saved with the line-up.
 */
const ask = async (path, params) => {
    const res = await fetch(`https://itunes.apple.com/${path}?${new URLSearchParams({ country: 'IN', ...params })}`, { credentials: 'omit' });
    if (!res.ok) throw new Error(`Apple answered ${res.status}`);
    return (await res.json()).results || [];
};

/** Songs from Apple's answer: one per title (no remixes or instrumentals of a song already in), most popular first. */
export const pickSongs = (results) => {
    const seen = new Set();
    return cleanSongs((results || [])
        .filter(r => r.wrapperType === 'track' && r.kind === 'song' && r.previewUrl)
        .filter((r) => {
            const key = String(r.trackName || '').toLowerCase().replace(/[([].*$/, '').replace(/ - .*$/, '').trim();
            return key && !seen.has(key) && seen.add(key);
        })
        .slice(0, MAX_SONGS)
        .map(r => ({ title: r.trackName, preview: r.previewUrl, link: r.trackViewUrl })));
};

/** nameOrLink: an artist's name, or their Apple Music page when the name finds someone else. → { artist, songs } */
export const findSongs = async (nameOrLink) => {
    const text = String(nameOrLink || '').trim();
    let id = parseAppleArtist(text);
    if (!id) {
        const found = await ask('search', { term: text, media: 'music', entity: 'musicArtist', limit: '10' });
        // Only the same name: a near match would put someone else's songs on the page.
        id = found.find(a => String(a.artistName || '').trim().toLowerCase() === text.toLowerCase())?.artistId;
    }
    if (!id) return { artist: '', songs: [] };
    const results = await ask('lookup', { id: String(id), entity: 'song', limit: '25' });
    return { artist: results.find(r => r.wrapperType === 'artist')?.artistName || '', songs: pickSongs(results) };
};

/** Several artists in one go, by Apple Music id. → Map(id → songs) */
export const songsByIds = async (ids) => {
    const results = await ask('lookup', { id: ids.join(','), entity: 'song', limit: '12' });
    // Each artist comes first, then their songs (some credited to whoever they sang with).
    const out = new Map();
    let songs = null;
    for (const r of results) {
        if (r.wrapperType === 'artist') { songs = []; out.set(String(r.artistId), songs); } else songs?.push(r);
    }
    return new Map([...out].map(([id, list]) => [id, pickSongs(list)]));
};

/** By name alone, in one request: songs by whoever has exactly that name. A person should check they're the right artist. */
export const songsByName = async (name) => {
    const wanted = String(name || '').trim().toLowerCase();
    const results = (await ask('search', { term: wanted, media: 'music', entity: 'song', attribute: 'artistTerm', limit: '40' }))
        .filter(r => String(r.artistName || '').trim().toLowerCase() === wanted);
    // Two artists can share a name: keep to the first one's songs, never a mix.
    return pickSongs(results.filter(r => r.artistId === results[0].artistId));
};
