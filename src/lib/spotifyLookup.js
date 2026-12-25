import { cleanSpotify } from './artists';

/*
 * The name and picture behind a Spotify link, from Spotify's public oEmbed
 * lookup (no account or key). Only the admin editor calls this, on a tap.
 * → { title, file } where file is the picture, or null if it can't be read.
 */
export const lookupSpotify = async (link) => {
    const url = cleanSpotify(link);
    if (!url) throw new Error('Not a Spotify link');
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { credentials: 'omit' });
    if (!res.ok) throw new Error(`Spotify answered ${res.status}`);
    const data = await res.json();
    let file = null;
    if (/^https:\/\//i.test(data.thumbnail_url || '')) {
        try {
            const pic = await fetch(data.thumbnail_url, { credentials: 'omit' });
            const blob = pic.ok ? await pic.blob() : null;
            if (blob?.type.startsWith('image/')) file = new File([blob], 'spotify.jpg', { type: blob.type });
        } catch { /* the name is still useful without the picture */ }
    }
    return { title: String(data.title || '').trim(), file };
};
