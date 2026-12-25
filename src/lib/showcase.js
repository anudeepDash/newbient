/*
 * Teaser videos, the master image, photos and credits on a ticket sale or a
 * campaign, stored together on either one as
 *
 *   media: {
 *     master:  { image, credit, link } | null      the full artwork, shown uncropped
 *     videos:  [{ url, title, cover, credit, link }]
 *     photos:  [{ image, credit, link }]
 *     credits: [{ role, name, link }]               everyone else: design, venue, sound…
 *   }
 *
 *   url    a YouTube, Vimeo or Instagram link, or an uploaded MP4/WebM
 *   link   the credited person's page: an https link, or an Instagram handle
 *
 * Shared with the server (api/_lib/outreach.js), so no browser code here.
 */
const str = (v) => (v === undefined || v === null ? '' : String(v));
const clip = (v, n) => str(v).trim().slice(0, n);
const https = (v) => (/^https:\/\/\S+$/i.test(str(v).trim()) ? str(v).trim() : '');

export const MAX_VIDEOS = 6;
export const MAX_PHOTOS = 12;
export const MAX_CREDITS = 20;

/** A video link → { provider, embed, tall } ("file" plays in our own player), or null. */
export const parseVideo = (value) => {
    let u;
    try { u = new URL(str(value).trim()); } catch { return null; }
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
    const parts = u.pathname.split('/').filter(Boolean);
    if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
        const id = host === 'youtu.be' ? parts[0]
            : parts[0] === 'watch' ? u.searchParams.get('v')
                : ['shorts', 'embed', 'live'].includes(parts[0]) ? parts[1] : '';
        if (!/^[\w-]{11}$/.test(id || '')) return null;
        return { provider: 'youtube', embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`, tall: parts[0] === 'shorts' };
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const at = parts.findIndex(p => /^\d+$/.test(p));
        if (at < 0) return null;
        // An unlisted video's link carries a second code that the player needs.
        const code = u.searchParams.get('h') || parts[at + 1] || '';
        return { provider: 'vimeo', embed: `https://player.vimeo.com/video/${parts[at]}?autoplay=1&dnt=1${/^[0-9a-f]+$/i.test(code) ? `&h=${code}` : ''}`, tall: false };
    }
    if (host === 'instagram.com') {
        const at = parts.findIndex(p => ['reel', 'reels', 'p', 'tv'].includes(p));
        const code = at < 0 ? '' : parts[at + 1] || '';
        if (!/^[\w-]{5,}$/.test(code)) return null;
        return { provider: 'instagram', embed: `https://www.instagram.com/${parts[at] === 'p' ? 'p' : 'reel'}/${code}/embed/`, tall: true };
    }
    return /\.(mp4|m4v|webm)$/i.test(decodeURIComponent(u.pathname)) ? { provider: 'file', embed: u.href, tall: false } : null;
};

/** The credited person's page: an https link, or an Instagram handle turned into one. '' if neither. */
export const creditLink = (value) => {
    const s = str(value).trim();
    if (https(s)) return s;
    const handle = s.replace(/^@/, '');
    return /^[a-z0-9._]{1,30}$/i.test(handle) && (s.startsWith('@') || !handle.includes('.')) ? `https://instagram.com/${handle}` : '';
};

const credit = (x) => ({ credit: clip(x?.credit, 80), link: creditLink(x?.link) });
const list = (v) => (Array.isArray(v) ? v : []);

/** As stored and shown: only what's complete and safe to link to. */
export const cleanMedia = (m) => ({
    master: https(m?.master?.image) ? { image: https(m.master.image), ...credit(m.master) } : null,
    videos: list(m?.videos).filter(v => parseVideo(v?.url)).slice(0, MAX_VIDEOS)
        .map(v => ({ url: str(v.url).trim(), title: clip(v.title, 120), cover: https(v.cover), ...credit(v) })),
    photos: list(m?.photos).filter(p => https(p?.image)).slice(0, MAX_PHOTOS).map(p => ({ image: https(p.image), ...credit(p) })),
    credits: list(m?.credits).filter(c => str(c?.name).trim()).slice(0, MAX_CREDITS)
        .map(c => ({ role: clip(c.role, 40), name: clip(c.name, 80), link: creditLink(c.link) })),
});

let seed = 0;
export const mediaRow = (values = {}) => ({ id: `media_${Date.now().toString(36)}${(seed++).toString(36)}`, ...values });

/** Stored media → the editor's form. */
export const mediaForm = (m) => {
    const c = cleanMedia(m);
    return {
        master: c.master || { image: '', credit: '', link: '' },
        videos: c.videos.map(mediaRow),
        photos: c.photos.map(mediaRow),
        credits: c.credits.map(mediaRow),
    };
};

/** What stops the form being saved, in words, or ''. */
export const mediaProblem = (m) => {
    const videos = list(m?.videos);
    const badVideo = videos.findIndex(v => !parseVideo(v.url) && ['url', 'title', 'cover', 'credit', 'link'].some(k => str(v[k]).trim()));
    if (badVideo >= 0) return `Video ${badVideo + 1} needs a YouTube, Vimeo or Instagram link, or an uploaded video.`;
    if (str(m?.master?.image).trim() && !https(m.master.image)) return 'The master image link should start with https://';
    const noName = list(m?.credits).findIndex(c => !str(c.name).trim() && (str(c.role).trim() || str(c.link).trim()));
    if (noName >= 0) return `Credit ${noName + 1} needs a name.`;
    const badLink = [m?.master, ...videos, ...list(m?.photos), ...list(m?.credits)].find(x => str(x?.link).trim() && !creditLink(x.link));
    if (badLink) return `“${str(badLink.link).trim()}” isn’t a link we can use. Use an https:// link or an @instagram handle.`;
    return '';
};
