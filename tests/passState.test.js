import { describe, expect, it } from 'vitest';
import { nextPassDay, passIsOver, passIsUsed } from '../src/app/passes/passState';

const at = (s) => new Date(s);
const season = { days: ['2026-12-19', '2026-12-20'], event: { date: '2026-12-19', lastDate: '2026-12-20' } };

describe('a used pass', () => {
    it('is off once scanned, and on while it is not', () => {
        expect(passIsUsed({ status: 'checked_in' })).toBe(true);
        expect(passIsUsed({ status: 'issued' })).toBe(false);
    });
    it('comes back the next day on a pass for several days, even from a saved copy', () => {
        const pass = { ...season, status: 'checked_in', checkedInAt: at('2026-12-19T19:00:00').toISOString() };
        expect(passIsUsed(pass, at('2026-12-19T21:00:00'))).toBe(true);
        expect(nextPassDay(pass, at('2026-12-19T21:00:00'))).toBe('Sun 20 Dec');
        expect(passIsUsed(pass, at('2026-12-20T17:00:00'))).toBe(false);
        expect(nextPassDay(pass, at('2026-12-20T17:00:00'))).toBe(null);
    });
});

describe('a show that is over', () => {
    it('keeps the QR code through the last night, then switches it off', () => {
        expect(passIsOver(season, at('2026-12-20T23:30:00'))).toBe(false);
        expect(passIsOver(season, at('2026-12-21T02:00:00'))).toBe(false);
        expect(passIsOver(season, at('2026-12-21T13:00:00'))).toBe(true);
    });
    it('waits longer when the last day is not known', () => {
        const event = { date: '2026-12-19' };
        expect(passIsOver({ event }, at('2026-12-20T18:00:00'))).toBe(false);
        expect(passIsOver({ event }, at('2026-12-23T18:00:00'))).toBe(true);
        expect(passIsOver({ event, entryLabel: 'Day 2' }, at('2026-12-23T18:00:00'))).toBe(false);
        expect(passIsOver({ event: {} }, at('2026-12-23T18:00:00'))).toBe(false);
    });
});
