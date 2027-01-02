import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { handleShows } from '../api/_lib/showListings.js';
import { makeKey } from '../api/_lib/showAuto.js';
import { rememberArtists } from '../api/_lib/savedArtists.js';
import { ARTIST_TYPES, cleanListing } from '../src/lib/artists.js';
import { readArtistList } from '../src/lib/savedArtists.js';
import { bySize, matchesArtist, namedIn, playsIn, typesIn } from '../src/app/artists/useArtists.js';
import { matchesSearch, toAiItem } from '../src/app/explore/exploreItems.js';

const SPOTIFY = 'https://open.spotify.com/artist/2oBG74gAocPMFv6Ij9ykdo';
const call = async (db, { method = 'POST', action = '', body, user = null, staff = false, headers = {}, query = {} }) => {
    const res = { headers: {}, code: 200, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
    // No ticket page to read in a test: the show is saved as the team wrote it.
    await handleShows({ method, query: { action, ...query }, body, headers }, res, { db, verify: async () => user, staff: async () => staff, reader: async () => ({ found: false }), banner: async () => '' });
    return res;
};
const team = { uid: 'staff', email: 'team@example.com' };
const admin = (db, action, body) => call(db, { action, body, user: team, staff: true });
const page = async (db) => (await call(db, { method: 'GET', action: 'artists' }));

describe('The Artists page', () => {
    let db;
    beforeEach(() => { db = new FakeFirestore(); });

    it('lists what a list adds, with nothing private, and the edge keeps it', async () => {
        const res = await admin(db, 'admin-artist-list', { artists: [
            { name: 'Seedhe Maut', size: 'big', type: 'hip-hop', bio: 'A Delhi duo.', spotify: `${SPOTIFY}?si=abc`, instagram: '@seedhemaut' },
            { name: 'Quiet One', type: 'Jazz' },
            { name: '' },
            { name: 'seedhe maut' },
        ] });
        expect(res.data).toMatchObject({ added: ['Seedhe Maut', 'Quiet One'], updated: [], same: [] });
        expect(res.data.skipped.map(s => s.why)).toEqual(['it has no name', 'it’s in the list twice']);
        const out = await page(db);
        expect(out.headers['Cache-Control']).toContain('s-maxage=900');
        expect(out.data.artists).toEqual([
            { key: 'quietone', name: 'Quiet One', type: '', size: 'medium', bio: '', spotify: '', instagram: '', image: '' },
            { key: 'seedhemaut', name: 'Seedhe Maut', type: 'Hip-hop', size: 'big', bio: 'A Delhi duo.', spotify: SPOTIFY, instagram: 'seedhemaut', image: '' },
        ]);
    });

    it('only fills what the team left empty, and says so', async () => {
        await admin(db, 'admin-saved-save', { artist: { name: 'Seedhe Maut', bio: 'Written by the team.', role: 'Headliner' } });
        expect((await page(db)).data.artists).toEqual([]);
        const first = await admin(db, 'admin-artist-list', { artists: [{ name: 'SEEDHE MAUT', size: 'big', type: 'Hip-hop', bio: 'From the list.', spotify: SPOTIFY }] });
        expect(first.data).toMatchObject({ added: [], updated: ['Seedhe Maut'] });
        expect((await page(db)).data.artists[0]).toMatchObject({ name: 'Seedhe Maut', bio: 'Written by the team.', spotify: SPOTIFY, size: 'big' });
        const again = await admin(db, 'admin-artist-list', { artists: [{ name: 'Seedhe Maut', size: 'medium', type: 'Indie', bio: 'Other words.' }] });
        expect(again.data).toMatchObject({ added: [], updated: [], same: ['Seedhe Maut'] });
    });

    it('keeps an artist off the page once the team takes them off', async () => {
        await admin(db, 'admin-artist-list', { artists: [{ name: 'Seedhe Maut', size: 'big', type: 'Hip-hop', bio: 'A Delhi duo.' }] });
        await admin(db, 'admin-saved-save', { key: 'seedhemaut', artist: { name: 'Seedhe Maut', bio: 'A Delhi duo.', listed: false, size: 'big', type: 'Hip-hop' } });
        expect((await page(db)).data.artists).toEqual([]);
        const res = await admin(db, 'admin-artist-list', { artists: [{ name: 'Seedhe Maut', size: 'big', type: 'Hip-hop' }] });
        expect(res.data.skipped).toEqual([{ name: 'Seedhe Maut', why: 'the team took them off the Artists page' }]);
        expect((await page(db)).data.artists).toEqual([]);
    });

    it('stays listed when a show, a ticket sale or the editor saves the artist again', async () => {
        await admin(db, 'admin-artist-list', { artists: [{ name: 'Seedhe Maut', size: 'big', type: 'Hip-hop', bio: 'A Delhi duo.' }] });
        await rememberArtists(db, [{ name: 'Seedhe Maut', bio: 'New words from a ticket sale.', instagram: 'seedhemaut' }], 'team', { byHand: true });
        expect((await page(db)).data.artists[0]).toMatchObject({ bio: 'New words from a ticket sale.', instagram: 'seedhemaut', size: 'big', type: 'Hip-hop' });
        // An older editor that doesn't send the listing leaves it alone; the new one changes it.
        await admin(db, 'admin-saved-save', { key: 'seedhemaut', artist: { name: 'Seedhe Maut', bio: 'Edited.' } });
        expect((await page(db)).data.artists[0]).toMatchObject({ bio: 'Edited.', size: 'big' });
        await admin(db, 'admin-saved-save', { key: 'seedhemaut', artist: { name: 'Seedhe Maut', bio: 'Edited.', listed: true, size: 'medium', type: 'Indie' } });
        expect((await page(db)).data.artists[0]).toMatchObject({ size: 'medium', type: 'Indie' });
    });

    it('takes a list from the script only with the key', async () => {
        const artists = [{ name: 'Seedhe Maut', size: 'big', type: 'Hip-hop', bio: 'A Delhi duo.' }];
        expect((await call(db, { action: 'auto-import', body: { artists }, headers: { 'x-newbi-list-key': 'nbl_wrong' } })).code).toBe(401);
        const { key } = await makeKey(db, 'team');
        const res = await call(db, { action: 'auto-import', body: { artists }, headers: { 'x-newbi-list-key': key } });
        expect(res.data).toMatchObject({ success: true, added: ['Seedhe Maut'] });
        expect((await call(db, { action: 'admin-artist-list', body: { artists } })).code).toBe(401);
        expect((await call(db, { action: 'admin-artist-list', body: { artists }, user: { uid: 'someone' } })).code).toBe(403);
    });

    it('fills the shows already listed with those artists, and never a comedian of the same name', async () => {
        const show = (extra) => ({ title: 'Night', type: 'Hip-hop', date: '2099-02-13', venue: 'Hall', city: 'Delhi', priceFrom: 500, ticketUrl: 'https://www.district.in/events/x', ...extra });
        const add = async (extra) => (await admin(db, 'admin-save', { show: show(extra), publish: true })).data.show;
        const gig = await add({ title: 'Nightshift', artists: [{ name: 'seedhe maut', role: 'Headliner' }, { name: 'Unknown Opener' }] });
        const comedy = await add({ title: 'Laugh Night', type: 'Comedy', artists: [{ name: 'Seedhe Maut' }] });
        const filled = await add({ title: 'Already written', artists: [{ name: 'Seedhe Maut', bio: 'Our own words.' }] });
        const res = await admin(db, 'admin-artist-list', { artists: [{ name: 'Seedhe Maut', size: 'big', type: 'Hip-hop', bio: 'A Delhi duo.', spotify: SPOTIFY, instagram: 'seedhemaut' }] });
        expect(res.data.shows).toBe(2);
        const page = async (id) => (await call(db, { method: 'GET', action: 'show', body: null, headers: {}, query: { id } })).data.show.artists;
        // The words the team wrote on another show were kept for the artist, so they win over the list's.
        expect(await page(gig.id)).toMatchObject([{ name: 'seedhe maut', role: 'Headliner', bio: 'Our own words.', spotify: SPOTIFY, instagram: 'seedhemaut' }, { name: 'Unknown Opener', bio: '' }]);
        expect((await page(filled.id))[0]).toMatchObject({ bio: 'Our own words.', spotify: SPOTIFY });
        expect((await page(comedy.id))[0]).toMatchObject({ bio: '', spotify: '' });
        // Sent again, nothing is left to do.
        expect((await admin(db, 'admin-artist-list', { artists: [{ name: 'Seedhe Maut', size: 'big', type: 'Hip-hop', bio: 'A Delhi duo.', spotify: SPOTIFY, instagram: 'seedhemaut' }] })).data).toMatchObject({ same: ['Seedhe Maut'], shows: 0 });
        // A new show with a saved musician fills by itself, unless it's comedy.
        expect((await page((await add({ title: 'Next one', date: '2099-03-01', artists: [{ name: 'Seedhe Maut' }] })).id))[0]).toMatchObject({ bio: 'Our own words.', spotify: SPOTIFY });
        expect((await page((await add({ title: 'Other laughs', type: 'Comedy', date: '2099-03-02', artists: [{ name: 'Seedhe Maut' }] })).id))[0].bio).toBe('');
    });

    it('reads a pasted list however Claude wraps it', () => {
        expect(readArtistList('```json\n[{"name":"A"},{"bio":"no name"}]\n```').artists).toEqual([{ name: 'A' }]);
        expect(readArtistList('{"artists":[{"name":"B"}]}').artists).toEqual([{ name: 'B' }]);
        expect(readArtistList('not a list').error).toMatch(/can read/);
        expect(readArtistList('[]').error).toMatch(/no artists/);
        expect(readArtistList('  ').error).toMatch(/Paste/);
    });

    it('sorts, filters and finds artists on the page', () => {
        const list = [{ name: 'Zero', size: 'medium', type: 'Rock and metal' }, { name: 'KR$NA', size: 'big', type: 'Hip-hop' }, { name: 'AP Dhillon', size: 'big', type: 'Punjabi' }];
        expect([...list].sort(bySize).map(a => a.name)).toEqual(['AP Dhillon', 'KR$NA', 'Zero']);
        expect(typesIn(list)).toEqual(['Punjabi', 'Hip-hop', 'Rock and metal']);
        expect(list.filter(a => matchesArtist(a, 'krsna')).map(a => a.name)).toEqual(['KR$NA']);
        expect(list.filter(a => matchesArtist(a, 'ap dhil')).map(a => a.name)).toEqual(['AP Dhillon']);
        expect(list.filter(a => matchesArtist(a, '  ')).length).toBe(3);
        const shows = [{ key: 'a', lineup: ['ap dhillon', 'Someone'] }, { key: 'b', lineup: [{ name: 'Zero' }] }, { key: 'c' }];
        expect(playsIn(list[2], shows).map(s => s.key)).toEqual(['a']);
        expect(playsIn(list[0], shows).map(s => s.key)).toEqual(['b']);
        expect(cleanListing({ listed: 'yes', size: 'huge', type: 'edm' })).toEqual({ listed: false, size: '', type: 'EDM' });
        // Explore's search finds a show by who's playing, and Ask Newbi is told the line-up.
        const item = { key: 'listing:1', kind: 'shows', title: 'Nightshift', city: 'Delhi', lineup: ['AP Dhillon', 'Zero'] };
        expect(matchesSearch(item, 'dhillon')).toBe(true);
        expect(matchesSearch({ ...item, lineup: [] }, 'dhillon')).toBe(false);
        expect(toAiItem(item).artists).toEqual(['AP Dhillon', 'Zero']);
        expect(namedIn(list, 'is ap dhillon or the king playing?').map(a => a.name)).toEqual(['AP Dhillon']);
        expect(ARTIST_TYPES).toContain('South Indian');
    });
});
