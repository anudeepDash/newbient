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

const TYPE_WORDS = [['Comedy', /comed|stand-?up|open mic/i], ['Hip-hop', /hip.?hop|\brap\b/i], ['Techno', /techno/i], ['EDM', /\bedm\b|electronic|house music/i], ['Festival', /festival|\bfest\b/i], ['Indie', /indie/i], ['Punjabi', /punjabi/i], ['Bollywood', /bollywood/i], ['Rock and metal', /\brock\b|metal/i], ['Pop', /\bpop\b/i], ['Theatre', /theatre|\bplay\b/i], ['Classical and folk', /classical|folk|qawwali|ghazal|sufi/i], ['Club night', /club night|dj night|nightclub/i]];
/* The types of show some words point to ("Punjabi hip-hop night" → Hip-hop, Punjabi). */
export const typesIn = (text) => TYPE_WORDS.filter(([, re]) => re.test(String(text || ''))).map(([type]) => type);

/* What someone can pick as their taste for the weekend note (api/_lib/weekendNote.js). */
export const TASTES = [...SHOW_TYPES.filter(x => x !== 'Other'), 'Group trips'];
