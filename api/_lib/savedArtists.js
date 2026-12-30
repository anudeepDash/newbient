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
import { artistKey, cleanLineup } from '../../src/lib/artists.js';
import { istDate, nowIso } from './db.js';

const SAVED = 'saved_artists';
const LISTINGS = 'show_listings';
const FIELDS = ['role', 'image', 'instagram', 'spotify', 'bio'];
const same = (a, b) => JSON.stringify(a || '') === JSON.stringify(b || '');
const worthSaving = (a) => Boolean(a.songs.length || FIELDS.some(k => k !== 'role' && a[k]));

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

/* An artist on a show, with what's empty filled from the saved one. */
export const fillFromSaved = (a, saved) => {
    const s = saved.get(artistKey(a.name));
    // Same name, but the ticket page says it's another artist.
    if (!s || (a.appleId && s.appleId && a.appleId !== s.appleId)) return a;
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

/* { artist, key }: key is the one being edited, when its name may have changed. */
export const saveArtist = async (db, { artist, key }, staffEmail) => {
    const next = readArtist(artist);
    if (!next) return { error: 'Add the artist’s name.' };
    if (!worthSaving(next)) return { error: 'Add a photo, a description, a link or songs first.' };
    const id = artistKey(next.name);
    const oldId = artistKey(key) || id;
    const ref = db.collection(SAVED).doc(id);
    const before = (await db.collection(SAVED).doc(oldId).get()).data() || null;
    const saved = { ...next, appleId: next.appleId || before?.appleId || '', createdAt: before?.createdAt || nowIso(), updatedAt: nowIso(), updatedBy: staffEmail };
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

/* Songs a person just said are right: kept, so the same artist isn't asked about again. Adds to what's saved, never replaces it. */
export const rememberSongs = async (db, artist, staffEmail) => {
    const a = readArtist(artist);
    if (!a?.songs.length) return;
    const ref = db.collection(SAVED).doc(artistKey(a.name));
    const had = (await ref.get()).data();
    if (had?.songs?.length) return;
    await ref.set({ ...a, ...(had || {}), songs: a.songs, createdAt: had?.createdAt || nowIso(), updatedAt: nowIso(), updatedBy: staffEmail });
};
