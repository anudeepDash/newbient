/*
 * GET /api/forms?type=artist-photo&id=<Spotify artist id>: that artist's photo,
 * straight from Spotify. Spotify asks sites not to keep copies, so nothing is
 * saved: the answer is only held at the edge for a day. Passing it through here
 * also means a visitor's browser never contacts Spotify just by opening a page.
 */
import { fetchPicture } from './showPage.js';

const FROM_SPOTIFY = /^https:\/\/([a-z0-9-]+\.)*(scdn\.co|spotifycdn\.com)\//i;

export const handleArtistPhoto = async (req, res, { fetcher = fetch, picture = fetchPicture } = {}) => {
    const id = String(req.query?.id || '');
    const none = (seconds) => { res.setHeader('Cache-Control', `public, max-age=${seconds}, s-maxage=${seconds}`); return res.status(404).json({ success: false, error: 'No photo' }); };
    if (req.method !== 'GET' || !/^[A-Za-z0-9]{22}$/.test(id)) return none(86400);
    try {
        const r = await fetcher(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/artist/${id}`)}`, { signal: AbortSignal.timeout(6000), headers: { Accept: 'application/json' } });
        if (!r.ok) { console.warn('[artist-photo] Spotify answered', r.status); return none(r.status === 404 ? 86400 : 600); }
        const url = String((await r.json()).thumbnail_url || '');
        const pic = FROM_SPOTIFY.test(url) ? await picture(url) : null;
        if (!pic) return none(3600);
        res.setHeader('Content-Type', pic.type);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400');
        res.statusCode = 200;
        return res.end(pic.body);
    } catch (e) {
        console.warn('[artist-photo]', e.message);
        return none(600);
    }
};
