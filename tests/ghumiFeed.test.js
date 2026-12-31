import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { FEED_AUDIENCE, handleGhumiFeed, setGhumiFeedForTests } from '../api/_lib/ghumiFeed.js';

/* Ghumi Ghumi's website reading its trips' bookings: who may ask, and what is never given out. */
const ISSUER = 'https://oidc.vercel.com/codebase10';
const CALLER = 'owner:codebase10:project:ghumighumi:environment:production';
let mine; let other; let db; let signed;
beforeAll(async () => { mine = await generateKeyPair('RS256'); other = await generateKeyPair('RS256'); });

const token = ({ iss = ISSUER, aud = FEED_AUDIENCE, sub = CALLER, exp = '10m', key = mine.privateKey, claims = { project_id: 'prj_dbEzCnJMUl4eNmVwfEp1z0qrwuCM' } } = {}) =>
    new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k' }).setIssuer(iss).setAudience(aud).setSubject(sub).setIssuedAt().setExpirationTime(exp).sign(key);
const ask = async (body, { tok, method = 'POST' } = {}) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(d) { this.body = d; return this; } };
    await handleGhumiFeed({ method, headers: tok === null ? {} : { 'x-ghumi-token': tok ?? await token() }, body }, res, db);
    return res;
};
const order = (extra) => ({ saleKind: 'trip', eventId: 'trip1', status: 'dispatched', bookingRef: 'NB-AB2CD3', customerEmail: 'asha@test.in', customerName: 'Asha', customerPhone: '9000000001', userId: 'uid-secret', internalNote: 'private', totalAmount: 5000, amountPaid: 2000, balanceDue: 3000, items: [{ id: 'a', name: 'All in', count: 1, price: 5000, cost: 1 }], payments: [{ id: 'pay_1', amount: 2000, at: '2026-12-20T00:00:00.000Z', kind: 'booking', by: 'staff@test.in' }], ...extra });

beforeEach(async () => {
    signed = [];
    setGhumiFeedForTests({
        jwks: createLocalJWKSet({ keys: [{ ...await exportJWK(mine.publicKey), kid: 'k', alg: 'RS256' }] }),
        storage: { file: (p) => ({ getSignedUrl: async (o) => { signed.push([p, o.expires - Date.now()]); return [`https://storage.googleapis.com/x/${p}?sig`]; } }) },
    });
    db = new FakeFirestore({
        'upcoming_events/trip1': { saleKind: 'trip', title: 'Manali', date: '2027-01-02T19:30', endDate: '2027-01-05', teamNotes: 'private' },
        'upcoming_events/show': { title: 'Concert', isTicketed: true },
        'ticket_orders/o1': order({ detailsSubmittedAt: 'v1', detailsUpdatedAt: 'v2' }),
        'ticket_orders/o1/private/travellers': { travellers: [{ name: 'Asha', age: 24, gender: 'female', idType: 'aadhaar', idNumber: '123412341234', extra: 'x' }], emergency: { name: 'Ravi', phone: '9', relation: 'Father' }, notes: '', consentAt: 'x', idPaths: { 0: 'trip-ids/o1/0-a.jpg', 1: 'trip-ids/other/1.jpg', 2: 'trip-ids/o1/../other/2.jpg' } },
        'ticket_orders/o2': order({ status: 'awaiting_payment' }),
        'ticket_orders/o3': order({ status: 'rejected', cancelledAt: '2026-12-25', detailsSubmittedAt: 'v1' }),
        'ticket_orders/o4': order({ detailsSubmittedAt: 'v1', detailsPurgedAt: '2027-03-01' }),
        'ticket_orders/concert1': order({ eventId: 'show', saleKind: 'event' }),
    });
});

describe('who may ask', () => {
    it('is Ghumi Ghumi’s live server alone', async () => {
        expect((await ask({ eventId: 'trip1' })).code).toBe(200);
        const bad = {
            'no token': null,
            'not a token': 'hello',
            'signed by someone else': await token({ key: other.privateKey }),
            'made for something else': await token({ aud: 'https://vercel.com/codebase10' }),
            'another project': await token({ sub: 'owner:codebase10:project:newbient:environment:production' }),
            'a preview of it': await token({ sub: 'owner:codebase10:project:ghumighumi:environment:preview' }),
            'another team': await token({ iss: 'https://oidc.vercel.com/someone' }),
            'a project that took its name': await token({ claims: { project_id: 'prj_other' } }),
            'run out': await token({ exp: Math.floor(Date.now() / 1000) - 60 }),
        };
        for (const [why, tok] of Object.entries(bad)) {
            const res = await ask({ eventId: 'trip1' }, { tok });
            expect([why, res.code, res.body.orders]).toEqual([why, 404, undefined]);
        }
        expect((await ask({ eventId: 'trip1' }, { method: 'GET' })).code).toBe(404);
    });
});

describe('what it gives', () => {
    it('is the bookings of a trip, and never another event’s', async () => {
        const { body, headers } = await ask({ eventId: 'trip1' });
        expect(body.orders.map((o) => o._id).sort()).toEqual(['o1', 'o3', 'o4']);
        expect(headers['Cache-Control']).toContain('no-store');
        expect((await ask({ eventId: 'show' })).code).toBe(404);
        expect((await ask({ eventId: 'nope' })).code).toBe(404);
        for (const eventId of [undefined, '', 'a/b', { x: 1 }]) expect((await ask({ eventId })).code).toBe(400);
        expect((await ask({ eventId: 'trip1', orderId: 'concert1' })).body.orders).toEqual([]);
        expect((await ask({ eventId: 'trip1', orderId: 'o1' })).body.orders.map((o) => o._id)).toEqual(['o1']);
    });
    it('is only the listed fields', async () => {
        const { event, orders: [o] } = (await ask({ eventId: 'trip1', orderId: 'o1' })).body;
        expect(event).toEqual({ _id: 'trip1', saleKind: 'trip', title: 'Manali', date: '2027-01-02T19:30', endDate: '2027-01-05' });
        expect(JSON.stringify(o)).not.toMatch(/uid-secret|internalNote|staff@test|"cost"|consentAt|"extra"/);
        expect(o.payments).toEqual([{ id: 'pay_1', amount: 2000, at: '2026-12-20T00:00:00.000Z', kind: 'booking', note: '' }]);
    });
    it('is traveller details once, with short links to that booking’s own photos', async () => {
        const { orders: [o] } = (await ask({ eventId: 'trip1', orderId: 'o1' })).body;
        expect(o.details).toMatchObject({ version: 'v2', travellers: [{ idNumber: '123412341234' }], photos: { 0: { path: 'trip-ids/o1/0-a.jpg' } } });
        expect(Object.keys(o.details.photos)).toEqual(['0']);
        expect(signed).toHaveLength(1);
        expect(signed[0][1]).toBeLessThanOrEqual(600000);
        expect((await ask({ eventId: 'trip1', known: { o1: 'v2' } })).body.orders.find((x) => x._id === 'o1').details).toBeUndefined();
        const rest = (await ask({ eventId: 'trip1' })).body.orders.filter((x) => x._id !== 'o1');
        expect(rest.every((x) => x.details === undefined)).toBe(true); // cancelled, and already deleted
    });
    it('writes nothing', async () => {
        const all = async () => JSON.stringify(await Promise.all(['o1', 'o2', 'o3', 'o4'].map(async (i) => (await db.collection('ticket_orders').doc(i).get()).data())));
        const before = await all();
        await ask({ eventId: 'trip1' });
        expect(await all()).toBe(before);
    });
});
