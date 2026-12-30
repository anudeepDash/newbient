/**
 * Shows listed on Newbi whose tickets are sold elsewhere: the listings
 * themselves, the counted link to each ticket page, who's going, and a daily
 * check that each one is still right. Shared pieces are in src/lib/showListings.js.
 *
 *   GET  /api/forms?type=shows                          live shows, cached at the edge
 *   GET  /api/forms?type=shows&action=mine              ids of shows you're going to
 *   POST /api/forms?type=shows&action=going             { id, on }: signed in
 *   POST /api/forms?type=shows&action=report            { id, what }: signed in, one each
 *   GET  /api/forms?type=shows&action=picks             your city, types of show and the weekend note
 *   POST /api/forms?type=shows&action=picks             { city, types, note }: saves them (weekendNote.js)
 *   POST /api/forms?type=shows&action=admin-…           staff: list, read, import, check, save, status
 *   GET  /go/:code                                      counts the tap, opens the ticket page (track.js)
 *
 * Collections, written only here: show_listings; show_taps (one doc per show per
 * day, counts by where the tap came from, nothing about the person);
 * show_going (one doc per person per show); show_reports.
 */
import crypto from 'node:crypto';
import { getDb, FieldValue, istDate, nowIso } from './db.js';
import { SHOW_TYPES, isTicketLink, lastDay, missingToPublish, platformOf } from '../../src/lib/showListings.js';
import { savePicture } from './media.js';
import { fetchPage, fetchPicture, readShowHtml } from './showPage.js';

const LISTINGS = 'show_listings';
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

/* What the team typed, cleaned. */
export const readListing = (b = {}) => {
    const ticketUrl = https(b.ticketUrl);
    const free = b.free === true;
    const priceFrom = free ? null : rupees(b.priceFrom);
    const priceTo = free ? null : rupees(b.priceTo);
    const date = day(b.date);
    const endDate = day(b.endDate);
    return {
        title: str(b.title, 140),
        type: SHOW_TYPES.includes(b.type) ? b.type : '',
        description: String(b.description ?? '').trim().slice(0, 1200),
        image: https(b.image),
        lineup: (Array.isArray(b.lineup) ? b.lineup : String(b.lineup || '').split(',')).map(x => str(x, 60)).filter(Boolean).slice(0, 20),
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
    };
};

const publicListing = (id, l) => ({
    id,
    ...Object.fromEntries(['title', 'type', 'description', 'image', 'lineup', 'date', 'endDate', 'time', 'gates', 'venue', 'city', 'national', 'mapUrl', 'priceFrom', 'priceTo', 'free', 'age', 'platform', 'code', 'codeNote', 'pinned', 'promoted', 'soldOut', 'checkedAt', 'go']
        .map(k => [k, l[k]]).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length))),
    linkBroken: l.link === 'broken' || undefined,
    going: l.going > 0 ? l.going : undefined,
});

export const liveListings = async (db, today = istDate()) => {
    const snap = await db.collection(LISTINGS).where('status', '==', 'live').limit(600).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(l => l.date && lastDay(l) >= today)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ id, ...l }) => publicListing(id, l));
};

const CODE = 'abcdefghjkmnpqrstuvwxyz23456789';
const makeCode = () => Array.from({ length: 6 }, () => CODE[crypto.randomInt(0, CODE.length)]).join('');
const dedupeKey = (l) => `${l.title.toLowerCase().replace(/[^a-z0-9]+/g, '')}|${l.date}`;

// ── staff ────────────────────────────────────────────────────────────────────

const adminList = async (db) => {
    const snap = await db.collection(LISTINGS).orderBy('date', 'desc').limit(600).get();
    return { shows: snap.docs.map(d => ({ id: d.id, ...d.data() })), today: istDate() };
};

const adminRead = async (db, body, { reader = fetchPage } = {}) => {
    const url = https(body.url);
    if (!url) throw new ShowError('LINK', 'Paste the full https link of the ticket page.');
    const page = await reader(url).catch((e) => { throw new ShowError('LINK', e.message); });
    if (!page.html) {
        const show = { ticketUrl: url, platform: platformOf(url) };
        return { found: false, show, note: 'That site didn’t let us read the page, so fill this in by hand.' };
    }
    const { found, show, banner } = readShowHtml(page.html, url);
    // Shown from the ticket site for now: saving the show makes our own copy.
    const read = { found, show: { ...show, ...(banner ? { image: banner } : {}) } };
    return { ...read, note: read.found ? null : 'The page doesn’t list its details in a way we can read, so fill this in by hand.' };
};

const adminSave = async (db, body, { staffEmail, banner = copyBanner }) => {
    const l = readListing(body.show);
    if (!l.title) throw new ShowError('VALIDATION', 'Add the name of the show.');
    const publish = body.publish === true;
    const missing = missingToPublish(l);
    if (publish && missing.length) throw new ShowError('VALIDATION', `Before it goes live, add ${missing.join(', ')}.`);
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
    const now = nowIso();
    const next = {
        ...l,
        dedupe: key,
        status: publish ? 'live' : old.status || 'draft',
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
    return { show: { id: ref.id, ...next } };
};

const adminStatus = async (db, body, { staffEmail }) => {
    const ref = db.collection(LISTINGS).doc(str(body.id, 60) || '-');
    const snap = await ref.get();
    if (!snap.exists) throw new ShowError('NOT_FOUND', 'That show isn’t here any more.', 404);
    if (!STATUSES.includes(body.status)) throw new ShowError('VALIDATION', 'Unknown status.');
    const l = snap.data();
    if (body.status === 'live') {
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
    const { found, show, sessions } = page.html ? readShowHtml(page.html, l.ticketUrl) : { found: false };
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
    return { ...l, ...filled, ...price, platform: l.platform || platformOf(l.ticketUrl), link: 'ok', soldOut: show.soldOut ?? l.soldOut === true, check: flags.length ? 'differs' : 'match', flags };
};

/* A few shows from Claude's list (src/lib/showList.js), always as drafts. The admin sends them in small groups. */
const adminImport = async (db, body, { staffEmail, reader = fetchPage, banner = copyBanner }) => {
    const list = (Array.isArray(body.shows) ? body.shows : []).slice(0, 10).map(readListing).filter(l => l.title && l.ticketUrl);
    if (!list.length) throw new ShowError('VALIDATION', 'There’s nothing to add.');
    const today = istDate();
    const added = [];
    const skipped = [];
    const banners = [];
    const ours = new Set((await db.collection('upcoming_events').where('isTicketed', '==', true).get()).docs
        .map(d => dedupeKey({ title: str(d.data().title, 140), date: String(d.data().date?.toDate?.().toISOString() || d.data().date || '').slice(0, 10) })));
    const pages = await Promise.all(list.map(l => reader(l.ticketUrl).catch(() => ({ status: 0, html: '' }))));
    // One at a time, so two of the same show in one group can't both get in.
    for (const [i, raw] of list.entries()) {
        // Never featured, paid or coded from an import: those are the team's to decide.
        const l = compareWithPage({ ...raw, image: '', description: '', code: '', codeNote: '', pinned: false, promoted: false, national: false }, pages[i]);
        const skip = (why) => skipped.push({ title: l.title, why });
        if (l.date && lastDay(l) < today) { skip('it has already happened'); continue; }
        if (ours.has(dedupeKey(l))) { skip('Newbi sells this one itself'); continue; }
        const [byKey, byLink] = await Promise.all([
            l.date ? db.collection(LISTINGS).where('dedupe', '==', dedupeKey(l)).limit(1).get() : { empty: true },
            db.collection(LISTINGS).where('ticketUrl', '==', l.ticketUrl).limit(1).get(),
        ]);
        if (!byKey.empty || !byLink.empty) { skip('it’s already here'); continue; }
        const now = nowIso();
        const ref = db.collection(LISTINGS).doc();
        const show = { ...l, link: l.link || 'ok', dedupe: dedupeKey(l), status: 'draft', source: 'claude', checkedAt: null, go: makeCode(), going: 0, taps: 0, createdAt: now, createdBy: staffEmail, updatedAt: now, updatedBy: staffEmail };
        await ref.set(show);
        added.push({ id: ref.id, ...show });
        // The page's own banner first, then the one Claude saw there.
        banners.push({ ref, show: added.at(-1), from: [...new Set([pages[i].html ? readShowHtml(pages[i].html, l.ticketUrl).banner : '', raw.image])].filter(Boolean) });
    }
    // After the drafts are in, so a slow picture never loses a show.
    await Promise.all(banners.map(async ({ ref, show, from }) => {
        for (const url of from) {
            const image = await banner(url);
            if (image) { await ref.update({ image }); show.image = image; return; }
        }
    }));
    return { added, skipped };
};

/* Looks at the ticket pages of a few drafts again: for ones we couldn't read before, or after a page changed. */
const adminCheck = async (db, body, { staffEmail, reader = fetchPage, banner = copyBanner }) => {
    const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(id => str(id, 60)).filter(Boolean))].slice(0, 10);
    const shows = await Promise.all(ids.map(async (id) => {
        const ref = db.collection(LISTINGS).doc(id);
        const first = (await ref.get()).data();
        if (first?.status !== 'draft' || !first.ticketUrl) return null;
        const page = await reader(first.ticketUrl).catch(() => ({ status: 0, html: '' }));
        const from = !first.image && page.html ? readShowHtml(page.html, first.ticketUrl).banner : '';
        const image = from ? await banner(from) : '';
        // Read again: someone may have edited or published it while the page loaded.
        return db.runTransaction(async (tx) => {
            const l = (await tx.get(ref)).data();
            if (l?.status !== 'draft' || l.ticketUrl !== first.ticketUrl) return l ? { id, ...l } : null;
            const seen = compareWithPage(l, page);
            // Not getting through this time doesn't undo what an earlier look found.
            if (seen.check === 'unread' && l.check) return { id, ...l };
            const next = { ...seen, image: l.image || image, dedupe: dedupeKey(seen), updatedAt: nowIso(), updatedBy: staffEmail };
            tx.set(ref, next);
            return { id, ...next };
        });
    }));
    return { shows: shows.filter(Boolean) };
};

/* Taps by day and by place, newest first. */
const adminTaps = async (db, body) => {
    const snap = await db.collection('show_taps').where('show', '==', str(body.id, 60)).limit(400).get();
    const days = snap.docs.map(d => d.data()).sort((a, b) => b.day.localeCompare(a.day));
    const by = {};
    days.forEach(d => Object.entries(d).forEach(([k, n]) => { if (k.startsWith('from_')) by[k.slice(5)] = (by[k.slice(5)] || 0) + n; }));
    return { days: days.slice(0, 30).map(d => ({ day: d.day, total: d.total })), by };
};

const ADMIN = { 'admin-list': adminList, 'admin-read': adminRead, 'admin-import': adminImport, 'admin-check': adminCheck, 'admin-save': adminSave, 'admin-status': adminStatus, 'admin-taps': adminTaps };

// ── people ───────────────────────────────────────────────────────────────────

const requireLive = async (tx, ref) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().status !== 'live') throw new ShowError('NOT_FOUND', 'This show isn’t listed any more.', 404);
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
    return { ids: snap.docs.map(d => d.data().show) };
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

export const handleShows = async (req, res, { db = getDb(), verify, staff, reader, banner } = {}) => {
    const action = String(req.query?.action || '');
    try {
        if (req.method === 'GET' && !action) {
            const shows = await liveListings(db);
            res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
            return res.status(200).json({ success: true, shows });
        }
        res.setHeader('Cache-Control', 'private, no-store');
        const verifyToken = verify || (await import('./auth.js')).verifyToken;
        const user = await verifyToken(req);
        if (!user) throw new ShowError('SIGN_IN', 'Sign in first.', 401);
        if (action === 'picks') {
            const { readPicks, savePicks } = await import('./weekendNote.js');
            return res.status(200).json({ success: true, ...(req.method === 'POST' ? await savePicks(db, user.uid, req.body || {}) : await readPicks(db, user.uid)) });
        }
        if (action === 'mine') return res.status(200).json({ success: true, ...(await mineGoing(db, user.uid)) });
        if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });
        const body = req.body || {};
        if (action === 'going') return res.status(200).json({ success: true, ...(await setGoing(db, body, user.uid)) });
        if (action === 'report') return res.status(200).json({ success: true, ...(await reportShow(db, body, user.uid)) });
        if (ADMIN[action]) {
            const isStaff = staff || (await import('./mailing.js')).isStaffCaller;
            if (!(await isStaff(user, db))) throw new ShowError('FORBIDDEN', 'Only the Newbi team can do this.', 403);
            return res.status(200).json({ success: true, ...(await ADMIN[action](db, body, { staffEmail: user.email || user.uid, ...(reader ? { reader } : {}), ...(banner ? { banner } : {}) })) });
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
        if (!doc || doc.data().status !== 'live' || !isTicketLink(doc.data().ticketUrl)) return leave(home);
        if (!BOT.test(String(req.headers['user-agent'] || ''))) {
            const from = TAP_SOURCES.includes(req.query?.s) ? req.query.s : 'link';
            const today = istDate();
            await Promise.all([
                db.collection('show_taps').doc(`${doc.id}_${today}`).set({ show: doc.id, day: today, total: FieldValue.increment(1), [`from_${from}`]: FieldValue.increment(1) }, { merge: true }),
                db.collection(LISTINGS).doc(doc.id).update({ taps: FieldValue.increment(1) }),
            ]).catch(e => console.warn('[go] not counted:', e.message));
        }
        return leave(doc.data().ticketUrl);
    } catch (e) {
        console.error('[go]', e.message);
        return leave(home);
    }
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
    if (!page.html) return { triedAt: now };
    const { found, show, sessions } = readShowHtml(page.html, l.ticketUrl);
    if (!found) return { link: 'ok', triedAt: now };
    const patch = { link: 'ok', checkedAt: now, triedAt: now, ...(show.soldOut === undefined ? {} : { soldOut: show.soldOut }) };
    if (show.priceFrom && !l.free && (show.priceFrom !== l.priceFrom || (show.priceTo || null) !== (l.priceTo || null))) { patch.priceFrom = show.priceFrom; patch.priceTo = show.priceTo || null; }
    if (sessions.length && !sessions.some(s => s.date === l.date)) flags.add(`The ticket page now says ${show.date}`);
    if (show.cancelled) flags.add('The ticket page says it’s cancelled');
    return { ...patch, flags: [...flags] };
};

export const runShowChecks = async (db, { deadline = Date.now() + 10000, reader = fetchPage } = {}) => {
    const today = istDate();
    const snap = await db.collection(LISTINGS).where('status', '==', 'live').limit(600).get();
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
