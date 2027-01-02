import { artistKey } from '../../lib/artists';

/*
 * "Who is Seedhe Maut", "prateek kuhad", "is AP Dhillon playing": someone looking for a
 * person. The artists we list (app/artists) answer that on the phone: who they are, their
 * Spotify and Instagram, a way to follow them, and the shows of theirs that are listed,
 * or a plain "none right now". Nothing is sent anywhere. Pure, so it can be tested.
 *
 * It only takes over when the question is about the artist and nothing else. "Seedhe Maut
 * this weekend under 1000" is a search for a night out, and their shows answer it as usual.
 */

// Words that go round a name without asking for anything else.
const SMALL = new Set(['who', 'is', 'are', 'was', 'about', 'tell', 'me', 'more', 'the', 'a', 'an', 'show', 'shows', 'gig', 'gigs', 'concert', 'concerts', 'tour', 'live', 'playing', 'play', 'plays',
    'performing', 'perform', 'coming', 'when', 'where', 'any', 'upcoming', 'next', 'new', 'tickets', 'ticket', 'songs', 'song', 'music', 'artist', 'artists', 'singer', 'band', 'rapper', 'dj',
    'instagram', 'insta', 'spotify', 'page', 'profile', 'bio', 'info', 'details', 'of', 'for', 'in', 'india', 'find', 'search', 'know', 'do', 'does', 'you', 'have', 'has', 'whats', 'what',
    'with', 'on', 'newbi', 'please', 'and', 'their', 'his', 'her', 'they', 'he', 'she', 'to', 'i', 'want', 'see', 'listen', 'soon', 'near', 'here', 'there', 'anything', 'something', 'by', 'from',
    'kaun', 'hai', 'hain', 'ka', 'ke', 'ki', 'kab', 'ko', 'kya', 'batao', 'dikhao', 'aa', 'raha', 'rahe', 'rahi']);
const ABOUT_A_SHOW = ['gates', 'where', 'price', 'age', 'when'];
const tokens = (text) => String(text || '').toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}$]+/u).filter(Boolean);

/* The shows with this artist on the bill, soonest first. */
export const showsOf = (artist, things = []) => {
    const key = artistKey(artist?.name);
    if (!key) return [];
    return things.filter(x => (x.lineup || []).some(a => artistKey(typeof a === 'string' ? a : a?.name) === key))
        .sort((a, b) => (a.when?.getTime() ?? Infinity) - (b.when?.getTime() ?? Infinity));
};

/* → the artist a question is about, or null. ask: what ./readAsk made of it. */
export const artistAsked = (artists, ask, things = []) => {
    if (!ask || ask.about !== 'find' || !artists?.length) return null;
    // Days, money, a mood or a kind of thing make it a search: the usual answer, with their shows first.
    if (ask.range || ask.budget !== null || ask.free || ask.moods?.length || ask.kinds || ask.plan || ask.compare || ask.surprise || ask.follow) return null;
    const words = tokens(ask.text).filter(w => !SMALL.has(w));
    if (!words.length) return null;
    const said = artistKey(words.join(''));
    const all = artistKey(ask.text);
    const found = artists
        // The name as written, and as people type it: "krsna" for KR$NA.
        .flatMap(a => [...new Set([artistKey(a.name), artistKey(String(a.name || '').replace(/\$/g, 's'))])].map(key => ({ a, key })))
        // A short name ("King", "Dhee") only counts when it is all that was asked.
        .filter(({ key }) => key && (key.length >= 4 ? all.includes(key) : said === key))
        .sort((x, y) => y.key.length - x.key.length)[0];
    if (!found) return null;
    const theirs = new Set([...tokens(found.a.name), ...tokens(ask.city)]);
    // Something else was asked along with the name.
    if (words.some(w => !theirs.has(w) && !found.key.includes(artistKey(w)))) return null;
    // "What time do gates open for X" is about their show, when one is listed.
    if ((ask.wants || []).some(w => ABOUT_A_SHOW.includes(w)) && showsOf(found.a, things).length) return null;
    return found.a;
};
