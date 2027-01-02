import { beforeEach, describe, it, expect, vi } from 'vitest';
import { FakeFirestore, fakeReq as plainReq, fakeRes } from './helpers/fakeFirestore.js';
import { buildPrompt, checkAskLimit, cleanItems, handleAskFeedback, handleAskNewbi, mayAsk, parseAnswer } from '../api/_lib/askNewbi.js';
import { A_DAY, allowedADay, askChain, providers, textOf } from '../api/_lib/askModels.js';

import { clearKept } from '../api/_lib/askGuard.js';

// From Newbi's own app, as a browser sends it.
const fakeReq = (opts) => { const r = plainReq(opts); r.headers.origin = 'https://app.newbi.live'; return r; };
beforeEach(clearKept);
const NOW = Date.parse('2027-01-02T10:00:00Z');
// The same three things as they are kept in the database.
const SEED = {
    'show_listings/a': { status: 'live', title: 'aswekeepsearching live', type: 'Indie', venue: 'antiSOCIAL', city: 'Mumbai', lineup: ['aswekeepsearching'], date: '2027-01-10' },
    'upcoming_events/b': { title: 'Back To School 90s Dance Party', isTicketed: true, location: 'antiSOCIAL', city: 'Mumbai' },
    'campaigns/c': { title: 'Dhanda Nyoliwala India Tour', status: 'open', reward: '2 event passes', minInstagramFollowers: 5000 },
};
const ITEMS = [
    { key: 'listing:a', kind: 'shows', title: 'aswekeepsearching live', date: '2027-01-10', time: '8:00 PM', venue: 'antiSOCIAL', city: 'Mumbai', type: 'Indie', lineup: ['aswekeepsearching'], price: 750, fit: 3 },
    { key: 'show:b', kind: 'shows', title: 'Back To School 90s Dance Party', date: '2027-01-09', venue: 'antiSOCIAL', city: 'Mumbai', price: 999, ours: true },
    { key: 'campaign:c', kind: 'campaign', title: 'Dhanda Nyoliwala India Tour', note: 'You get: 2 event passes. Asks for 5K followers', ours: true, open: false },
];
const good = JSON.stringify({ layout: 'picks', lead: 'Loud, and under', word: '₹1,000', text: 'Two in Mumbai.', picks: [{ id: 'n2', why: 'A dance floor till late' }, { id: 'n1', why: 'A full band' }], next: ['Plan my weekend', 'Only Saturday?'] });
const ask = (text, who = 'vercel') => vi.fn(async ({ ok }) => (ok(text) ? { text, who, model: 'm' } : null));
const call = async ({ body = {}, token = null, askFn = ask(good), db = new FakeFirestore(SEED), ip = '1.2.3.4', now = NOW } = {}) => {
    const res = fakeRes();
    await handleAskNewbi(fakeReq({ body: { action: 'ask-newbi', q: 'something loud this weekend under 1000', items: ITEMS, today: '2027-01-02', city: 'Mumbai', ...body }, ip }), res, { db, token, ask: askFn, now });
    return { res, db, askFn };
};

describe('Ask Newbi: what the AI is sent', () => {
    it('keeps only known fields, kinds and sizes', () => {
        const items = cleanItems([
            { key: 'x', kind: 'shows', title: 'A'.repeat(300), date: 'tomorrow', price: '499', free: 'yes', fit: 9, phone: '+919000000000', name: 'Riya', lineup: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] },
            { key: 'y', kind: 'secret', title: 'Nope' },
            { key: 'x', kind: 'shows', title: 'Twice' },
        ]);
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({ key: 'x', date: null, price: 499, free: false, fit: 3 });
        expect(items[0].title).toHaveLength(110);
        expect(items[0].lineup).toHaveLength(5);
        expect(JSON.stringify(items)).not.toMatch(/Riya|9000000000/);
    });
    it('sends short ids, the weekday, and nothing about the person but their roles', () => {
        const { system, user } = buildPrompt({ q: 'loud', items: cleanItems(ITEMS), earlier: [{ q: 'before', a: 'Loud', keys: ['show:b'] }], today: '2027-01-02', city: 'Mumbai', roles: ['creator'] });
        const sent = JSON.parse(user);
        expect(sent.TODAY).toBe('2027-01-02 Sat');
        expect(sent.ROLES).toEqual(['creator']);
        expect(sent.LIST.map(i => i.id)).toEqual(['n1', 'n2', 'n3']);
        expect(sent.LIST[0]).toMatchObject({ day: '2027-01-10 Sun', from: 750, fit: 3, acts: ['aswekeepsearching'] });
        expect(sent.LIST[1].ours).toBe(true);
        expect(sent.LIST[2].open).toBe(false);
        expect(sent.EARLIER[0].showed).toEqual(['n2']);
        expect(user).not.toContain('listing:a');
        expect(system).toContain('ANSWER WITH JSON ONLY');
        // The two things people haven't found are in the handbook, so it can explain and suggest them.
        expect(system).toMatch(/going: on a show sold on another app/);
        expect(system).toMatch(/squads: every show, event and trip page/);
    });
});

describe('Ask Newbi: what the AI may answer', () => {
    const items = cleanItems(ITEMS);
    it('maps ids back to keys and drops anything it made up', () => {
        const a = parseAnswer(JSON.stringify({ layout: 'picks', lead: 'Two', word: 'for you', text: 'ok', picks: [{ id: 'n2', why: 'x' }, { id: 'n9', why: 'invented' }, { id: 'n2', why: 'again' }, { id: 'n1' }], next: ['a', 'b', 'c'] }), items);
        expect(a.picks).toEqual([{ key: 'show:b', why: 'x' }, { key: 'listing:a', why: '' }]);
        expect(a.next).toEqual(['a', 'b']);
    });
    it('reads an answer wrapped in a fence or after thinking out loud', () => {
        expect(parseAnswer('```json\n' + good + '\n```', items).picks).toHaveLength(2);
        expect(parseAnswer(`<think>hmm {not json}</think>\n${good}`, items).word).toBe('₹1,000');
        expect(parseAnswer(`Sure! ${good} Hope that helps`, items).layout).toBe('picks');
    });
    it('turns a compare without two, or a plan without two, into plain picks', () => {
        expect(parseAnswer(JSON.stringify({ layout: 'compare', text: 't', picks: [{ id: 'n1' }] }), items).layout).toBe('picks');
        expect(parseAnswer(JSON.stringify({ layout: 'plan', text: 't', picks: [{ id: 'n1' }] }), items).layout).toBe('picks');
        expect(parseAnswer(JSON.stringify({ layout: 'compare', text: 't', picks: [{ id: 'n1' }, { id: 'n2' }] }), items).layout).toBe('compare');
    });
    it('keeps one pick for a question about one show', () => {
        expect(parseAnswer(JSON.stringify({ layout: 'detail', text: 'Gates open at 7.', picks: [{ id: 'n1' }, { id: 'n2' }] }), items)).toMatchObject({ layout: 'detail', picks: [{ key: 'listing:a', why: '' }] });
        expect(parseAnswer(JSON.stringify({ layout: 'detail', text: 'I couldn’t find that show.', picks: [] }), items)).toBeNull();
    });
    it('shows no cards for the layouts that are about the person', () => {
        const a = parseAnswer(JSON.stringify({ layout: 'brief', lead: 'Here’s what', word: 'needs you', picks: [{ id: 'n1' }] }), items);
        expect(a).toMatchObject({ layout: 'brief', picks: [] });
    });
    it('is not an answer when it is empty, not JSON, or picks nothing with nothing to say', () => {
        expect(parseAnswer('I cannot help with that', items)).toBeNull();
        expect(parseAnswer('[]', items)).toBeNull();
        expect(parseAnswer(JSON.stringify({ layout: 'picks', picks: [{ id: 'n77' }] }), items)).toBeNull();
        expect(parseAnswer(JSON.stringify({ layout: 'picks', text: 'Paris is the capital of France.', picks: [] }), items)).toBeNull();
    });
    it('caps the length of every line', () => {
        const a = parseAnswer(JSON.stringify({ layout: 'picks', lead: 'L'.repeat(200), word: 'W'.repeat(200), text: 'T'.repeat(2000), picks: [{ id: 'n1' }] }), items);
        expect([a.lead.length, a.word.length, a.text.length]).toEqual([60, 40, 240]);
    });
});

describe('Ask Newbi: the handler', () => {
    it('answers with keys from the list it was sent', async () => {
        const { res, askFn } = await call();
        expect(res.statusCode).toBe(200);
        expect(res.body).toMatchObject({ success: true, by: 'vercel', answer: { layout: 'picks', word: '₹1,000' } });
        expect(res.body.answer.picks.map(p => p.key)).toEqual(['show:b', 'listing:a']);
        expect(askFn).toHaveBeenCalledTimes(1);
    });
    it('says no to an empty or very long question, before any AI is asked', async () => {
        const empty = await call({ body: { q: '   ' } });
        expect(empty.res.statusCode).toBe(400);
        const long = await call({ body: { q: 'x'.repeat(400) } });
        expect(long.res.statusCode).toBe(413);
        expect(empty.askFn).not.toHaveBeenCalled();
        expect(long.askFn).not.toHaveBeenCalled();
    });
    it('is 503 when nobody gave a usable answer, so the app shows its own', async () => {
        const none = await call({ askFn: vi.fn(async () => null) });
        expect(none.res.statusCode).toBe(503);
        const junk = await call({ askFn: ask('not an answer') });
        expect(junk.res.statusCode).toBe(503);
        const threw = await call({ askFn: vi.fn(async () => { throw new Error('down'); }) });
        expect(threw.res.statusCode).toBe(503);
    });
    it('keeps a phone’s own date only when it is a day either side of ours', async () => {
        const seen = [];
        const askFn = vi.fn(async ({ user }) => { seen.push(JSON.parse(user).TODAY); return { text: good, who: 'vercel' }; });
        await call({ askFn, body: { today: '2027-01-03' } });
        await call({ askFn, body: { today: '2031-05-05' }, ip: '5.5.5.5' });
        expect(seen).toEqual(['2027-01-03 Sun', '2027-01-02 Sat']);
    });
    it('tells the AI the time in India and how many are going, when it’s a sane number', async () => {
        const seen = [];
        const askFn = vi.fn(async ({ user }) => { seen.push(JSON.parse(user)); return { text: good, who: 'vercel' }; });
        await call({ askFn, body: { people: 4 } });
        await call({ askFn, body: { people: 4000 }, ip: '5.5.5.6' });
        expect(seen[0]).toMatchObject({ NOW: '15:30', PEOPLE: 4 });
        expect(seen[1].PEOPLE).toBeUndefined();
    });
    it('counts "spot on" and "not quite" by day and by who answered, and nothing else', async () => {
        const db = new FakeFirestore({});
        const send = async (body, ip = '3.3.3.3') => { const res = fakeRes(); await handleAskNewbi(fakeReq({ body: { action: 'ask-feedback', ...body }, ip }), res, { db, token: null, now: NOW }); return res; };
        expect((await send({ good: true, by: 'vercel', q: 'my secret question' })).statusCode).toBe(200);
        await send({ good: false, by: 'app' });
        await send({ good: false, by: 'someone-else' });
        const day = db.dump('rate_limits')['ask-day-2027-01-02'];
        expect(day).toMatchObject({ up_vercel: 1, down_app: 2 });
        expect(JSON.stringify(db.dump('rate_limits'))).not.toMatch(/secret|3\.3\.3\.3/);
        // One person can't swing the count.
        for (let i = 0; i < 30; i += 1) await handleAskFeedback(fakeReq({ body: { good: true, by: 'gemini' }, ip: '4.4.4.4' }), fakeRes(), { db, now: NOW });
        expect(db.dump('rate_limits')['ask-day-2027-01-02'].up_gemini).toBe(20);
    });
    it('only passes on roles it knows', async () => {
        let roles;
        await call({ body: { roles: ['creator', 'admin', 'student'] }, askFn: vi.fn(async ({ user }) => { roles = JSON.parse(user).ROLES; return { text: good, who: 'vercel' }; }) });
        expect(roles).toEqual(['creator', 'student']);
    });
});

describe('Ask Newbi: limits', () => {
    it('stops a signed-out person after their day’s answers, by hashed IP', async () => {
        const db = new FakeFirestore({});
        const req = fakeReq({ ip: '9.9.9.9' });
        const results = [];
        // Spread over the day so the burst limit isn't what stops it.
        for (let i = 0; i < 11; i += 1) results.push((await checkAskLimit(db, req, null, NOW + i * 11 * 60000)).limited);
        expect(results.slice(0, 10).every(x => x === false)).toBe(true);
        expect(results[10]).toBe('day');
        expect(JSON.stringify(db.dump('rate_limits'))).not.toContain('9.9.9.9');
    });
    it('stops a burst, then lets them back in', async () => {
        const db = new FakeFirestore({});
        const req = fakeReq({ ip: '9.9.9.9' });
        const token = { uid: 'u1' };
        for (let i = 0; i < 12; i += 1) expect((await checkAskLimit(db, req, token, NOW + i * 1000)).limited).toBe(false);
        expect((await checkAskLimit(db, req, token, NOW + 13000)).limited).toBe('burst');
        expect((await checkAskLimit(db, req, token, NOW + 11 * 60000)).limited).toBe(false);
    });
    it('answers 429 with which limit, and never asks the AI', async () => {
        const db = new FakeFirestore(SEED);
        for (let i = 0; i < 10; i += 1) await checkAskLimit(db, fakeReq({ ip: '7.7.7.7' }), null, NOW + i * 11 * 60000);
        const { res, askFn } = await call({ db, ip: '7.7.7.7', now: NOW + 10 * 11 * 60000 });
        expect(res.statusCode).toBe(429);
        expect(res.body.limit).toBe('day');
        expect(askFn).not.toHaveBeenCalled();
    });
    it('counts each AI company’s day for the whole site', async () => {
        const db = new FakeFirestore({});
        const env = { ASK_OPENROUTER_A_DAY: '2' };
        expect(await mayAsk(db, 'openrouter', NOW, env)).toBe(true);
        expect(await mayAsk(db, 'openrouter', NOW, env)).toBe(true);
        expect(await mayAsk(db, 'openrouter', NOW, env)).toBe(false);
        expect(await mayAsk(db, 'vercel', NOW, env)).toBe(true);
        // A new day in India starts the count again.
        expect(await mayAsk(db, 'openrouter', NOW + 24 * 3600 * 1000, env)).toBe(true);
    });
});

describe('Ask Newbi: who answers, and in what order', () => {
    const env = { AI_GATEWAY_API_KEY: 'gw', CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_AI_TOKEN: 'cf', GEMINI_API_KEY: 'gem', OPENROUTER_API_KEY: 'or-key-long-enough' };
    const okJson = (content) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }) });
    const fail = (status) => ({ ok: false, status, json: async () => ({}) });

    it('is Vercel, Cloudflare, Gemini, then OpenRouter, and only the ones with keys', () => {
        expect(providers({ env }).map(p => p.who)).toEqual(['vercel', 'cloudflare', 'gemini', 'openrouter']);
        expect(providers({ env: { GEMINI_API_KEY: 'gem' } }).map(p => p.who)).toEqual(['gemini']);
        expect(providers({ env: {} })).toEqual([]);
        // The free tiers can be left out, for when only companies that never train on messages may be asked.
        expect(providers({ env: { ...env, ASK_FREE_TIERS: 'off' } }).map(p => p.who)).toEqual(['vercel', 'cloudflare']);
    });
    it('uses the token Vercel hands the function when no gateway key is stored', () => {
        const [p] = providers({ env: {}, headers: { 'x-vercel-oidc-token': 'oidc' } });
        expect(p).toMatchObject({ who: 'vercel', key: 'oidc' });
    });
    it('ignores a Cloudflare account id that isn’t one', () => {
        expect(providers({ env: { CLOUDFLARE_ACCOUNT_ID: 'my-account', CLOUDFLARE_AI_TOKEN: 'cf' } })).toEqual([]);
    });
    it('tells Vercel’s gateway not to use companies that train on messages', async () => {
        const fetchFn = vi.fn(async () => okJson('{"a":1}'));
        await askChain({ system: 's', user: 'u', env: { AI_GATEWAY_API_KEY: 'gw' }, fetchFn });
        const body = JSON.parse(fetchFn.mock.calls[0][1].body);
        expect(body.providerOptions.gateway.disallowPromptTraining).toBe(true);
        expect(fetchFn.mock.calls[0][1].headers.Authorization).toBe('Bearer gw');
    });
    it('moves on when one is down, out of credit or over its day', async () => {
        const asked = [];
        const fetchFn = vi.fn(async (url) => {
            asked.push(new URL(url).hostname);
            if (url.includes('vercel')) return fail(402);
            if (url.includes('cloudflare')) throw new Error('timeout');
            return okJson('{"layout":"none"}');
        });
        const got = await askChain({ system: 's', user: 'u', env, fetchFn, may: async who => who !== 'gemini' });
        expect(got).toMatchObject({ who: 'openrouter', text: '{"layout":"none"}' });
        // One try at Vercel (no credit means its other models won't answer either), Gemini never asked.
        expect(asked).toEqual(['ai-gateway.vercel.sh', 'api.cloudflare.com', 'openrouter.ai']);
    });
    it('doesn’t ask a company whose day can’t be counted', async () => {
        const fetchFn = vi.fn(async () => okJson('{"x":1}'));
        const got = await askChain({ system: 's', user: 'u', env, fetchFn, may: async (who) => { if (who === 'vercel') throw new Error('firestore down'); return true; } });
        expect(got.who).toBe('cloudflare');
    });
    it('moves on from an answer that isn’t usable', async () => {
        const fetchFn = vi.fn(async (url) => okJson(url.includes('vercel') ? 'sorry' : '{"fine":true}'));
        const got = await askChain({ system: 's', user: 'u', env, fetchFn, ok: text => text.startsWith('{') });
        expect(got.who).toBe('cloudflare');
    });
    it('asks again without a tuning field a model refuses', async () => {
        const bodies = [];
        const fetchFn = vi.fn(async (url, init) => { bodies.push(JSON.parse(init.body)); return bodies.length === 1 ? fail(400) : okJson('{"x":1}'); });
        const got = await askChain({ system: 's', user: 'u', env: { AI_GATEWAY_API_KEY: 'gw' }, fetchFn });
        expect(got.who).toBe('vercel');
        expect(bodies[0].reasoning_effort).toBe('low');
        expect(bodies[0].temperature).toBe(0.3);
        expect(bodies[1].reasoning_effort).toBeUndefined();
        expect(bodies[1].temperature).toBeUndefined();
        expect(bodies[1].providerOptions.gateway.disallowPromptTraining).toBe(true);
    });
    it('gives up inside its time, and says nobody answered', async () => {
        let clock = 0;
        const fetchFn = vi.fn(async () => { clock += 9000; return fail(503); });
        const got = await askChain({ system: 's', user: 'u', env, fetchFn, now: () => clock, limitMs: 14000 });
        expect(got).toBeNull();
        expect(fetchFn).toHaveBeenCalledTimes(2);
    });
    it('reads an answer whichever way it was written, and honours a day limit set in Vercel', () => {
        expect(textOf({ choices: [{ message: { content: [{ type: 'text', text: '{"a":' }, { type: 'text', text: '1}' }] } }] })).toBe('{"a":1}');
        expect(textOf(null)).toBe('');
        expect(allowedADay('vercel', {})).toBe(A_DAY.vercel);
        expect(allowedADay('vercel', { ASK_VERCEL_A_DAY: '40' })).toBe(40);
        expect(allowedADay('vercel', { ASK_VERCEL_A_DAY: 'lots' })).toBe(A_DAY.vercel);
    });
});
