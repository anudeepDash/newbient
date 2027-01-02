import { describe, it, expect } from 'vitest';
import { daysBefore, earnedSince, istDay, liveStreak, pointsPeople, rankPoints } from '../src/lib/pointsBoard.js';

const today = '2027-01-03';
const balances = [
    { uid: 'a', balance: 50, earned: 120, streak: { current: 4, best: 9, lastDay: '2027-01-02' } },
    { uid: 'b', balance: 200, earned: 200, streak: { current: 7, best: 7, lastDay: '2026-12-20' } },
    { uid: 'c', balance: 120, earned: 120, streak: { current: 6, best: 6, lastDay: today } },
    { uid: 'd', balance: 10, earned: 10, streak: null },
    { uid: 'e', balance: 0, earned: 0 },
];

describe('NB points leaderboard', () => {
    it('ranks by points earned, not what is left, and shares a rank on a tie', () => {
        expect(rankPoints({ balances, today }).map(r => [r.uid, r.rank, r.points])).toEqual([['b', 1, 200], ['c', 2, 120], ['a', 2, 120], ['d', 4, 10], ['e', 0, 0]]);
    });

    it('counts a streak only while it can still go on', () => {
        expect(balances.map(b => liveStreak(b.streak, today))).toEqual([4, 0, 6, 0, 0]);
    });

    it('adds up a period by India days, today included', () => {
        const ledger = [
            { uid: 'a', delta: 10, day: today }, { uid: 'a', delta: 50, day: '2026-12-28' }, { uid: 'a', delta: 99, day: '2026-12-27' },
            { uid: 'd', delta: 10, day: today }, { uid: 'd', delta: -5, day: today },
        ];
        const sums = earnedSince(ledger, 7, today);
        expect([...sums]).toEqual([['a', 60], ['d', 10]]);
        expect(rankPoints({ balances, sums, today }).filter(r => r.rank).map(r => r.uid)).toEqual(['a', 'd']);
        expect(daysBefore('2027-01-01', 1)).toBe('2026-12-31');
        expect(istDay(new Date('2027-01-02T19:00:00Z'))).toBe(today);
    });

    it('lists members with no points last, unranked, and leaves out merged accounts', () => {
        const people = pointsPeople([{ id: 'd', displayName: 'Dia' }, { id: 'y', displayName: 'Yash' }, { id: 'x', displayName: 'Xena' }, { id: 'old', displayName: 'Old', mergedInto: 'd' }], [{ id: 'form-only', name: 'No account' }]);
        expect(rankPoints({ balances: balances.slice(3, 4), people, today }).map(r => [r.name, r.rank, r.points])).toEqual([['Dia', 1, 10], ['Xena', 0, 0], ['Yash', 0, 0]]);
    });

    it('names people from their account, or their creator profile', () => {
        const people = pointsPeople([{ id: 'a', displayName: 'UNNAMED_MEMBER', phoneNumber: '+91' }, { id: 'b', displayName: 'Bea' }], [{ id: 'a', name: 'Asha', profileStatus: 'approved' }]);
        expect(people.get('a')).toMatchObject({ name: 'Asha', phone: '+91', isCreator: true });
        expect(people.get('b').name).toBe('Bea');
    });
});
