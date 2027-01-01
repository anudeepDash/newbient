import { SHOW_TYPES, isConcert, typesIn } from './showListings.js';
import { isNear } from './cityGeo.js';
import { nicheKey, isCampaignCityMatch } from './constants.js';

/*
 * What someone likes, and what Home puts first because of it. Pure rules, no
 * storage and no network, shared with the server (api/_lib/showTaste.js keeps what
 * was learned with their account).
 *
 * Where a taste comes from, strongest first:
 *   picked   the types they chose in "Shows for you"
 *   went     shows they have or had a pass for
 *   going    shows they said they're going to
 *   opened   shows they opened in the app, unless they turned that off
 *
 *   tasteFrom({ picks, passes, going, learned }) → { 'type:Techno': { weight, why }, … }
 *   rankForYou(items, { taste, city })           → [{ item, score, reason }]
 *   rankForHome(items, …)                        → the same: concerts and festivals first, our own ahead in each
 *   rankCampaigns(campaigns, { creator, city })  → [{ campaign, reason, isNew }]
 *
 * An item is Explore's shape (app/explore/exploreItems), plus `words` (more text to
 * read a type from) and `lineup`. Paying for a placement never lifts an item here.
 */

const KNOWN = new Set(SHOW_TYPES.filter(x => x !== 'Other'));
const DAY = 86400000;
const HALF_LIFE_DAYS = 30;

const slug = (v) => String(v || '').trim().toLowerCase();

/* What a show is, as tags: its types, whether it's a trip, who plays. */
export const tagsOf = (item = {}) => {
    const words = [item.genre, item.category, item.title, ...(Array.isArray(item.words) ? item.words : [])].filter(Boolean);
    const types = new Set([...(KNOWN.has(item.genre) ? [item.genre] : []), ...typesIn(words.join(' · '))]);
    if (item.kind === 'trips') types.add('Group trips');
    const artists = (item.lineup || []).map(a => slug(typeof a === 'string' ? a : a?.name)).filter(Boolean).slice(0, 8);
    return [...[...types].map(x => `type:${x}`), ...artists.map(a => `artist:${a}`)];
};

/* ── What was learned ── */

const MAX_TAGS = 60;
const MAX_SEEN = 80;
const faded = (score, at, now) => score * 0.5 ** (Math.max(0, now - at) / DAY / HALF_LIFE_DAYS);

/* The log after opening an item. The same item counts once a day; old interest halves every 30 days. */
export const learn = (log, item, { now = Date.now() } = {}) => {
    const tags = tagsOf(item);
    const day = Math.floor(now / DAY);
    if (!item.key || !tags.length || log?.seen?.[item.key] === day) return log;
    const next = { ...(log?.tags || {}) };
    tags.forEach((tag) => {
        const [score, at] = next[tag] || [0, now];
        next[tag] = [Math.round((faded(score, at, now) + 1) * 100) / 100, now];
    });
    const top = Object.entries(next).sort((a, b) => faded(...b[1], now) - faded(...a[1], now)).slice(0, MAX_TAGS);
    const seen = Object.entries({ ...(log?.seen || {}), [item.key]: day }).sort((a, b) => b[1] - a[1]).slice(0, MAX_SEEN);
    return { ...log, tags: Object.fromEntries(top), seen: Object.fromEntries(seen) };
};

/* Two logs as one, for accounts being merged. */
export const mergeLogs = (a = {}, b = {}, now = Date.now()) => {
    const tags = { ...(a.tags || {}) };
    Object.entries(b.tags || {}).forEach(([tag, [score, at]]) => { tags[tag] = tags[tag] ? [Math.round((faded(...tags[tag], now) + faded(score, at, now)) * 100) / 100, now] : [score, at]; });
    const top = Object.entries(tags).sort((x, y) => faded(...y[1], now) - faded(...x[1], now)).slice(0, MAX_TAGS);
    return { tags: Object.fromEntries(top), seen: { ...(a.seen || {}), ...(b.seen || {}) } };
};

/* ── The taste ── */

export const tasteFrom = ({ picks = null, passes = [], going = [], learned = null, now = Date.now() } = {}) => {
    const taste = {};
    // The strongest source gives the reason; they add up, to a limit, so one habit can't take over Home.
    const add = (tag, weight, why) => {
        const had = taste[tag];
        taste[tag] = {
            weight: Math.min(5, (had?.weight || 0) + weight),
            why: had && had.top >= weight ? had.why : why,
            top: Math.max(had?.top || 0, weight),
        };
    };
    (picks?.types || []).forEach(type => add(`type:${type}`, 3, 'picked'));
    const from = (list, each, why) => {
        const counts = new Map();
        list.forEach(item => tagsOf(item).forEach(tag => counts.set(tag, (counts.get(tag) || 0) + 1)));
        counts.forEach((n, tag) => add(tag, Math.min(3, n * each), why));
    };
    from(passes.filter(p => p && p.status !== 'revoked' && p.event?.title).map(p => ({ title: p.event.title, kind: p.event.trip ? 'trips' : 'shows', genre: p.event.category })), 2, 'went');
    from(going, 1.5, 'going');
    Object.entries(learned?.tags || {}).forEach(([tag, [score, at]]) => {
        const left = faded(score, at, now);
        // One look isn't a taste.
        if (left >= 1.5) add(tag, Math.min(2.5, left / 2), 'opened');
    });
    return taste;
};

export const hasTaste = (taste) => Object.keys(taste || {}).length > 0;

/* ── Shows ── */

const daysTo = (when, now) => (when ? (when.getTime() - now) / DAY : null);
const nearYou = (item, city) => !city || !item.city || isNear(item.city, city);

/*
 * The few to lead Home with. Near comes first: something in another city shows only
 * when it matches a taste, or when there's hardly anything near. Each type already
 * chosen counts a little less, so one taste doesn't fill the whole row.
 * anywhere: keep the ones in other cities too, after the near ones (used for our own).
 */
export const rankForYou = (items, { taste = {}, city = '', max = 6, now = Date.now(), anywhere = false } = {}) => {
    const scored = items.filter(i => i.onSale !== false).map((item) => {
        const matches = tagsOf(item).filter(tag => taste[tag]).sort((a, b) => taste[b].weight - taste[a].weight);
        const liked = matches.reduce((sum, tag, n) => sum + taste[tag].weight / (n + 1), 0);
        const near = nearYou(item, city);
        const days = daysTo(item.when, now);
        const soon = days === null ? 0 : days <= 7 ? 1 : days <= 21 ? 0.5 : 0;
        return { item, near, liked, best: matches[0] || null, score: liked + (near ? 2.5 : -1) + soon + (item.featured ? 0.75 : 0) };
    });
    const close = scored.filter(s => s.near);
    const pool = close.length >= 3 && !anywhere ? scored.filter(s => s.near || s.liked >= 3) : [...scored];
    const out = [];
    const used = new Map();
    while (pool.length && out.length < max) {
        const value = (s) => s.score - (s.best ? (used.get(s.best) || 0) * 0.8 : 0);
        const when = (s) => s.item.when?.getTime() ?? Infinity;
        let at = 0;
        pool.forEach((s, i) => { if (value(s) > value(pool[at]) || (value(s) === value(pool[at]) && when(s) < when(pool[at]))) at = i; });
        const [s] = pool.splice(at, 1);
        if (s.best) used.set(s.best, (used.get(s.best) || 0) + 1);
        out.push({ item: s.item, score: s.score, here: s.near || s.liked >= 3, reason: s.best ? { tag: s.best, why: taste[s.best].why } : null });
    }
    return out;
};

/*
 * Home's order: concerts and festivals, then everything else. In each, our own first
 * (whatever the city), then shows sold on other apps, ranked by fit. Another city's shows
 * only fill in, at the end, when there's hardly anything near.
 */
export const rankForHome = (items, { max = 6, ...rest } = {}) => {
    const ranked = [true, false].flatMap((music) => {
        const group = items.filter(i => isConcert(i) === music);
        return [
            ...rankForYou(group.filter(i => i.ours), { ...rest, max, anywhere: true }),
            ...rankForYou(group.filter(i => !i.ours), { ...rest, max }),
        ];
    });
    const here = ranked.filter(r => r.item.ours || r.here);
    return [...here, ...(here.length < 3 ? ranked.filter(r => !here.includes(r)) : [])].slice(0, max);
};

/* ── Campaigns ── */

const nichesOf = (c) => [...(Array.isArray(c?.specializations) ? c.specializations : Array.isArray(c?.niches) ? c.niches : []), c?.category, c?.niche].filter(Boolean);

/*
 * Open campaigns, the best fit first: their niche, their city, new ones. One that asks
 * for more followers than they have, or is full, goes last but is never hidden.
 */
export const rankCampaigns = (campaigns, { creator = null, city = '', isNew = () => false, isFull = () => false } = {}) => {
    const mine = new Set(nichesOf(creator).map(nicheKey));
    const followers = Number(creator?.instagramFollowers) || 0;
    return campaigns.map((campaign, order) => {
        const niche = (campaign.preferredNiches || []).some(n => mine.has(nicheKey(n)));
        const local = Boolean(city) && isCampaignCityMatch(campaign.targetCity, city) && !isCampaignCityMatch(campaign.targetCity, '');
        const short = followers > 0 && Number(campaign.minInstagramFollowers) > followers;
        const fresh = isNew(campaign);
        const score = (niche && !short ? 3 : 0) + (local ? 2 : 0) + (fresh ? 1.5 : 0) - (short ? 4 : 0) - (isFull(campaign) ? 8 : 0);
        return { campaign, order, score, isNew: fresh, reason: short ? null : niche ? 'niche' : local ? 'city' : null };
    }).sort((a, b) => b.score - a.score || a.order - b.order);
};
