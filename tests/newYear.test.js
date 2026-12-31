import { describe, it, expect } from 'vitest';
import { canPlayOn, hasPlayed, markPlayed, newYearFor } from '../src/app/newyear/season.js';

describe('New Year celebration', () => {
    it('is on from 1 to 7 January only', () => {
        expect(newYearFor(new Date(2026, 11, 31, 23, 59))).toBe(null);
        expect(newYearFor(new Date(2027, 0, 1))).toBe(2027);
        expect(newYearFor(new Date(2027, 0, 7, 23, 59))).toBe(2027);
        expect(newYearFor(new Date(2027, 0, 8))).toBe(null);
    });
    it('plays by itself once a year on a device', () => {
        const kept = new Map();
        const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
        expect(hasPlayed(storage, 2027)).toBe(false);
        markPlayed(storage, 2027);
        expect(hasPlayed(storage, 2027)).toBe(true);
        expect(hasPlayed(storage, 2028)).toBe(false);
    });
    it('starts by itself on the tabs, never on a ticket, form or payment page', () => {
        const tabs = ['/', '/explore', '/creator'];
        expect(['/', '/explore/'].every(p => canPlayOn(p, tabs))).toBe(true);
        expect(['/tickets/a', '/pay/t/a', '/creator/apply'].some(p => canPlayOn(p, tabs))).toBe(false);
    });
});
