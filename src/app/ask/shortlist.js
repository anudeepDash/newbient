import { format } from 'date-fns';
import { isNear } from '../../lib/cityGeo';
import { tagsOf } from '../../lib/taste';
import { MOODS } from './readAsk';

/*
 * The short list Ask Newbi chooses from. Everything the app could show (shows, trips,
 * guestlists, giveaways, and for creators and students their campaigns and Campus
 * things: ./askThings) is narrowed on the phone to the few that can answer the question,
 * best first. The AI only ever sees this list, and when it can't answer the top of
 * it is the answer (./localAnswer). Pure, so it can be tested.
 *
 * Order, among things that fit the question: the better match to the words asked,
 * then what suits the person, then Newbi's own, then what the team featured.
 */

const DAY = 86400000;
const DATED = ['shows', 'trips', 'guestlist', 'giveaway', 'price'];
const GOING_OUT = ['shows', 'trips', 'guestlist', 'giveaway'];
const CAMPUS = ['task', 'program', 'price'];

const inRange = (thing, range) => {
    if (!range) return true;
    if (!thing.when) return false;
    return (thing.until || thing.when) >= range[0] && thing.when < range[1];
};

const hay = (thing) => [thing.title, thing.venue, thing.city, thing.heldIn, thing.category, thing.genre, thing.note, ...(thing.lineup || []), ...(Array.isArray(thing.words) ? thing.words : [])]
    .map(v => String(v || '').toLowerCase()).join(' · ');

/* How much their taste likes it, and the tag that says why (lib/taste.tasteFrom). */
export const likes = (thing, taste = {}) => {
    const matches = tagsOf(thing).filter(tag => taste[tag]).sort((a, b) => taste[b].weight - taste[a].weight);
    const liked = matches.reduce((sum, tag, n) => sum + taste[tag].weight / (n + 1), 0);
    return { liked, reason: matches[0] ? { tag: matches[0], why: taste[matches[0]].why } : null };
};

/* Which kinds of thing a question is after. */
export const kindsFor = (ask, roles = []) => {
    if (!ask.kinds) return null;
    const out = new Set();
    ask.kinds.forEach((k) => {
        if (k === 'campus') CAMPUS.forEach(x => out.add(x));
        else out.add(k);
    });
    // "Cheap shows for students": a kind of show, not only Campus tasks.
    if (ask.kinds.includes('campus') && (ask.budget || ask.free || ask.range || ask.types.length || /\b(show|shows|gig|gigs|concert|concerts|ticket|tickets)\b/i.test(ask.text))) out.add('shows');
    if (roles.length === 0 && out.size === 0) return null;
    return out;
};

/*
 * → { list: [{ thing, score, fit, reason, match }], relaxed, strict }
 *   relaxed  null when the list answers the question as asked; 'city' when nothing did there,
 *            so other cities are in; 'days' when the days were dropped too; 'all' for whatever is on
 *   strict   how many answered it as asked
 *   fit      0 to 3: how well it suits them, for the AI and for "picked for you"
 *   match    what about the question it met: { budget, free, type, mood, words }
 *   answers  how many at the front of the list answer it (the rest are near misses, for the AI to fall back on)
 * shown: the keys of what the last answer showed. hide: keys to leave out ("something different").
 */
/* Minutes into the day of "8:00 PM", or null. */
export const minutesOf = (label) => {
    const m = String(label || '').match(/(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m/i);
    return m ? ((Number(m[1]) % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(m[2] || 0) : null;
};
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/* Which part of the day a start time is in. */
const partOf = (mins) => (mins === null ? null : mins < 17 * 60 ? 'day' : mins < 21 * 60 + 30 ? 'evening' : 'late');

export const shortlist = (things = [], ask, { taste = {}, city = '', roles = [], max = 40, now = new Date(), shown = [], hide = [] } = {}) => {
    const hidden = new Set(hide);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    // A follow-up is about what was just shown ("compare them", "only Saturday?"): those stay in front.
    const before = new Set(ask.follow && !ask.fresh ? shown : []);
    const wanted = kindsFor(ask, roles);
    const home = ask.city || city || '';
    const scored = things.filter(thing => !hidden.has(thing.key)).map((thing) => {
        const text = hay(thing);
        const { liked, reason } = likes(thing, taste);
        const types = ask.types.filter(type => tagsOf(thing).includes(`type:${type}`));
        const moods = ask.moods.filter(m => MOODS[m]?.test(text));
        const words = ask.words.filter(w => text.includes(w));
        const inTitle = ask.words.filter(w => String(thing.title || '').toLowerCase().includes(w) || (thing.lineup || []).some(a => String(a).toLowerCase().includes(w)));
        // A show asked for by name is an answer wherever it is, unless they named a city as well.
        const near = !GOING_OUT.includes(thing.kind) || (thing.kind === 'trips' && (!ask.city || Boolean(wanted?.has('trips')))) || !home || !thing.city || isNear(thing.city, home) || (inTitle.length > 0 && !ask.city);
        const days = thing.when ? (thing.when.getTime() - now.getTime()) / DAY : null;
        const overBudget = ask.budget !== null && !thing.free && Number(thing.price) > ask.budget;
        // Something they already have a ticket for only comes up when they ask for it by name.
        const kindOk = (wanted ? wanted.has(thing.kind) : GOING_OUT.includes(thing.kind)) && (!thing.held || inTitle.length > 0);
        const daysOk = !ask.range || (DATED.includes(thing.kind) ? inRange(thing, ask.range) : true);
        const moneyOk = !overBudget && (!ask.free || thing.free === true);
        const typeOk = !ask.types.length || types.length > 0 || !GOING_OUT.includes(thing.kind);
        const musicOk = !ask.music || ask.types.length > 0 || !['type:Comedy', 'type:Theatre'].some(x => tagsOf(thing).includes(x));
        // A mood is what they asked for too: a comedy night isn't an answer to "something loud".
        const mins = minutesOf(thing.timeLabel);
        // Well under way already: not an answer to "tonight", unless they asked for it by name.
        const started = Boolean(thing.when) && !thing.until && sameDay(thing.when, now) && mins !== null && mins + 90 < nowMins;
        const timeOk = (!ask.time || mins === null || partOf(mins) === ask.time || !GOING_OUT.includes(thing.kind)) && (!started || inTitle.length > 0);
        const moodOk = !ask.moods.length || moods.length > 0 || types.length > 0 || !GOING_OUT.includes(thing.kind);
        // A show or an act they named outweighs everything else: they asked for that one.
        const score = types.length * 5 + moods.length * 3 + inTitle.length * 10 + (words.length - inTitle.length) * 2
            + Math.min(5, liked) + (near ? 2.5 : -2) + (thing.ours ? 3 : 0) + (thing.featured ? 1.5 : 0) + (thing.promoted ? 0.5 : 0)
            + (days === null ? 0 : days <= 7 ? 1 : days <= 21 ? 0.5 : 0)
            + (ask.budget !== null && !thing.free && !thing.price ? -1.5 : 0)
            + (thing.onSale === false || thing.open === false ? -4 : 0)
            + (Number(thing.rank) || 0) + (before.has(thing.key) ? 8 : 0)
            + (started ? -6 : 0) + (ask.time && mins === null ? -1 : 0)
            // An act or a venue they follow (./useFollows): as strong a signal as there is.
            + (thing.followed ? 4 : 0);
        return {
            thing, score, reason: thing.followed ? { tag: `follow:${thing.followed}`, why: 'follows' } : reason, liked, near, kindOk, daysOk, moneyOk, typeOk: typeOk && musicOk, moodOk, timeOk,
            fit: thing.followed || liked >= 4 ? 3 : liked >= 2 ? 2 : liked > 0 ? 1 : Math.max(0, Math.min(3, Number(thing.fit) || 0)),
            match: { any: words.length, budget: ask.budget !== null && !overBudget && (thing.free || Number(thing.price) > 0), free: ask.free && thing.free === true, type: types[0] || null, mood: moods[0] || null, words: inTitle },
        };
    });
    const soonest = (a, b) => (a.thing.when?.getTime() ?? Infinity) - (b.thing.when?.getTime() ?? Infinity);
    const best = (list) => [...list].sort((a, b) => b.score - a.score || soonest(a, b));
    const asked = scored.filter(s => s.kindOk && s.moneyOk && s.typeOk && s.moodOk && s.timeOk);
    const strict = asked.filter(s => s.daysOk && s.near);
    // The first that finds something, then the next ones behind it so there is a choice to make.
    const steps = [
        [null, strict],
        ['city', asked.filter(s => s.daysOk)],
        ['days', asked.filter(s => s.near)],
        ['all', scored.filter(s => s.kindOk)],
    ];
    const at = steps.findIndex(([, list]) => list.length > 0);
    const found = at < 0 ? [] : best(steps[at][1]);
    const seen = new Set(found.map(s => s.thing.key));
    const more = at < 0 ? [] : steps.slice(at + 1).flatMap(([, list]) => best(list)).filter(s => !seen.has(s.thing.key) && seen.add(s.thing.key));
    // For the AI, a few of what they didn't ask for by name but may mean: a creator's campaigns, a student's Campus.
    const extra = best(scored.filter(s => !seen.has(s.thing.key) && ((roles.includes('creator') && s.thing.kind === 'campaign') || (roles.includes('student') && CAMPUS.includes(s.thing.kind))))).slice(0, 6);
    const room = Math.max(0, max - extra.length);
    const head = found.slice(0, room);
    const list = [...head, ...more.slice(0, Math.max(0, Math.min(8, room - head.length))), ...extra].slice(0, max);
    return { list, relaxed: at <= 0 ? null : steps[at][0], strict: strict.length, answers: head.length };
};

/* What the AI is told about one thing on the list (api/_lib/askNewbi.js cleanItems): public facts, and how well it suits them. */
export const toAskItem = ({ thing, fit }) => ({
    key: thing.key,
    kind: thing.kind,
    title: thing.title,
    date: thing.when ? format(thing.when, 'yyyy-MM-dd') : null,
    endDate: thing.until ? format(thing.until, 'yyyy-MM-dd') : null,
    time: thing.timeLabel || null,
    venue: thing.venue || null,
    city: thing.heldIn || thing.city || null,
    type: thing.genre || thing.category || null,
    lineup: (thing.lineup || []).map(a => (typeof a === 'string' ? a : a?.name)).filter(Boolean).slice(0, 5),
    price: thing.price || null,
    free: thing.free === true,
    ours: thing.ours === true,
    featured: thing.featured === true,
    fit,
    open: thing.open === false ? false : null,
    // What the listing says about itself: the age limit, when gates open, and the start of its write-up.
    note: thing.note || [thing.age ? `Age ${thing.age}` : null, thing.gates ? `Gates ${thing.gates}` : null, thing.goingCount >= 5 ? `${thing.goingCount} going` : null, thing.about ? String(thing.about).replace(/\s+/g, ' ').slice(0, 110) : null].filter(Boolean).join('. ') || null,
});
