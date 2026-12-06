import { matchedCampaignCity, campaignCityList, isCampaignCityMatch } from './constants.js';
import { taskWindow } from './creator/tasks.js';

const citiesOf = (campaign) => (campaign?.targetCities?.length ? campaign.targetCities : campaign?.targetCity);

/*
 * Deliverables in a campaign for several cities can differ by city: each task may carry
 * byCity: { "<campaign city>": { description, deadline, opensOn, ticketLink, ticketLabel,
 * googleFormLink, googleFormLabel, referencePostUrl, referencePostLabel } }. An empty field
 * means "same as the main one". Used by the app and the server (reminders, the /d/ page,
 * WhatsApp briefs), so a creator always sees their own city's version.
 *
 * Opening by city: a deliverable that isn't open yet opens on its "Opens on" day, or its
 * city's. The mail worker (api/_lib/postsOpen.js) adds each city to task.openCities on its
 * day; for creators there it counts as open. Once every city is open the task opens
 * everywhere (submissionsOpen), and opening or closing it by hand clears openCities.
 */
export const CITY_TASK_FIELDS = [
    'description', 'deadline', 'opensOn',
    'ticketLink', 'ticketLabel', 'googleFormLink', 'googleFormLabel', 'referencePostUrl', 'referencePostLabel',
];

const filled = (v) => {
    if (v === undefined || v === null) return false;
    const text = String(v).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    return Boolean(text) || /<img/i.test(String(v));
};

/* Only the fields that were filled in, for cities the campaign still lists. */
export const cleanByCity = (byCity, cities = []) => {
    if (!byCity || typeof byCity !== 'object') return {};
    const out = {};
    cities.forEach((city) => {
        const src = byCity[city];
        if (!src || typeof src !== 'object') return;
        const fields = {};
        CITY_TASK_FIELDS.forEach((k) => { if (filled(src[k])) fields[k] = typeof src[k] === 'string' ? src[k].trim() : src[k]; });
        if (Object.keys(fields).length) out[city] = fields;
    });
    return out;
};

/* One task as a creator in `creatorCity` sees it. */
export const taskForCity = (task, campaignCities, creatorCity) => {
    if (!task || !creatorCity || (!task.byCity && !task.openCities?.length)) return task;
    const city = matchedCampaignCity(campaignCities, creatorCity);
    if (!city) return task;
    const override = task.byCity?.[city] || null;
    const openHere = taskWindow(task) === 'upcoming' && (task.openCities || []).includes(city);
    if (!override && !openHere) return task;
    const merged = { ...task };
    if (override) CITY_TASK_FIELDS.forEach((k) => { if (filled(override[k])) merged[k] = override[k]; });
    if (openHere) merged.submissionsOpen = true;
    return merged;
};

/* Open for creators in at least one city (everywhere, or some cities on their own day). */
export const openSomewhere = (task) => taskWindow(task) === 'open' || (taskWindow(task) === 'upcoming' && (task?.openCities || []).length > 0);

const realCities = (campaign) => campaignCityList(citiesOf(campaign)).filter(c => !isCampaignCityMatch(c, ''));

/*
 * When a deliverable that isn't open yet opens: [{ city, day }]. city is null when it opens
 * everywhere on one day (no city has a day of its own); otherwise one entry per city not open
 * yet, with its own day or the main one. Cities without any day aren't listed.
 */
export const cityOpenings = (task, campaign) => {
    if (taskWindow(task) !== 'upcoming') return [];
    const dayOf = (v) => (String(v || '').match(/^\d{4}-\d{2}-\d{2}/) || [''])[0];
    const cities = realCities(campaign);
    const own = cities.length > 1 && cities.some(c => dayOf(task.byCity?.[c]?.opensOn));
    if (!own) return dayOf(task.opensOn) ? [{ city: null, day: dayOf(task.opensOn) }] : [];
    const opened = new Set(task.openCities || []);
    return cities.filter(c => !opened.has(c))
        .map(c => ({ city: c, day: dayOf(task.byCity?.[c]?.opensOn) || dayOf(task.opensOn) }))
        .filter(o => o.day);
};


/* One of this campaign's tasks as a creator in `creatorCity` sees it. */
export const taskInCity = (task, campaign, creatorCity) => taskForCity(task, citiesOf(campaign), creatorCity);

/* The whole campaign as a creator in `creatorCity` sees it. */
export const campaignForCity = (campaign, creatorCity) => {
    if (!campaign || !Array.isArray(campaign.tasks) || !campaign.tasks.some(t => t?.byCity || t?.openCities?.length)) return campaign;
    return { ...campaign, tasks: campaign.tasks.map(t => taskForCity(t, citiesOf(campaign), creatorCity)) };
};
