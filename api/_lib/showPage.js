/*
 * Reads one ticket page the team pasted and pulls out what the page says about
 * the show, to fill the form in the admin. It uses the event details ticket
 * sites publish for search engines (schema.org JSON-LD), then the page's own
 * title. The show's banner comes along too: Newbi has the organisers' permission
 * for those (owner, 2026-12-30). It never takes the description. Also used by
 * the daily check on live shows.
 *
 * The address comes from a person, so only public https sites are fetched: every
 * hop is checked against private and local addresses, with a time and size limit.
 */
import dns from 'node:dns/promises';
import net from 'node:net';
import { isTicketLink, platformOf, typesIn } from '../../src/lib/showListings.js';

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_PICTURE = 8 * 1024 * 1024;
const TIMEOUT_MS = 9000;
const MAX_HOPS = 4;

const isPrivateIp = (ip) => {
    const v = ip.toLowerCase().replace(/^::ffff:/, '');
    if (net.isIPv4(v)) {
        const [a, b] = v.split('.').map(Number);
        return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19));
    }
    return v === '::' || v === '::1' || /^(fc|fd|fe[89ab]|ff)/.test(v);
};

const assertPublic = async (url, lookup) => {
    const u = new URL(url);
    if (!isTicketLink(url) || u.port || u.username || net.isIP(u.hostname.replace(/^\[|\]$/g, ''))) throw new Error('That isn’t a public https link.');
    const found = await lookup(u.hostname).catch(() => []);
    if (!found.length || found.some(a => isPrivateIp(a.address))) throw new Error('That site couldn’t be found.');
};

/* → { status, body, type, url }: the file at a public address, up to max bytes. status 0: the site didn't answer. */
const fetchPublic = async (start, { accept, wanted, max, fetcher = fetch, lookup = (h) => dns.lookup(h, { all: true }) }) => {
    const none = Buffer.alloc(0);
    let url = start;
    for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
        await assertPublic(url, lookup);
        let res;
        try {
            res = await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'NewbiShowCheck/1.0', Accept: accept } });
        } catch { return { status: 0, body: none, type: '', url }; }
        const next = res.status >= 300 && res.status < 400 && res.headers.get('location');
        if (next) { url = new URL(next, url).href; continue; }
        const type = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const chunks = [];
        let whole = true;
        if (res.ok && res.body && wanted.test(type)) {
            let size = 0;
            try {
                for await (const chunk of res.body) {
                    size += chunk.length;
                    if (size > max) { whole = false; break; }
                    chunks.push(Buffer.from(chunk));
                }
            } catch { whole = false; }
        }
        return { status: res.status, body: Buffer.concat(chunks), type, url, whole };
    }
    return { status: 0, body: none, type: '', url };
};

/* → { status, html, url }. status 0: the site didn't answer. Throws only for an address we won't fetch. A page cut off part way is still read. */
export const fetchPage = async (start, opts = {}) => {
    const { status, body, url } = await fetchPublic(start, { ...opts, accept: 'text/html', wanted: /html/, max: MAX_BYTES });
    return { status, html: body.toString('utf8'), url };
};

/* → { body, type } for a whole JPEG, PNG or WebP, or null. */
export const fetchPicture = async (start, opts = {}) => {
    const { body, type, whole } = await fetchPublic(start, { ...opts, accept: 'image/webp,image/png,image/jpeg', wanted: /^image\/(jpeg|jpg|png|webp)$/, max: MAX_PICTURE });
    return whole && body.length ? { body, type } : null;
};

const decode = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/* Every event the page describes: a show with two sittings, or several nights, has one each. */
const findEvents = (node) => {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(findEvents);
    const types = [].concat(node['@type'] || []);
    if (types.some(t => /(Event|Festival)$/.test(String(t))) && node.name) return [node];
    return [node['@graph'], node.mainEntity, node.itemListElement, node.item].flatMap(findEvents);
};

const pictureOf = (image, url) => {
    const first = [].concat(image || [])[0];
    const src = typeof first === 'string' ? first : first?.contentUrl || first?.url;
    try { const u = new URL(src, url).href; return src && isTicketLink(u) ? u : ''; } catch { return ''; }
};

const inIndia = (iso) => {
    const s = String(iso || '');
    if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return {};
    // "2027-02-20T15:00" has no zone: it's already the local time. One with a zone is turned into India's.
    if (!/T/.test(s)) return { date: s.slice(0, 10) };
    if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) return { date: s.slice(0, 10), time: s.slice(11, 16) };
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return { date: s.slice(0, 10) };
    const ist = new Date(d.getTime() + 330 * 60000).toISOString();
    return { date: ist.slice(0, 10), time: ist.slice(11, 16) };
};

const prices = (offers) => {
    const all = [].concat(offers || []).flatMap(o => [o?.lowPrice, o?.highPrice, o?.price, ...[].concat(o?.offers || []).map(x => x?.price)])
        .filter(v => v !== undefined && v !== null && v !== '').map(v => Number(String(v).replace(/[^\d.]/g, ''))).filter(Number.isFinite);
    return all.length ? { from: Math.min(...all), to: Math.max(...all) } : null;
};

/*
 * What the page says. Only what was found: a missing field is left out, never guessed.
 * → { found, show, sessions: [{ date, time }], banner }. show is the first sitting;
 * sessions has all of them.
 */
export const readShowHtml = (html, url) => {
    const platform = platformOf(url);
    const events = [];
    for (const m of String(html).matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
        try { events.push(...findEvents(JSON.parse(m[1].trim()))); } catch { /* broken JSON: try the next one */ }
    }
    const event = events[0];
    const meta = (name) => decode(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']+)`, 'i').exec(html)?.[1]);
    if (!event) return { found: false, sessions: [], banner: '', show: { ticketUrl: url, platform, title: meta('og:title').slice(0, 140) } };
    const start = inIndia(event.startDate);
    const end = inIndia(event.endDate);
    const place = [].concat(event.location || [])[0] || {};
    const address = place.address && typeof place.address === 'object' ? place.address : {};
    const price = prices(event.offers);
    const availability = [].concat(event.offers || []).map(o => String(o?.availability || ''));
    const show = {
        ticketUrl: url,
        platform,
        title: decode(event.name).slice(0, 140),
        date: start.date,
        time: start.time,
        // A night that ends after midnight isn't a two-day show.
        endDate: end.date && start.date && (Date.parse(end.date) - Date.parse(start.date) > 86400000 || (end.date > start.date && (end.time || '23:59') > '09:00')) ? end.date : undefined,
        venue: decode(place.name).slice(0, 140),
        city: decode(address.addressLocality).slice(0, 60),
        priceFrom: price && price.from > 0 ? price.from : undefined,
        priceTo: price && price.to > price.from ? price.to : undefined,
        free: price && price.to === 0 ? true : undefined,
        lineup: [].concat(event.performer || []).map(p => decode(p?.name || (typeof p === 'string' ? p : ''))).filter(Boolean).slice(0, 12),
        type: typesIn(`${event.name} ${event['@type']} ${event.genre || ''}`)[0],
        soldOut: availability.length > 0 && availability.every(a => /SoldOut|OutOfStock/i.test(a)),
        cancelled: /Cancelled/i.test(String(event.eventStatus || '')),
    };
    return {
        found: true,
        // Only the same show: some pages list other shows too.
        sessions: events.filter(e => e.name === event.name).map(e => inIndia(e.startDate)).filter(s => s.date),
        banner: pictureOf(event.image, url) || pictureOf(meta('og:image'), url),
        show: Object.fromEntries(Object.entries(show).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))),
    };
};
