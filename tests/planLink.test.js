import { describe, expect, it } from 'vitest';
import { __setPreviewDb, buildPreview } from '../api/og.js';
import { findStops, planCode, planDays, readPlanCode } from '../src/lib/planLink.js';
import { planOf } from '../src/app/ask/localAnswer.js';
import { planText, planUrl } from '../src/app/plan/sharePlan.js';

const A = 'Ab3dE9xQmN2pRsTuVwXy';
const t = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
const thing = (key, title, time) => ({ key, title, venue: 'The Hall', when: new Date('2027-01-09T00:00:00'), timeLabel: time, price: 349 });

describe('a plan’s link', () => {
    it('goes there and back, with long ids cut short', () => {
        const code = planCode([`listing:${A}`, 'show:sale-1', 'guestlist:g1', 'campaign:c1']);
        expect(code).toBe('sAb3dE9xQ.tsale-1.gg1');
        const things = [{ key: 'show:sale-1' }, { key: `listing:${A}` }, { key: `show:${A}` }];
        expect(findStops(readPlanCode(code), things).map(x => x.key)).toEqual([`listing:${A}`, 'show:sale-1']);
    });

    it('leaves out what it can’t read', () => {
        expect(readPlanCode('zzz.s../x.s.sok.sok')).toEqual([{ kind: 'listing', id: 'ok' }]);
        expect(readPlanCode('')).toEqual([]);
    });

    it('says when it is', () => {
        expect(planDays(['2027-01-09', '2027-01-09'])).toBe('Saturday 9 January');
        expect(planDays(['2027-01-10', '2027-01-09'])).toBe('Sat 9 to Sun 10 January');
        expect(planDays(['2027-01-31', '2027-02-01'])).toBe('Sun 31 Jan to Mon 1 Feb');
        expect(planDays(['', null])).toBe('');
    });

    it('shares the stops and a newbi.live link to the plan, not the app’s home', () => {
        const plan = planOf(t, [{ thing: thing('show:b', 'Second', '9 PM') }, { thing: thing(`listing:${A}`, 'First', '6:30 PM') }]);
        expect(planUrl(plan, 'app.newbi.live')).toBe('https://newbi.live/plan/sAb3dE9xQ.tb');
        expect(planText(t, plan)).toBe('Here’s a plan for Saturday 9 January. Are you in?\n\n6:30 PM · First, The Hall\n9:00 PM · Second, The Hall\n\nFrom ₹698 each');
    });
});

describe('a plan’s preview', () => {
    const LISTING = { title: 'First', venue: 'The Hall', date: '2099-01-10', time: '20:00', status: 'live', image: 'https://x.test/a.jpg' };
    const rows = { show_listings: { [A]: LISTING, draft1: { ...LISTING, title: 'Secret', status: 'draft' } }, upcoming_events: { b: { title: 'Second', venue: 'Club', date: '2099-01-10', time: '21:00' }, old: { title: 'Over', date: '2020-01-01' } } };
    const snap = (id, d) => ({ id, exists: Boolean(d), data: () => d });
    const db = { collection: (c) => {
        const q = (min = '') => ({ where: (_, op, v) => q(op === '>=' ? v : min), limit: () => q(min), get: async () => ({ docs: Object.entries(rows[c] || {}).filter(([id]) => id.startsWith(min)).map(([id, d]) => snap(id, d)) }) });
        return { ...q(), doc: (id) => ({ get: async () => snap(id, rows[c]?.[id]) }) };
    } };
    const see = (id) => { __setPreviewDb(db); return buildPreview({ host: 'app.newbi.live', query: { route: 'plan', id }, url: `/plan/${id}`, userAgent: 'WhatsApp/2' }); };

    it('names the day and the shows, with a picture', async () => {
        const p = await see('tb.sAb3dE9xQ');
        expect(p.title).toContain('A plan for Saturday 10 January');
        expect(p.description).toBe('First at The Hall · Second at Club');
        expect(p.image.url).toBe('https://x.test/a.jpg');
    });

    it('never names a draft or a show that is over', async () => {
        const p = await see('sdraft1.told');
        expect(p.title).toContain('A plan for a night out');
        expect(JSON.stringify(p)).not.toMatch(/Secret|Over/);
    });
});
