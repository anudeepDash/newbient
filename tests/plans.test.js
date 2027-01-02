import { beforeEach, describe, expect, it } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { handlePlans, movePlans } from '../api/_lib/plans.js';
import { handleSquads, moveSquadsAndGoing } from '../api/_lib/squads.js';
import { byDay, inOrder, mapLink, readStop, readWhere, shortDays } from '../src/lib/planStops.js';

const people = { riya: { uid: 'u-riya', name: 'Riya Sharma', email: 'riya@example.com' }, aman: { uid: 'u-aman', name: 'Aman' }, zoya: { uid: 'u-zoya', name: 'Zoya K' }, dev: { uid: 'u-dev', name: 'Dev' } };
const DINNER = { title: 'Dinner', where: 'Corner Table', date: '2099-02-13', time: '18:00', cost: 600 };
const NS = { kind: 'show', id: 'ns' };

describe('a stop', () => {
    it('reads a place, a Maps link, or both', () => {
        expect(readWhere('Corner Table')).toEqual({ place: 'Corner Table', map: '' });
        expect(readWhere('Corner Table\nhttps://maps.app.goo.gl/abc')).toEqual({ place: 'Corner Table', map: 'https://maps.app.goo.gl/abc' });
        expect(readWhere('https://www.google.com/maps/place/Corner+Table/@12.9,77.6')).toMatchObject({ place: 'Corner Table' });
    });
    it('refuses every other link, in any box', () => {
        for (const bad of ['https://evil.example/maps', 'http://maps.app.goo.gl/x', 'https://google.com.evil.in/maps/x', 'https://www.google.com/url?q=x', 'https://goo.gl/x', 'javascript:alert(1)']) expect(mapLink(bad)).toBe(null);
        expect(readWhere('pay at evil.com/upi').error).toBeTruthy();
        expect(readStop({ ...DINNER, title: 'Win www.evil.com' }).error).toBeTruthy();
        expect(readStop({ ...DINNER, where: 'x https://evil.example' }).error).toBeTruthy();
    });
    it('needs a name and a day, and nothing else', () => {
        expect(readStop({ title: 'Afterparty', date: '2099-02-13' }).stop).toEqual({ title: 'Afterparty', place: '', map: '', date: '2099-02-13', time: '', cost: null });
        expect(readStop({ title: ' ', date: '2099-02-13' }).error).toBeTruthy();
        expect(readStop({ title: 'x', date: '13 Feb' }).error).toBeTruthy();
        expect(readStop({ ...DINNER, time: '25:00' }).error).toBeTruthy();
        expect(readStop({ ...DINNER, cost: -5 }).error).toBeTruthy();
    });
    it('puts half past midnight at the end of the night', () => {
        const at = (title, time, date = '2099-02-13') => ({ title, time, date });
        const all = [at('After', '00:30'), at('No time', ''), at('Show', '20:00'), at('Next day', '11:00', '2099-02-14'), at('Dinner', '18:00')];
        expect(inOrder(all).map(s => s.title)).toEqual(['Dinner', 'Show', 'After', 'No time', 'Next day']);
        expect(byDay(all).map(d => d.stops.length)).toEqual([4, 1]);
    });
    it('says the days shortly', () => {
        expect(shortDays(['2027-01-09'])).toBe('Sat 9 Jan');
        expect(shortDays(['2027-01-10', '2027-01-09'])).toBe('Sat 9 to Sun 10 Jan');
        expect(shortDays(['2027-01-31', '2027-02-01'])).toBe('Sun 31 Jan to Mon 1 Feb');
    });
});

describe('Plans', () => {
    let db;
    beforeEach(async () => {
        db = new FakeFirestore();
        await db.collection('show_listings').doc('ns').set({ title: 'Nightshift', status: 'live', date: '2099-02-13', time: '20:00', venue: 'The Warehouse', city: 'Delhi', going: 0 });
        await db.collection('show_listings').doc('draft').set({ title: 'Secret', status: 'draft', date: '2099-02-13' });
        await db.collection('upcoming_events').doc('ev').set({ title: 'Our own show', isTicketed: true, date: '2099-02-14', location: 'Fandom', city: 'Bengaluru' });
        await db.collection('upcoming_events').doc('old').set({ title: 'Last year', isTicketed: true, date: '2020-03-01' });
    });
    const via = (handler) => async (action, who, body, { query = {}, method = 'POST' } = {}) => {
        const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
        await handler({ method, query: { action, ...query }, body, headers: {} }, res, { db, verify: async () => people[who] || null });
        return res;
    };
    const plans = via(handlePlans);
    const squads = via(handleSquads);
    const make = async (who = 'riya', body = { shows: [NS] }) => (await plans('start', who, body)).data.plan;
    const look = async (code, who) => (await plans('view', who, null, { method: 'GET', query: { code } }));
    const mine = async (who) => (await plans('mine', who, null, { method: 'GET' })).data.plans.map(p => p.code);
    const names = (p) => p.people.map(m => m.name);

    it('starts from a show, or from nothing but a stop of your own', async () => {
        const a = await make();
        expect(a).toMatchObject({ mine: true, in: true, madeBy: 'Riya', count: 1, over: false });
        expect(a.stops[0]).toMatchObject({ type: 'show', title: 'Nightshift', path: '/shows/ns', can: true });
        const b = await make('riya', { stop: DINNER });
        expect(b.stops[0]).toMatchObject({ type: 'own', title: 'Dinner', place: 'Corner Table', cost: 600 });
        expect((await mine('riya')).sort()).toEqual([a.code, b.code].sort());
    });

    it('won’t start with nothing, a past show, a draft, or signed out', async () => {
        expect((await plans('start', 'riya', {})).data.code).toBe('VALIDATION');
        expect((await plans('start', 'riya', { shows: [{ kind: 'event', id: 'old' }] })).data.code).toBe('OVER');
        expect((await plans('start', 'riya', { shows: [{ kind: 'show', id: 'draft' }] })).code).toBe(404);
        expect((await plans('start', 'riya', { stop: { ...DINNER, date: '2020-01-01' } })).data.code).toBe('VALIDATION');
        expect((await plans('start', null, { shows: [NS] })).code).toBe(401);
        expect((await plans('constructor', 'riya', {})).code).toBe(400);
    });

    it('shows a stranger with the link how many are in, never who', async () => {
        const { code } = await make();
        await plans('join', 'zoya', { code });
        for (const who of [undefined, 'aman']) {
            const { data } = await look(code, who);
            expect(data.plan).toMatchObject({ in: false, count: 2, people: null, squad: null, madeBy: 'Riya' });
            expect(JSON.stringify(data)).not.toMatch(/Zoya|u-riya|u-zoya|Sharma|example\.com/);
        }
        const { data } = await look(code, 'zoya');
        expect(names(data.plan)).toEqual(['Riya', 'Zoya']);
        expect(JSON.stringify(data)).not.toMatch(/u-riya|u-zoya|Sharma|example\.com/);
    });

    it('lets anyone in it add, and only the adder or the maker change', async () => {
        const { code } = await make();
        expect((await plans('add', 'aman', { code, stop: DINNER })).data.code).toBe('NOT_IN');
        await plans('join', 'aman', { code });
        await plans('join', 'zoya', { code });
        const { stops } = (await plans('add', 'aman', { code, stop: DINNER })).data.plan;
        expect(stops.map(s => s.title)).toEqual(['Dinner', 'Nightshift']);
        const id = stops[0].id;
        expect((await look(code, 'riya')).data.plan.stops[0]).toMatchObject({ by: 'Aman', can: true });
        expect((await look(code, 'zoya')).data.plan.stops[0].can).toBe(false);
        expect((await plans('edit', 'zoya', { code, id, stop: DINNER })).code).toBe(403);
        expect((await plans('drop', 'zoya', { code, id })).code).toBe(403);
        expect((await plans('edit', 'riya', { code, id, stop: { ...DINNER, title: 'Late dinner', time: '22:30' } })).data.plan.stops.map(s => s.title)).toEqual(['Nightshift', 'Late dinner']);
        expect((await plans('drop', 'aman', { code, id })).data.plan.stops).toHaveLength(1);
        expect((await plans('drop', 'riya', { code, id: stops[1].id })).data.code).toBe('LAST');
    });

    it('takes a show once, and says when one is called off', async () => {
        const { code } = await make();
        await plans('add', 'riya', { code, show: NS });
        const two = (await plans('add', 'riya', { code, show: { kind: 'event', id: 'ev' } })).data.plan;
        expect(two.stops.map(s => s.title)).toEqual(['Nightshift', 'Our own show']);
        await db.collection('show_listings').doc('ns').update({ status: 'draft', title: 'Changed in private' });
        const { data } = await look(code);
        expect(data.plan.stops[0]).toMatchObject({ gone: true, title: 'Nightshift' });
        expect(JSON.stringify(data)).not.toContain('private');
    });

    it('passes on when the maker leaves, ends with the last one, and keeps out who was removed', async () => {
        const { code } = await make();
        await plans('join', 'aman', { code });
        await plans('join', 'zoya', { code });
        const zoya = (await look(code, 'riya')).data.plan.people.find(m => m.name === 'Zoya').key;
        expect((await plans('remove', 'aman', { code, member: zoya })).code).toBe(403);
        await plans('remove', 'riya', { code, member: zoya });
        expect((await plans('join', 'zoya', { code })).data.code).toBe('REMOVED');
        await plans('leave', 'riya', { code });
        expect((await look(code, 'aman')).data.plan.mine).toBe(true);
        await plans('leave', 'aman', { code });
        expect((await look(code)).code).toBe(404);
    });

    describe('with a squad', () => {
        let squad; let code;
        beforeEach(async () => {
            squad = (await squads('start', 'riya', NS)).data.squad.code;
            await squads('join', 'aman', { code: squad });
            code = (await plans('start', 'aman', { squad })).data.plan.code;
        });
        const seeSquad = async (who) => (await squads('view', who, null, { method: 'GET', query: { code: squad } })).data.squad;

        it('a squad makes one plan, and everyone in it is in that', async () => {
            expect((await plans('start', 'riya', { squad })).data.plan.code).toBe(code);
            expect((await plans('start', 'zoya', { squad })).code).toBe(403);
            expect((await look(code, 'riya')).data.plan).toMatchObject({ in: true, viaSquad: true, squad: { code: squad }, count: 2, madeBy: 'Aman' });
            await squads('join', 'zoya', { code: squad });
            expect(names((await look(code, 'zoya')).data.plan)).toEqual(['Riya', 'Aman', 'Zoya']);
            expect(await mine('riya')).toEqual([code]);
            expect((await seeSquad('riya')).plan).toBe(code);
            expect((await seeSquad()).plan).toBe(null);
        });

        it('joining the plan alone doesn’t put you in the squad', async () => {
            await plans('join', 'dev', { code });
            expect((await look(code, 'dev')).data.plan).toMatchObject({ in: true, viaSquad: false, squad: null, count: 3 });
            expect((await seeSquad('dev')).in).toBe(false);
            expect((await plans('leave', 'riya', { code })).data.code).toBe('IN_SQUAD');
            await plans('leave', 'dev', { code });
            expect((await look(code)).data.plan.count).toBe(2);
        });

        it('leaving the squad, or being taken out of it, ends your place in the plan', async () => {
            await squads('leave', 'aman', { code: squad });
            expect((await look(code, 'aman')).data.plan.in).toBe(false);
            expect((await look(code, 'riya')).data.plan.mine).toBe(true);
            await squads('join', 'zoya', { code: squad });
            const key = (await seeSquad('riya')).members.find(m => m.name === 'Zoya').key;
            await squads('remove', 'riya', { code: squad, member: key });
            expect((await plans('join', 'zoya', { code })).data.code).toBe('REMOVED');
        });

        it('separating them keeps everyone in both', async () => {
            await plans('join', 'dev', { code });
            expect((await plans('unlink', 'dev', { code })).code).toBe(403);
            const { plan } = (await plans('unlink', 'aman', { code })).data;
            expect(names(plan).sort()).toEqual(['Aman', 'Dev', 'Riya']);
            expect(plan).toMatchObject({ squad: null, mine: true, canLink: [{ code: squad, title: 'Nightshift' }] });
            expect((await seeSquad('riya')).plan).toBe(null);
            await squads('leave', 'riya', { code: squad });
            expect((await look(code, 'riya')).data.plan.in).toBe(true);
            expect((await plans('link', 'aman', { code, squad })).data.plan.squad).toEqual({ code: squad });
        });

        it('won’t link a squad for another show, one you’re not in, or one that has a plan', async () => {
            const other = (await plans('start', 'riya', { stop: DINNER })).data.plan.code;
            expect((await plans('link', 'riya', { code: other, squad })).data.code).toBe('TAKEN');
            await plans('unlink', 'aman', { code });
            expect((await plans('link', 'riya', { code: other, squad })).data.code).toBe('VALIDATION');
            const mineToo = (await plans('start', 'dev', { shows: [NS] })).data.plan.code;
            expect((await plans('link', 'dev', { code: mineToo, squad })).code).toBe(403);
        });

        it('goes when the whole squad has left, unless someone joined the plan itself', async () => {
            await plans('join', 'dev', { code });
            await squads('leave', 'riya', { code: squad });
            await squads('leave', 'aman', { code: squad });
            expect((await look(code, 'dev')).data.plan).toMatchObject({ mine: true, count: 1 });
            const s2 = (await squads('start', 'riya', NS)).data.squad.code;
            const p2 = (await plans('start', 'riya', { squad: s2 })).data.plan.code;
            await squads('leave', 'riya', { code: s2 });
            expect((await look(p2)).code).toBe(404);
        });

        it('a deleted account leaves no name anywhere', async () => {
            await plans('start', 'riya', { stop: DINNER });
            await plans('forget', 'riya', {});
            expect(JSON.stringify([...db.store.entries()])).not.toMatch(/Riya/);
            expect((await look(code, 'aman')).data.plan.count).toBe(1);
        });

        it('two accounts merged become one person in both', async () => {
            await plans('join', 'dev', { code });
            await moveSquadsAndGoing(db, 'u-dev', 'u-aman');
            await movePlans(db, 'u-dev', 'u-aman');
            const { plan } = (await look(code, 'aman')).data;
            expect(plan.count).toBe(2);
            expect(plan.mine).toBe(true);
        });
    });
});

describe('a plan’s preview in a chat', () => {
    it('has the day and the shows, never a stop they wrote or who is in', async () => {
        const { __setPreviewDb, buildPreview } = await import('../api/og.js');
        const db = new FakeFirestore();
        await db.collection('show_listings').doc('ns').set({ title: 'Nightshift', status: 'live', date: '2099-02-13', image: 'https://x.test/a.jpg' });
        await db.collection('show_listings').doc('dr').set({ title: 'Secret', status: 'draft', date: '2099-02-13' });
        await db.collection('plans').doc('abcd2345').set({ members: [{ name: 'Riya' }], stops: [{ type: 'own', title: 'Meera’s place', date: '2099-02-13' }, { type: 'show', kind: 'show', ref: 'ns', date: '2099-02-13' }, { type: 'show', kind: 'show', ref: 'dr', date: '2099-02-13' }] });
        __setPreviewDb(db);
        const p = await buildPreview({ host: 'app.newbi.live', query: { route: 'saved-plan', id: 'abcd2345' }, url: '/plans/abcd2345', userAgent: 'WhatsApp/2' });
        expect(p.title).toContain('A plan for Fri 13 Feb. Are you in?');
        expect(p.description).toContain('Nightshift');
        expect(JSON.stringify(p)).not.toMatch(/Riya|Meera|Secret/);
    });
});
