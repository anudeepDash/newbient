/*
 * Shows listed on Newbi whose tickets are sold somewhere else (District,
 * BookMyShow and so on). Shared by the server (api/_lib/showListings.js), the
 * app (app/explore, app/shows) and the admin (pages/Admin/ShowListings).
 * Shows we sell ourselves stay in upcoming_events.
 */

export const SHOW_TYPES = ['Hip-hop', 'Indie', 'EDM', 'Techno', 'Bollywood', 'Punjabi', 'Rock and metal', 'Pop', 'Classical and folk', 'Comedy', 'Festival', 'Club night', 'Theatre', 'Other'];

const PLATFORMS = [
    [/(^|\.)district\.in$/, 'District'], [/(^|\.)bookmyshow\.com$/, 'BookMyShow'], [/(^|\.)insider\.in$/, 'Insider'], [/(^|\.)skillboxes\.com$/, 'SkillBox'],
    [/(^|\.)thumpn\./, 'thumpN'], [/(^|\.)sortmyscene\.com$/, 'SortMyScene'], [/(^|\.)highape\.com$/, 'HighApe'], [/(^|\.)townscript\.com$/, 'Townscript'],
    [/(^|\.)allevents\.in$/, 'AllEvents'], [/(^|\.)eventbrite\./, 'Eventbrite'], [/(^|\.)ticketmaster\./, 'Ticketmaster'], [/(^|\.)thepianoman\.in$/, 'The Piano Man'],
];

const hostOf = (url) => { try { const u = new URL(url); return u.protocol === 'https:' ? u.hostname.toLowerCase() : ''; } catch { return ''; } };
export const isTicketLink = (url) => Boolean(hostOf(url));
/* Who sells it, from the link; blank when we don't know the site. */
export const platformOf = (url) => { const host = hostOf(url); return PLATFORMS.find(([re]) => re.test(host))?.[1] || ''; };

/* These turn our server away (403), so their pages are read on the team's own computer and come in with the list (scripts/read-show-pages.mjs). */
export const REFUSES_US = ['District', 'BookMyShow'];

/* What still has to be filled in before a show can go live. */
export const missingToPublish = (l) => [
    !l.title && 'the name',
    !l.type && 'the type of show',
    !/^\d{4}-\d{2}-\d{2}$/.test(l.date || '') && 'the date',
    !l.venue && 'the venue',
    !l.city && !l.national && 'the city',
    !isTicketLink(l.ticketUrl) && 'the ticket link',
    !l.platform && 'who sells the tickets',
    !l.free && !(l.priceFrom > 0) && 'the price',
].filter(Boolean);

export const lastDay = (l) => (l.endDate && l.endDate > l.date ? l.endDate : l.date);

/* Our counted link to the ticket page. from: where the tap was ('explore', 'show', 'whatsapp'…). by: the creator whose link they came in on. */
export const goPath = (code, from, by) => {
    const q = new URLSearchParams({ ...(from ? { s: from } : {}), ...(by ? { by } : {}) }).toString();
    return `/go/${encodeURIComponent(code)}${q ? `?${q}` : ''}`;
};

export const TYPE_WORDS = [['Comedy', /comed|stand-?up|open mic/i], ['Hip-hop', /hip.?hop|\brap\b/i], ['Techno', /techno/i], ['EDM', /\bedm\b|electronic|house music/i], ['Festival', /festival|\bfest\b/i], ['Indie', /indie/i], ['Punjabi', /punjabi/i], ['Bollywood', /bollywood/i], ['Rock and metal', /\brock\b|metal/i], ['Pop', /\bpop\b/i], ['Theatre', /theatre|\bplay\b/i], ['Classical and folk', /classical|folk|qawwali|ghazal|sufi/i], ['Club night', /club night|dj night|nightclub/i]];
/* The types of show some words point to ("Punjabi hip-hop night" → Hip-hop, Punjabi). */
export const typesIn = (text) => TYPE_WORDS.filter(([, re]) => re.test(String(text || ''))).map(([type]) => type);

/*
 * Concerts and festivals lead every list on Home and Explore; comedy, theatre, trips and
 * the rest follow (owner, 2027-01-02). item: Explore's shape (app/explore/exploreItems).
 * A listed show goes by its type, or by its title when that says nothing ("Other"). Our own
 * shows and guestlists are music unless they say comedy or theatre.
 */
const NOT_MUSIC = ['Comedy', 'Theatre'];
const MUSIC_WORDS = /concert|music|\bgig\b|\bband\b|\bdj\b|mehfil|orchestra|symphony/i;
export const isConcert = (item = {}) => {
    if (!['shows', 'guestlist'].includes(item.kind)) return false;
    if (item.genre && item.genre !== 'Other') return !NOT_MUSIC.includes(item.genre);
    const words = [item.title, item.category, ...(Array.isArray(item.words) ? item.words : [])].filter(Boolean).join(' · ');
    const types = typesIn(words);
    if (types.some(x => NOT_MUSIC.includes(x))) return false;
    return !item.elsewhere || types.length > 0 || MUSIC_WORDS.test(words);
};
/* The same list with concerts and festivals ahead; otherwise in the order given. */
export const concertsFirst = (items) => [...items.filter(isConcert), ...items.filter(i => !isConcert(i))];

/* What someone can pick as their taste for the weekend note (api/_lib/weekendNote.js). */
export const TASTES = [...SHOW_TYPES.filter(x => x !== 'Other'), 'Group trips'];
