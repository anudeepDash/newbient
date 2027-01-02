/*
 * Artists the team saved once, with their photo, description, links and songs,
 * to reuse whenever the same name turns up on a listed show, a ticket sale or a
 * campaign. One doc per name in `saved_artists`, written only here (staff, through
 * /api/forms?type=shows&action=admin-saved…).
 *
 * A saved artist only fills what a show left empty. Changing one also updates
 * the listed shows that still have the old version of it, never a show where
 * someone wrote something else.
 */
import { artistKey, cleanLineup, cleanListing } from '../../src/lib/artists.js';
import { istDate, nowIso } from './db.js';

const SAVED = 'saved_artists';
const LISTINGS = 'show_listings';
const FIELDS = ['role', 'image', 'instagram', 'spotify', 'bio'];
const same = (a, b) => JSON.stringify(a || '') === JSON.stringify(b || '');
const worthSaving = (a) => Boolean(a.songs.length || FIELDS.some(k => k !== 'role' && a[k]));

/* Where they stand on the Artists page, when the doc says: kept through every save. */
const listingOf = (d) => (d && (d.listed !== undefined || d.size || d.type) ? cleanListing(d) : {});

const readArtist = (raw) => {
    const [a] = cleanLineup([raw]);
    if (!a || !artistKey(a.name)) return null;
    return { ...a, appleId: /^\d+$/.test(raw?.appleId || '') ? raw.appleId : '' };
};

/* The saved artists among these names. → Map(artistKey → artist) */
export const loadSaved = async (db, names) => {
    const keys = [...new Set((names || []).map(artistKey).filter(Boolean))].slice(0, 60);
    if (!keys.length) return new Map();
    const docs = await db.getAll(...keys.map(k => db.collection(SAVED).doc(k)));
    return new Map(docs.filter(d => d.exists).map(d => [d.id, d.data()]));
};

// A saved musician (one with a kind of music) never fills a comedian or an actor of the same name.
const NOT_MUSIC = ['Comedy', 'Theatre'];

/* An artist on a show, with what's empty filled from the saved one. showType: the listing's type, when there is one. */
export const fillFromSaved = (a, saved, showType = '') => {
    const s = saved.get(artistKey(a.name));
    // Same name, but the ticket page says it's another artist.
    if (!s || (a.appleId && s.appleId && a.appleId !== s.appleId)) return a;
    if (s.type && NOT_MUSIC.includes(showType)) return a;
    const filled = Object.fromEntries(FIELDS.filter(k => !a[k] && s[k]).map(k => [k, s[k]]));
    const songs = s.songs?.length && (!a.songs?.length || a.unsure) ? { songs: s.songs, unsure: false } : {};
    return { ...a, ...filled, ...songs };
};

export const listSaved = async (db) => {
    const snap = await db.collection(SAVED).orderBy('name').limit(1000).get();
    return { artists: snap.docs.map(d => ({ key: d.id, ...d.data() })) };
};

/* Listed shows with this artist: what was empty, or was the saved version before, becomes the new one. */
const updateListings = async (db, before, next) => {
    const keys = [before?.name, next.name].map(artistKey).filter(Boolean);
    // Coming up, or a festival still on; however the name is typed there.
    const from = istDate(new Date(Date.now() - 7 * 86_400_000));
    const found = (await db.collection(LISTINGS).where('date', '>=', from).limit(600).get()).docs
        .filter(d => (d.data().lineup || []).some(n => keys.includes(artistKey(n))));
    const shows = await Promise.all(found.map(({ id, ref }) => db.runTransaction(async (tx) => {
        const l = (await tx.get(ref)).data();
        if (!l) return null;
        const artists = (l.artists || (l.lineup || []).map(name => ({ name }))).map((a) => {
            if (!keys.includes(artistKey(a.name))) return a;
            if (a.appleId && next.appleId && a.appleId !== next.appleId) return a;
            const patch = Object.fromEntries(FIELDS.filter(k => !a[k] || (before && same(a[k], before[k]))).map(k => [k, next[k]]));
            const songs = !a.songs?.length || a.unsure || (before && same(a.songs, before.songs)) ? { songs: next.songs, unsure: false } : {};
            return { ...a, ...patch, ...songs };
        });
        if (same(artists, l.artists)) return null;
        tx.update(ref, { artists, lineup: artists.map(a => a.name) });
        return { id, ...l, artists };
    })));
    return shows.filter(Boolean);
};

/*
 * After a list of artists arrives (artistDirectory.js): the coming shows that have any of
 * them get what they were missing. Only blanks are filled, as on a new show. → how many shows changed.
 */
export const fillListings = async (db, names) => {
    const keys = new Set((names || []).map(artistKey).filter(Boolean));
    if (!keys.size) return 0;
    const from = istDate(new Date(Date.now() - 7 * 86_400_000));
    const found = (await db.collection(LISTINGS).where('date', '>=', from).limit(2000).get()).docs
        .filter(d => (d.data().lineup || []).some(n => keys.has(artistKey(n))));
    let filled = 0;
    for (const { ref } of found) {
        const changed = await db.runTransaction(async (tx) => {
            const l = (await tx.get(ref)).data();
            if (!l) return false;
            const base = l.artists?.length ? l.artists : (l.lineup || []).map(name => ({ name }));
            const saved = await loadSaved(db, base.map(a => a.name));
            const artists = base.map(a => fillFromSaved(a, saved, l.type));
            if (same(artists, base)) return false;
            tx.update(ref, { artists, lineup: artists.map(a => a.name) });
            return true;
        });
        if (changed) filled += 1;
    }
    return filled;
};

/* { artist, key }: key is the one being edited, when its name may have changed. */
export const saveArtist = async (db, { artist, key }, staffEmail) => {
    const next = readArtist(artist);
    if (!next) return { error: 'Add the artist’s name.' };
    if (!worthSaving(next)) return { error: 'Add a photo, a description, a link or songs first.' };
    const id = artistKey(next.name);
    const oldId = artistKey(key) || id;
    const ref = db.collection(SAVED).doc(id);
    const before = (await db.collection(SAVED).doc(oldId).get()).data() || null;
    // The editor sends listed, size and type; anything else that saves an artist leaves them as they were.
    const listing = artist?.listed !== undefined ? cleanListing(artist) : listingOf(before);
    const saved = { ...next, ...listing, appleId: next.appleId || before?.appleId || '', createdAt: before?.createdAt || nowIso(), updatedAt: nowIso(), updatedBy: staffEmail };
    await ref.set(saved);
    if (oldId !== id) await db.collection(SAVED).doc(oldId).delete();
    return { artist: { key: id, ...saved }, removed: oldId !== id ? oldId : undefined, shows: await updateListings(db, before, saved) };
};

/* Shows that already use the artist keep what they have. */
export const removeSaved = async (db, { key }) => {
    const id = artistKey(key);
    if (id) await db.collection(SAVED).doc(id).delete();
    return { removed: id };
};

/*
 * Keeps the artists of a show, ticket sale or campaign as it's saved, so nobody has
 * to press anything. byHand: a person just wrote these, so they replace what was
 * kept, for the artist's next show. Shows already out aren't touched: only an edit in
 * Saved artists (saveArtist) reaches those. Found by a lookup, they only fill gaps. Something left blank never wipes what's kept, and a role
 * ("Headliner") belongs to one show, so it's only kept when there was none.
 */
export const rememberArtists = async (db, artists, staffEmail, { byHand = false } = {}) => {
    const list = (Array.isArray(artists) ? artists : []).slice(0, 40).map(raw => ({ a: readArtist(raw), unsure: raw?.unsure === true })).filter(x => x.a)
        // Songs only guessed at aren't kept until someone says they're right.
        .map(({ a, unsure }) => (unsure ? { ...a, songs: [] } : a)).filter(worthSaving);
    if (!list.length) return;
    const saved = await loadSaved(db, list.map(a => a.name));
    for (const a of list) {
        const id = artistKey(a.name);
        const had = saved.get(id) || null;
        if (had?.appleId && a.appleId && had.appleId !== a.appleId) continue; // Same name, someone else.
        const pick = (k) => (byHand && k !== 'role' ? a[k] || had?.[k] || '' : had?.[k] || a[k] || '');
        const songs = (byHand ? [a.songs, had?.songs] : [had?.songs, a.songs]).find(x => x?.length) || [];
        const next = { name: had?.name || a.name, ...Object.fromEntries(FIELDS.map(k => [k, pick(k)])), songs, appleId: had?.appleId || a.appleId, ...listingOf(had) };
        if (had && [...FIELDS, 'songs', 'appleId'].every(k => same(had[k], next[k]))) continue;
        await db.collection(SAVED).doc(id).set({ ...next, createdAt: had?.createdAt || nowIso(), updatedAt: nowIso(), updatedBy: staffEmail });
        saved.set(id, next);
    }
};
