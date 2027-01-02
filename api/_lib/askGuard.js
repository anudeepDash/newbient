/**
 * Keeps Ask Newbi for Newbi: what stops it being used as a free AI for other things.
 *
 *   fromNewbi     only Newbi's own pages may call it, not another site or a script
 *   verifyItems   the list the AI reads is rebuilt from our own database. The app says which
 *                 things and how well each suits the person; every word about them is ours,
 *                 so nobody can slip their own text to the AI in a made-up "show"
 *   offTopic      (src/lib/askTopics.js) plain misuse is refused before any AI is asked
 * The rest is in askNewbi.js: the AI can't answer in its own words unless it picks from that
 * list, and someone who keeps asking for other things loses AI answers for the day.
 */
import { SHOW_TYPES } from '../../src/lib/showListings.js';
import { isCampaignOpen } from '../../src/lib/feedItems.js';

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

const OURS = [/^([a-z0-9-]+\.)?newbi\.live$/, /^newbi(ent|-ent)[a-z0-9-]*\.vercel\.app$/, /^localhost(:\d+)?$/];
export const fromNewbi = (req) => {
    const from = req.headers?.origin || req.headers?.referer || '';
    try { return OURS.some(re => re.test(new URL(from).host)); } catch { return false; }
};

/* Where each kind of key is kept, first place first. */
const PLACES = {
    listing: ['show_listings'], price: ['show_listings'], show: ['upcoming_events'], event: ['upcoming_events'],
    guestlist: ['upcoming_events', 'guestlists', 'volunteer_gigs'], giveaway: ['giveaways'],
    campaign: ['campaigns'], task: ['campus_tasks'], program: ['campus_programs'],
};
const split = (key) => { const at = String(key).indexOf(':'); return [key.slice(0, at), key.slice(at + 1)]; };
const hidden = (d) => d.isHidden === true || d.hidden === true || d.isActive === false || ['draft', 'archived', 'hidden'].includes(String(d.status || '').toLowerCase());

const names = (list) => (Array.isArray(list) ? list : []).map(a => str(typeof a === 'string' ? a : a?.name, 40)).filter(Boolean).slice(0, 5);
const cities = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map(c => str(c, 30)).filter(Boolean).slice(0, 6).join(', ');

/* What we say about one thing, from its own record: { title, venue, city, type, lineup, note }. Null when it isn't public. */
export const factsOf = (prefix, d) => {
    if (!d || hidden(d)) return null;
    const base = { title: str(d.title || d.name, 110), venue: str(d.venue || d.location, 60) || null, city: str(d.city, 40) || null, type: str(d.type || d.category, 40) || null, lineup: names(d.artists?.length ? d.artists : d.lineup), note: null };
    if (prefix === 'listing') {
        if (d.status !== 'live') return null;
        return { ...base, type: SHOW_TYPES.includes(d.type) ? d.type : null, note: [d.age ? `Age ${str(d.age, 12)}` : null, d.gates ? `Gates ${str(d.gates, 5)}` : null, d.going >= 5 ? `${Number(d.going)} going` : null, d.description ? str(d.description, 110) : null].filter(Boolean).join('. ') || null };
    }
    if (prefix === 'price') return d.status === 'live' ? { ...base, type: SHOW_TYPES.includes(d.type) ? d.type : null, note: 'A student price on this show' } : null;
    if (prefix === 'campaign') {
        if (!isCampaignOpen(d)) return null;
        const asks = Number(d.minInstagramFollowers) || 0;
        const tasks = (d.tasks || []).length;
        return { ...base, venue: null, city: null, type: str(d.brand, 40) || null, lineup: [], note: [d.reward ? `You get: ${str(d.reward, 60)}` : null, asks ? `Asks for ${asks} followers` : null, cities(d.targetCity) ? `Cities: ${cities(d.targetCity)}` : null, tasks ? `${tasks} tasks` : null].filter(Boolean).join('. ') || null };
    }
    if (prefix === 'task') return d.status === 'live' ? { ...base, venue: null, type: str(d.by, 40) || null, lineup: [], note: [d.points > 0 ? `Earns ${Number(d.points)} NB points` : str(d.extra, 60), d.ends ? `Ends ${str(d.ends, 10)}` : null].filter(Boolean).join('. ') || null } : null;
    if (prefix === 'program') return d.status === 'live' ? { ...base, title: [str(d.brand, 60), str(d.role, 40)].filter(Boolean).join(': '), venue: null, type: null, lineup: [], note: [d.gets ? `You get: ${str(d.gets, 60)}` : null, d.closes ? `Apply by ${str(d.closes, 10)}` : null].filter(Boolean).join('. ') || null } : null;
    return base;
};

/* Records read lately, per server instance, so a busy hour doesn't read the same shows over and over. */
const KEEP_MS = 10 * 60 * 1000;
const kept = new Map();
export const clearKept = () => kept.clear();

const TIME = /^\d{1,2}(:\d{2})?\s?[AP]M$/i;

/* The list with our own words in it, without anything we don't have. Throws when the database can't be read. */
export const verifyItems = async (db, items, now = Date.now()) => {
    const known = items.filter(i => { const [prefix, id] = split(i.key); return PLACES[prefix] && /^[\w-]{1,80}$/.test(id); });
    const need = known.filter(i => !(kept.get(i.key)?.at > now - KEEP_MS));
    if (need.length) {
        const asks = need.flatMap(i => { const [prefix, id] = split(i.key); return PLACES[prefix].map(place => ({ key: i.key, prefix, ref: db.collection(place).doc(id) })); });
        const snaps = await db.getAll(...asks.map(a => a.ref));
        if (kept.size > 3000) kept.clear();
        need.forEach(i => kept.set(i.key, { at: now, facts: null }));
        asks.forEach((a, n) => {
            const had = kept.get(a.key);
            if (!had.facts && snaps[n].exists) had.facts = factsOf(a.prefix, snaps[n].data());
        });
    }
    return known.map((i) => {
        const facts = kept.get(i.key)?.facts;
        return facts?.title ? { ...i, ...facts, time: TIME.test(i.time || '') ? i.time : null } : null;
    }).filter(Boolean);
};
