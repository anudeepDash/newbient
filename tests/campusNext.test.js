import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { clearNext, nextPath, readNext, saveNext, saveNextTask } from '../src/app/campus/nextProgram.js';

const TODAY = '2027-01-02';

describe('what they came for before verifying', () => {
    beforeEach(() => {
        const kept = new Map();
        vi.stubGlobal('window', { localStorage: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) } });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('leads back to the task, or the programme with its questions open', () => {
        saveNextTask({ id: 't1', title: 'A guide', ends: '2027-01-10' });
        expect(nextPath(readNext(TODAY))).toBe('/campus?task=t1');
        saveNext({ id: 'p1', title: 'Fizz', closes: '2027-01-10' });
        expect(nextPath(readNext(TODAY))).toBe('/campus/apply/p1?apply=1');
    });

    it('reads one saved before tasks were kept as a programme', () => {
        window.localStorage.setItem('nb-campus-next', JSON.stringify({ id: 'p1', title: 'Fizz', closes: '2027-01-10' }));
        expect(readNext(TODAY).kind).toBe('program');
    });

    it('goes to Campus once it has ended, or when there was nothing', () => {
        saveNextTask({ id: 't1', title: 'A guide', ends: '2027-01-01' });
        expect(nextPath(readNext(TODAY))).toBe('/campus');
        expect(nextPath(readNext(TODAY))).toBe('/campus');
    });

    it('looking at another programme doesn’t forget the task', () => {
        saveNextTask({ id: 't1', title: 'A guide', ends: '2027-01-10' });
        clearNext('p1');
        expect(readNext(TODAY)?.id).toBe('t1');
        clearNext('t1');
        expect(readNext(TODAY)).toBe(null);
    });
});
