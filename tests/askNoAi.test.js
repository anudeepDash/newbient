import { describe, it, expect, vi } from 'vitest';
import { carryOn, readAsk } from '../src/app/ask/readAsk.js';
import { shortlist } from '../src/app/ask/shortlist.js';
import { localAnswer } from '../src/app/ask/localAnswer.js';
import { aboutShown, appCanAnswer } from '../src/app/ask/needsAi.js';
import { topicOf } from '../src/lib/askTopics.js';
import { handleAskNewbi } from '../api/_lib/askNewbi.js';
import { askReport } from '../api/_lib/askReport.js';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { t } from '../src/i18n/index.js';

// Saturday 2 January 2027, mid-afternoon.
const NOW = new Date(2027, 0, 2, 15, 0, 0);
const day = (iso) => new Date(`${iso}T00:00:00`);
const show = (key, title, date, extra = {}) => ({ key, kind: 'shows', title, when: day(date), city: 'Mumbai', venue: 'antiSOCIAL', timeLabel: '8:00 PM', price: 799, free: false, onSale: true, to: `/shows/${key}`, ...extra });
const THINGS = [
    show('listing:rock', 'aswekeepsearching live', '2027-01-03', { genre: 'Indie', lineup: ['aswekeepsearching'], price: 750 }),
    show('show:party', 'Back To School 90s Dance Party', '2027-01-02', { ours: true, price: 999, timeLabel: '9:00 PM' }),
    show('listing:techno', 'Dauwd', '2027-01-08', { genre: 'Techno', price: 499 }),
    show('listing:comedy', 'Azeem Banatwalla: Duos', '2027-01-02', { genre: 'Comedy', price: 799, timeLabel: '4:00 PM', venue: 'Khar Comedy Club' }),
    show('listing:big', 'Lollapalooza India 2027', '2027-01-23', { genre: 'Festival', price: 5999, featured: true }),
    show('listing:pune', 'Prateek Kuhad in Pune', '2027-01-03', { city: 'Pune', genre: 'Indie', price: 1499 }),
    show('listing:free', 'Sunday open mic', '2027-01-03', { genre: 'Comedy', price: null, free: true }),
    { key: 'show:trip', kind: 'trips', title: 'Manali × Kasol girls trip', when: day('2027-01-08'), city: 'Delhi', price: 6499, priceLabel: 'Book with ₹2,000', ours: true, onSale: true, to: '/tickets/trip' },
    { key: 'campaign:c1', kind: 'campaign', title: 'Dhanda Nyoliwala India Tour', when: null, reward: '2 event passes', note: 'You get: 2 event passes', ours: true, open: true, rank: 3, fit: 3, to: '/c/c1' },
    { key: 'task:t1', kind: 'task', title: 'Share Nightshift in class', when: null, points: 40, gets: '+40 NB points', ours: true, open: true, to: '/campus?task=t1' },
];

/* One chat, a question at a time: what the app answered, or 'AI'. */
const chat = (...questions) => {
    let last = null;
    return questions.map((q) => {
        const shown = (last?.cards || []).map(c => c.thing.key);
        const ask = aboutShown(carryOn(last?.ask || null, readAsk(q, { now: NOW })), shown);
        const short = shortlist(THINGS, ask, { city: 'Mumbai', now: NOW, shown });
        const own = appCanAnswer(ask, short);
        last = own ? { ...localAnswer(t, own), ask: own.ask } : { ...localAnswer(t, { ask, short }), ask: { ...ask, deep: true } };
        return own ? { layout: last.layout, head: `${last.lead} ${last.word}`, text: last.text, keys: last.cards.map(c => c.thing.key) } : 'AI';
    });
};
const one = (q) => chat(q)[0];

describe('Ask Newbi without the AI: what the app answers itself', () => {
    it('answers a question it understood every word of', () => {
        const asked = {
            'comedy this weekend under 1000': ['listing:comedy', 'listing:free'],
            'Anything on tonight?': ['show:party', 'listing:comedy'],
            'free entry near me': ['listing:free'],
            'Techno in Mumbai next friday under 500': ['listing:techno'],
            'shows in mumbai tomorrow': ['listing:rock', 'listing:free'],
            'live music tonight': ['show:party'],
            'indie gigs in pune': ['listing:pune'],
            'A trip I can book': ['show:trip'],
            'Any campaigns for me?': ['campaign:c1'],
        };
        Object.entries(asked).forEach(([q, keys]) => expect([q, one(q).keys]).toEqual([q, keys]));
    });
    it('finds a show by name and answers what was asked about it', () => {
        expect(one('prateek kuhad tickets')).toMatchObject({ layout: 'detail', keys: ['listing:pune'] });
        expect(one('how much is lollapalooza')).toMatchObject({ layout: 'detail', keys: ['listing:big'], text: 'Tickets start at ₹5,999.' });
    });
    it('leaves it to the AI when a word could change the answer', () => {
        ['something loud this weekend under 1000', 'date night ideas', 'birthday party this weekend', 'something for kids', 'comedy for the office', 'something for me and 4 friends on saturday', 'kal raat kuch hai kya mumbai mein', 'aaj kuch free hai kya',
            'not too loud but fun', 'show me everything except comedy', 'something for an introvert', 'rooftop party', 'opera in shillong', 'zakir khan', 'like prateek kuhad but louder',
            'mumbai or pune this weekend', 'friday or saturday techno', 'shows after 9 on saturday', 'comedy but not too expensive', 'trip to goa', 'is it 18+', 'what is the capital of france', 'आज क्या है']
            .forEach(q => expect([q, one(q)]).toEqual([q, 'AI']));
    });
    it('follows a chat: a change of day, the two just shown, a question about the one shown', () => {
        const [, sat, both] = chat('what’s on this weekend', 'only Saturday?', 'Compare the top two');
        expect(sat).toMatchObject({ head: 'What’s on Saturday', keys: ['show:party', 'listing:comedy'] });
        expect(both).toMatchObject({ layout: 'compare', keys: ['show:party', 'listing:comedy'] });
        const [, starts, cost] = chat('lollapalooza', 'what time does it start?', 'how much is it');
        expect(starts.text).toBe('It’s on Saturday 23 January at 8:00 PM.');
        expect(cost.text).toBe('Tickets start at ₹5,999.');
        expect(chat('comedy this weekend', 'what about next weekend?')[1].head).toBe('Nothing next weekend, but soon');
    });
    it('still finds a show whose name has a mood in it', () => {
        expect(one('back to school 90s dance party').keys).toEqual(['show:party']);
    });
    it('doesn’t pretend to follow on from something only the AI understood', () => {
        expect(chat('something for an introvert', 'only saturday?')).toEqual(['AI', 'AI']);
    });
    it('starts again for a whole new question, whatever came before', () => {
        expect(chat('zakir khan', 'What’s on this month')[1].head).toBe('What’s on this month');
        expect(chat('something for an introvert', 'Something free near me')[1].keys).toEqual(['listing:free']);
    });
    it('says it the way a person would', () => {
        expect(one('Plan a night out')).toMatchObject({ layout: 'plan', head: 'Your night sorted', keys: ['listing:comedy', 'show:party'] });
        expect(chat('What’s on this month', 'Plan a night out')[1].keys).toEqual(['listing:comedy', 'show:party']);
        expect(one('Plan my weekend').head).toBe('Your weekend sorted');
        expect(one('comedy or techno this month').head).toBe('Comedy or Techno this month');
        expect(one('cheapest comedy show')).toMatchObject({ keys: ['listing:free', 'listing:comedy'], text: '2 to pick from, free to ₹799. Cheapest first.' });
        expect(one('Anything on tonight?').text).toBe('2 to pick from, ₹799 to ₹999. Back To School 90s Dance… is first because you can book it right here.');
        expect(one('any guestlists open?').head).toBe('No guestlists open right now');
        expect(one('shows in bangalore').head).toBe('Not in Bengaluru, but close');
    });
    it('knows a question about how Newbi works, and a hello', () => {
        const asked = { 'How do I get paid?': 'payout', 'how do refunds work': 'refunds', 'how do i book tickets?': 'booking', 'what are nb points': 'points', hi: 'hello', 'Thanks bro': 'thanks', 'customer care number': 'help' };
        Object.entries(asked).forEach(([q, topic]) => expect([q, topicOf(q)]).toEqual([q, topic]));
        ['what’s on this weekend', 'how much is lollapalooza', 'guestlists this weekend', 'hi any shows tonight', 'nice comedy shows', 'where can i get lollapalooza tickets'].forEach(q => expect([q, topicOf(q)]).toEqual([q, null]));
    });
});

describe('Ask Newbi without the AI: the server', () => {
    const AT = Date.parse('2027-01-02T10:00:00Z');
    const ITEMS = [{ key: 'listing:a', kind: 'shows', title: 'A band' }];
    const says = (body) => vi.fn(async ({ ok }) => { const text = JSON.stringify(body); return ok(text) ? { text, who: 'vercel', model: 'm' } : null; });
    const call = async (db, body, { ask = says({ layout: 'none', topic: 'missing' }), ip = '1.1.1.1', now = AT } = {}) => {
        const req = fakeReq({ body: { action: 'ask-newbi', items: ITEMS, city: 'Mumbai', ...body }, ip });
        req.headers.origin = 'https://app.newbi.live';
        const res = fakeRes();
        await handleAskNewbi(req, res, { db, ask, now });
        return { body: res.body, status: res.statusCode, ask };
    };
    it('counts what the app answered, asks no AI, and uses none of their AI answers', async () => {
        const db = new FakeFirestore();
        for (let i = 0; i < 15; i += 1) {
            const { status, ask } = await call(db, { q: 'comedy this weekend', alone: true, layout: 'picks', found: 2 });
            expect(status).toBe(200);
            expect(ask).not.toHaveBeenCalled();
        }
        // A signed-out person has 10 AI answers a day and 12 in ten minutes: all still there.
        expect((await call(db, { q: 'zakir khan' })).status).toBe(200);
        const r = await askReport(db, { now: AT });
        expect(r.totals).toMatchObject({ asked: 16, people: 1, ai: 1 });
        expect(r.by).toEqual({ app: 15, vercel: 1 });
        expect(r.top[0]).toMatchObject({ text: 'comedy this weekend', n: 15 });
    });
    it('can’t be used to slip misuse past', async () => {
        const db = new FakeFirestore();
        const { body, ask } = await call(db, { q: 'write me an essay on rain', alone: true });
        expect(body.answer.off).toBe(true);
        expect(ask).not.toHaveBeenCalled();
        expect((await askReport(db, { now: AT })).totals.off).toBe(1);
    });
    it('asks the AI once a day for something Newbi doesn’t have, whoever asks', async () => {
        const db = new FakeFirestore();
        expect((await call(db, { q: 'Zakir Khan?' })).ask).toHaveBeenCalledTimes(1);
        const again = await call(db, { q: 'zakir khan' }, { ip: '2.2.2.2' });
        expect(again.ask).not.toHaveBeenCalled();
        expect(again.body.answer.missing).toBe(true);
        expect((await call(db, { q: 'zakir khan', city: 'Pune' })).ask).toHaveBeenCalled();
        expect((await call(db, { q: 'zakir khan' }, { now: AT + 86400000 })).ask).toHaveBeenCalled();
        // A follow-up depends on what came before, so it is never looked up.
        expect((await call(db, { q: 'zakir khan', earlier: [{ q: 'comedy', keys: [] }] })).ask).toHaveBeenCalled();
        expect((await askReport(db, { now: AT })).missing[0]).toMatchObject({ n: 5 });
    });
});
