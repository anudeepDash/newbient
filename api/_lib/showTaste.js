/**
 * What Home has learned someone likes from the shows they open, kept with their
 * account so every phone they sign in on shows the same Home.
 *
 *   GET  ?type=shows&action=picks  → { …, taste: { on, told, tags, seen } }   (with their picks, showListings.js)
 *   POST ?type=shows&action=taste  { opened: [{ key, kind, title, genre, category, words, lineup }] } | { on } | { told: true } | { forget: true }
 *     → { taste }
 *
 * show_taste/{uid}, written only here; the rules let nobody read it from a browser,
 * staff included. It holds types of show and artist names with a score, and which
 * shows counted today, never a history of pages. Scores fade (src/lib/taste.js).
 *
 * On unless they turn it off, but nothing is learned before Home has told them
 * (`told`). Turning it off, or "forget", deletes what was learned.
 */
import { nowIso } from './db.js';
import { learn, mergeLogs } from '../../src/lib/taste.js';

const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const names = (list, max) => (Array.isArray(list) ? list : []).slice(0, max).map(a => str(typeof a === 'string' ? a : a?.name, 60)).filter(Boolean);
const cleanItem = (i) => ({
    key: str(i?.key, 90), kind: str(i?.kind, 12), title: str(i?.title, 120), genre: str(i?.genre, 40), category: str(i?.category, 60),
    words: names(i?.words, 8), lineup: names(i?.lineup, 8),
});

const shape = (d = {}) => ({ on: d.on !== false, told: Boolean(d.toldAt), tags: d.tags || {}, seen: d.seen || {} });
const refOf = (db, uid) => db.collection('show_taste').doc(uid);

export const readTaste = async (db, uid) => {
    const snap = await refOf(db, uid).get();
    return shape(snap.exists ? snap.data() : {});
};

export const saveTaste = async (db, uid, body, now = Date.now()) => db.runTransaction(async (tx) => {
    const ref = refOf(db, uid);
    const snap = await tx.get(ref);
    const had = snap.exists ? snap.data() : {};
    let next = { ...had };
    if (typeof body.on === 'boolean') next.on = body.on;
    if (body.told === true || body.on === true) next.toldAt = had.toldAt || nowIso();
    if (body.forget === true || body.on === false) next = { ...next, tags: {}, seen: {} };
    if (Array.isArray(body.opened) && next.on !== false && next.toldAt) {
        const log = body.opened.slice(0, 20).map(cleanItem).reduce((l, item) => learn(l, item, { now }), { tags: next.tags || {}, seen: next.seen || {} });
        next = { ...next, tags: log.tags, seen: log.seen };
    }
    // Whole, not merged: a tag that has faded out has to go.
    tx.set(ref, { ...next, updatedAt: nowIso() });
    return shape(next);
});

/* Two accounts becoming one (accountMerge.js). An "off" on either one stays off. */
export const moveTaste = async (db, fromUid, toUid) => db.runTransaction(async (tx) => {
    const from = await tx.get(refOf(db, fromUid));
    const to = await tx.get(refOf(db, toUid));
    if (!from.exists) return 0;
    const [a, b] = [from.data(), to.exists ? to.data() : {}];
    const on = a.on !== false && b.on !== false;
    tx.set(refOf(db, toUid), { on, toldAt: b.toldAt || a.toldAt || null, ...(on ? mergeLogs(a, b) : { tags: {}, seen: {} }), updatedAt: nowIso() });
    tx.delete(refOf(db, fromUid));
    return 1;
});
