import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { handleSquads, moveSquadsAndGoing } from '../api/_lib/squads.js';

const people = { riya: { uid: 'u-riya', name: 'Riya Sharma', email: 'riya@example.com' }, aman: { uid: 'u-aman', name: 'Aman' }, zoya: { uid: 'u-zoya', name: 'Zoya K' } };

describe('Squads', () => {
    let db;
    beforeEach(async () => {
        db = new FakeFirestore();
        await db.collection('show_listings').doc('ns').set({ title: 'Nightshift', status: 'live', date: '2099-02-13', venue: 'The Warehouse', city: 'Delhi', going: 0 });
        await db.collection('upcoming_events').doc('ev').set({ title: 'Our own show', isTicketed: true, date: '2099-03-01', location: 'Fandom', city: 'Bengaluru' });
        await db.collection('upcoming_events').doc('old').set({ title: 'Last year', isTicketed: true, date: '2020-03-01' });
        await db.collection('users').doc('u-riya').set({ name: 'Riya Sharma', phone: '9000000001' });
    });
    const call = async (action, who, { body, query = {}, method = 'POST' } = {}) => {
        const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
        await handleSquads({ method, query: { action, ...query }, body, headers: {} }, res, { db, verify: async () => people[who] || null });
        return res;
    };
    const start = async (who = 'riya', body = { kind: 'show', id: 'ns' }) => (await call('start', who, { body })).data.squad;
    const view = (code, who) => call('view', who, { method: 'GET', query: { code } });

    it('friends join from the link and see first names only', async () => {
        const { code } = await start();
        await call('join', 'zoya', { body: { code } });
        const { data } = await view(code);
        expect(data.squad.members.map(m => m.name)).toEqual(['Riya', 'Zoya']);
        expect(data.squad.startedBy).toBe('Riya');
        expect(data.squad.in).toBe(false);
        expect(data.show).toMatchObject({ title: 'Nightshift', path: '/shows/ns' });
        expect(JSON.stringify(data)).not.toMatch(/u-riya|u-zoya|Sharma|9000000001|example\.com/);
        expect((await view(code, 'zoya')).data.squad.in).toBe(true);
    });

    it('needs an account to start or join, and gives back the squad you already have', async () => {
        expect((await call('start', null, { body: { kind: 'show', id: 'ns' } })).code).toBe(401);
        const a = await start();
        expect((await start()).code).toBe(a.code);
        await call('join', 'aman', { body: { code: a.code } });
        await call('join', 'aman', { body: { code: a.code } });
        expect((await view(a.code)).data.squad.members).toHaveLength(2);
        expect((await call('mine', 'aman', { method: 'GET', query: { kind: 'show', id: 'ns' } })).data.squad.code).toBe(a.code);
        expect((await call('mine', 'zoya', { method: 'GET', query: { kind: 'show', id: 'ns' } })).data.squad).toBe(null);
    });

    it('counts everyone in a squad as going, once', async () => {
        const { code } = await start();
        await call('join', 'aman', { body: { code } });
        await call('join', 'aman', { body: { code } });
        expect(db.store.get('show_listings/ns').going).toBe(2);
    });

    it('works for our own shows, not for ones that are over or gone', async () => {
        const s = await start('riya', { kind: 'event', id: 'ev' });
        expect((await view(s.code)).data.show.path).toBe('/tickets/ev');
        expect((await call('start', 'riya', { body: { kind: 'event', id: 'old' } })).data.code).toBe('OVER');
        expect((await call('start', 'riya', { body: { kind: 'show', id: 'nope' } })).code).toBe(404);
        expect((await call('start', 'riya', { body: { kind: 'users', id: 'u-riya' } })).code).toBe(400);
        expect((await view('nope2222')).code).toBe(404);
    });

    it('only the starter can remove someone, who then can’t come back', async () => {
        const { code } = await start();
        await call('join', 'aman', { body: { code } });
        await call('join', 'zoya', { body: { code } });
        const keys = Object.fromEntries((await view(code)).data.squad.members.map(m => [m.name, m.key]));
        expect((await call('remove', 'aman', { body: { code, member: keys.Zoya } })).code).toBe(403);
        expect((await call('remove', 'riya', { body: { code, member: keys.Zoya } })).data.squad.members.map(m => m.name)).toEqual(['Riya', 'Aman']);
        expect((await call('join', 'zoya', { body: { code } })).data.code).toBe('REMOVED');
    });

    it('goes on when the starter leaves, and ends with the last one', async () => {
        const { code } = await start();
        await call('join', 'aman', { body: { code } });
        await call('leave', 'riya', { body: { code } });
        expect((await view(code, 'aman')).data.squad.mine).toBe(true);
        expect((await call('leave', 'aman', { body: { code } })).data.squad).toBe(null);
        expect((await view(code)).code).toBe(404);
    });

    it('keeps one place for a person whose two accounts are merged', async () => {
        const a = await start('riya');
        await call('join', 'aman', { body: { code: a.code } });
        const b = await start('aman', { kind: 'event', id: 'ev' });
        await moveSquadsAndGoing(db, 'u-aman', 'u-riya');
        expect((await view(a.code, 'riya')).data.squad.members.map(m => m.name)).toEqual(['Riya']);
        expect((await view(b.code, 'riya')).data.squad).toMatchObject({ in: true, mine: true });
        expect(db.store.get('show_listings/ns').going).toBe(1);
    });

    it('stops at thirty people', async () => {
        const { code } = await start();
        for (let i = 0; i < 29; i += 1) { people[`p${i}`] = { uid: `p${i}`, name: `P${i}` }; await call('join', `p${i}`, { body: { code } }); }
        expect((await call('join', 'zoya', { body: { code } })).data.code).toBe('FULL');
    });
});
