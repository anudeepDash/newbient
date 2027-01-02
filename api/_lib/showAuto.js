/*
 * Listed shows that go live by themselves (showListings.js). Two parts, both in
 * private/show_auto, which only the server can read:
 *
 *   on       a show from Claude's list goes live without a person, but only when
 *            isSure() says its ticket page agrees with it. The rest wait in "To check".
 *   unchecked  with on: also shows whose ticket page we couldn't read at all.
 *   keyHash  lets the weekly list send itself (scripts/send-show-list.mjs). The key
 *            is shown once, in the admin, and can only add: a list of shows, or a list of
 *            artists for the Artists page (artistDirectory.js).
 */
import crypto from 'node:crypto';
import { nowIso } from './db.js';
import { missingToPublish } from '../../src/lib/showListings.js';

const ref = (db) => db.collection('private').doc('show_auto');
const hash = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');
const read = async (db) => (await ref(db).get()).data() || {};

/* What the admin sees: never the key or its hash. */
const shown = (d) => ({ on: d.on === true, unchecked: d.unchecked === true, connected: Boolean(d.keyHash), connectedAt: d.keyAt || null, last: d.last || null });
export const readAuto = async (db) => shown(await read(db));

export const saveAuto = async (db, { on, unchecked }, staffEmail) => {
    const change = Object.fromEntries(Object.entries({ on, unchecked }).filter(([, v]) => typeof v === 'boolean'));
    await ref(db).set({ ...change, changedBy: staffEmail, changedAt: nowIso() }, { merge: true });
    return { auto: await readAuto(db) };
};

/* A new key. The one before it stops working. */
export const makeKey = async (db, staffEmail) => {
    const key = `nbl_${crypto.randomBytes(32).toString('base64url')}`;
    await ref(db).set({ keyHash: hash(key), keyAt: nowIso(), keyBy: staffEmail }, { merge: true });
    return { key, auto: await readAuto(db) };
};
export const dropKey = async (db) => {
    await ref(db).set({ keyHash: null, keyAt: null, keyBy: null }, { merge: true });
    return { auto: await readAuto(db) };
};

export const keyWorks = async (db, key) => {
    if (typeof key !== 'string' || !/^nbl_[\w-]{43}$/.test(key)) return false;
    const { keyHash } = await read(db);
    return Boolean(keyHash) && crypto.timingSafeEqual(Buffer.from(hash(key)), Buffer.from(keyHash));
};

/* A list arrives in small groups with one run id: their counts add up to one line in the admin. */
export const noteRun = (db, run, counts) => db.runTransaction(async (tx) => {
    const { last } = (await tx.get(ref(db))).data() || {};
    const id = String(run || '').replace(/[^\w-]/g, '').slice(0, 40);
    const before = id && last?.run === id ? last : {};
    const sum = Object.fromEntries(['live', 'waiting', 'updated', 'skipped'].map(k => [k, (before[k] || 0) + (counts[k] || 0)]));
    tx.set(ref(db), { last: { run: id, at: nowIso(), ...sum } }, { merge: true });
});

// Words that are on many ticket pages, so sharing one says nothing.
const COMMON = new Set(['the', 'and', 'live', 'show', 'tour', 'concert', 'india', 'with', 'feat', 'featuring', 'presents', 'night', 'music', 'festival', 'comedy', 'standup', 'stand', 'hip', 'hop', 'rap', 'rock', 'metal', 'indie', 'techno', 'house', 'edm', 'pop', 'punjabi', 'bollywood', 'sufi', 'party', 'club', 'fest', 'new', 'year', 'eve', 'edition', 'special', 'delhi', 'gurugram', 'gurgaon', 'noida', 'mumbai', 'pune', 'bengaluru', 'bangalore', 'kolkata', 'hyderabad', 'chennai']);
const words = (v) => [...new Set(String(v || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2))];
/* At least half of the shorter name's telling words are in the other one. */
const sameName = (a, b) => {
    const [x, y] = [words(a), words(b)].map((w) => { const own = w.filter(t => !COMMON.has(t)); return own.length ? own : w; }).sort((p, q) => p.length - q.length);
    return x.length > 0 && x.filter(t => y.includes(t)).length * 2 >= x.length;
};

/*
 * Sure enough to go live with nobody looking. Stricter than "matches": the page
 * itself has to give the name, the day, the place and the price.
 */
export const isSure = (l, { found, show = {}, sessions = [] } = {}) => Boolean(found
    && l.check === 'match' && !l.flags?.length && l.link !== 'broken' && !l.soldOut && !show.cancelled
    && !missingToPublish(l).length
    && sameName(l.title, show.title)
    && sessions.some(s => s.date === l.date)
    && show.venue && sameName(l.venue, show.venue)
    && (show.priceFrom > 0 || show.free === true));

/* Complete, but its page couldn't be read (BookMyShow refuses us): only what the list says to go by. */
const isComplete = (l) => l.check === 'unread' && !l.flags?.length && l.link !== 'broken' && !l.soldOut && !missingToPublish(l).length;
/* auto: what readAuto gives. read: what the ticket page said. */
export const goesLive = (auto, l, read) => auto.on && (isSure(l, read) || (auto.unchecked && isComplete(l)));

/* What changes on a show that goes live this way. */
export const goneLive = () => { const now = nowIso(); return { status: 'live', link: 'ok', checkedAt: now, autoAt: now }; };
