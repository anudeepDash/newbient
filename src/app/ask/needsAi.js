import { DAY_WORDS, FOLLOW_WORDS, READS, readCity } from './readAsk.js';

/*
 * Whether a question needs the AI at all (owner, 2 Jan 2027: avoid AI wherever it can be).
 *
 * The app reads a question into days, a city, a budget, a kind, a mood and so on (./readAsk).
 * When every word in it was one of those, or only holds the sentence together, or is the name
 * of something on the list, the app has understood all of it and its own pick is the answer
 * (./localAnswer). One word it can't place ("introvert", "not", "rooftop", anything in
 * another script) and the AI is asked, because that word may be what matters most.
 * People never choose between the two: it happens by itself (owner, 2 Jan 2027: the best
 * answer, without having to tap for it). So what needs judgement always goes to the AI: a
 * mood, an occasion, kids, an open question for a group. So does Hinglish, because the AI
 * answers in the language it was asked in and the app's own lines don't.
 * So the rule is careful: a word is only added to SMALL if leaving it out never changes what
 * the right answer is. Pure, so it can be tested.
 */

// Words that carry nothing the app should act on. Never add a "no", a "not" or a word of taste.
const SMALL = new Set(`a an the any some something anything thing things stuff me my myself i im ive id we us our you your is are be there theres here it its this that these those
what whats which where when who do does can could would will should shall let lets have has got get give find show shows tell want wanna need looking look search see suggest recommend recommendation recommendations
ideas idea option options event events gig gigs music concert concerts live on in at for of to with and from by near nearby around close closest city area town out up go going happening coming upcoming soon
good great best nice cool new more also just only now tonight today night nights day days evening week weekend month ticket tickets pass passes book booking attend watch join enter entry friendly start starts begin
friends friend people group person free cheap cheapest budget price rupees rs under please pls plz hey hi hello newbi ok okay so if open
yaar bhai bro
top two them both one ones`.split(/\s+/).filter(Boolean));

const MONEY = /(under|below|less than|upto|up to|within|max(imum)?|budget( of| is)?|not more than|cheaper than)?\s*(₹|rs\.?|inr)?\s*\d[\d,]*(\.\d+)?\s*(k\b)?\s*(rupees|rs\.?|bucks)?\s*(tak|ke andar|se kam|or less|or under|max|budget|total|in all|altogether|for (all|everyone))?( of us)?/g;
const NUMBER = '(\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)';
const PEOPLE = new RegExp(`\\b((me|i|us) (and|with|aur) |with (my )?|for |group of |party of |table for )?${NUMBER}( of us| (friends?|people|persons|pax|log|others|dost|adults|tickets|passes))?\\b`, 'g');

const plain = (text) => String(text || '').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();
const wordsOf = (thing) => new Set([thing.title, thing.venue, ...(thing.lineup || []).map(a => (typeof a === 'string' ? a : a?.name))].join(' ').toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean));
// A word the reader's pattern only matches part of ("comed" in "comedy") goes whole.
const without = (q, re) => q.replace(new RegExp(`[a-z0-9]*(?:${re.source})[a-z0-9]*`, 'gi'), ' ');

/* The words of a question the app made nothing of. */
export const unread = (ask) => {
    let q = ` ${plain(ask.text)} `;
    if (ask.budget !== null) q = q.replace(MONEY, ' ');
    if (ask.people !== null) q = q.replace(PEOPLE, ' ');
    READS.forEach((re) => { q = without(q, re); });
    if (ask.follow) q = without(q, FOLLOW_WORDS);
    // "Comedy or techno": either will do.
    if (ask.types.length > 1) q = without(q, /\bor\b/);
    const city = new Set(ask.city ? ask.city.toLowerCase().split(' ') : []);
    const sameCity = (w) => Boolean(ask.city) && (city.has(w) || readCity(w) === ask.city);
    return q.split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w && !SMALL.has(w) && !sameCity(w) && !(ask.range && DAY_WORDS.has(w)));
};

/* "Compare them", "what time does it start": a follow-up about the cards just shown (their keys, in order), not a new search. */
export const aboutShown = (ask, shown = []) => {
    if (!ask.follow || (ask.words.length && !ask.carried?.length)) return ask;
    if (ask.compare && shown.length >= 2) return { ...ask, these: shown.slice(0, 2) };
    return shown.length === 1 && (ask.wants || []).some(w => w !== 'about') ? { ...ask, these: shown } : ask;
};

/*
 * → { ask, short } for ./localAnswer when the app can answer by itself, or null when the AI should.
 * A name on the list narrows it to what carries that name.
 */
export const appCanAnswer = (ask, short) => {
    if (ask.about !== 'find') return { ask, short };
    // Nothing to choose from: the AI could only say the same.
    if (!short.list.length) return { ask, short };
    const found = short.list.slice(0, short.answers);
    // "Compare them", "what time does it start": about what was just shown.
    if (ask.these?.length) return ask.these.every(key => short.list.some(e => e.thing.key === key)) && !unread(ask).length ? { ask, short } : null;
    // Following on from something only the AI understood.
    if (ask.deep) return null;
    // Two days at once, or a trip to somewhere: what would do instead is a judgement.
    if (ask.dayCount > 1 || (ask.city && ask.kinds?.includes('trips'))) return null;
    const own = unread(ask);
    const rest = own.length ? own : ask.carried || [];
    // "Comedy" is a kind of show. Any other mood, or who it is for, is a judgement, unless the words are a show's whole name.
    const mood = ask.moods.some(m => !(m === 'funny' && ask.types.includes('Comedy')));
    const openGroup = ask.people > 1 && !ask.types.length && !ask.kinds && !ask.plan;
    if ((mood || openGroup) && rest.length < 3) return null;
    const asksAbout = (ask.wants || []).some(w => ['gates', 'where', 'price', 'age'].includes(w));
    if (rest.length) {
        const named = found.filter(e => { const has = wordsOf(e.thing); return rest.every(w => has.has(w)); });
        if (!named.length || ask.compare || ask.plan) return null;
        // Several shows, and a question about one of them: which one is a judgement too.
        if (asksAbout && named.length > 1) return null;
        const list = named.map(e => ({ ...e, match: { ...e.match, any: rest.length, words: rest } }));
        return { ask: { ...ask, words: rest, named: true }, short: { ...short, list, answers: list.length, strict: short.relaxed ? 0 : list.length } };
    }
    if (asksAbout) return null;
    if (ask.compare && found.length < 2) return null;
    return { ask: { ...ask, words: [] }, short };
};
