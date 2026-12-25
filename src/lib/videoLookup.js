import { parseVideo } from './showcase';

/*
 * The title and cover behind a YouTube or Vimeo link, from their public oEmbed
 * lookups (no account or key). Instagram has none. Only the admin editor calls
 * this, on a tap; the cover is then saved in our own storage, so visitors'
 * browsers contact nobody until they press play.
 * → { title, file } where file is the cover, or null if it can't be read.
 */
const OEMBED = { youtube: 'https://www.youtube.com/oembed?format=json&url=', vimeo: 'https://vimeo.com/api/oembed.json?width=1280&url=' };

export const canLookupVideo = (link) => Boolean(OEMBED[parseVideo(link)?.provider]);

export const lookupVideo = async (link) => {
    const base = OEMBED[parseVideo(link)?.provider];
    if (!base) throw new Error('No lookup for this link');
    const res = await fetch(base + encodeURIComponent(link.trim()), { credentials: 'omit' });
    if (!res.ok) throw new Error(`The lookup answered ${res.status}`);
    const data = await res.json();
    let file = null;
    if (/^https:\/\//i.test(data.thumbnail_url || '')) {
        try {
            const pic = await fetch(data.thumbnail_url, { credentials: 'omit' });
            const blob = pic.ok ? await pic.blob() : null;
            if (blob?.type.startsWith('image/')) file = new File([blob], 'cover.jpg', { type: blob.type });
        } catch { /* the title is still useful without the cover */ }
    }
    return { title: String(data.title || '').trim(), file };
};
