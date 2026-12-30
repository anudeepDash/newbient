import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { checkAgainst, handleGo, handleShows, runShowChecks } from '../api/_lib/showListings.js';
import sharp from 'sharp';
import { setMediaBucketForTests, savePicture } from '../api/_lib/media.js';
import { fetchPage, fetchPicture, readShowHtml } from '../api/_lib/showPage.js';
import { isSizedMedia, sizedImage } from '../src/lib/image.js';

const PAGE = (extra = {}) => `<html><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'MusicEvent', name: 'Nightshift: Hip-hop Live', startDate: '2099-02-13T20:00:00+05:30', endDate: '2099-02-14T01:00:00+05:30', location: { '@type': 'Place', name: 'The Warehouse', address: { addressLocality: 'Delhi' } }, offers: [{ price: '799', availability: 'https://schema.org/InStock' }, { price: '2,499' }], performer: [{ name: 'MC Ravi' }], ...extra })}</script></html>`;
const SHOW = { title: 'Nightshift', type: 'Hip-hop', date: '2099-02-13', time: '20:00', venue: 'The Warehouse', city: 'Delhi', priceFrom: 799, ticketUrl: 'https://www.district.in/events/nightshift' };

const call = async (db, { method = 'POST', action = '', body, user = null, staff = false, ...deps }) => {
    const res = { headers: {}, code: 200, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
    await handleShows({ method, query: { action }, body, headers: {} }, res, { db, verify: async () => user, staff: async () => staff, ...deps });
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
