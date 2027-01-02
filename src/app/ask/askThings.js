import { appPath } from '../host';
import { campaignCityList, isCampaignCityMatch, nicheKey } from '../../lib/constants';
import { getCampaignSpotsInfo } from '../../lib/utils';
import { rankCampaigns } from '../../lib/taste';
import { compactCount } from '../creator/format';
import { isNewCampaign } from '../cards';
import { openTasks } from '../campus/campusRows';
import { brandThumb } from '../../lib/brandThumbs';
import { t } from '../../i18n';

/*
 * A creator's open campaigns and a student's Campus things in the same shape as a show
 * (app/explore/exploreItems), so Ask Newbi can rank, send and draw them like one:
 *   { key, kind: 'campaign' | 'task' | 'program' | 'price', title, image, when, city,
 *     note, ours: true, open, fit, to, sheet, ... }
 * `note` is the one line the AI reads about it. Only public facts go in it: what a
 * campaign gives and asks for, never the person's own numbers. Those stay in `checks`,
 * which only the card shows.
 */

const day = (v) => {
    const d = /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? new Date(`${String(v).slice(0, 10)}T00:00:00`) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
};
const anywhere = (c) => /^(any|all|anywhere|pan india|india|remote|online)?$/i.test(String(c || '').trim());
const nichesOf = (c) => [...(Array.isArray(c?.specializations) ? c.specializations : Array.isArray(c?.niches) ? c.niches : []), c?.category, c?.niche].filter(Boolean);

/*
 * Why a campaign fits this creator, as the lines of a checklist: [{ ok, text }].
 * ok: false is a reason they can't take it yet. Worked out here, on the phone.
 */
export const campaignChecks = (c, { creator = null, profile = null, city = '' } = {}) => {
    const out = [];
    const cities = campaignCityList(c.targetCity).map(x => String(x).trim()).filter(x => x && !anywhere(x));
    if (!cities.length) out.push({ ok: true, text: t('Open in every city') });
    else if (city && isCampaignCityMatch(c.targetCity, city)) out.push({ ok: true, text: cities.length > 1 ? t('{city} is one of its {n} cities', { city, n: cities.length }) : t('It’s for {city}', { city }) });
    else if (city) out.push({ ok: false, text: cities.length > 3 ? t('It’s for {n} cities, and {city} isn’t one', { n: cities.length, city }) : t('It’s for {cities}, not {city}', { cities: cities.join(', '), city }) });
    const asks = Number(c.minInstagramFollowers) || 0;
    const have = Number(creator?.instagramFollowers) || Number(profile?.instagram?.followers) || 0;
    if (asks > 0 && have > 0) {
        out.push(have >= asks
            ? { ok: true, text: t('You have {have} followers. It asks for {asks}', { have: compactCount(have), asks: compactCount(asks) }) }
            : { ok: false, text: t('It asks for {asks} followers. You have {have}', { have: compactCount(have), asks: compactCount(asks) }) });
    }
    const mine = new Set(nichesOf(creator).map(nicheKey));
    const shared = (c.preferredNiches || []).filter(n => mine.has(nicheKey(n)));
    if (shared.length) out.push({ ok: true, text: t('{niches} creators are wanted', { niches: shared.slice(0, 2).join(' and ') }) });
    const spots = getCampaignSpotsInfo(c, []);
    if (spots.isFull) out.push({ ok: false, text: t('Every spot is taken') });
    else if (spots.hasSpots && spots.spotsLeft <= 10) out.push({ ok: true, text: spots.spotsLeft === 1 ? t('1 spot left') : t('{n} spots left', { n: spots.spotsLeft }) });
    return out;
};

/* Open campaigns they aren't in yet, best fit first. */
export const campaignThings = (campaigns = [], { creator = null, profile = null, city = '', inIt = new Set(), from = null, now = Date.now() } = {}) =>
    rankCampaigns(campaigns.filter(c => c?.id && !inIt.has(c.id)), { creator, city, isNew: c => isNewCampaign(c, now), isFull: c => getCampaignSpotsInfo(c, []).isFull })
        .map(({ campaign: c, score, isNew }) => {
            const checks = campaignChecks(c, { creator, profile, city });
            const cities = campaignCityList(c.targetCity).map(x => String(x).trim()).filter(x => x && !anywhere(x));
            const tasks = (c.tasks || []).length;
            const asks = Number(c.minInstagramFollowers) || 0;
            return {
                key: `campaign:${c.id}`, kind: 'campaign', title: c.title || '', image: c.thumbnail || brandThumb(c.title), ambientColor: c.ambientColor || null,
                when: null, until: null, closes: day(c.applicationDeadline), city: cities.length === 1 ? cities[0] : null, category: c.brand || null,
                words: c.preferredNiches || [], brand: c.brand || null, reward: c.reward || null, isNew,
                note: [
                    c.reward ? `You get: ${c.reward}` : null,
                    asks ? `Asks for ${compactCount(asks)} followers` : null,
                    cities.length ? `Cities: ${cities.slice(0, 6).join(', ')}${cities.length > 6 ? ' and more' : ''}` : 'Any city',
                    tasks ? `${tasks} ${tasks === 1 ? 'task' : 'tasks'}` : null,
                    (c.preferredNiches || []).length ? `For ${c.preferredNiches.slice(0, 3).join(', ')} creators` : null,
                ].filter(Boolean).join('. '),
                ours: true, featured: Boolean(c.isPinned), free: false, price: null,
                open: checks.every(x => x.ok), fit: score >= 5 ? 3 : score >= 2 ? 2 : score > 0 ? 1 : 0, rank: Math.max(-4, Math.min(4, score)),
                checks, tasks, to: appPath(`/c/${c.id}`), linkState: from ? { backgroundLocation: from } : undefined,
            };
        });

const points = (task) => (task.points > 0 ? t('+{n} NB points', { n: task.points }) : task.extra || null);

/* A verified student's Campus: tasks still to do, brands taking applications, student prices not taken. */
export const campusThings = (home = null) => {
    if (!home) return [];
    const tasks = openTasks(home.tasks || []).map(x => ({
        key: `task:${x.id}`, kind: 'task', title: x.title || '', image: null, when: null, closes: day(x.ends), category: x.by || null,
        note: [x.by ? `By ${x.by}` : null, x.points > 0 ? `Earns ${x.points} NB points` : x.extra || null, x.ends ? `Ends ${x.ends}` : null].filter(Boolean).join('. '),
        points: Number(x.points) || 0, gets: points(x), by: x.by || null, again: x.mine?.status === 'again',
        ours: true, free: true, price: null, open: true, to: appPath(`/campus?task=${encodeURIComponent(x.id)}`),
    }));
    const programs = (home.programs || []).filter(p => p.open && !p.mine).map(p => ({
        key: `program:${p.id}`, kind: 'program', title: [p.brand, p.role].filter(Boolean).join(': ') || p.brand || '', image: p.logo || null, when: null, closes: day(p.closes),
        city: p.city || null, category: p.kind || null,
        note: [p.gets ? `You get: ${p.gets}` : null, p.hours ? `Time: ${p.hours}` : null, p.closes ? `Apply by ${p.closes}` : null].filter(Boolean).join('. '),
        gets: p.gets || null, by: p.brand || null, ours: true, free: true, price: null, open: true, to: appPath(`/campus?brand=${encodeURIComponent(p.id)}`),
    }));
    const prices = (home.prices || []).filter(p => !p.mine && p.left !== 0).map(p => ({
        key: `price:${p.id}`, kind: 'price', title: p.title || '', image: p.image || brandThumb(p.title), when: day(p.date), venue: p.venue || null, city: p.city || null,
        note: [`Student price ₹${p.price}`, p.was ? `Usual price ₹${p.was}` : null, p.left ? `${p.left} left` : null].filter(Boolean).join('. '),
        price: Number(p.price) || null, was: Number(p.was) || null, left: p.left ?? null, free: false, ours: false, studentPrice: true, open: true,
        to: appPath(`/shows/${encodeURIComponent(p.id)}`),
    }));
    return [...tasks, ...programs, ...prices];
};
