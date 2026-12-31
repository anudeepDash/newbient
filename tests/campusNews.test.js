import { beforeEach, describe, expect, it } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { runCampusNews } from '../api/_lib/campusNews.js';
import { EVENTS } from '../api/_lib/notify.js';
import { moduleForPath } from '../src/app/modules.js';
import { newsFor, newsMessage } from '../src/lib/campusNews.js';

const NOW = Date.parse('2027-01-05T06:00:00Z'); // 11:30 in India
const HOUR = 3600000;
const DAY = 24 * HOUR;
const iso = (ms) => new Date(ms).toISOString();
const student = (extra = {}) => ({ status: 'verified', until: '2027-12-31', city: 'Delhi', verifiedAt: iso(NOW - 10 * DAY), ...extra });
const task = (extra = {}) => ({ status: 'live', title: 'Try Fizz', points: 50, ends: '2027-01-20', city: '', liveAt: iso(NOW - 2 * HOUR), ...extra });
const program = (extra = {}) => ({ status: 'live', brand: 'Fizz', gets: '₹2,000 a month', places: 5, picked: 0, city: '', closes: '2027-01-15', starts: '2027-01-20', ends: '2027-03-01', liveAt: iso(NOW - 2 * HOUR), ...extra });

describe('links in notifications', () => {
    it('open the app’s own page for everything Campus sends', () => {
        for (const [path, id] of [['/campus', 'campus'], ['/campus/badges', 'campus'], ['/campus/certificate/x', 'campus'], ['/shows/x', 'explore'], ['/creator/referrals', 'creator']]) expect(moduleForPath(path)?.id).toBe(id);
        expect(moduleForPath('/contact')).toBe(null);
    });
});

describe('Campus news', () => {
    let db; let sent; let rung;
    beforeEach(() => { db = new FakeFirestore({ 'campus_students/riya': student() }); sent = []; rung = []; });
    const run = (at = NOW, extra = {}) => runCampusNews(db, { now: at, deadline: Date.now() + 5000, tell: async (event, uid, d) => { sent.push({ event, uid, ...d }); }, ringTeam: async (_, ...a) => { rung.push(a); }, ...extra });

    it('sends one a day, naming what matters most and counting the rest', async () => {
        db.store.set('campus_tasks/a', task()); db.store.set('campus_tasks/b', task({ title: 'Other', points: 90 }));
        db.store.set('campus_programs/p', program({ closes: '2027-01-05' }));
        await run();
        expect(sent).toEqual([expect.objectContaining({ event: 'campus-news', uid: 'riya', title: 'Last day: Fizz ambassadors', link: '/campus?brand=p', more: 'And 2 more things in Campus.' })]);
        await run(NOW + HOUR);
        db.store.set('campus_tasks/c', task({ title: 'Later', liveAt: iso(NOW) }));
        await run(NOW + 3 * HOUR);
        expect(sent).toHaveLength(1);
        // The next day: only what they haven't been told.
        await run(NOW + DAY);
        expect(sent[1]).toMatchObject({ title: 'New task in Campus', body: 'Later · 50 NB points', more: '' });
    });
    it('keeps to the daytime, and waits for a batch to settle', async () => {
        db.store.set('campus_tasks/a', task());
        expect((await run(Date.parse('2027-01-05T16:00:00Z'))).skipped).toBe('hours');
        expect((await run(Date.parse('2027-01-05T03:00:00Z'))).skipped).toBe('hours');
        db.store.set('campus_tasks/a', task({ liveAt: iso(NOW - 60000) }));
        await run();
        expect(sent).toEqual([]);
        await run(NOW + HOUR);
        expect(sent).toHaveLength(1);
    });
    it('leaves out what isn’t for them: done, far away, full, from before they joined, or someone else’s brand', async () => {
        db.store.set('campus_tasks/done', task()); db.store.set('campus_entries/done_riya', { task: 'done', uid: 'riya', status: 'sent' });
        db.store.set('campus_tasks/far', task({ city: 'Chennai' }));
        db.store.set('campus_tasks/full', task({ places: 2, taken: 2 }));
        db.store.set('campus_tasks/old', task({ liveAt: iso(NOW - 2 * DAY) }));
        db.store.set('campus_students/riya', student({ verifiedAt: iso(NOW - DAY) }));
        db.store.set('campus_programs/p', program()); db.store.set('campus_ambassadors/p_riya', { program: 'p', uid: 'riya', status: 'sent' });
        db.store.set('campus_programs/q', program({ closes: '2027-01-02' }));
        db.store.set('campus_tasks/theirs', task({ program: 'q', ends: '2027-01-06' }));
        await run();
        expect(sent).toEqual([]);
        db.store.set('campus_ambassadors/q_riya', { program: 'q', uid: 'riya', status: 'picked' });
        db.store.set('campus_config/news', {});
        await run();
        expect(sent[0]).toMatchObject({ title: 'This task ends tomorrow', link: '/campus?task=theirs' });
    });
    it('respects the switch, an ended year, and someone who left', async () => {
        db.store.set('campus_tasks/a', task());
        db.store.set('campus_students/riya', student({ alerts: false }));
        db.store.set('campus_students/old', student({ until: '2027-01-01' }));
        await run();
        expect(sent).toEqual([]);
        expect(db.store.get('campus_students/riya').news).toBeUndefined();
    });
    it('tells of student prices, shows for students, and when to verify again', async () => {
        const show = { status: 'live', title: 'Nightshift', date: '2027-02-01', city: 'Delhi', liveAt: iso(NOW - HOUR), priceFrom: 799 };
        db.store.set('show_listings/a', { ...show, campus: true });
        db.store.set('show_listings/b', show);
        db.store.set('campus_students/riya', student({ until: '2027-01-15' }));
        await run();
        expect(sent[0]).toMatchObject({ title: 'For students: Nightshift', more: 'And 1 more thing in Campus.' });
        db.store.set('show_listings/b', { ...show, student: { price: 499, code: 'X' } });
        await run(NOW + DAY);
        expect(sent[1]).toMatchObject({ title: 'Student price: Nightshift', body: '₹499 · usually ₹799 · Delhi', link: '/shows/b' });
        expect(JSON.stringify(sent)).not.toContain('"X"');
    });
    it('doesn’t read every student again when nothing changed, and picks up where it stopped', async () => {
        db.store.set('campus_tasks/a', task());
        expect((await run(NOW, { deadline: 0 })).finished).toBe(false);
        expect((await run()).told).toBe(1);
        expect((await run(NOW + HOUR)).skipped).toBe('same');
    });
    it('nudges the team once a day when something has waited', async () => {
        db.store.set('campus_entries/x', { task: 'z', uid: 'aman', status: 'sent', at: iso(NOW - 2 * DAY) });
        await run(); await run(NOW + HOUR);
        expect(rung).toEqual([['Someone has waited a day in Campus', expect.any(String)]]);
    });
    it('fits a phone’s notification', () => {
        const long = newsMessage(newsFor([{ kind: 'price', key: 'k', id: 'x', title: 'A very long show name that goes on and on and on for ever', price: 499, was: 799, city: 'Delhi' }]), { today: '2027-01-05' });
        expect(EVENTS['campus-news'].push(long).title.length).toBeLessThanOrEqual(60);
        expect(EVENTS['campus-news'].inApp({ ...long, more: 'And 1 more thing in Campus.' }).message).toBe('₹499 · usually ₹799 · Delhi. And 1 more thing in Campus.');
        expect(newsFor([])).toBe(null);
    });
});
