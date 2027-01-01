import { describe, expect, it } from 'vitest';
import { __setPreviewDb, buildPreview } from '../api/og.js';
import { canShareTask, programShare, taskShare } from '../src/app/campus/share.js';
import { FakeFirestore } from './helpers/fakeFirestore.js';

const task = { id: 't1', title: 'Write a guide to open mics', points: 100, extra: '', ends: '2027-02-10', left: null, ambassadors: false };

describe('sharing on Campus', () => {
    it('links to the task itself, with what it gives', () => {
        const s = taskShare(task);
        expect(s.url).toBe('https://app.newbi.live/campus?task=t1');
        expect(s.text).toContain('Write a guide to open mics · +100 NB points · ends 10 Feb');
    });

    it('links to a programme’s public page', () => {
        const s = programShare({ id: 'p1', brand: 'Fizz', gets: '₹2,000 a month', closes: '2027-02-10' });
        expect(s.url).toBe('https://app.newbi.live/campus/apply/p1');
        expect(s.text).toContain('₹2,000 a month · apply by 10 Feb');
    });

    it('offers no share for an ambassadors-only or a full task', () => {
        expect(canShareTask(task)).toBe(true);
        expect(canShareTask({ ...task, left: 3 })).toBe(true);
        expect(canShareTask({ ...task, left: 0 })).toBe(false);
        expect(canShareTask({ ...task, ambassadors: true })).toBe(false);
    });

    it('previews a live task by name, and keeps the steps and a brand’s own tasks out', async () => {
        const db = new FakeFirestore();
        __setPreviewDb(db);
        await db.collection('campus_tasks').doc('t1').set({ status: 'live', title: task.title, points: 100, ends: task.ends, steps: ['SECRET step'] });
        await db.collection('campus_tasks').doc('t2').set({ status: 'live', title: 'For Fizz only', program: 'p1', ends: task.ends });
        await db.collection('campus_tasks').doc('t3').set({ status: 'draft', title: 'Not out yet', ends: task.ends });
        const see = (id) => buildPreview({ host: 'app.newbi.live', query: { route: 'campus', ...(id ? { task: id } : {}) }, url: '/campus', userAgent: 'WhatsApp/2' });
        const one = await see('t1');
        expect(one.title).toContain(task.title);
        expect(one.description).toContain('+100 NB points · Ends 10 Feb');
        expect(one.url).toBe('https://app.newbi.live/campus?task=t1');
        expect(JSON.stringify(one)).not.toContain('SECRET');
        const plain = await see();
        expect((await see('t2')).title).toBe(plain.title);
        expect((await see('t3')).title).toBe(plain.title);
    });
});
