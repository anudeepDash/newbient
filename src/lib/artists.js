/*
 * The line-up on ticket pages (upcoming_events.lineup) and campaigns
 * (campaigns.lineup): the same list, the same editor and the same display.
 *
 *   lineup  [{ name, role, image, instagram, spotify, bio }]   in the order shown
 *   spotify  a plain open.spotify.com link: an artist page, or a track, album or playlist
 *
 * Shared with the server (api/_lib/outreach.js), so no browser-only code here.
 */

export const MAX_ARTISTS = 40;
export const MAX_BIO = 600;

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

/** Spotify's player for a link: { src, height }, or null. */
export const spotifyEmbed = (value) => {
    const s = parseSpotify(value);
    return s ? { src: `https://open.spotify.com/embed/${s.type}/${s.id}`, height: s.type === 'track' ? 152 : 352 } : null;
};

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
    }));

let seq = 0;
/** A stored entry (or nothing, for a blank one) → an editor row. */
export const artistRow = (a = {}) => {
    seq += 1;
    return {
        id: `artist-${Date.now().toString(36)}-${seq}`,
        name: str(a.name), role: str(a.role), image: str(a.image), instagram: str(a.instagram), spotify: str(a.spotify), bio: str(a.bio),
    };
};

/** What stops the line-up from being saved, or ''. Details without a name would be lost silently. */
export const lineupProblem = (list) => {
    for (const [i, a] of (list || []).entries()) {
        const name = str(a.name).trim();
        if (!name && ['role', 'image', 'instagram', 'spotify', 'bio'].some(k => str(a[k]).trim())) return `Artist ${i + 1} needs a name.`;
        if (str(a.spotify).trim() && !parseSpotify(a.spotify)) return `${name || `Artist ${i + 1}`}: that isn’t a Spotify artist, track, album or playlist link.`;
    }
    return '';
};
