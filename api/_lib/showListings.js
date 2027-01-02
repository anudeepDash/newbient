/**
 * Shows listed on Newbi whose tickets are sold elsewhere: the listings
 * themselves, the counted link to each ticket page, who's going, and a daily
 * check that each one is still right. Shared pieces are in src/lib/showListings.js.
 *
 *   GET  /api/forms?type=shows                          live shows, cached at the edge
 *   GET  /api/forms?type=shows&action=show&id=…         one live show with its artists, songs and details, cached at the edge
 *   GET  /api/forms?type=shows&action=mine              ids of shows you're going to, and which to remind you about
 *   POST /api/forms?type=shows&action=going             { id, on }: signed in
 *   POST /api/forms?type=shows&action=remind            { id, on }: a reminder the day before; signed in and going
 *   GET  /api/forms?type=shows&action=follows           artists and venues you follow (showFollows.js)
 *   POST /api/forms?type=shows&action=follow            { kind, name, on }: be told when they list a new show; signed in
 *   POST /api/forms?type=shows&action=my-link           { id }: an approved creator's own counted link to a show
 *   POST /api/forms?type=shows&action=report            { id, what }: signed in, one each
 *   GET  /api/forms?type=shows&action=picks             your city, types of show, the weekend note and what Home learned
 *   POST /api/forms?type=shows&action=picks             { city, types, note }: saves them (weekendNote.js)
 *   POST /api/forms?type=shows&action=taste             { opened } | { on } | { told } | { forget }: what Home learns (showTaste.js)
 *   POST /api/forms?type=shows&action=admin-…           staff: list, read, import, check, details, artists, songs, saved artists, save, status, delete
 *   POST /api/forms?type=shows&action=auto-import       the weekly list sending itself, with its own key (showAuto.js); a list of artists too
 *   GET  /api/forms?type=shows&action=artists           the Artists page: every saved artist the team shows (artistDirectory.js)
 *   GET  /go/:code                                      counts the tap, opens the ticket page (track.js)
 *
 * Collections, written only here: show_listings; show_taps (one doc per show per
 * day, counts by where the tap came from, nothing about the person);
 * show_going (one doc per person per show); show_reports; show_links (a creator's
 * link to a show and how many went on to the ticket page from it).
 */
import crypto from 'node:crypto';
import { getDb, FieldValue, istDate, nowIso } from './db.js';
import { artistKey, cleanLineup } from '../../src/lib/artists.js';
import { SHOW_TYPES, isTicketLink, lastDay, missingToPublish, platformOf } from '../../src/lib/showListings.js';
import { savePicture } from './media.js';
import { readStudentPrice, studentPriceOn } from '../../src/lib/campus.js';
import { fillFromSaved, listSaved, loadSaved, rememberArtists, removeSaved, saveArtist } from './savedArtists.js';
import { addArtistList, listedArtists } from './artistDirectory.js';
import { dropKey, goesLive, goneLive, keyWorks, makeKey, noteRun, readAuto, saveAuto } from './showAuto.js';
import { fetchPage, fetchPicture, readShowHtml } from './showPage.js';

const LISTINGS = 'show_listings';
// 'over' is set only by closePastShows, once a show's last day has passed.
const STATUSES = ['draft', 'live', 'hidden'];
export const TAP_SOURCES = ['explore', 'show', 'home', 'whatsapp', 'instagram', 'creator', 'email', 'link'];

export class ShowError extends Error {
    constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
const clock = (v) => (/^\d{2}:\d{2}$/.test(String(v || '')) ? String(v) : '');
const rupees = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n < 1000000 ? n : null; };
const https = (v) => { const s = str(v, 1000); return isTicketLink(s) ? s : ''; };

/* Our own copy of a show's banner, so it loads fast and stays if the ticket site moves it. '' when it can't be had. */
const copyBanner = async (url) => {
    try {
        const picture = await fetchPicture(url);
        return picture ? await savePicture(picture.body) : '';
    } catch (e) { console.warn('[shows] banner not copied:', e.message); return ''; }
};
const isOurs = (url) => /^https:\/\/(firebasestorage\.googleapis\.com|res\.cloudinary\.com)\//.test(url);

/* What to know before going: the same fields as our own shows (upcoming_events.info). */
const readInfo = (v = {}) => {
    const i = v || {};
    return Object.fromEntries(Object.entries({
        languages: str(i.languages, 60),
        dressCode: str(i.dressCode, 60),
        seating: ['standing', 'seated', 'mixed'].includes(i.seating) ? i.seating : '',
        venueType: ['indoor', 'outdoor', 'both'].includes(i.venueType) ? i.venueType : '',
        parking: i.parking === true,
        accessible: i.accessible === true,
        kidFriendly: i.kidFriendly === true,
        petFriendly: i.petFriendly === true,
    }).filter(([, x]) => x));
};
const lines = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map(x => str(x, 160)).filter(Boolean).slice(0, 15);

/* What the team typed, cleaned. artists is the full line-up (src/lib/artists.js); lineup is just their names, for lists. */
export const readListing = (b = {}) => {
    const ticketUrl = https(b.ticketUrl);
    const free = b.free === true;
    const priceFrom = free ? null : rupees(b.priceFrom);
    const priceTo = free ? null : rupees(b.priceTo);
    const date = day(b.date);
    const endDate = day(b.endDate);
    const names = (Array.isArray(b.lineup) ? b.lineup : String(b.lineup || '').split(',')).map(x => str(x, 60)).filter(Boolean);
    const artists = cleanLineup(Array.isArray(b.artists) ? b.artists : names.map(name => ({ name })));
    return {
        title: str(b.title, 140),
        type: SHOW_TYPES.includes(b.type) ? b.type : '',
        description: String(b.description ?? '').trim().slice(0, 1200),
        image: https(b.image),
        artists,
        lineup: artists.map(a => a.name),
        info: readInfo(b.info),
        know: lines(b.know),
        address: str(b.address, 240),
        endTime: clock(b.endTime),
        date,
        endDate: endDate > date ? endDate : '',
        time: clock(b.time),
        gates: clock(b.gates),
        venue: str(b.venue, 140),
        city: str(b.city, 60),
        national: b.national === true,
        mapUrl: https(b.mapUrl),
        priceFrom,
        priceTo: priceTo && priceFrom && priceTo > priceFrom ? priceTo : null,
        free,
        age: str(b.age, 12),
        ticketUrl,
        platform: str(b.platform, 40) || platformOf(ticketUrl),
        code: str(b.code, 24).toUpperCase(),
        codeNote: str(b.codeNote, 80),
        pinned: b.pinned === true,
        promoted: b.promoted === true,
        // Shown on the Campus page. One with a student price is there anyway.
        campus: b.campus === true,
    };
};

const publicListing = (id, l) => ({
    id,
    ...Object.fromEntries(['title', 'type', 'description', 'image', 'lineup', 'date', 'endDate', 'time', 'gates', 'venue', 'city', 'national', 'mapUrl', 'priceFrom', 'priceTo', 'free', 'age', 'platform', 'code', 'codeNote', 'pinned', 'promoted', 'campus', 'soldOut', 'checkedAt', 'go']
        .map(k => [k, l[k]]).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length))),
    linkBroken: l.link === 'broken' || undefined,
    going: l.going > 0 ? l.going : undefined,
    // Only that there is one. The price and its code go to verified students (campus.js).
    student: studentPriceOn(l.student, l, istDate()) || undefined,
});

export const liveListings = async (db, today = istDate()) => {
    const snap = await db.collection(LISTINGS).where('status', '==', 'live').limit(2000).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(l => l.date && lastDay(l) >= today)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ id, ...l }) => publicListing(id, l));
};

/* Everything on a show's own page. Songs found only by the artist's name wait for a person to say they're right. */
export const fullListing = (id, l) => ({
    ...publicListing(id, l),
    ...Object.fromEntries(['info', 'know', 'address', 'endTime', 'ticketTypes'].map(k => [k, l[k]]).filter(([, v]) => v && Object.keys(v).length)),
    artists: cleanLineup((l.artists?.length ? l.artists : (l.lineup || []).map(name => ({ name }))).map(a => (a.unsure ? { ...a, songs: [] } : a))),
});

const oneListing = async (db, id) => {
    const snap = await db.collection(LISTINGS).doc(str(id, 60) || '-').get();
    if (!isOut(snap.data())) throw new ShowError('NOT_FOUND', 'This show isn’t listed any more.', 404);
    return { show: fullListing(snap.id, snap.data()) };
};

const isOver = (l) => Boolean(l.date) && lastDay(l) < istDate();
const isOut = (l) => l?.status === 'live' && !isOver(l);

const CODE = 'abcdefghjkmnpqrstuvwxyz23456789';
const makeCode = () => Array.from({ length: 6 }, () => CODE[crypto.randomInt(0, CODE.length)]).join('');
const dedupeKey = (l) => `${l.title.toLowerCase().replace(/[^a-z0-9]+/g, '')}|${l.date}`;

// ── staff ────────────────────────────────────────────────────────────────────

const adminList = async (db) => {
    const [snap, auto] = await Promise.all([db.collection(LISTINGS).orderBy('date', 'desc').limit(2000).get(), readAuto(db)]);
    return { auto, shows: snap.docs.map(d => ({ id: d.id, ...d.data() })), today: istDate() };
};

/*
 * Fills a listing's page from its ticket page: artists, address, when it ends,
 * ticket types and what to know. Only what's empty is filled, so nothing the team
 * wrote changes; ticket types follow the page, as the price does.
 */
const withDetails = (l, read) => {
    const more = read?.more;
    if (!more) return l;
    const have = l.artists?.length ? l.artists : (l.lineup || []).map(name => ({ name }));
    const found = new Map(more.artists.map(a => [artistKey(a.name), a]));
    const artists = [
        ...have.map((a) => {
            const seen = found.get(artistKey(a.name));
            found.delete(artistKey(a.name));
            return seen ? { ...a, ...Object.fromEntries(['role', 'instagram', 'spotify', 'appleId'].filter(k => !a[k] && seen[k]).map(k => [k, seen[k]])) } : a;
        }),
        ...found.values(),
    ].slice(0, 40);
    const sitting = read.sessions.find(s => s.date === l.date && s.time === l.time) || read.sessions.find(s => s.date === l.date);
    return {
        ...l,
        artists,
        lineup: artists.map(a => a.name),
        info: { ...more.info, ...(l.info || {}) },
        know: l.know?.length ? l.know : more.know,
        address: l.address || more.address,
        age: l.age || more.age,
        gates: l.gates || more.gates,
        endTime: l.endTime || (l.endDate ? '' : sitting?.end || ''),
        ticketTypes: more.ticketTypes.length ? more.ticketTypes : l.ticketTypes || [],
        detailsAt: nowIso(),
    };
};

/* The same listing with its artists filled from the saved ones (savedArtists.js). */
const withSaved = (l, saved) => (l.artists?.length ? { ...l, artists: l.artists.map(a => fillFromSaved(a, saved, l.type)) } : l);
/* Remembers the artists for their next show. Never the reason a save fails. */
const keep = (db, artists, staffEmail, opts) => rememberArtists(db, artists, staffEmail, opts).catch((e) => { console.warn('[shows] artists not kept:', e.message); });
const savedFor = (db, l) => loadSaved(db, (l.artists || []).map(a => a.name));

/* What a ticket page says: read here, or already read on the team's computer. */
const readPage = (page, url) => page.read || (page.html ? readShowHtml(page.html, url) : { found: false, sessions: [], banner: '' });

/*
 * A page read on the team's computer (scripts/read-show-pages.mjs), cleaned like
 * anything typed in. null when there's none, or it's more than 3 days old.
 */
const givenPage = (p, ticketUrl) => {
    const age = Date.parse(istDate()) - Date.parse(day(p?.readOn) || 0);
    if (!p || !(age >= -86_400_000 && age <= 3 * 86_400_000)) return null;
    if (p.missing === true) return { status: 404, html: '' };
    if (!p.show?.title) return null;
    const { title, type, date, endDate, time, gates, venue, city, priceFrom, priceTo, free } = readListing({ ...p.show, ticketUrl });
    const apple = new Map((Array.isArray(p.more?.artists) ? p.more.artists : []).map(a => [artistKey(a?.name), String(a?.appleId || '')]));
    const more = readListing({ artists: p.more?.artists, info: p.more?.info, know: p.more?.know, address: p.more?.address, age: p.more?.age, gates: p.more?.gates });
    const show = { title, type, date, endDate, time, gates, venue, city, priceFrom, priceTo, free, soldOut: typeof p.show.soldOut === 'boolean' ? p.show.soldOut : null, cancelled: p.show.cancelled === true };
    return {
        status: 200,
        html: '',
        read: {
            found: true,
            show: Object.fromEntries(Object.entries(show).filter(([, v]) => v !== '' && v !== null && v !== false || typeof v === 'boolean')),
            sessions: (Array.isArray(p.sessions) ? p.sessions : []).slice(0, 60).map(s => ({ date: day(s?.date), time: clock(s?.time), end: clock(s?.end) })).filter(s => s.date),
            banner: https(p.banner),
            more: {
                artists: more.artists.map(a => ({ ...a, appleId: /^\d+$/.test(apple.get(artistKey(a.name))) ? apple.get(artistKey(a.name)) : '' })),
                info: more.info, know: more.know, address: more.address, age: more.age, gates: more.gates, ticketTypes: ticketTypes(p.more?.ticketTypes),
            },
        },
    };
};

const adminRead = async (db, body, { reader = fetchPage } = {}) => {
    const url = https(body.url);
    if (!url) throw new ShowError('LINK', 'Paste the full https link of the ticket page.');
    const page = await reader(url).catch((e) => { throw new ShowError('LINK', e.message); });
    if (!page.html) {
        const show = { ticketUrl: url, platform: platformOf(url) };
        return { found: false, show, note: 'That site didn’t let us read the page, so fill this in by hand.' };
    }
    const html = readShowHtml(page.html, url);
    const { found, banner } = html;
    const filled = withDetails(html.show, html);
    const show = withSaved(filled, await savedFor(db, filled));
    // Shown from the ticket site for now: saving the show makes our own copy.
    const read = { found, show: { ...show, ...(banner ? { image: banner } : {}) } };
    return { ...read, note: read.found ? null : 'The page doesn’t list its details in a way we can read, so fill this in by hand.' };
};

const ticketTypes = (v) => (Array.isArray(v) ? v : []).map(x => ({ name: str(x?.name, 60), price: rupees(x?.price), soldOut: x?.soldOut === true })).filter(x => x.name && x.price).slice(0, 12);

const adminSave = async (db, body, { staffEmail, banner = copyBanner, send }) => {
    const l = readListing(body.show);
    if (!l.title) throw new ShowError('VALIDATION', 'Add the name of the show.');
    const publish = body.publish === true;
    const missing = missingToPublish(l);
    if (publish && missing.length) throw new ShowError('VALIDATION', `Before it goes live, add ${missing.join(', ')}.`);
    if (publish && isOver(l)) throw new ShowError('VALIDATION', 'Its date has passed. Change the date to publish it.');
    const id = str(body.id, 60);
    const ref = id ? db.collection(LISTINGS).doc(id) : db.collection(LISTINGS).doc();
    const before = id ? await ref.get() : null;
    if (id && !before.exists) throw new ShowError('NOT_FOUND', 'That show isn’t here any more.', 404);
    const key = dedupeKey(l);
    if (l.date && body.allowDuplicate !== true) {
        const same = await db.collection(LISTINGS).where('dedupe', '==', key).limit(3).get();
        const other = same.docs.find(d => d.id !== ref.id);
        if (other) throw new ShowError('DUPLICATE', `“${other.data().title}” on that date is already here.`, 409);
    }
    const old = before?.data() || {};
    if (l.image && l.image !== old.image && !isOurs(l.image)) {
        l.image = await banner(l.image);
        if (!l.image) throw new ShowError('BANNER', 'We couldn’t copy that banner. Remove it, or upload the picture yourself.');
    }
    // Kept from before: which Apple Music page is theirs, for finding songs later.
    const appleIds = new Map((old.artists || []).concat(Array.isArray(body.show?.artists) ? body.show.artists : []).filter(a => /^\d+$/.test(a?.appleId || '')).map(a => [artistKey(a.name), a.appleId]));
    l.artists = l.artists.map(a => (appleIds.has(artistKey(a.name)) ? { ...a, appleId: appleIds.get(artistKey(a.name)) } : a));
    // A new show picks up saved artists. An edit is left as the person made it.
    if (!before) Object.assign(l, withSaved(l, await savedFor(db, l)));
    const now = nowIso();
    const next = {
        ...l,
        ticketTypes: old.ticketTypes || ticketTypes(body.show?.ticketTypes),
        student: readStudentPrice(body.show?.student),
        detailsAt: old.detailsAt || (body.show?.detailsAt ? now : null),
        songsAt: old.songsAt || null,
        artistsAt: old.artistsAt || null,
        dedupe: key,
        status: publish ? 'live' : old.status === 'over' ? 'draft' : old.status || 'draft',
        // A person has just looked at it: whatever the checks flagged is settled.
        flags: [],
        check: null,
        source: old.source || 'team',
        soldOut: body.show?.soldOut === true,
        link: old.ticketUrl === l.ticketUrl ? (old.link || 'ok') : 'ok',
        checkedAt: publish ? now : old.checkedAt || null,
        go: old.go || makeCode(),
        going: old.going || 0,
        taps: old.taps || 0,
        createdAt: old.createdAt || now,
        createdBy: old.createdBy || staffEmail,
        updatedAt: now,
        updatedBy: staffEmail,
    };
    await ref.set(next);
    if (old.status === 'live' && next.status === 'live') await tellAboutChange(db, { id: ref.id, ...old }, next, send);
    await keep(db, next.artists, staffEmail, { byHand: true });
    return { show: { id: ref.id, ...next } };
};

const adminStatus = async (db, body, { staffEmail }) => {
    const ref = db.collection(LISTINGS).doc(str(body.id, 60) || '-');
    const snap = await ref.get();
    if (!snap.exists) throw new ShowError('NOT_FOUND', 'That show isn’t here any more.', 404);
    if (!STATUSES.includes(body.status)) throw new ShowError('VALIDATION', 'Unknown status.');
    const l = snap.data();
    if (body.status === 'live') {
        if (isOver(l)) throw new ShowError('VALIDATION', 'Its date has passed. Change the date to publish it.');
        const missing = missingToPublish(l);
        if (missing.length) throw new ShowError('VALIDATION', `Before it goes live, add ${missing.join(', ')}.`);
    }
    const patch = { status: body.status, updatedAt: nowIso(), updatedBy: staffEmail, ...(body.status === 'live' ? { flags: [], check: null, link: 'ok', checkedAt: nowIso() } : {}) };
    await ref.update(patch);
    return { show: { id: ref.id, ...l, ...patch } };
};

const words = (v) => new Set(str(v, 200).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2));
const sharesAWord = (a, b) => { const other = words(b); return [...words(a)].some(w => other.has(w)); };

/*
 * An imported show against its own ticket page. The page wins on price and fills
 * what was left empty; a different name, date or time is for a person to settle.
 * check: 'match' | 'differs' | 'unread' (the site didn't let us look).
 */
export const compareWithPage = (l, page) => {
    if (page.status === 404 || page.status === 410) return { ...l, link: 'broken', check: 'differs', flags: ['The ticket link doesn’t open'] };
    const read = readPage(page, l.ticketUrl);
    const { found, show, sessions } = read;
    if (!found) return { ...l, check: 'unread', flags: [] };
    const flags = [];
    if (show.title && !sharesAWord(show.title, l.title)) flags.push(`The ticket page is for “${show.title}”`);
    // One page can sell several nights, or two sittings a night: any of them is right.
    const sameDay = sessions.filter(s => s.date === l.date);
    if (l.date && sessions.length && !sameDay.length) flags.push(`The ticket page says ${[...new Set(sessions.map(s => s.date))].join(', ')}`);
    const times = [...new Set(sameDay.map(s => s.time).filter(Boolean))];
    if (l.time && times.length && !times.includes(l.time)) flags.push(`The ticket page says it starts at ${times.join(' or ')}`);
    if (show.cancelled) flags.push('The ticket page says it’s cancelled');
    const filled = Object.fromEntries(['date', 'time', 'gates', 'venue', 'city', 'type'].filter(k => !l[k] && show[k]).map(k => [k, show[k]]));
    if (filled.time && times.length) [filled.time] = times;
    const price = show.priceFrom && !l.free ? { priceFrom: show.priceFrom, priceTo: show.priceTo || null } : {};
    return { ...withDetails({ ...l, ...filled }, read), ...price, platform: l.platform || platformOf(l.ticketUrl), link: 'ok', soldOut: show.soldOut ?? l.soldOut === true, check: flags.length ? 'differs' : 'match', flags };
};

/* A draft from a list, never edited by a person (that clears check), whose ticket page now agrees (or can't be read, when that's allowed). */
const canGoLive = (auto, was, next, read) => was.status === 'draft' && was.source === 'claude' && Boolean(was.check) && goesLive(auto, next, read);

/*
 * A show that's already here, from a list whose ticket pages were read on the
 * team's computer: its page fills in, and price, sold out and changes follow as in
 * the daily check. A draft is compared again, and goes live if publishing by itself
 * is on and it's now a sure match (never one a person has edited).
 */
const refreshListing = async (db, ref, page, { staffEmail, banner, sent, auto }) => {
    const first = (await ref.get()).data();
    // Spotify pages named in the list, for artists who don't have one yet.
    const links = new Map((sent.artists || []).filter(a => a.spotify).map(a => [artistKey(a.name), a.spotify]));
    const linked = (l) => ({ ...l, artists: (l.artists?.length ? l.artists : (l.lineup || []).map(name => ({ name }))).map(a => (!a.spotify && links.has(artistKey(a.name)) ? { ...a, spotify: links.get(artistKey(a.name)) } : a)) });
    // What the list says about the show itself fills blanks only, after whatever its page said.
    const filled = (l) => ({ ...l, ...Object.fromEntries(['address', 'endTime', 'gates', 'age', 'know', 'ticketTypes'].filter(k => !l[k]?.length && sent[k]?.length).map(k => [k, sent[k]])), info: { ...sent.info, ...(l.info || {}) } });
    const read = page ? readPage(page, first.ticketUrl) : { found: false };
    const image = !first.image && read.banner ? await banner(read.banner) : '';
    const saved = await savedFor(db, withDetails(first, read));
    return db.runTransaction(async (tx) => {
        const l = (await tx.get(ref)).data();
        if (!l) return null;
        const seen = !page ? l : l.status === 'draft' ? compareWithPage(l, page) : { ...withDetails(l, read), ...checkAgainst(l, page) };
        const next = { ...withSaved(linked(filled(seen)), saved), image: l.image || image, dedupe: dedupeKey(seen), updatedAt: nowIso(), updatedBy: staffEmail };
        if (canGoLive(auto, l, next, read)) Object.assign(next, goneLive());
        tx.set(ref, next);
        return { id: ref.id, ...next };
    });
};

/*
 * A few shows from Claude's list (src/lib/showList.js). Drafts, except sure matches
 * when publishing by itself is on (showAuto.js). Sent in small groups.
 */
const adminImport = async (db, body, { staffEmail, reader = fetchPage, banner = copyBanner }) => {
    const sent = (Array.isArray(body.shows) ? body.shows : []).slice(0, 10).map(b => ({ l: { ...readListing(b), ticketTypes: ticketTypes(b?.ticketTypes) }, given: givenPage(b?.page, https(b?.ticketUrl)), only: b?.detailsOnly === true })).filter(x => x.l.title && x.l.ticketUrl);
    const list = sent.map(x => x.l);
    if (!list.length) throw new ShowError('VALIDATION', 'There’s nothing to add.');
    const today = istDate();
    const auto = await readAuto(db);
    const added = [];
    const updated = [];
    const wentLive = [];
    const skipped = [];
    const banners = [];
    const ours = new Set((await db.collection('upcoming_events').where('isTicketed', '==', true).get()).docs
        .map(d => dedupeKey({ title: str(d.data().title, 140), date: String(d.data().date?.toDate?.().toISOString() || d.data().date || '').slice(0, 10) })));
    const pages = await Promise.all(sent.map(x => x.given || reader(x.l.ticketUrl).catch(() => ({ status: 0, html: '' }))));
    // One at a time, so two of the same show in one group can't both get in.
    for (const [i, raw] of list.entries()) {
        // Never featured, paid or coded from an import: those are the team's to decide.
        const compared = compareWithPage({ ...raw, image: '', description: '', code: '', codeNote: '', pinned: false, promoted: false, campus: false, national: false }, pages[i]);
        const l = withSaved(compared, await savedFor(db, compared));
        const skip = (why) => skipped.push({ title: l.title, why });
        if (l.date && lastDay(l) < today) { skip('it has already happened'); continue; }
        if (ours.has(dedupeKey(l))) { skip('Newbi sells this one itself'); continue; }
        const [byKey, byLink] = await Promise.all([
            l.date ? db.collection(LISTINGS).where('dedupe', '==', dedupeKey(l)).limit(1).get() : { empty: true },
            db.collection(LISTINGS).where('ticketUrl', '==', l.ticketUrl).limit(20).get(),
        ]);
        // One ticket page can be used again for the next date. A show from it that's over doesn't stand in the way; a hidden one does.
        const here = byLink.docs.find(d => !isOver(d.data())) || byLink.docs.find(d => d.data().status === 'hidden') || null;
        if (here && (sent[i].given || raw.artists.some(a => a.spotify) || ['address', 'endTime', 'know', 'ticketTypes'].some(k => raw[k]?.length) || Object.keys(raw.info).length) && here.data().status !== 'hidden') {
            const show = await refreshListing(db, here.ref, sent[i].given, { staffEmail, banner, sent: raw, auto });
            if (show) updated.push(show);
            if (show?.status === 'live' && here.data().status === 'draft') wentLive.push(show);
            continue;
        }
        if (!byKey.empty || here) { skip(here?.data().status === 'hidden' ? 'you’ve hidden it' : 'it’s already here'); continue; }
        if (sent[i].only) { skip('it isn’t listed any more'); continue; }
        const now = nowIso();
        const ref = db.collection(LISTINGS).doc();
        const show = { ...l, link: l.link || 'ok', dedupe: dedupeKey(l), status: 'draft', source: 'claude', checkedAt: null, go: makeCode(), going: 0, taps: 0, createdAt: now, createdBy: staffEmail, updatedAt: now, updatedBy: staffEmail };
        if (goesLive(auto, show, readPage(pages[i], l.ticketUrl))) Object.assign(show, goneLive());
        await ref.set(show);
        added.push({ id: ref.id, ...show });
        if (show.status === 'live') wentLive.push(added.at(-1));
        // The page's own banner first, then the one Claude saw there.
        banners.push({ ref, show: added.at(-1), from: [...new Set([readPage(pages[i], l.ticketUrl).banner, raw.image])].filter(Boolean) });
    }
    // After the drafts are in, so a slow picture never loses a show.
    await Promise.all(banners.map(async ({ ref, show, from }) => {
        for (const url of from) {
            const image = await banner(url);
            if (image) { await ref.update({ image }); show.image = image; return; }
        }
    }));
    return { added, updated, skipped, wentLive };
};

/* Looks at the ticket pages of a few drafts again: for ones we couldn't read before, or after a page changed. */
const adminCheck = async (db, body, { staffEmail, reader = fetchPage, banner = copyBanner }) => {
    const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(id => str(id, 60)).filter(Boolean))].slice(0, 10);
    const auto = await readAuto(db);
    const shows = await Promise.all(ids.map(async (id) => {
        const ref = db.collection(LISTINGS).doc(id);
        const first = (await ref.get()).data();
        if (first?.status !== 'draft' || !first.ticketUrl) return null;
        const page = await reader(first.ticketUrl).catch(() => ({ status: 0, html: '' }));
        const from = first.image ? '' : readPage(page, first.ticketUrl).banner;
        const image = from ? await banner(from) : '';
        const saved = await savedFor(db, compareWithPage(first, page));
        // Read again: someone may have edited or published it while the page loaded.
        return db.runTransaction(async (tx) => {
            const l = (await tx.get(ref)).data();
            if (l?.status !== 'draft' || l.ticketUrl !== first.ticketUrl) return l ? { id, ...l } : null;
            const seen = withSaved(compareWithPage(l, page), saved);
            // Not getting through this time doesn't undo what an earlier look found.
            if (seen.check === 'unread' && l.check) return { id, ...l };
            const next = { ...seen, image: l.image || image, dedupe: dedupeKey(seen), updatedAt: nowIso(), updatedBy: staffEmail };
            if (canGoLive(auto, l, next, readPage(page, l.ticketUrl))) Object.assign(next, goneLive());
            tx.set(ref, next);
            return { id, ...next };
        });
    }));
    return { shows: shows.filter(Boolean) };
};

/* Fills in the page of a few shows, live ones too (withDetails). Never touches the name, date, price or status. */
const adminDetails = async (db, body, { staffEmail, reader = fetchPage }) => {
    const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(id => str(id, 60)).filter(Boolean))].slice(0, 10);
    const shows = await Promise.all(ids.map(async (id) => {
        const ref = db.collection(LISTINGS).doc(id);
        const first = (await ref.get()).data();
        if (!first) return null;
        const page = first.ticketUrl ? await reader(first.ticketUrl).catch(() => ({ status: 0, html: '' })) : { html: '' };
        const read = page.html ? readShowHtml(page.html, first.ticketUrl) : null;
        const saved = await savedFor(db, withDetails(first, read?.found ? read : null));
        return db.runTransaction(async (tx) => {
            const l = (await tx.get(ref)).data();
            if (!l) return null;
            // Looked at, even when the page said nothing, so it isn't offered again and again.
            const next = { ...withSaved(withDetails(l, read?.found ? read : null), saved), detailsAt: nowIso(), updatedAt: nowIso(), updatedBy: staffEmail };
            tx.set(ref, next);
            return { id, ...next };
        });
    }));
    return { shows: shows.filter(Boolean) };
};

/* One show's artists, changed safely while other edits go on. change(artist) → the new one. */
const changeArtists = (db, id, change, extra = {}) => {
    const ref = db.collection(LISTINGS).doc(str(id, 60) || '-');
    return db.runTransaction(async (tx) => {
        const l = (await tx.get(ref)).data();
        if (!l) throw new ShowError('NOT_FOUND', 'That show isn’t here any more.', 404);
        const artists = (l.artists?.length ? l.artists : (l.lineup || []).map(name => ({ name }))).map(change);
        const patch = { artists, lineup: artists.map(a => a.name), ...extra };
        tx.update(ref, patch);
        return { show: { id: ref.id, ...l, ...patch } };
    });
};

/*
 * Spotify pages and songs the admin's browser looked up (src/components/admin/shows/fillArtists.js).
 * Fills only what's empty. unsure: found by name alone, so the page waits for "right artist".
 */
const adminArtists = async (db, body, { staffEmail }) => {
    const found = new Map((Array.isArray(body.artists) ? body.artists : []).slice(0, 40).map(a => [artistKey(a?.name), a]));
    const out = await changeArtists(db, body.id, (a) => {
        const f = found.get(artistKey(a.name));
        if (!f) return a;
        const [clean] = cleanLineup([{ ...f, name: a.name }]);
        const songs = (!a.songs?.length || (a.unsure && f.unsure !== true)) && clean.songs.length ? { songs: clean.songs, unsure: f.unsure === true } : {};
        return { ...a, ...songs, ...(!a.image && clean.image ? { image: clean.image } : {}), ...(!a.spotify && clean.spotify ? { spotify: clean.spotify } : {}) };
    }, { songsAt: nowIso(), ...(body.missed === true ? {} : { artistsAt: nowIso() }) });
    await keep(db, out.show.artists, staffEmail);
    return out;
};
/* A ticket sale or campaign was saved: its artists are kept too. */
const adminSavedKeep = async (db, body, { staffEmail }) => { await rememberArtists(db, body.artists, staffEmail, { byHand: true }); return {}; };

/* Songs found by name: right ones go on the page and are kept for the artist's next show, wrong ones are dropped. */
const adminSongs = async (db, body, { staffEmail }) => {
    const key = artistKey(body.name);
    const out = await changeArtists(db, body.id, a => (artistKey(a.name) !== key ? a : body.ok === true ? { ...a, unsure: false } : { ...a, unsure: false, songs: [] }));
    if (body.ok === true) await keep(db, out.show.artists.filter(a => artistKey(a.name) === key), staffEmail);
    return out;
};

const adminSaved = (db) => listSaved(db);
const adminSavedSave = async (db, body, { staffEmail }) => {
    const { error, ...out } = await saveArtist(db, body, staffEmail);
    if (error) throw new ShowError('VALIDATION', error);
    return out;
};

/* Gone for good, up to 10 at a time, with who was going, reports, taps and creators’ links. Squads for them say the show isn’t listed any more. */
const deleteOne = async (db, id) => {
    // The show first, so nothing can be added to it while the rest goes.
    await db.collection(LISTINGS).doc(id).delete();
    for (const name of ['show_going', 'show_reports', 'show_taps', 'show_links']) {
        for (;;) {
            const snap = await db.collection(name).where('show', '==', id).limit(400).get();
            if (snap.empty) break;
            const batch = db.batch();
            snap.docs.forEach(d => batch.delete(d.ref));
            await batch.commit();
        }
    }
};
const adminDelete = async (db, body) => {
    const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(id => str(id, 60)).filter(id => id && !id.includes('/')))].slice(0, 10);
    if (!ids.length) throw new ShowError('VALIDATION', 'Pick the shows to delete.');
    await Promise.all(ids.map(id => deleteOne(db, id)));
    return { deleted: ids };
};

/* Taps by day and by place, newest first. */
const adminTaps = async (db, body) => {
    const snap = await db.collection('show_taps').where('show', '==', str(body.id, 60)).limit(400).get();
    const days = snap.docs.map(d => d.data()).sort((a, b) => b.day.localeCompare(a.day));
    const by = {};
    days.forEach(d => Object.entries(d).forEach(([k, n]) => { if (k.startsWith('from_')) by[k.slice(5)] = (by[k.slice(5)] || 0) + n; }));
    const links = (await db.collection('show_links').where('show', '==', str(body.id, 60)).limit(200).get()).docs.map(d => d.data()).filter(x => x.taps > 0);
    const creators = links.sort((a, b) => b.taps - a.taps).slice(0, 50).map(x => ({ name: x.name, taps: x.taps }));
    return { days: days.slice(0, 30).map(d => ({ day: d.day, total: d.total })), by, creators };
};

const adminAuto = (db, body, { staffEmail }) => saveAuto(db, body, staffEmail);
const adminAutoKey = (db, body, { staffEmail }) => (body.remove === true ? dropKey(db) : makeKey(db, staffEmail));

/* The weekly list, sent by the computer that made it. Its key opens this and nothing else. */
const autoImport = async (db, key, body, deps) => {
    if (!(await keyWorks(db, key))) throw new ShowError('KEY', 'That key doesn’t work. Make a new one in Listed shows → Automatic.', 401);
    // A list of artists for the Artists page (scripts/send-artist-list.mjs), sent with the same key.
    if (Array.isArray(body.artists)) return addArtistList(db, body, 'Artist list');
    const { added, updated, skipped, wentLive } = await adminImport(db, body, { ...deps, staffEmail: 'Weekly list' });
    const waiting = added.filter(s => s.status === 'draft');
    const filled = updated.filter(s => !wentLive.includes(s));
    await noteRun(db, body.run, { live: wentLive.length, waiting: waiting.length, updated: filled.length, skipped: skipped.length });
    const why = (s) => (s.flags?.length ? s.flags.join('. ') : s.check === 'unread' ? 'its ticket page couldn’t be read' : missingToPublish(s).length ? `it still needs ${missingToPublish(s).join(', ')}` : s.soldOut ? 'it’s sold out' : 'it needs a look');
    return { live: wentLive.map(s => s.title), waiting: waiting.map(s => ({ title: s.title, why: why(s) })), updated: filled.map(s => s.title), skipped };
};

const adminArtistList = (db, body, { staffEmail }) => addArtistList(db, body, staffEmail);

const ADMIN = { 'admin-auto': adminAuto, 'admin-auto-key': adminAutoKey, 'admin-list': adminList, 'admin-read': adminRead, 'admin-import': adminImport, 'admin-check': adminCheck, 'admin-details': adminDetails, 'admin-artists': adminArtists, 'admin-songs': adminSongs, 'admin-saved': adminSaved, 'admin-saved-save': adminSavedSave, 'admin-saved-keep': adminSavedKeep, 'admin-saved-remove': removeSaved, 'admin-artist-list': adminArtistList, 'admin-delete': adminDelete, 'admin-save': adminSave, 'admin-status': adminStatus, 'admin-taps': adminTaps };

// ── people ───────────────────────────────────────────────────────────────────

const requireLive = async (tx, ref) => {
    const snap = await tx.get(ref);
    if (!isOut(snap.data())) throw new ShowError('NOT_FOUND', 'This show isn’t listed any more.', 404);
    return snap.data();
};

export const setGoing = async (db, { id, on }, uid) => {
    const showId = str(id, 60) || '-';
    const ref = db.collection(LISTINGS).doc(showId);
    const mine = db.collection('show_going').doc(`${showId}_${uid}`);
    return db.runTransaction(async (tx) => {
        const l = await requireLive(tx, ref);
        const was = (await tx.get(mine)).exists;
        const want = on === true;
        const count = Math.max(0, (l.going || 0) + (want === was ? 0 : want ? 1 : -1));
        if (want !== was) {
            if (want) tx.set(mine, { show: showId, uid, date: l.date, at: nowIso() }); else tx.delete(mine);
            tx.update(ref, { going: count });
        }
        return { going: want, count };
    });
};

const mineGoing = async (db, uid) => {
    const snap = await db.collection('show_going').where('uid', '==', uid).limit(300).get();
    return { ids: snap.docs.map(d => d.data().show), remind: snap.docs.filter(d => d.data().remind).map(d => d.data().show) };
};

/* A reminder the day before, only for someone who asked and is going. */
export const setReminder = async (db, { id, on }, uid) => {
    const ref = db.collection('show_going').doc(`${str(id, 60) || '-'}_${uid}`);
    await db.runTransaction(async (tx) => {
        if (!(await tx.get(ref)).exists) throw new ShowError('NOT_GOING', 'Say you’re going first.');
        tx.update(ref, { remind: on === true });
    });
    return { remind: on === true };
};

/* An approved creator's own link to a show: one each, counted on /go. Nothing about who tapped is kept. */
export const creatorLink = async (db, { id }, uid) => {
    const show = str(id, 60) || '-';
    const [listing, creator] = await Promise.all([db.collection(LISTINGS).doc(show).get(), db.collection('creators').doc(uid).get()]);
    if (!isOut(listing.data())) throw new ShowError('NOT_FOUND', 'This show isn’t listed any more.', 404);
    if (creator.data()?.profileStatus !== 'approved') throw new ShowError('FORBIDDEN', 'Only approved creators have their own links.', 403);
    const ref = db.collection('show_links').doc(`${show}_${uid}`);
    const link = await db.runTransaction(async (tx) => {
        const had = await tx.get(ref);
        if (had.exists) return had.data();
        const made = { show, uid, code: makeCode(), name: str(creator.data().name || creator.data().displayName, 80) || 'Creator', taps: 0, createdAt: nowIso() };
        tx.set(ref, made);
        return made;
    });
    return { code: link.code, taps: link.taps || 0 };
};

const sendDefault = async (...args) => (await import('./notify.js')).notify(...args);
const goingWithReminder = async (db, show) => (await db.collection('show_going').where('show', '==', show).limit(1000).get()).docs.filter(d => d.data().remind);
const about = (id, l) => ({ showId: id, eventName: l.title, venue: [l.venue, l.city].filter(Boolean).join(', '), date: l.date, time: l.time || l.gates || '', image: l.image || '' });

/* The date, time or venue of a live show changed: whoever asked for a reminder hears about it. */
const tellAboutChange = async (db, old, next, send = sendDefault) => {
    if (!['date', 'time', 'venue'].some(k => old[k] && next[k] !== old[k]) || lastDay(next) < istDate()) return;
    const people = await goingWithReminder(db, old.id);
    await Promise.allSettled(people.map(d => send('show-changed', d.data().uid, about(old.id, next))));
};

/* The day before: one reminder each for people who asked. Run by the daily mail worker. */
export const runShowReminders = async (db, { now = Date.now(), deadline = Date.now() + 8000, send = sendDefault } = {}) => {
    const tomorrow = istDate(new Date(now + 86_400_000));
    const shows = (await db.collection(LISTINGS).where('date', '==', tomorrow).limit(200).get()).docs.filter(d => d.data().status === 'live');
    let sent = 0;
    for (const show of shows) {
        for (const d of await goingWithReminder(db, show.id)) {
            if (Date.now() > deadline) return { sent };
            const claimed = await db.runTransaction(async (tx) => {
                const cur = (await tx.get(d.ref)).data();
                if (!cur?.remind || cur.remindedFor === tomorrow) return false;
                tx.update(d.ref, { remindedFor: tomorrow });
                return true;
            }).catch(() => false);
            if (!claimed) continue;
            await send('show-reminder', d.data().uid, about(show.id, show.data())).then(() => { sent += 1; }, e => console.warn('[shows] reminder:', e.message));
        }
    }
    return { sent };
};

const REPORTS = { date: 'Someone says the date or venue is wrong', price: 'Someone says the price is wrong', link: 'Someone says the ticket link doesn’t work', off: 'Someone says it’s cancelled or sold out' };
export const reportShow = async (db, { id, what }, uid) => {
    if (!REPORTS[what]) throw new ShowError('VALIDATION', 'Pick what’s wrong.');
    const showId = str(id, 60) || '-';
    const ref = db.collection(LISTINGS).doc(showId);
    const mine = db.collection('show_reports').doc(`${showId}_${uid}`);
    await db.runTransaction(async (tx) => {
        const l = await requireLive(tx, ref);
        if ((await tx.get(mine)).exists) return;
        tx.set(mine, { show: showId, uid, what, at: nowIso() });
        tx.update(ref, { flags: [...new Set([...(l.flags || []), REPORTS[what]])] });
    });
    return { reported: true };
};

export const handleShows = async (req, res, { db = getDb(), verify, staff, reader, banner, send } = {}) => {
    const action = String(req.query?.action || '');
    try {
        if (req.method === 'GET' && !action) {
            const shows = await liveListings(db);
            res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
            return res.status(200).json({ success: true, shows });
        }
        if (req.method === 'GET' && action === 'artists') {
            // A list that changes a few times a month: the edge keeps it, and hands out the old one while it fetches a new one.
            res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900, stale-while-revalidate=86400');
            return res.status(200).json({ success: true, ...(await listedArtists(db)) });
        }
        if (req.method === 'GET' && action === 'show') {
            const one = await oneListing(db, req.query?.id);
            res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
            return res.status(200).json({ success: true, ...one });
        }
        res.setHeader('Cache-Control', 'private, no-store');
        if (action === 'auto-import' && req.method === 'POST') {
            return res.status(200).json({ success: true, ...(await autoImport(db, req.headers?.['x-newbi-list-key'], req.body || {}, { ...(reader ? { reader } : {}), ...(banner ? { banner } : {}) })) });
        }
        const verifyToken = verify || (await import('./auth.js')).verifyToken;
        const user = await verifyToken(req);
        if (!user) throw new ShowError('SIGN_IN', 'Sign in first.', 401);
        if (action === 'picks') {
            const { readPicks, savePicks } = await import('./weekendNote.js');
            if (req.method === 'POST') return res.status(200).json({ success: true, ...(await savePicks(db, user.uid, req.body || {})) });
            const { readTaste } = await import('./showTaste.js');
            const [picks, taste] = await Promise.all([readPicks(db, user.uid), readTaste(db, user.uid)]);
            return res.status(200).json({ success: true, ...picks, taste });
        }
        if (action === 'taste' && req.method === 'POST') {
            const { saveTaste } = await import('./showTaste.js');
            return res.status(200).json({ success: true, taste: await saveTaste(db, user.uid, req.body || {}) });
        }
        if (action === 'mine') return res.status(200).json({ success: true, ...(await mineGoing(db, user.uid)) });
        // Artists and venues someone follows, to be told when a new show of theirs is listed (showFollows.js).
        if (action === 'follows') return res.status(200).json({ success: true, ...(await (await import('./showFollows.js')).mineFollows(db, user.uid)) });
        if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });
        const body = req.body || {};
        if (action === 'going') return res.status(200).json({ success: true, ...(await setGoing(db, body, user.uid)) });
        if (action === 'remind') return res.status(200).json({ success: true, ...(await setReminder(db, body, user.uid)) });
        if (action === 'follow') return res.status(200).json({ success: true, ...(await (await import('./showFollows.js')).setFollow(db, body, user.uid)) });
        if (action === 'my-link') return res.status(200).json({ success: true, ...(await creatorLink(db, body, user.uid)) });
        if (action === 'report') return res.status(200).json({ success: true, ...(await reportShow(db, body, user.uid)) });
        if (ADMIN[action]) {
            const isStaff = staff || (await import('./mailing.js')).isStaffCaller;
            if (!(await isStaff(user, db))) throw new ShowError('FORBIDDEN', 'Only the Newbi team can do this.', 403);
            return res.status(200).json({ success: true, ...(await ADMIN[action](db, body, { staffEmail: user.email || user.uid, ...(reader ? { reader } : {}), ...(banner ? { banner } : {}), ...(send ? { send } : {}) })) });
        }
        return res.status(400).json({ success: false, error: 'Unknown action' });
    } catch (e) {
        if (e instanceof ShowError) return res.status(e.status).json({ success: false, code: e.code, error: e.message });
        console.error('[shows]', action || 'list', e.message);
        return res.status(500).json({ success: false, code: 'ERROR', error: 'That didn’t work. Please try again.' });
    }
};

// ── /go/:code ────────────────────────────────────────────────────────────────

const BOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|curl|wget|headless/i;

/* Counts the tap and sends the person on. Only links staff saved are ever opened, so it can't be used to send people anywhere else. */
export const handleGo = async (req, res, { db = getDb() } = {}) => {
    res.setHeader('Cache-Control', 'no-store');
    const leave = (to) => { res.statusCode = 302; res.setHeader('Location', to); res.end(); };
    const home = 'https://app.newbi.live/explore';
    try {
        const code = String(req.query?.code || '').toLowerCase();
        if (!/^[a-z0-9]{4,12}$/.test(code)) return leave(home);
        const snap = await db.collection(LISTINGS).where('go', '==', code).limit(1).get();
        const doc = snap.docs[0];
        if (!doc || !isOut(doc.data()) || !isTicketLink(doc.data().ticketUrl)) return leave(home);
        if (!BOT.test(String(req.headers['user-agent'] || ''))) {
            const by = /^[a-z0-9]{6}$/.test(String(req.query?.by || '')) ? req.query.by : '';
            const mine = by && (await db.collection('show_links').where('code', '==', by).limit(1).get()).docs.find(d => d.data().show === doc.id);
            const from = mine ? 'creator' : TAP_SOURCES.includes(req.query?.s) ? req.query.s : 'link';
            const today = istDate();
            await Promise.all([
                db.collection('show_taps').doc(`${doc.id}_${today}`).set({ show: doc.id, day: today, total: FieldValue.increment(1), [`from_${from}`]: FieldValue.increment(1) }, { merge: true }),
                db.collection(LISTINGS).doc(doc.id).update({ taps: FieldValue.increment(1) }),
                mine && mine.ref.update({ taps: FieldValue.increment(1) }),
            ]).catch(e => console.warn('[go] not counted:', e.message));
        }
        return leave(doc.data().ticketUrl);
    } catch (e) {
        console.error('[go]', e.message);
        return leave(home);
    }
};

/* Live shows whose last day has passed come off. They stay in the admin under "Over". Run with every sweep of the mail worker. */
export const closePastShows = async (db) => {
    const past = (await db.collection(LISTINGS).where('status', '==', 'live').limit(2000).get()).docs.filter(d => isOver(d.data()));
    await Promise.all(past.map(d => db.runTransaction(async (tx) => {
        const l = (await tx.get(d.ref)).data();
        // Its date may have been changed just now.
        if (l?.status === 'live' && isOver(l)) tx.update(d.ref, { status: 'over', flags: [], overAt: nowIso() });
    })));
    return { closed: past.length };
};

// ── the daily check ──────────────────────────────────────────────────────────

/* What a fresh read of the ticket page changes on a listing. Prices and sold out follow the page; a new date is for a person to confirm. */
export const checkAgainst = (l, page, now = nowIso()) => {
    const flags = new Set(l.flags || []);
    if (page.status === 404 || page.status === 410) {
        flags.add('The ticket link doesn’t open');
        return { link: 'broken', flags: [...flags], triedAt: now };
    }
    // Many ticket sites turn robots away. That says nothing about the show, so nothing changes.
    if (!page.html && !page.read) return { triedAt: now };
    const { found, show, sessions, more } = readPage(page, l.ticketUrl);
    if (!found) return { link: 'ok', triedAt: now };
    const patch = { link: 'ok', checkedAt: now, triedAt: now, ...(show.soldOut === undefined ? {} : { soldOut: show.soldOut }) };
    if (show.priceFrom && !l.free && (show.priceFrom !== l.priceFrom || (show.priceTo || null) !== (l.priceTo || null))) { patch.priceFrom = show.priceFrom; patch.priceTo = show.priceTo || null; }
    if (more?.ticketTypes.length) patch.ticketTypes = more.ticketTypes;
    if (sessions.length && !sessions.some(s => s.date === l.date)) flags.add(`The ticket page now says ${show.date}`);
    if (show.cancelled) flags.add('The ticket page says it’s cancelled');
    return { ...patch, flags: [...flags] };
};

export const runShowChecks = async (db, { deadline = Date.now() + 10000, reader = fetchPage } = {}) => {
    const today = istDate();
    const snap = await db.collection(LISTINGS).where('status', '==', 'live').limit(2000).get();
    // The ones looked at longest ago first; each at most once a day.
    const due = snap.docs.filter(d => { const l = d.data(); return lastDay(l) >= today && istDate(new Date(l.triedAt || 0)) < today; })
        .sort((a, b) => String(a.data().triedAt || '').localeCompare(String(b.data().triedAt || '')));
    let checked = 0;
    while (due.length && Date.now() < deadline) {
        await Promise.all(due.splice(0, 5).map(async (d) => {
            const page = await reader(d.data().ticketUrl).catch(() => ({ status: 0, html: '' }));
            await d.ref.update(checkAgainst(d.data(), page));
            checked += 1;
        }));
    }
    return { checked, left: due.length };
};
