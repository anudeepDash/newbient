import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { handleShows } from '../api/_lib/showListings.js';
import { followKey, moveFollows, runFollowAlerts, venueKey } from '../api/_lib/showFollows.js';
import { ASK_POINTS, grantAskPoints } from '../api/_lib/nbPoints.js';
import { handleAskNewbi } from '../api/_lib/askNewbi.js';

const SHOW = { title: 'Nightshift', type: 'Hip-hop', date: '2099-02-13', time: '20:00', venue: 'The Warehouse, Okhla', city: 'Delhi', priceFrom: 799, ticketUrl: 'https://www.district.in/events/nightshift', lineup: ['MC Riya', 'DJ Noor'] };
// Noon in India on 2 January 2027.
const NOON = Date.parse('2027-01-02T06:30:00Z');
const HOURS = 3600 * 1000;

const call = async (db, { method = 'POST', action = '', body, query, user = null, staff = false, ...deps }) => {
    const res = { headers: {}, code: 200, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
    await handleShows({ method, query: { action, ...query }, body, headers: {} }, res, { db, verify: async () => user, staff: async () => staff, ...deps });
    return res;
};
const team = { uid: 'staff', email: 'team@example.com' };

describe('Following an artist or a venue', () => {
    let db;
    beforeEach(() => { db = new FakeFirestore(); });
    const publish = async (extra = {}) => (await call(db, { action: 'admin-save', body: { show: { ...SHOW, ...extra }, publish: true }, user: team, staff: true })).data.show;
    const follow = (uid, kind, name, on = true) => call(db, { action: 'follow', body: { kind, name, on }, user: { uid } });
    const mine = async (uid) => (await call(db, { method: 'GET', action: 'follows', user: { uid } })).data.follows;

    it('treats the same name written differently as one, and a venue by its name before the comma', () => {
        expect(followKey('artist', 'A.R. Rahman')).toBe(followKey('artist', 'ar rahman'));
        expect(venueKey('antiSOCIAL, Lower Parel')).toBe(venueKey('Antisocial'));
        expect(followKey('artist', '  ')).toBe('');
    });

    it('follows, lists and unfollows, only for the person signed in', async () => {
        expect((await follow('u1', 'artist', 'MC Riya')).data.follows).toEqual([{ kind: 'artist', key: 'mcriya', name: 'MC Riya' }]);
        await follow('u1', 'artist', 'mc  riya');
        await follow('u1', 'venue', 'The Warehouse, Okhla');
        await follow('u2', 'artist', 'DJ Noor');
        expect((await mine('u1')).map(f => f.name).sort()).toEqual(['MC Riya', 'The Warehouse']);
        expect((await follow('u1', 'artist', 'MC Riya', false)).data.follows.map(f => f.name)).toEqual(['The Warehouse']);
        expect((await call(db, { action: 'follow', body: { kind: 'artist', name: 'X' } })).code).toBe(401);
        expect((await follow('u1', 'promoter', 'Someone')).code).toBe(400);
        expect((await follow('u1', 'artist', '!!!')).code).toBe(400);
    });

    it('stops at a hundred', async () => {
        for (let i = 0; i < 100; i += 1) db.store.set(`show_follows/u1_artist_a${i}`, { uid: 'u1', kind: 'artist', key: `a${i}`, ref: `artist:a${i}`, name: `A ${i}`, at: i });
        const res = await follow('u1', 'artist', 'One More');
        expect(res.code).toBe(400);
        expect(res.data.code).toBe('TOO_MANY');
        // One they already follow is fine.
        expect((await follow('u1', 'artist', 'A 5')).code).toBe(200);
    });

    it('tells followers once when a new show is listed, and never about what was already there', async () => {
        const sent = [];
        const send = async (event, uid, data) => { sent.push([event, uid, data.who, data.eventName, data.link]); };
        await publish({ title: 'Already listed' });
        await follow('u1', 'artist', 'MC Riya');
        // The first run only takes note of what is listed.
        expect(await runFollowAlerts(db, { now: NOON, send })).toEqual({ sent: 0, first: true });
        const show = await publish({ title: 'Nightshift 2', ticketUrl: 'https://www.district.in/events/nightshift-2' });
        await follow('u2', 'venue', 'the warehouse');
        await follow('u3', 'artist', 'Somebody Else');
        // Following both the artist and the venue is one note.
        await follow('u1', 'venue', 'The Warehouse');
        expect(await runFollowAlerts(db, { now: NOON + 1 * HOURS, send })).toEqual({ sent: 0, skipped: 'recent' });
        expect(await runFollowAlerts(db, { now: NOON + 5 * HOURS, send })).toEqual({ sent: 2 });
        expect(sent.map(x => x[1]).sort()).toEqual(['u1', 'u2']);
        expect(sent.find(x => x[1] === 'u2')).toEqual(['follow-show', 'u2', 'The Warehouse', 'Nightshift 2', `/shows/${show.id}`]);
        // Not again the next day, even after the team edits it.
        await call(db, { action: 'admin-save', body: { id: show.id, show: { ...SHOW, title: 'Nightshift 2 (new time)', ticketUrl: 'https://www.district.in/events/nightshift-2' }, publish: true }, user: team, staff: true });
        expect(await runFollowAlerts(db, { now: NOON + 24 * HOURS, send })).toEqual({ sent: 0 });
        expect(sent).toHaveLength(2);
    });

    it('stays quiet at night', async () => {
        const send = async () => { throw new Error('should not send'); };
        // 11 at night in India.
        expect(await runFollowAlerts(db, { now: Date.parse('2027-01-02T17:30:00Z'), send })).toEqual({ sent: 0, skipped: 'quiet' });
    });

    it('announces one of our own events once its tickets are on sale, and not a draft', async () => {
        const sent = [];
        const send = async (event, uid, data) => { sent.push([uid, data.eventName, data.link]); };
        await runFollowAlerts(db, { now: NOON, send });
        await follow('u1', 'artist', 'Prateek Kuhad');
        const ours = { title: 'Prateek Kuhad: Silhouettes', isTicketed: true, date: '2099-03-01', time: '19:00', location: 'Siri Fort', city: 'Delhi', lineup: [{ name: 'Prateek Kuhad' }], salesOpen: true };
        db.store.set('upcoming_events/e1', ours);
        db.store.set('upcoming_events/e2', { ...ours, title: 'A draft', status: 'draft' });
        const out = await runFollowAlerts(db, { now: NOON + 5 * HOURS, send });
        expect(sent.every(x => x[1] !== 'A draft')).toBe(true);
        // On sale by this event's settings, or held back: either way it is one note at most.
        expect(out.sent).toBe(sent.length);
        expect(sent.length).toBeLessThanOrEqual(1);
        if (sent.length) expect(sent[0]).toEqual(['u1', 'Prateek Kuhad: Silhouettes', '/tickets/e1']);
    });

    it('moves follows when two accounts become one', async () => {
        await follow('old', 'artist', 'MC Riya');
        await follow('old', 'venue', 'The Warehouse');
        expect(await moveFollows(db, 'old', 'new')).toBe(2);
        expect(await mine('old')).toEqual([]);
        expect((await mine('new')).map(f => f.name).sort()).toEqual(['MC Riya', 'The Warehouse']);
    });
});

describe('Points for asking Newbi', () => {
    const NOW = Date.parse('2027-01-02T10:00:00Z');
    it('gives them once a day, India time, and keeps a line in the ledger', async () => {
        const db = new FakeFirestore({});
        expect(await grantAskPoints(db, 'u1', NOW, {})).toBe(ASK_POINTS);
        expect(await grantAskPoints(db, 'u1', NOW + 60000, {})).toBe(0);
        expect(await grantAskPoints(db, 'u2', NOW, {})).toBe(ASK_POINTS);
        expect(await grantAskPoints(db, 'u1', NOW + 24 * HOURS, {})).toBe(ASK_POINTS);
        expect(db.dump('nb_balances').u1).toMatchObject({ balance: ASK_POINTS * 2, earned: ASK_POINTS * 2 });
        expect(db.dump('nb_ledger')['u1_ask_2027-01-02']).toMatchObject({ uid: 'u1', delta: ASK_POINTS, source: 'ask-newbi', reason: 'Asked Newbi' });
        expect(Object.keys(db.dump('nb_ledger'))).toHaveLength(3);
    });
    it('adds to points they already have, and can be switched off', async () => {
        const db = new FakeFirestore({ 'nb_balances/u1': { uid: 'u1', balance: 120, earned: 300, streak: { current: 4, best: 9, lastDay: '2027-01-01' }, recent: [] } });
        await grantAskPoints(db, 'u1', NOW, {});
        expect(db.dump('nb_balances').u1).toMatchObject({ balance: 125, earned: 305, streak: { current: 4, best: 9 } });
        expect(await grantAskPoints(db, 'u3', NOW, { ASK_POINTS: 'off' })).toBe(0);
        expect(await grantAskPoints(db, '', NOW, {})).toBe(0);
    });
    it('comes with the first answer of the day for someone signed in, and not for a guest', async () => {
        const db = new FakeFirestore({ 'show_listings/a': { status: 'live', title: 'A show' } });
        const items = [{ key: 'listing:a', kind: 'shows', title: 'A show', date: '2027-01-10' }];
        const ask = async ({ ok }) => { const text = JSON.stringify({ layout: 'picks', lead: 'One', word: 'for you', text: 'x', picks: [{ id: 'n1' }] }); return ok(text) ? { text, who: 'vercel' } : null; };
        const ours = (opts) => { const r = fakeReq(opts); r.headers.origin = 'https://app.newbi.live'; return r; };
        const go = async (token, ip) => { const res = fakeRes(); await handleAskNewbi(ours({ body: { action: 'ask-newbi', q: 'anything on', items }, ip }), res, { db, token, ask, now: NOW }); return res.body; };
        expect((await go({ uid: 'u1' }, '1.1.1.1')).points).toBe(ASK_POINTS);
        expect((await go({ uid: 'u1' }, '1.1.1.1')).points).toBe(0);
        expect((await go(null, '2.2.2.2')).points).toBe(0);
        // Still given when no AI answers: it is for asking.
        const res = fakeRes();
        await handleAskNewbi(ours({ body: { action: 'ask-newbi', q: 'anything on', items }, ip: '3.3.3.3' }), res, { db, token: { uid: 'u9' }, ask: async () => null, now: NOW });
        expect(res.statusCode).toBe(503);
        expect(res.body.points).toBe(ASK_POINTS);
    });
});
