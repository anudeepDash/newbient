/*
 * The Artists page (app/artists): the saved artists (savedArtists.js) the team
 * chose to show, each with how big they are and their kind of music. They are the
 * same docs that fill line-ups on listed shows, ticket sales and campaigns, so an
 * artist's photo, description and links are written once.
 *
 *   GET  /api/forms?type=shows&action=artists          everyone listed, cached at the edge
 *   POST /api/forms?type=shows&action=admin-artist-list  { artists }: staff adds a list
 *   POST /api/forms?type=shows&action=auto-import        { artists }: the same, from scripts/send-artist-list.mjs with its key
 *
 * A list only ever adds: a description, link or photo the team already wrote stays,
 * and an artist the team took off the page stays off. Shows already listed with any
 * of the artists are filled in the same way a new show is (savedArtists.fillListings).
 * Ask Newbi reads the same artists (exploreSearch.js).
 */
import { artistKey, cleanLineup, cleanListing } from '../../src/lib/artists.js';
import { nowIso } from './db.js';
import { fillListings } from './savedArtists.js';

const SAVED = 'saved_artists';
export const MAX_ARTIST_LIST = 100;
const FILL = ['image', 'instagram', 'spotify', 'bio'];
const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');

/* What the page gets: nothing about who saved it or when. */
const shown = (id, d) => ({
    key: id, name: d.name || '', type: d.type || '', size: d.size === 'big' ? 'big' : 'medium',
    bio: d.bio || '', spotify: d.spotify || '', instagram: d.instagram || '', image: d.image || '',
});

export const listedArtists = async (db) => {
    const snap = await db.collection(SAVED).where('listed', '==', true).limit(3000).get();
    return { artists: snap.docs.map(d => shown(d.id, d.data())).filter(a => a.name).sort((a, b) => a.name.localeCompare(b.name)) };
};

/* { artists: [{ name, size, type, bio, spotify, instagram, image }] } → which were added, filled in, already there or left out. */
export const addArtistList = async (db, { artists }, staffEmail) => {
    const out = { added: [], updated: [], same: [], skipped: [], shows: 0 };
    const seen = new Set();
    const rows = [];
    (Array.isArray(artists) ? artists : []).slice(0, MAX_ARTIST_LIST).forEach((raw, i) => {
        const [a] = cleanLineup([raw]);
        const key = a ? artistKey(a.name) : '';
        if (!key) out.skipped.push({ name: String(raw?.name || '').slice(0, 80) || `Entry ${i + 1}`, why: 'it has no name' });
        else if (seen.has(key)) out.skipped.push({ name: a.name, why: 'it’s in the list twice' });
        else { seen.add(key); rows.push({ key, a, listing: cleanListing(raw) }); }
    });
    if (!rows.length) return out;
    const docs = await db.getAll(...rows.map(r => db.collection(SAVED).doc(r.key)));
    const batch = db.batch();
    rows.forEach(({ key, a, listing }, i) => {
        const had = docs[i].exists ? docs[i].data() : null;
        if (had?.listed === false) { out.skipped.push({ name: had.name, why: 'the team took them off the Artists page' }); return; }
        const next = {
            name: had?.name || a.name,
            role: had?.role || '',
            ...Object.fromEntries(FILL.map(k => [k, had?.[k] || a[k]])),
            songs: had?.songs || [],
            appleId: had?.appleId || '',
            listed: true,
            size: had?.size || listing.size || 'medium',
            type: had?.type || listing.type,
        };
        if (had && Object.keys(next).every(k => same(had[k], next[k]))) { out.same.push(next.name); return; }
        batch.set(docs[i].ref, { ...next, createdAt: had?.createdAt || nowIso(), updatedAt: nowIso(), updatedBy: staffEmail });
        (had ? out.updated : out.added).push(next.name);
    });
    if (!out.added.length && !out.updated.length) return { ...out, shows: 0 };
    await batch.commit();
    // The shows already listed with any of them get their photo, description and links now.
    const shows = await fillListings(db, [...out.added, ...out.updated]).catch((e) => { console.warn('[artists] shows not filled:', e.message); return 0; });
    return { ...out, shows };
};
