/**
 * Following an artist or a venue, and being told when a new show of theirs is listed.
 *
 *   GET  /api/forms?type=shows&action=follows            who you follow
 *   POST /api/forms?type=shows&action=follow             { kind: 'artist' | 'venue', name, on }
 * Both signed in, through handleShows (showListings.js).
 *
 * `show_follows/{uid}_{kind}_{key}`: { uid, kind, key, ref: 'artist:key', name, at }. The key
 * is the name with everything but letters and numbers taken out (src/lib/artists.js
 * artistKey), so "A.R. Rahman" and "AR Rahman" are one. A venue goes by its name up to the
 * first comma ("antiSOCIAL, Lower Parel" is antiSOCIAL). Written only here.
 *
 * runFollowAlerts is run by the mail worker (api/mail.js). It remembers which shows it has
 * seen (`show_follow_state/listings`), so each show is announced once, the first time it is
 * found live: a show sold on another app, or one of our own with tickets on sale. Only
 * between 9 in the morning and 9 at night in India, and a few times a day at most.
 */
import { istDate } from './db.js';
import { ShowError } from './showListings.js';
import { artistKey } from '../../src/lib/artists.js';
import { lastDay } from '../../src/lib/showListings.js';
import { eventSaleState } from '../../src/lib/ticketing.js';

const FOLLOWS = 'show_follows';
const MAX_FOLLOWS = 100;
const MAX_SENDS = 400; // in one run
const EVERY_MS = 4 * 3600 * 1000;
const KINDS = ['artist', 'venue'];

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const venueKey = (name) => artistKey(String(name || '').split(',')[0]);
export const followKey = (kind, name) => (kind === 'venue' ? venueKey(name) : artistKey(name));

export const mineFollows = async (db, uid) => {
    const snap = await db.collection(FOLLOWS).where('uid', '==', uid).limit(MAX_FOLLOWS + 20).get();
    const follows = snap.docs.map(d => d.data()).sort((a, b) => (b.at || 0) - (a.at || 0)).map(f => ({ kind: f.kind, key: f.key, name: f.name }));
    return { follows };
};

export const setFollow = async (db, { kind, name, on }, uid, now = Date.now()) => {
    if (!KINDS.includes(kind)) throw new ShowError('VALIDATION', 'Follow an artist or a venue.');
    const shown = str(kind === 'venue' ? String(name || '').split(',')[0] : name, 80);
    const key = followKey(kind, shown);
    if (!key) throw new ShowError('VALIDATION', 'Tell us who to follow.');
    const ref = db.collection(FOLLOWS).doc(`${uid}_${kind}_${key}`);
    if (on === false) {
        await ref.delete();
        return mineFollows(db, uid);
    }
    const had = await mineFollows(db, uid);
    if (!had.follows.some(f => f.kind === kind && f.key === key)) {
        if (had.follows.length >= MAX_FOLLOWS) throw new ShowError('TOO_MANY', `You follow ${MAX_FOLLOWS} already. Unfollow one to add another.`);
        await ref.set({ uid, kind, key, ref: `${kind}:${key}`, name: shown, at: now });
    }
    return mineFollows(db, uid);
};

/* Two accounts becoming one: the follows come along (accountMerge.js, with the shows they're going to). */
export const moveFollows = async (db, fromUid, toUid) => {
    const snap = await db.collection(FOLLOWS).where('uid', '==', fromUid).limit(MAX_FOLLOWS + 20).get();
    for (const d of snap.docs) {
        const f = d.data();
        await db.collection(FOLLOWS).doc(`${toUid}_${f.kind}_${f.key}`).set({ ...f, uid: toUid });
        await d.ref.delete();
    }
    return snap.size;
};

const sendDefault = async (...args) => (await import('./notify.js')).notify(...args);
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const dayOf = (v) => (typeof v?.toDate === 'function' ? v.toDate().toISOString() : String(v || '')).slice(0, 10);

/* Everything that can be announced right now: { id, names, venue, about }. */
const announceable = async (db, today) => {
    const [listed, events] = await Promise.all([
        db.collection('show_listings').where('status', '==', 'live').limit(2000).get(),
        db.collection('upcoming_events').where('isTicketed', '==', true).get(),
    ]);
    const out = [];
    listed.docs.forEach((d) => {
        const l = d.data();
        if (!l.date || lastDay(l) < today) return;
        const names = Array.isArray(l.artists) && l.artists.length ? l.artists.map(a => a?.name) : l.lineup || [];
        out.push({ id: `show:${d.id}`, names, venue: l.venue, about: { eventName: l.title, venue: [l.venue, l.city].filter(Boolean).join(', '), date: l.date, image: l.image || '', link: `/shows/${d.id}` } });
    });
    events.docs.forEach((d) => {
        const e = { id: d.id, ...d.data() };
        const date = dayOf(e.date);
        // The same test the Thursday note uses for what the public can see and book (weekendNote.js).
        if (!date || date < today || e.listed === false || e.showInApp === false || e.isHidden === true || e.hidden === true || e.isActive === false || ['draft', 'archived'].includes(e.status)) return;
        if (eventSaleState(e).state !== 'open') return;
        const names = (Array.isArray(e.lineup) ? e.lineup : []).map(a => (typeof a === 'string' ? a : a?.name));
        const venue = e.location || e.venue;
        out.push({ id: `event:${d.id}`, names, venue, about: { eventName: e.title, venue: [venue, e.city].filter(Boolean).join(', '), date, image: e.hubImage || e.image || '', link: `/tickets/${d.id}` } });
    });
    return out;
};

/**
 * → { sent } and why nothing went when nothing did (skipped: 'quiet' | 'recent', or first: true).
 * The very first run only takes note of what is already listed, so nobody is told about old news.
 * A show is marked as seen before its followers are told: a failed send isn't tried again,
 * which is better than telling someone twice.
 */
export const runFollowAlerts = async (db, { now = Date.now(), deadline = Date.now() + 8000, send = sendDefault, everyMs = EVERY_MS } = {}) => {
    const hour = new Date(now + 330 * 60000).getUTCHours();
    if (hour < 9 || hour >= 21) return { sent: 0, skipped: 'quiet' };
    const stateRef = db.collection('show_follow_state').doc('listings');
    const snap = await stateRef.get();
    const state = snap.exists ? snap.data() : null;
    if (state && now - Number(state.ranAt || 0) < everyMs) return { sent: 0, skipped: 'recent' };

    const live = await announceable(db, istDate(new Date(now)));
    const ids = live.map(x => x.id);
    if (!state) {
        await stateRef.set({ ranAt: now, seen: ids });
        return { sent: 0, first: true };
    }
    const seen = new Set(state.seen || []);
    const done = [];
    let sent = 0;
    for (const show of live.filter(x => !seen.has(x.id))) {
        if (Date.now() > deadline || sent >= MAX_SENDS) break;
        done.push(show.id);
        // Each name as the listing spells it, which is how the note says it.
        const spelt = new Map();
        show.names.forEach((n) => { const k = artistKey(n); if (k && !spelt.has(`artist:${k}`)) spelt.set(`artist:${k}`, str(n, 80)); });
        if (venueKey(show.venue)) spelt.set(`venue:${venueKey(show.venue)}`, str(String(show.venue).split(',')[0], 80));
        const refs = [...spelt.keys()].slice(0, 40);
        const told = new Set();
        for (const some of chunks(refs, 10)) {
            const followers = await db.collection(FOLLOWS).where('ref', 'in', some).limit(1000).get();
            for (const f of followers.docs) {
                const x = f.data();
                // Following both the artist and the venue is still one note.
                if (told.has(x.uid) || sent >= MAX_SENDS) continue;
                told.add(x.uid);
                await send('follow-show', x.uid, { ...show.about, who: spelt.get(x.ref) || x.name, kind: x.kind }).then(() => { sent += 1; }, e => console.warn('[follows] alert:', e.message));
            }
        }
    }
    // What is still listed and already seen, and what was announced just now. Shows that are over drop off the list.
    await stateRef.set({ ranAt: now, seen: [...ids.filter(id => seen.has(id)), ...done] });
    return { sent };
};
