import { describe, expect, it } from 'vitest';
import { CAMPUS_BADGES, CAMPUS_FAMILIES, campusBadges } from '../src/lib/campusBadges.js';
import { byRarity, nextBadge } from '../src/lib/creator/achievements.js';

const ids = (x) => campusBadges(x).filter(b => b.earned).map(b => b.id);
const late = { done: 0, prices: 0, applied: 0, since: '2027-05-01T00:00:00Z' };

describe('Campus badges', () => {
    it('start with one, and nothing before Campus has loaded', () => {
        expect(campusBadges({})).toEqual([]);
        expect(ids({ stats: late })).toEqual(['enrolled']);
    });
    it('follow tasks, prices, shows, streaks and the photo', () => {
        const got = ids({ stats: { ...late, done: 5, prices: 1 }, hasPhoto: true, streak: { best: 9, current: 1 }, attended: 1 });
        expect(got).toEqual(expect.arrayContaining(['first_submission', 'on_a_roll', 'student_rate', 'picture_day', 'full_attendance', 'front_row']));
        for (const id of ['topper', 'never_bunks', 'night_owl', 'show_off']) expect(got).not.toContain(id);
        expect(campusBadges({ stats: { ...late, done: 5 } }).find(b => b.id === 'topper')).toMatchObject({ value: 5, target: 15, earned: false });
    });
    it('follow brands from putting a hand up to finishing three', () => {
        expect(ids({ stats: { ...late, applied: 1 } })).toEqual(['enrolled', 'hand_up']);
        const on = { over: false }; const over = { over: true };
        expect(ids({ stats: late, brands: [on] })).toEqual(['enrolled', 'hand_up', 'face_of']);
        expect(ids({ stats: late, brands: [over] })).toContain('full_term');
        expect(ids({ stats: late, brands: [over, over, over] })).toContain('campus_icon');
    });
    it('give the first batch theirs, and keep it a secret from everyone else', () => {
        expect(ids({ stats: { ...late, since: '2027-01-31T10:00:00Z' } })).toContain('first_batch');
        expect(ids({ stats: { ...late, since: null } })).not.toContain('first_batch');
        const locked = campusBadges({ stats: late });
        expect(locked.find(b => b.id === 'first_batch').secret).toBe(true);
        expect(nextBadge(locked).secret).toBeFalsy();
    });
    it('count the others for Show-off, and work with the creator medals', () => {
        const all = campusBadges({ stats: { done: 5, prices: 1, applied: 1, since: late.since }, brands: [{ over: true }], hasPhoto: true });
        expect(all.find(b => b.id === 'show_off')).toMatchObject({ earned: true, value: 8 });
        expect([...all].filter(b => b.earned).sort(byRarity)[0].tier).toBe('gold');
        expect(new Set(CAMPUS_BADGES.map(b => b.id)).size).toBe(CAMPUS_BADGES.length);
        for (const b of CAMPUS_BADGES) expect(CAMPUS_FAMILIES.some(f => f.id === b.set && f.art === b.family)).toBe(true);
        expect(CAMPUS_BADGES.filter(b => !b.todo).map(b => b.id)).toEqual(['enrolled', 'show_off', 'first_batch']);
    });
});
