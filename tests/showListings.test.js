import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { checkAgainst, closePastShows, handleGo, handleShows, runShowChecks, runShowReminders } from '../api/_lib/showListings.js';
import sharp from 'sharp';
import { readShowList } from '../src/lib/showList.js';
import { setMediaBucketForTests, savePicture } from '../api/_lib/media.js';
import { fetchPage, fetchPicture, readShowHtml } from '../api/_lib/showPage.js';
import { isSizedMedia, sizedImage } from '../src/lib/image.js';

const PAGE = (extra = {}) => `<html><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'MusicEvent', name: 'Nightshift: Hip-hop Live', startDate: '2099-02-13T20:00:00+05:30', endDate: '2099-02-14T01:00:00+05:30', location: { '@type': 'Place', name: 'The Warehouse', address: { addressLocality: 'Delhi' } }, offers: [{ price: '799', availability: 'https://schema.org/InStock' }, { price: '2,499' }], performer: [{ name: 'MC Ravi' }], ...extra })}</script></html>`;
const SHOW = { title: 'Nightshift', type: 'Hip-hop', date: '2099-02-13', time: '20:00', venue: 'The Warehouse', city: 'Delhi', priceFrom: 799, ticketUrl: 'https://www.district.in/events/nightshift' };

const call = async (db, { method = 'POST', action = '', body, query, user = null, staff = false, ...deps }) => {
    const res = { headers: {}, code: 200, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
    await handleShows({ method, query: { action, ...query }, body, headers: {} }, res, { db, verify: async () => user, staff: async () => staff, ...deps });
    return res;
};
const team = { uid: 'staff', email: 'team@example.com' };

describe('Shows sold on other apps', () => {
    let db;
    beforeEach(() => { db = new FakeFirestore(); });
    const publish = async (extra = {}) => (await call(db, { action: 'admin-save', body: { show: { ...SHOW, ...extra }, publish: true }, user: team, staff: true })).data.show;

    it('reads a ticket page, in India time, and leaves out what it can’t find', () => {
        const { found, show } = readShowHtml(PAGE(), 'https://www.district.in/events/nightshift');
        expect(found).toBe(true);
        expect(show).toMatchObject({ title: 'Nightshift: Hip-hop Live', date: '2099-02-13', time: '20:00', venue: 'The Warehouse', city: 'Delhi', priceFrom: 799, priceTo: 2499, platform: 'District', type: 'Hip-hop', lineup: ['MC Ravi'], soldOut: false });
        expect(show.endDate).toBeUndefined();
        expect(readShowHtml('<html></html>', 'https://x.example/a').found).toBe(false);
    });

    it('finds every sitting and the banner on the page', () => {
        const e = (startDate, name = 'Night') => ({ '@type': 'Event', name, startDate, image: [{ '@type': 'ImageObject', url: '/b/night.jpg' }] });
        const html = `<script type="application/ld+json">${JSON.stringify([e('2099-02-13T12:30:00Z'), e('2099-02-13T15:00:00Z'), e('2099-03-01T15:00:00Z', 'Another show')])}</script>`;
        expect(readShowHtml(html, 'https://x.example/night')).toMatchObject({ sessions: [{ date: '2099-02-13', time: '18:00' }, { date: '2099-02-13', time: '20:30' }], banner: 'https://x.example/b/night.jpg' });
        expect(readShowHtml(PAGE({ image: 'http://plain.example/a.jpg' }), 'https://x.example/a').banner).toBe('');
        expect(readShowHtml(`<meta property="og:image" content="https://cdn.example/og.png"/>${PAGE()}`, 'https://x.example/a').banner).toBe('https://cdn.example/og.png');
    });

    it('takes only whole pictures, from public addresses', async () => {
        const lookup = async (h) => [{ address: h === 'inside.example' ? '10.0.0.5' : '93.184.216.34' }];
        const answer = (type, size = 10) => async () => new Response(new Uint8Array(size), { headers: { 'content-type': type } });
        expect(await fetchPicture('https://a.example/p.jpg', { lookup, fetcher: answer('image/jpeg') })).toMatchObject({ type: 'image/jpeg' });
        expect(await fetchPicture('https://a.example/p.svg', { lookup, fetcher: answer('image/svg+xml') })).toBeNull();
        expect(await fetchPicture('https://a.example/p.jpg', { lookup, fetcher: answer('image/jpeg', 9 * 1024 * 1024) })).toBeNull();
        await expect(fetchPicture('https://inside.example/p.jpg', { lookup, fetcher: answer('image/jpeg') })).rejects.toThrow();
    });

    it('saves our own sized copies of a banner', async () => {
        const saved = {};
        setMediaBucketForTests({ name: 'b', file: (path) => ({ save: async (buf, o) => { saved[path.split('/')[2]] = [buf, o.contentType]; } }) });
        const png = await sharp({ create: { width: 1200, height: 675, channels: 3, background: '#206040' } }).png().toBuffer();
        const link = await savePicture(png);
        setMediaBucketForTests(null);
        expect(Object.keys(saved).sort()).toEqual(['email.jpg', 'w1200.webp', 'w160.webp', 'w480.webp', 'w960.webp']);
        expect((await sharp(saved['w480.webp'][0]).metadata())).toMatchObject({ width: 480, height: 270, format: 'webp' });
        // The same shape of link the browser uploader makes, so the small copies are used.
        expect(isSizedMedia(link)).toBe(true);
        expect(sizedImage(link, 400)).toMatch(/^\/m\/[a-f0-9]{32}\/w480\.webp$/);
        await expect(savePicture(Buffer.from('not a picture'))).rejects.toThrow();
    });

    it('won’t fetch private addresses, even after a redirect', async () => {
        const lookup = async (h) => [{ address: h === 'inside.example' ? '10.0.0.5' : '93.184.216.34' }];
        await expect(fetchPage('http://a.example/', { lookup })).rejects.toThrow();
        await expect(fetchPage('https://127.0.0.1/', { lookup })).rejects.toThrow();
        await expect(fetchPage('https://inside.example/', { lookup })).rejects.toThrow();
        const fetcher = async () => new Response(null, { status: 302, headers: { location: 'https://inside.example/' } });
        await expect(fetchPage('https://a.example/', { lookup, fetcher })).rejects.toThrow();
    });

    it('only the team can add shows, and one goes live only when it’s complete', async () => {
        expect((await call(db, { action: 'admin-save', body: { show: SHOW }, user: { uid: 'u1' } })).code).toBe(403);
        expect((await call(db, { action: 'admin-list' })).code).toBe(401);
        const bad = await call(db, { action: 'admin-save', body: { show: { ...SHOW, venue: '' }, publish: true }, user: team, staff: true });
        expect(bad.code).toBe(400);
        expect(bad.data.error).toContain('the venue');
        await publish();
        expect((await call(db, { action: 'admin-save', body: { show: SHOW }, user: team, staff: true })).data.code).toBe('DUPLICATE');
    });

    it('lists live, upcoming shows without the ticket link or who added them', async () => {
        await publish();
        await publish({ title: 'Long gone', date: '2020-01-01' });
        await call(db, { action: 'admin-save', body: { show: { ...SHOW, title: 'A draft' } }, user: team, staff: true });
        const { data } = await call(db, { method: 'GET' });
        expect(data.shows.map(s => s.title)).toEqual(['Nightshift']);
        expect(data.shows[0].platform).toBe('District');
        expect(JSON.stringify(data.shows)).not.toMatch(/ticketUrl|createdBy|team@/);
    });

    it('counts each person going once', async () => {
        const { id } = await publish();
        const go = (uid, on) => call(db, { action: 'going', body: { id, on }, user: { uid } }).then(r => r.data.count);
        expect(await go('a', true)).toBe(1);
        expect(await go('a', true)).toBe(1);
        expect(await go('b', true)).toBe(2);
        expect(await go('a', false)).toBe(1);
        expect(await go('a', false)).toBe(1);
        expect((await call(db, { method: 'GET', action: 'mine', user: { uid: 'b' } })).data.ids).toEqual([id]);
        expect((await call(db, { action: 'going', body: { id, on: true } })).code).toBe(401);
    });

    it('reads SkillBox and The Piano Man, which don’t publish their details', async () => {
        const lookup = async () => [{ address: '93.184.216.34' }];
        const url = 'https://www.skillboxes.com/events/night-sbabc';
        const asked = [];
        const answer = (data) => async (to, o) => { asked.push([to, o.method, o.body]); return Response.json(data); };
        const data = { event_display_name: 'Night </script> One', date_from: '2099-01-15 21:00:00', date_to: '2099-01-15 23:59:00', venue_name: 'The Humming Tree', city_name: 'New Delhi', converted_min_price_data: { converted_amount: 499 }, converted_max_price_data: { converted_amount: 899 }, category_name: 'Club Gigs', subcategories: [{ category_name: 'Hip-Hop/Rap' }], book_button_text: 'Book Now', meta_event_cover_image: 'https://cdn.example/a.webp' };
        const page = await fetchPage(url, { lookup, fetcher: answer({ success: true, data }) });
        expect(asked[0].slice(1)).toEqual(['POST', '{"slug":"night-sbabc"}']);
        const read = readShowHtml(page.html, url);
        expect(read).toMatchObject({ found: true, banner: 'https://cdn.example/a.webp', sessions: [{ date: '2099-01-15', time: '21:00' }] });
        expect(read.show).toMatchObject({ platform: 'SkillBox', venue: 'The Humming Tree', city: 'Delhi', priceFrom: 499, priceTo: 899, type: 'Hip-hop' });
        expect(read.show.soldOut).toBeUndefined();
        const tba = await fetchPage(url, { lookup, fetcher: answer({ success: true, data: { ...data, venue_name: 'To Be Announced', converted_min_price_data: 'blankObj', converted_max_price_data: 'blankObj', is_free_ticket: true, book_button_text: 'Sold Out' } }) });
        const free = readShowHtml(tba.html, url).show;
        expect(free).toMatchObject({ free: true, soldOut: true });
        expect(free.venue).toBeUndefined();
        expect((await fetchPage(url, { lookup, fetcher: answer({ success: false, error: { message: 'Invalid Event Request' } }) })).status).toBe(404);
        expect((await fetchPage(url, { lookup, fetcher: async () => new Response('', { status: 404 }) })).status).toBe(0);

        const piano = readShowHtml('<div class="cs-title">Guitar Night</div><div class="cs-venue-date cs-text"> Friday <br> 01.01.27 </div><div class="cs-venue-time mt-1"> SEATING TIME 8:30PM </div><h3 class="fw-bold">&#8377; 1499</h3><h3 class="fw-bold">&#8377; 1,999</h3>', 'https://www.thepianoman.in/event/detail/2/guitar-night');
        expect(piano.show).toMatchObject({ title: 'Guitar Night', date: '2027-01-01', gates: '20:30', priceFrom: 1499, priceTo: 1999, platform: 'The Piano Man' });
        expect(piano.show.time).toBeUndefined();
    });

    it('looks at drafts again, and leaves live or edited ones alone', async () => {
        const live = await publish();
        const draft = { title: 'Nightshift', date: '2099-02-13', ticketUrl: 'https://www.district.in/events/x', status: 'draft', check: 'unread', flags: [], soldOut: true };
        db.store.set('show_listings/d1', draft);
        const again = (page) => call(db, { action: 'admin-check', body: { ids: ['d1', live.id, 'gone'] }, user: team, staff: true, reader: async () => page, banner: async () => 'https://firebasestorage.googleapis.com/a' });
        expect((await call(db, { action: 'admin-check', body: { ids: ['d1'] }, user: { uid: 'u1' } })).code).toBe(403);
        expect((await again({ status: 403, html: '' })).data.shows).toEqual([{ id: 'd1', ...draft }]);
        const { shows } = (await again({ status: 200, html: PAGE({ image: 'https://cdn.example/a.jpg' }) })).data;
        expect(shows).toHaveLength(1);
        expect(shows[0]).toMatchObject({ check: 'match', venue: 'The Warehouse', priceFrom: 799, platform: 'District', image: 'https://firebasestorage.googleapis.com/a', status: 'draft' });
        expect((await again({ status: 0, html: '' })).data.shows[0].check).toBe('match');
        expect(db.store.get(`show_listings/${live.id}`).priceTo).toBeNull();
    });

    it('reads who’s playing and what to know from a District page, in our own words', () => {
        const chunk = (o) => `<script>self.__next_f.push([1,${JSON.stringify(o)}])</script>`;
        const data = [
            '{"name":"MC Ravi","type":"artist","slug":"mc-ravi","subtitle":"Rapper","apple_music_id":"567072","socials":[{"social_media_type":"instagram","social_following":5,"social_media_identifier":"mcravi"},{"social_media_type":"spotify","social_media_identifier":"3AA28KZvwAUcZuOKwyblJQ"}]}',
            '{"name":"DJ Tara","type":"artist","slug":"dj-tara","subtitle":"DJ","socials":[{"social_media_type":"spotify","social_following":0,"social_media_identifier":""}]}',
            '{"section":"park_facilities","entity_data":[{"cta":"View more"},{"name":"Paid parking available"},{"name":"Something new they made up"}]}',
            '{"section":"park_rules","entity_data":[{"name":"Entry allowed for ages 18 and above"},{"name":"Re-entry not allowed once exited"},{"name":"Event will be held in English, Hindi"},{"name":"Indoor venue with AC with both seated and standing areas"}]} Gates open at 6:30 PM',
        ].map(chunk).join('');
        const { more, sessions } = readShowHtml(PAGE({ offers: { '@type': 'AggregateOffer', offers: [{ name: 'Phase 1 | GA', price: 799 }, { name: 'Hold', price: 0 }, { name: 'VIP', price: 2499, availability: 'SoldOut' }] }, location: { name: 'The Warehouse', address: '12 Mill Road, Saket, Delhi 110017, India' } }) + data, 'https://www.district.in/events/x');
        expect(sessions[0].end).toBe('01:00');
        expect(more).toMatchObject({
            age: '18+', gates: '18:30', address: '12 Mill Road, Saket, Delhi 110017', know: ['No re-entry once you leave'],
            info: { parking: true, languages: 'English, Hindi', venueType: 'indoor', seating: 'mixed' },
            ticketTypes: [{ name: 'Phase 1 · GA', price: 799, soldOut: false }, { name: 'VIP', price: 2499, soldOut: true }],
        });
        expect(more.artists).toEqual([
            { name: 'MC Ravi', role: 'Rapper', instagram: 'mcravi', spotify: 'https://open.spotify.com/artist/3AA28KZvwAUcZuOKwyblJQ', appleId: '567072' },
            { name: 'DJ Tara', role: 'DJ', instagram: '', spotify: '', appleId: '' },
        ]);
    });

    it('fills a live show’s page, holds back songs found by name, and never changes what the team wrote', async () => {
        const admin = (action, body, deps) => call(db, { action, body, user: team, staff: true, ...deps });
        const show = await publish({ artists: [{ name: 'MC Ravi', role: 'Headliner' }], info: { seating: 'standing' } });
        const song = (n) => ({ title: `Song ${n}`, preview: `https://audio-ssl.itunes.apple.com/${n}.m4a`, link: `https://music.apple.com/in/album/${n}` });
        const { shows } = (await admin('admin-details', { ids: [show.id] }, { reader: async () => ({ status: 200, html: PAGE({ startDate: '2099-03-01T20:00', offers: { price: 5 } }) }) })).data;
        expect(shows[0]).toMatchObject({ status: 'live', date: '2099-02-13', priceFrom: 799, lineup: ['MC Ravi'], info: { seating: 'standing' } });
        expect(shows[0].detailsAt).toBeTruthy();
        await admin('admin-artists', { id: show.id, artists: [{ name: 'mc ravi', songs: [song(1), { title: 'Bad', preview: 'https://evil.example/a.mp3' }], unsure: true }] });
        const page = async () => (await call(db, { method: 'GET', action: 'show', query: { id: show.id } })).data.show;
        expect((await page()).artists[0]).toMatchObject({ name: 'MC Ravi', role: 'Headliner', songs: [] });
        await admin('admin-songs', { id: show.id, name: 'MC Ravi', ok: true });
        expect((await page()).artists[0].songs).toEqual([song(1)]);
        expect((await call(db, { method: 'GET' })).data.shows[0].artists).toBeUndefined();
        await admin('admin-songs', { id: show.id, name: 'MC Ravi', ok: false });
        expect((await page()).artists[0].songs).toEqual([]);
        expect((await call(db, { method: 'GET', action: 'show', query: { id: 'nope' } })).code).toBe(404);
    });

    it('deletes shows, one or several, with everything kept about them, and only for the team', async () => {
        const [show, other] = [await publish(), await publish({ title: 'Another one' })];
        await call(db, { action: 'going', body: { id: show.id, on: true }, user: { uid: 'u1' } });
        await call(db, { action: 'going', body: { id: other.id, on: true }, user: { uid: 'u1' } });
        await call(db, { action: 'report', body: { id: show.id, what: 'price' }, user: { uid: 'u1' } });
        expect((await call(db, { action: 'admin-delete', body: { ids: [show.id] }, user: { uid: 'u1' } })).code).toBe(403);
        const third = await publish({ title: 'A third' });
        expect((await call(db, { action: 'admin-delete', body: { ids: [] }, user: team, staff: true })).code).toBe(400);
        expect((await call(db, { action: 'admin-delete', body: { ids: [show.id, third.id, show.id] }, user: team, staff: true })).data.deleted).toEqual([show.id, third.id]);
        expect([...db.store.keys()].filter(k => k.includes(show.id) || k.includes(third.id))).toEqual([]);
        expect((await call(db, { method: 'GET', action: 'mine', user: { uid: 'u1' } })).data.ids).toEqual([other.id]);
    });

    it('reminds only people who asked, once, and tells them when the show moves', async () => {
        const now = Date.now();
        const tomorrow = new Date(now + 86400000 + 330 * 60000).toISOString().slice(0, 10);
        const show = await publish({ date: tomorrow });
        const as = (uid, action, body) => call(db, { action, body: { id: show.id, ...body }, user: { uid } });
        expect((await as('u1', 'remind', { on: true })).data.code).toBe('NOT_GOING');
        for (const uid of ['u1', 'u2']) await as(uid, 'going', { on: true });
        expect((await as('u1', 'remind', { on: true })).data.remind).toBe(true);
        expect((await call(db, { method: 'GET', action: 'mine', user: { uid: 'u1' } })).data.remind).toEqual([show.id]);
        const sent = [];
        const send = async (event, uid, data) => { sent.push([event, uid, data.venue]); };
        expect(await runShowReminders(db, { now, send })).toEqual({ sent: 1 });
        expect(await runShowReminders(db, { now, send })).toEqual({ sent: 0 });
        await call(db, { action: 'admin-save', body: { id: show.id, show: { ...show, venue: 'Elsewhere' }, publish: true }, user: team, staff: true, send });
        await call(db, { action: 'admin-save', body: { id: show.id, show: { ...show, venue: 'Elsewhere', priceFrom: 900 }, publish: true }, user: team, staff: true, send });
        expect(sent).toEqual([['show-reminder', 'u1', 'The Warehouse, Delhi'], ['show-changed', 'u1', 'Elsewhere, Delhi']]);
    });

    it('gives an approved creator one link per show, and counts its taps for them', async () => {
        const show = await publish();
        db.store.set('creators/c1', { profileStatus: 'approved', name: 'Zoya' });
        db.store.set('creators/c2', { profileStatus: 'pending' });
        const link = (uid) => call(db, { action: 'my-link', body: { id: show.id }, user: { uid } });
        expect((await link('c2')).code).toBe(403);
        const { code } = (await link('c1')).data;
        const go = (by) => handleGo({ query: { code: show.go, s: 'show', by }, headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } }, { setHeader() {}, end() {} }, { db });
        await go(code);
        await go('zzzzzz');
        expect((await link('c1')).data).toMatchObject({ code, taps: 1 });
        expect((await call(db, { action: 'admin-taps', body: { id: show.id }, user: team, staff: true })).data).toMatchObject({ by: { creator: 1, show: 1 }, creators: [{ name: 'Zoya', taps: 1 }] });
    });

    it('keeps an artist to use again: new shows fill from it, edits reach the shows using it, other people’s words stay', async () => {
        const admin = (action, body, deps) => call(db, { action, body, user: team, staff: true, ...deps });
        const song = (n) => ({ title: `Song ${n}`, preview: `https://audio-ssl.itunes.apple.com/${n}.m4a`, link: '' });
        const ravi = { name: 'MC Ravi', image: 'https://firebasestorage.googleapis.com/r', bio: 'From Delhi.', songs: [song(1)] };
        expect((await call(db, { action: 'admin-saved-save', body: { artist: ravi }, user: { uid: 'u1' } })).code).toBe(403);
        expect((await admin('admin-saved-save', { artist: { name: 'Only a name' } })).code).toBe(400);
        const kept = async () => Object.fromEntries((await admin('admin-saved', {})).data.artists.map(a => [a.name, a]));
        // Saving a show keeps its artists by itself; a bare name isn't worth keeping.
        const first = await publish({ title: 'First', artists: [{ ...ravi, role: 'Headliner' }, { name: 'Just a name' }] });
        expect(Object.keys(await kept())).toEqual(['MC Ravi']);
        const typed = await publish({ artists: [{ name: 'mc ravi' }] });
        expect(typed.artists[0]).toMatchObject({ name: 'mc ravi', bio: 'From Delhi.', songs: [song(1)] });
        const [imported] = (await admin('admin-import', { shows: [{ ...SHOW, title: 'Imported', ticketUrl: 'https://www.skillboxes.com/events/z', lineup: ['MC Ravi', 'DJ Tara'] }] }, { reader: async () => ({ status: 403, html: '' }) })).data.added;
        expect(imported.artists.map(a => a.songs?.length || 0)).toEqual([1, 0]);
        // An edit in Saved artists reaches the shows using it.
        const { shows } = (await admin('admin-saved-save', { artist: { ...ravi, name: 'MC Ravi (Live)', bio: 'New words.' }, key: 'mcravi' })).data;
        expect(shows.map(s => s.title).sort()).toEqual(['First', 'Imported', 'Nightshift']);
        const bio = (id) => db.store.get(`show_listings/${id}`).artists[0].bio;
        // Different words on one show are kept for the next one, and change no other show. A blank never wipes what's kept.
        await publish({ title: 'Another night', artists: [{ name: 'MC Ravi (Live)', bio: 'Our own words.' }] });
        expect([first, typed, imported].map(s => bio(s.id))).toEqual(['New words.', 'New words.', 'New words.']);
        expect((await kept())['MC Ravi (Live)']).toMatchObject({ bio: 'Our own words.', image: ravi.image, songs: [song(1)] });
        await admin('admin-saved-keep', { artists: [{ name: 'MC Ravi (Live)', instagram: 'mcravi' }, { name: 'Zoya', bio: 'Sings.' }] });
        expect(await kept()).toMatchObject({ 'MC Ravi (Live)': { bio: 'Our own words.', instagram: 'mcravi' }, Zoya: { bio: 'Sings.' } });
        expect((await call(db, { action: 'admin-saved-keep', body: { artists: [ravi] }, user: { uid: 'u1' } })).code).toBe(403);
        await admin('admin-saved-remove', { key: 'zoya' });
        // An edit by hand is left alone, even when it empties something.
        expect((await admin('admin-save', { id: typed.id, show: { ...typed, artists: [{ name: 'MC Ravi (Live)' }] }, publish: true })).data.show.artists[0].bio).toBe('');
        // Songs only guessed at aren't kept until someone says they're right.
        await admin('admin-artists', { id: imported.id, artists: [{ name: 'DJ Tara', songs: [song(2)], unsure: true }] });
        expect((await kept())['DJ Tara']).toBeUndefined();
        await admin('admin-songs', { id: imported.id, name: 'DJ Tara', ok: true });
        const saved = (await admin('admin-saved', {})).data.artists;
        expect(saved.map(a => [a.name, a.songs.length])).toEqual([['DJ Tara', 1], ['MC Ravi', 1], ['MC Ravi (Live)', 1]]);
        await admin('admin-saved-remove', { key: 'djtara' });
        expect((await admin('admin-saved', {})).data.artists).toHaveLength(2);
    });

    it('takes pages read on the team’s computer for sites that refuse us, and fills shows already listed', async () => {
        const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
        const refused = async () => ({ status: 403, html: '' });
        const page = {
            readOn: today, banner: 'https://cdn.example/b.jpg', sessions: [{ date: '2099-02-13', time: '20:00', end: '23:00' }],
            show: { title: 'Nightshift: Hip-hop Live', date: '2099-02-13', time: '20:00', venue: 'The Warehouse', city: 'Delhi', priceFrom: 999, soldOut: false },
            more: { artists: [{ name: 'MC Ravi', role: 'Rapper', appleId: '567072', spotify: 'javascript:alert(1)' }], info: { seating: 'seated', hack: 'x' }, know: ['No pets'], address: '12 Mill Road', age: '18+', gates: '19:00', ticketTypes: [{ name: 'GA', price: 999 }, { name: 'Bad', price: -4 }] },
        };
        const send = (shows) => call(db, { action: 'admin-import', body: { shows }, user: team, staff: true, reader: refused, banner: async (u) => (u === page.banner ? 'https://firebasestorage.googleapis.com/b' : '') });
        const live = await publish();
        const fill = { title: 'Nightshift', ticketUrl: SHOW.ticketUrl, page, detailsOnly: true };
        const { added, updated } = (await send([fill])).data;
        expect([added.length, updated.length]).toEqual([0, 1]);
        expect(updated[0]).toMatchObject({ id: live.id, status: 'live', title: 'Nightshift', priceFrom: 999, address: '12 Mill Road', know: ['No pets'], info: { seating: 'seated' }, endTime: '23:00', flags: [], ticketTypes: [{ name: 'GA', price: 999, soldOut: false }], image: 'https://firebasestorage.googleapis.com/b' });
        expect(updated[0].info.hack).toBeUndefined();
        expect(updated[0].artists[0]).toMatchObject({ name: 'MC Ravi', appleId: '567072', spotify: '' });
        // A moved date is for a person to settle, a new show is compared, and an old reading counts for nothing.
        const moved = (await send([{ ...fill, page: { ...page, sessions: [{ date: '2099-03-01' }], show: { ...page.show, date: '2099-03-01' } } }])).data.updated[0];
        expect([moved.date, moved.flags]).toEqual(['2099-02-13', ['The ticket page now says 2099-03-01']]);
        const other = { ...SHOW, title: 'Nightshift two', ticketUrl: 'https://www.district.in/events/two' };
        expect((await send([{ ...other, page }])).data.added[0]).toMatchObject({ check: 'match', status: 'draft', address: '12 Mill Road' });
        expect((await send([{ ...other, title: 'Third', ticketUrl: 'https://www.district.in/events/three', page: { ...page, readOn: '2020-01-01' } }])).data.added[0].check).toBe('unread');
        expect((await send([{ ...fill, title: 'Gone', ticketUrl: 'https://www.district.in/events/gone' }])).data.skipped[0].why).toBe('it isn’t listed any more');
        // Songs guessed by name give way to the artist's own page.
        const song = (n) => ({ title: `Song ${n}`, preview: `https://audio-ssl.itunes.apple.com/${n}.m4a`, link: '' });
        const songs = async (n, unsure) => (await call(db, { action: 'admin-artists', body: { id: live.id, artists: [{ name: 'MC Ravi', songs: [song(n)], unsure }] }, user: team, staff: true })).data.show.artists[0];
        expect(await songs(1, true)).toMatchObject({ unsure: true });
        expect(await songs(2, false)).toMatchObject({ unsure: false, songs: [song(2)] });
        expect((await songs(3, false)).songs).toEqual([song(2)]);
    });

    it('puts only sure matches live by itself, and only once that’s switched on', async () => {
        const admin = async (action, body) => (await call(db, { action, body, user: team, staff: true })).data;
        const entry = (n, extra = {}) => ({ ...SHOW, title: `Nightshift ${n}`, ticketUrl: `https://www.skillboxes.com/events/${n}`, ...extra });
        const send = async (shows, page = PAGE()) => (await call(db, { action: 'admin-import', body: { shows }, user: team, staff: true, reader: async () => ({ status: 200, html: page }), banner: async () => '' })).data;
        const status = async (...a) => (await send(...a)).added[0].status;
        expect(await status([entry('off')])).toBe('draft');
        expect((await admin('admin-auto', { on: true })).auto).toMatchObject({ on: true, connected: false });
        expect(await status([entry('sure')])).toBe('live');
        // The day, the name, the place, the price, sold out and a page we can't read each keep it back.
        expect(await status([entry('day', { date: '2099-02-15' })])).toBe('draft');
        expect(await status([entry('name', { title: 'Hip-hop Live with Someone Else Entirely' })])).toBe('draft');
        expect(await status([entry('venue', { venue: 'Another Hall' })])).toBe('draft');
        expect(await status([entry('price')], PAGE({ offers: [] }))).toBe('draft');
        expect(await status([entry('sold')], PAGE({ offers: [{ price: 799, availability: 'SoldOut' }] }))).toBe('draft');
        expect(await status([entry('unread')], '<html></html>')).toBe('draft');
        // Pages we can't read, only when that's allowed too, and never with something missing.
        expect((await admin('admin-auto', { unchecked: true })).auto).toMatchObject({ on: true, unchecked: true });
        expect(await status([entry('unread2')], '<html></html>')).toBe('live');
        expect(await status([entry('unread3', { priceFrom: null })], '<html></html>')).toBe('draft');
        expect(await status([entry('day2', { date: '2099-02-16' })])).toBe('draft');
        await admin('admin-auto', { on: false });
        expect(await status([entry('unread4')], '<html></html>')).toBe('draft');
        expect((await admin('admin-auto', { on: true, unchecked: false })).auto).toMatchObject({ on: true, unchecked: false });
        // A waiting draft goes live once its page agrees, unless a person has edited or hidden it.
        const draft = (t) => [...db.store].find(([k, v]) => k.startsWith('show_listings/') && v.title === t);
        const again = (id) => call(db, { action: 'admin-check', body: { ids: [id] }, user: team, staff: true, reader: async () => ({ status: 200, html: PAGE() }), banner: async () => '' });
        const idOf = (t) => draft(t)[0].split('/')[1];
        expect((await again(idOf('Nightshift price'))).data.shows[0].status).toBe('live');
        await admin('admin-save', { id: idOf('Nightshift sold'), show: draft('Nightshift sold')[1] });
        expect((await again(idOf('Nightshift sold'))).data.shows[0].status).toBe('draft');
    });

    it('the weekly list sends itself with a key that opens nothing else', async () => {
        const post = (key, action = 'auto-import', body = { run: 'r1', shows: [SHOW] }) => {
            const res = { headers: {}, code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
            return handleShows({ method: 'POST', query: { action }, body, headers: { 'x-newbi-list-key': key } }, res, { db, verify: async () => null, staff: async () => false, reader: async () => ({ status: 200, html: PAGE() }), banner: async () => '' }).then(() => res);
        };
        const admin = async (action, body = {}) => (await call(db, { action, body, user: team, staff: true })).data;
        expect((await post(undefined)).code).toBe(401);
        expect((await call(db, { action: 'admin-auto-key', body: {}, user: { uid: 'x' } })).code).toBe(403);
        const { key } = await admin('admin-auto-key');
        expect(JSON.stringify([...db.store])).not.toContain(key);
        expect((await post(`${key.slice(0, -1)}${key.endsWith('A') ? 'B' : 'A'}`)).code).toBe(401);
        expect((await post(key, 'admin-list')).code).toBe(401);
        // Off: it still arrives, as a draft to check.
        expect((await post(key)).data).toMatchObject({ live: [], waiting: [{ title: 'Nightshift' }] });
        await admin('admin-auto', { on: true });
        expect((await post(key, 'auto-import', { run: 'r1', shows: [{ ...SHOW, title: 'Nightshift two', ticketUrl: 'https://www.skillboxes.com/events/2' }] })).data.live).toEqual(['Nightshift two']);
        expect((await admin('admin-list')).auto).toMatchObject({ on: true, connected: true, last: { live: 1, waiting: 1 } });
        await admin('admin-auto-key', { remove: true });
        expect((await post(key)).code).toBe(401);
    });

    it('takes a show down once its last day has passed, and lists the next date from the same page', async () => {
        const dayFrom = (n) => new Date(Date.now() + 330 * 60000 + n * 86_400_000).toISOString().slice(0, 10);
        const past = await publish();
        const tonight = await publish({ title: 'Tonight', date: dayFrom(0) });
        const fest = await publish({ title: 'Fest', date: dayFrom(-2), endDate: dayFrom(0) });
        const put = (id, patch) => db.collection('show_listings').doc(id).update(patch);
        await put(past.id, { date: dayFrom(-1) });
        const code = async (id, action = 'show') => (await call(db, { method: action === 'show' ? 'GET' : 'POST', action, query: { id }, body: { id, on: true }, user: { uid: 'u1' } })).code;
        const go = async (show) => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end() {} }; await handleGo({ query: { code: show.go }, headers: {} }, res, { db }); return res.headers.Location; };
        // Gone at once, before the sweep has run.
        expect([await code(past.id), await code(past.id, 'going'), await go(past)]).toEqual([404, 404, 'https://app.newbi.live/explore']);
        expect([await code(tonight.id), await code(fest.id), await go(tonight)]).toEqual([200, 200, SHOW.ticketUrl]);
        expect(await closePastShows(db)).toEqual({ closed: 1 });
        const status = (id) => db.store.get(`show_listings/${id}`).status;
        expect([status(past.id), status(tonight.id), status(fest.id)]).toEqual(['over', 'live', 'live']);
        const again = await call(db, { action: 'admin-status', body: { id: past.id, status: 'live' }, user: team, staff: true });
        expect(again.data.error).toMatch(/date has passed/);
        // The same ticket page, now selling the next date: a new show, unless the old one was hidden.
        await put(tonight.id, { ticketUrl: 'https://x.example/1' });
        await put(fest.id, { ticketUrl: 'https://x.example/2' });
        const next = async (title) => (await call(db, { action: 'admin-import', body: { shows: [{ ...SHOW, title, date: '2099-04-01' }] }, user: team, staff: true, reader: async () => ({ status: 403, html: '' }) })).data;
        expect((await next('Nightshift')).added).toHaveLength(1);
        await db.collection('show_listings').doc([...db.store].find(([, v]) => v.date === '2099-04-01')[0].split('/')[1]).delete();
        await put(past.id, { status: 'hidden' });
        expect((await next('Nightshift')).skipped[0].why).toBe('you’ve hidden it');
    });

    it('reads a long list whole', () => {
        const long = [...Array(250)].map((_, i) => ({ ...SHOW, title: `Show ${i}`, ticketUrl: `https://www.district.in/events/${i}` }));
        const { shows, skipped } = readShowList(JSON.stringify(long), '2098-01-01');
        expect([shows.length, skipped.length]).toEqual([250, 0]);
    });

    it('takes Spotify pages from the list or the admin’s lookup, and never swaps one that’s there', async () => {
        const link = (c) => `https://open.spotify.com/artist/${c.repeat(22)}`;
        const live = await publish({ artists: [{ name: 'MC Ravi' }, { name: 'DJ Tara', spotify: link('t') }] });
        const list = readShowList(JSON.stringify([{ title: 'Nightshift', date: '2099-02-13', ticketUrl: SHOW.ticketUrl, lineup: ['mc ravi', 'DJ Tara'], artists: [{ name: 'MC Ravi', spotify: `${link('a')}?si=x` }, { name: 'DJ Tara', spotify: link('z') }, { name: 'X', spotify: 'https://evil.example' }], detailsOnly: true }]), '2098-01-01').shows;
        const { updated } = (await call(db, { action: 'admin-import', body: { shows: list }, user: team, staff: true, reader: async () => ({ status: 403, html: '' }) })).data;
        expect(updated[0]).toMatchObject({ id: live.id, status: 'live', flags: [], priceFrom: 799 });
        expect(updated[0].artists.map(a => a.spotify)).toEqual([link('a'), link('t')]);
        const next = await publish({ title: 'Later', artists: [{ name: 'Zoya' }] });
        const { show } = (await call(db, { action: 'admin-artists', body: { id: next.id, artists: [{ name: 'Zoya', spotify: link('b') }] }, user: team, staff: true })).data;
        expect(show.artists[0].spotify).toBe(link('b'));
        expect(show.artistsAt).toBeTruthy();
    });

    it('takes details written in the list, filling only blanks on a show already here', async () => {
        const extra = { address: '12 Mill Road', endTime: '23:30', know: ['Bring ID'], info: { seating: 'standing', bad: 1 }, ticketTypes: [{ name: 'GA', price: 799 }, { name: '', price: 5 }] };
        const send = async (shows) => (await call(db, { action: 'admin-import', body: { shows }, user: team, staff: true, reader: async () => ({ status: 403, html: '' }) })).data;
        const live = await publish({ address: 'Our own address', info: { seating: 'seated' } });
        const { updated, added } = await send([{ ...SHOW, ...extra }, { ...SHOW, ...extra, title: 'New one', ticketUrl: 'https://www.district.in/events/new' }]);
        expect(updated[0]).toMatchObject({ id: live.id, status: 'live', address: 'Our own address', endTime: '23:30', know: ['Bring ID'], info: { seating: 'seated' }, ticketTypes: [{ name: 'GA', price: 799 }] });
        expect(added[0]).toMatchObject({ title: 'New one', status: 'draft', check: 'unread', address: '12 Mill Road', info: { seating: 'standing' }, ticketTypes: [{ name: 'GA', price: 799, soldOut: false }] });
        expect(added[0].info.bad).toBeUndefined();
        expect((await send([SHOW])).skipped[0].why).toBe('it’s already here');
    });

    it('/go counts the tap and only ever opens a link the team saved', async () => {
        const show = await publish();
        const go = async (query, ua = 'Mozilla/5.0 (iPhone)') => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end() {} }; await handleGo({ query, headers: { 'user-agent': ua } }, res, { db }); return res.headers.Location; };
        expect(await go({ code: show.go, s: 'show' })).toBe(SHOW.ticketUrl);
        expect(await go({ code: show.go, s: 'https://evil.example' })).toBe(SHOW.ticketUrl);
        await go({ code: show.go }, 'WhatsApp/2.0');
        expect(await go({ code: 'nope22' })).toBe('https://app.newbi.live/explore');
        const taps = (await call(db, { action: 'admin-taps', body: { id: show.id }, user: team, staff: true })).data;
        expect(taps.by).toEqual({ show: 1, link: 1 });
        expect(taps.days[0].total).toBe(2);
    });

    it('the daily check follows prices, flags dates, and ignores sites that turn us away', async () => {
        expect(checkAgainst({ ...SHOW }, { status: 403, html: '' }, 'now')).toEqual({ triedAt: 'now' });
        expect(checkAgainst({ ...SHOW }, { status: 404, html: '' }).link).toBe('broken');
        const moved = checkAgainst({ ...SHOW }, { status: 200, html: PAGE({ startDate: '2099-02-20T20:00', offers: { price: 999, availability: 'SoldOut' } }) });
        expect(moved).toMatchObject({ priceFrom: 999, soldOut: true, link: 'ok' });
        expect(moved.flags).toEqual(['The ticket page now says 2099-02-20']);
        const { id } = await publish();
        const reader = async () => ({ status: 200, html: PAGE() });
        expect(await runShowChecks(db, { reader })).toEqual({ checked: 1, left: 0 });
        expect(await runShowChecks(db, { reader })).toEqual({ checked: 0, left: 0 });
        expect(db.store.get(`show_listings/${id}`).priceTo).toBe(2499);
    });
});
