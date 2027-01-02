/*
 * The line-up on ticket pages (upcoming_events.lineup) and campaigns
 * (campaigns.lineup): the same list, the same editor and the same display.
 *
 *   lineup  [{ name, role, image, instagram, spotify, bio, songs }]   in the order shown
 *   spotify  a plain open.spotify.com link: an artist page, or a track, album or playlist
 *   songs    [{ title, preview, link }]  up to 5: Apple's 30-second preview and the song's
 *            Apple Music page (src/lib/songLookup.js finds them)
 *
 * Shared with the server (api/_lib/outreach.js), so no browser-only code here.
 */

export const MAX_ARTISTS = 40;
export const MAX_BIO = 600;
export const MAX_SONGS = 5;

const str = (v) => (v === undefined || v === null ? '' : String(v));
const httpsOrBlank = (v) => (/^https:\/\/\S+$/i.test(str(v).trim()) ? str(v).trim() : '');

const SPOTIFY_URL = /^(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(artist|album|playlist|track)\/([A-Za-z0-9]{22})(?:[/?#]|$)/i;
const SPOTIFY_URI = /^spotify:(artist|album|playlist|track):([A-Za-z0-9]{22})$/i;

/** A pasted Spotify link or URI → { type, id }, or null when it isn't one we can show. */
export const parseSpotify = (value) => {
    const text = str(value).trim();
    const m = text.match(SPOTIFY_URL) || text.match(SPOTIFY_URI);
    return m ? { type: m[1].toLowerCase(), id: m[2] } : null;
};

/** The link without Spotify's share tracking (?si=…), or ''. */
export const cleanSpotify = (value) => {
    const s = parseSpotify(value);
    return s ? `https://open.spotify.com/${s.type}/${s.id}` : '';
};

/** Their Spotify page's id when the link is an artist's own page (not a song or a playlist), or ''. */
export const spotifyArtistId = (value) => { const s = parseSpotify(value); return s?.type === 'artist' ? s.id : ''; };

/** The photo to show: the one uploaded, else the one on their Spotify page (api/_lib/artistPhoto.js), else ''. */
export const artistPhoto = (a) => {
    if (a?.image) return a.image;
    const id = spotifyArtistId(a?.spotify);
    return id ? `/api/forms?type=artist-photo&id=${id}` : '';
};

/** Spotify's player for a link: { src, height }, or null. */
export const spotifyEmbed = (value) => {
    const s = parseSpotify(value);
    return s ? { src: `https://open.spotify.com/embed/${s.type}/${s.id}`, height: s.type === 'track' ? 152 : 352 } : null;
};

const APPLE_PREVIEW = /^https:\/\/[a-z0-9-]+\.itunes\.apple\.com\/\S+$/i;
const APPLE_MUSIC = /^https:\/\/(?:geo\.)?music\.apple\.com\/\S+$/i;

/** The songs to play: only Apple's own previews and links. */
export const cleanSongs = (songs) => (Array.isArray(songs) ? songs : [])
    .map(s => ({
        title: str(s?.title).trim().slice(0, 120),
        preview: APPLE_PREVIEW.test(str(s?.preview).trim()) ? str(s.preview).trim() : '',
        link: APPLE_MUSIC.test(str(s?.link).trim()) ? str(s.link).trim() : '',
    }))
    .filter(s => s.title && s.preview)
    .slice(0, MAX_SONGS);

/** The artist id in an Apple Music artist link, or ''. */
export const parseAppleArtist = (value) => str(value).trim().match(/^https:\/\/music\.apple\.com\/(?:[a-z]{2}\/)?artist\/(?:[^/?#]+\/)?(\d+)(?:[/?#]|$)/i)?.[1] || '';

/** The same artist however the name is typed: "MC Ravi", "mc ravi", "Anaïs" and "Anais". '' when nothing's left. */
export const artistKey = (name) => str(name).normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 80);

/*
 * The Artists page (app/artists): saved artists the team chose to show, each with
 * how big they are and the kind of music. Kept on the same saved_artists doc as
 * their photo, description and links, so there is one record per artist.
 */
export const ARTIST_TYPES = ['Bollywood', 'Punjabi', 'Hip-hop', 'Indie', 'Pop', 'EDM', 'Rock and metal', 'Classical and folk', 'South Indian', 'Regional'];
export const ARTIST_SIZES = ['big', 'medium'];
export const artistTypeOf = (v) => ARTIST_TYPES.find(x => x.toLowerCase() === str(v).trim().toLowerCase()) || '';
/** { listed, size, type } from anything: what the Artists page needs besides the artist. */
export const cleanListing = (a) => ({ listed: a?.listed === true, size: ARTIST_SIZES.includes(a?.size) ? a.size : '', type: artistTypeOf(a?.type) });

/** An Instagram handle from "@name", "name" or a profile link. */
export const cleanInstagram = (value) => str(value).trim()
    .replace(/^@/, '')
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/[/?#].*$/, '')
    .slice(0, 40);

/** What gets saved, and what pages show: named entries only, links checked. */
export const cleanLineup = (list) => (Array.isArray(list) ? list : [])
    .filter(a => str(a?.name).trim())
    .slice(0, MAX_ARTISTS)
    .map(a => ({
        name: str(a.name).trim().slice(0, 80),
        role: str(a.role).trim().slice(0, 40),
        image: httpsOrBlank(a.image),
        instagram: cleanInstagram(a.instagram),
        spotify: cleanSpotify(a.spotify),
        bio: str(a.bio).trim().slice(0, MAX_BIO),
        songs: cleanSongs(a.songs),
    }));

let seq = 0;
/** A stored entry (or nothing, for a blank one) → an editor row. */
export const artistRow = (a = {}) => {
    seq += 1;
    return {
        id: `artist-${Date.now().toString(36)}-${seq}`,
        name: str(a.name), role: str(a.role), image: str(a.image), instagram: str(a.instagram), spotify: str(a.spotify), bio: str(a.bio),
        songs: cleanSongs(a.songs),
    };
};

/** What stops the line-up from being saved, or ''. Details without a name would be lost silently. */
export const lineupProblem = (list) => {
    for (const [i, a] of (list || []).entries()) {
        const name = str(a.name).trim();
        if (!name && (cleanSongs(a.songs).length || ['role', 'image', 'instagram', 'spotify', 'bio'].some(k => str(a[k]).trim()))) return `Artist ${i + 1} needs a name.`;
        if (str(a.spotify).trim() && !parseSpotify(a.spotify)) return `${name || `Artist ${i + 1}`}: that isn’t a Spotify artist, track, album or playlist link.`;
    }
    return '';
};
