import { describe, it, expect } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { moveTaste, readTaste, saveTaste } from '../api/_lib/showTaste.js';

/* What Home learns is kept with the account: only after they've been told, and gone when they say no. */
const item = (key, extra = {}) => ({ key, title: key, genre: 'Techno', lineup: ['A.R. Test'], ...extra });
const score = (t) => t.tags['type:Techno']?.[0];

describe('what Home learns, kept with the account', () => {
    it('is on by default, but learns nothing before they’ve been told', async () => {
        const db = new FakeFirestore();
        expect(await readTaste(db, 'u')).toEqual({ on: true, told: false, tags: {}, seen: {} });
        expect(score(await saveTaste(db, 'u', { opened: [item('a')] }))).toBeUndefined();
        await saveTaste(db, 'u', { told: true });
        await saveTaste(db, 'u', { opened: [item('a'), item('a'), item('b')] });
        const again = await readTaste(db, 'u');
        expect(score(again)).toBe(2);
        expect(again.tags['artist:a.r. test'][0]).toBe(2);
    });

    it('deletes what it learned when turned off or cleared, and learns nothing while off', async () => {
        const db = new FakeFirestore();
        await saveTaste(db, 'u', { told: true });
        await saveTaste(db, 'u', { opened: [item('a')] });
        expect(await saveTaste(db, 'u', { forget: true })).toEqual({ on: true, told: true, tags: {}, seen: {} });
        await saveTaste(db, 'u', { opened: [item('a')] });
        await saveTaste(db, 'u', { on: false });
        await saveTaste(db, 'u', { opened: [item('b')] });
        expect(await readTaste(db, 'u')).toEqual({ on: false, told: true, tags: {}, seen: {} });
    });

    it('ignores junk and caps what one call can add', async () => {
        const db = new FakeFirestore();
        await saveTaste(db, 'u', { told: true });
        const t = await saveTaste(db, 'u', { opened: [null, 7, { title: { x: 1 } }, ...Array.from({ length: 50 }, (_, i) => item(`k${i}`))] });
        expect(score(t)).toBe(17);
    });

    it('comes along when two accounts merge, and an off on either stays off', async () => {
        const db = new FakeFirestore();
        for (const u of ['old', 'new']) { await saveTaste(db, u, { told: true }); await saveTaste(db, u, { opened: [item(u)] }); }
        await moveTaste(db, 'old', 'new');
        expect(score(await readTaste(db, 'new'))).toBeCloseTo(2, 1);
        expect(db.store.has('show_taste/old')).toBe(false);
        await saveTaste(db, 'third', { on: false });
        await moveTaste(db, 'third', 'new');
        expect(await readTaste(db, 'new')).toMatchObject({ on: false, tags: {} });
    });
});
