import { describe, it, expect } from 'vitest';
import { askChange, askFound, askHeadline, askHighlights, askSeries, askSteps } from '../src/lib/askReportWords.js';

const day = (i) => new Date(Date.UTC(2027, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const report = (extra = {}) => ({
    totals: { asked: 110, off: 10, missed: 13 }, taps: { open: 40, book: 3, 'tap-going': 2 },
    series: Array.from({ length: 30 }, (_, i) => ({ day: day(i), asked: 2, off: 0 })), hours: Array.from({ length: 24 }, (_, hour) => ({ hour, n: hour === 20 || hour === 21 ? 30 : 1 })),
    types: [{ name: 'Techno', n: 20 }, { name: 'Comedy', n: 9 }], cities: [{ name: 'Mumbai', n: 50 }], when: [{ name: 'This weekend', n: 30 }, { name: 'Tonight', n: 10 }], budgets: [{ name: 'Up to ₹1,000', n: 2 }], ...extra,
});

describe('the Ask Newbi report in words', () => {
    it('says how much was found, leaving misuse out of it', () => {
        expect(askFound(report())).toEqual({ about: 100, found: 87, share: 87 });
        expect(askHeadline(report())).toBe('People asked 100 questions. Newbi had something for 87% of them.');
        expect(askHeadline(report({ totals: { asked: 1, off: 0, missed: 0 } }))).toBe('People asked 1 question, and Newbi had something for nearly all of them.');
        expect(askHeadline(report({ totals: { asked: 3, off: 3, missed: 0 } }))).toBe('No questions about Newbi in this stretch yet.');
    });
    it('follows people from asking to doing something', () => {
        expect(askSteps(report()).map(s => [s.value, s.hint])).toEqual([[100, 'The start'], [87, '87% of questions'], [40, '1 in every 2'], [5, '1 in every 8']]);
        expect(askSteps(report({ taps: {} })).map(s => s.hint).slice(2)).toEqual(['None yet', 'None yet']);
        expect(askSteps(report({ taps: { open: 174 } }))[2].hint).toBe('2.0 for each');
    });
    it('only points out what has enough behind it', () => {
        const ids = askHighlights(report()).map(h => h.id);
        expect(ids).toEqual(['type', 'city', 'when', 'hour']);
        expect(askHighlights(report())[3].title).toMatch(/^Busiest from (7|8) pm/);
        expect(askHighlights(report({ types: [{ name: 'Techno', n: 1 }], cities: [], when: [], hours: [] }))).toEqual([]);
    });
    it('groups a long stretch by week, losing nothing', () => {
        expect(askSeries(report()).unit).toBe('day');
        const long = askSeries(report({ series: Array.from({ length: 90 }, (_, i) => ({ day: day(i), asked: 1 })) }));
        expect(long.unit).toBe('week');
        expect(long.points.reduce((n, p) => n + p.value, 0)).toBe(90);
        expect(long.points[long.points.length - 1]).toMatchObject({ end: day(89), value: 7 });
    });
    it('compares only when there is something to compare with', () => {
        expect([askChange(120, 100), askChange(5, 0), askChange(1.5, null)]).toEqual([20, undefined, undefined]);
    });
});
