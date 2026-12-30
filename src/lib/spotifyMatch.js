import { artistKey } from './artists';

/*
 * An artist's Spotify page from their name, through Wikidata: a free, open
 * directory that needs no key. It counts only when exactly one musician there has
 * that very name and several Wikipedias know them, because putting the wrong
 * artist on a page is worse than none. Everyone else comes from the ticket page or
 * the weekly list. Admin only.
 */
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const GAP_MS = 700;
let last = 0;
/* One request at a time with a pause between, and once more after a longer one if they say it's too many. */
const ask = async (params, again = true) => {
    await wait(Math.max(0, last + GAP_MS - Date.now()));
    last = Date.now();
    const res = await fetch(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`, { credentials: 'omit' });
    if (res.status === 429 && again) {
        await wait(Math.min(20, Math.max(5, Number(res.headers.get('retry-after')) || 5)) * 1000);
        return ask(params, false);
    }
    if (!res.ok) throw new Error(`Wikidata answered ${res.status}`);
    return res.json();
};
const MUSIC = /music|sing|rapp|band|\bdj\b|disc jockey|produc|compos|duo|group|vocal|guitar|drumm|pianist|orchestra|rock|pop|hip.?hop|electronic/i;
const KNOWN_IN = 3;
/* The role on the ticket page says they aren't there to play music: "Smash player", "Host". */
export const playsMusic = (role) => !role || MUSIC.test(role) || /artist|performer|headlin|support|live|idol|qawwal/i.test(role);

const seen = new Map();
export const pickMatch = (name, entities) => {
    const key = artistKey(name);
    const hits = Object.values(entities || {}).map(e => ({
        id: e.claims?.P1902?.[0]?.mainsnak?.datavalue?.value || '',
        names: [e.labels?.en?.value, ...(e.aliases?.en || []).map(a => a.value)].map(artistKey),
        about: e.descriptions?.en?.value || '',
        known: Object.keys(e.sitelinks || {}).length,
    })).filter(e => /^[A-Za-z0-9]{22}$/.test(e.id) && e.names.includes(key) && MUSIC.test(e.about));
    return hits.length === 1 && hits[0].known >= KNOWN_IN ? `https://open.spotify.com/artist/${hits[0].id}` : '';
};

export const spotifyByName = async (name) => {
    const key = artistKey(name);
    if (!key) return '';
    if (seen.has(key)) return seen.get(key);
    const { search = [] } = await ask({ action: 'wbsearchentities', search: name, language: 'en', type: 'item', limit: '7' });
    const ids = search.map(s => s.id);
    const link = ids.length ? pickMatch(name, (await ask({ action: 'wbgetentities', ids: ids.join('|'), props: 'labels|aliases|descriptions|claims|sitelinks', languages: 'en' })).entities) : '';
    seen.set(key, link);
    return link;
};
