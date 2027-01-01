import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { handleNbAction, nextStreak, dayBefore, mergeNbPoints, DAILY_POINTS, WEEK_BONUS } from '../api/_lib/nbPoints.js';
import { noteClaimed, noteDue, noteShown } from '../src/app/rewards/noteTiming.js';

let db;
// 9 PM IST on a day: '2026-12-08' → 15:30 UTC.
const ist = (day, time = '15:30:00') => new Date(`${day}T${time}Z`);

const claim = async (day, { uid = 'u1', time } = {}) => {
    const res = fakeRes();
    await handleNbAction(fakeReq({ body: { action: 'nb-streak-claim' } }), res, { db, token: { uid }, now: () => ist(day, time) });
    return res;
};

beforeEach(() => {
    db = new FakeFirestore({
        'site_settings/general': { creatorWelcomePoints: 100 },
        'creators/c1': { uid: 'c1', profileStatus: 'approved' },
        'creators/c2': { uid: 'c2', profileStatus: 'pending' },
    });
    setDbForTests(db);
});
afterEach(() => setDbForTests(null));

describe('nextStreak', () => {
    it('counts days in a row and starts again after a missed day', () => {
        expect(dayBefore('2026-03-01')).toBe('2026-02-28');
        expect(nextStreak({}, '2026-12-08').streak.current).toBe(1);
        expect(nextStreak({ current: 4, best: 4, lastDay: '2026-12-07' }, '2026-12-08').streak).toEqual({ current: 5, best: 5, lastDay: '2026-12-08' });
        expect(nextStreak({ current: 4, best: 9, lastDay: '2026-12-05' }, '2026-12-08').streak).toEqual({ current: 1, best: 9, lastDay: '2026-12-08' });
        expect(nextStreak({ current: 4, lastDay: '2026-12-08' }, '2026-12-08').already).toBe(true);
    });

    it('adds the bonus on every 7th day', () => {
        expect(nextStreak({ current: 6, lastDay: '2026-12-07' }, '2026-12-08').bonus).toBe(WEEK_BONUS);
        expect(nextStreak({ current: 13, lastDay: '2026-12-07' }, '2026-12-08').bonus).toBe(WEEK_BONUS);
        expect(nextStreak({ current: 7, lastDay: '2026-12-07' }, '2026-12-08').bonus).toBe(0);
    });
});

describe('claiming the daily streak', () => {
    it('needs a sign-in and a POST', async () => {
        const res = fakeRes();
        await handleNbAction(fakeReq({}), res, { db, token: null });
        expect(res.statusCode).toBe(401);
        const get = fakeRes();
        await handleNbAction(fakeReq({ method: 'GET' }), get, { db, token: { uid: 'u1' } });
        expect(get.statusCode).toBe(405);
    });

    it('pays once a day and writes a ledger line', async () => {
        const first = await claim('2026-12-08');
        expect(first.body).toMatchObject({ success: true, claimed: true, gained: DAILY_POINTS, balance: DAILY_POINTS, streak: { current: 1, best: 1, lastDay: '2026-12-08' } });
        const again = await claim('2026-12-08', { time: '17:00:00' });
        expect(again.body).toMatchObject({ claimed: false, gained: 0, balance: DAILY_POINTS });
        expect(Object.keys(db.dump('nb_ledger'))).toHaveLength(1);
        expect(Object.values(db.dump('nb_ledger'))[0]).toMatchObject({ uid: 'u1', delta: DAILY_POINTS, source: 'daily-streak', day: '2026-12-08' });
    });

    it('uses the India day: 11 PM IST and 1 AM IST the next day are two days', async () => {
        await claim('2026-12-08', { time: '17:30:00' }); // 11 PM IST on the 8th
        const next = await claim('2026-12-08', { time: '19:30:00' }); // 1 AM IST on the 9th
        expect(next.body).toMatchObject({ claimed: true, streak: { current: 2 } });
    });

    it('builds a week and pays the bonus, then restarts after a gap', async () => {
        const days = ['01', '02', '03', '04', '05', '06', '07'].map(d => `2026-12-${d}`);
        let last;
        for (const d of days) last = await claim(d);
        expect(last.body).toMatchObject({ gained: DAILY_POINTS + WEEK_BONUS, bonus: WEEK_BONUS, streak: { current: 7, best: 7 } });
        expect(last.body.balance).toBe(7 * DAILY_POINTS + WEEK_BONUS);
        const gap = await claim('2026-12-09');
        expect(gap.body.streak).toEqual({ current: 1, best: 7, lastDay: '2026-12-09' });
    });

    it('moves an approved creator’s welcome points in once', async () => {
        const first = await claim('2026-12-08', { uid: 'c1' });
        expect(first.body).toMatchObject({ gained: DAILY_POINTS + 100, welcome: 100, balance: DAILY_POINTS + 100 });
        const second = await claim('2026-12-09', { uid: 'c1' });
        expect(second.body).toMatchObject({ gained: DAILY_POINTS, welcome: 0, balance: 2 * DAILY_POINTS + 100 });
    });

    it('gives welcome points only once the creator is approved', async () => {
        expect((await claim('2026-12-08', { uid: 'c2' })).body.welcome).toBe(0);
        db.store.set('creators/c2', { uid: 'c2', profileStatus: 'approved' });
        expect((await claim('2026-12-09', { uid: 'c2' })).body.welcome).toBe(100);
    });
});

describe('merging accounts', () => {
    it('adds the balances up and keeps the latest streak', async () => {
        await claim('2026-12-07', { uid: 'a' });
        await claim('2026-12-08', { uid: 'a' });
        await claim('2026-12-05', { uid: 'b' });
        const moved = await mergeNbPoints(db, 'b', 'a');
        expect(moved).toBe(DAILY_POINTS);
        const kept = db.dump('nb_balances').a;
        expect(kept.balance).toBe(3 * DAILY_POINTS);
        expect(kept.streak).toMatchObject({ current: 2, lastDay: '2026-12-08' });
        expect(db.dump('nb_balances').b).toBeUndefined();
        expect(Object.values(db.dump('nb_ledger')).every(l => l.uid === 'a')).toBe(true);
    });
});

describe('the once-a-day streak note', () => {
    const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

    it('shows once a day, for each account', () => {
        const s = storage();
        expect(noteDue(s, 'u1', '2027-01-01')).toBe(true);
        noteShown(s, 'u1', '2027-01-01');
        expect(noteDue(s, 'u1', '2027-01-01')).toBe(false);
        expect(noteDue(s, 'u2', '2027-01-01')).toBe(true);
        expect(noteDue(s, 'u1', '2027-01-02')).toBe(true);
    });

    it('goes weekly after three ignored days, and daily again after a claim', () => {
        const s = storage();
        ['2027-01-01', '2027-01-02', '2027-01-03'].forEach(d => noteShown(s, 'u1', d));
        expect(noteDue(s, 'u1', '2027-01-04')).toBe(false);
        expect(noteDue(s, 'u1', '2027-01-10')).toBe(true);
        noteClaimed(s, 'u1');
        expect(noteDue(s, 'u1', '2027-01-04')).toBe(true);
    });
});
