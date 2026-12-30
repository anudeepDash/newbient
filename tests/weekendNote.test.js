import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { handleWeekendNoteAction, lineFor, pickFor, savePicks, weekendOf } from '../api/_lib/weekendNote.js';
import { setApprovedTemplatesForTests } from '../api/_lib/whatsapp.js';
import { runQueue } from '../api/_lib/outreachQueue.js';
import { contactIdFor } from '../api/_lib/outreachThreads.js';
import { TEMPLATES } from '../scripts/submit-wa-templates.mjs';

// CRON_SECRET: the send is handed to the worker (a stubbed fetch), so nothing is sent from here.
const ENV = { WHATSAPP_ACCESS_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', CRON_SECRET: 'test' };

describe('The weekend note', () => {
    let db;
    beforeEach(async () => {
        vi.useFakeTimers({ now: new Date('2026-12-31T06:00:00Z'), toFake: ['Date'] }); // a Thursday
        vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('nothing may leave the tests'); }));
        Object.entries(ENV).forEach(([k, v]) => vi.stubEnv(k, v));
        setApprovedTemplatesForTests(['weekend_note_1', 'weekend_note_2', 'weekend_note_3']);
        db = new FakeFirestore();
        const show = (id, d) => db.collection('show_listings').doc(id).set({ status: 'live', date: '2027-01-02', venue: 'The Warehouse', city: 'Delhi', priceFrom: 799, type: 'Hip-hop', going: 0, ...d });
        await show('hip', { title: 'Nightshift' });
        await show('fun', { title: 'Laugh Riot', type: 'Comedy', city: 'Gurugram' });
        await show('blr', { title: 'Indie Night', type: 'Indie', city: 'Bangalore' });
        await show('gone', { title: 'Full House', soldOut: true });
        await show('later', { title: 'Next Month', date: '2027-02-02' });
        await show('draft', { title: 'Not Yet', status: 'draft' });
        const user = (id, n, d) => db.collection('users').doc(id).set({ name: `${id[0].toUpperCase()}${id.slice(1)} Test`, phone: `+9190000000${n}`, phoneVerified: true, showPicks: { city: 'Delhi', types: [], note: true }, ...d });
        await user('riya', '01', { showPicks: { city: 'Delhi NCR', types: ['Hip-hop'], note: true } });
        await user('aman', '02', {});
        await user('kabir', '03', { showPicks: { city: 'Pune', types: [], note: true } });
        await user('noask', '04', { showPicks: { city: 'Delhi', types: [], note: false } });
        await user('nonum', '05', { phoneVerified: false });
        await user('off', '06', { channelPrefs: { whatsapp: false } });
        await user('stop', '07', {});
        await db.collection('creator_contacts').doc(contactIdFor('+919000000007')).set({ whatsappOptOut: { at: '2026-12-01', via: 'STOP' } });
    });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); setApprovedTemplatesForTests([]); });
    const call = async (action, body = {}) => {
        const res = { status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
        await handleWeekendNoteAction(action, { body }, res, { db, actor: { actorEmail: 'team@example.com' } });
        return res;
    };
    const jobs = () => [...db.store.entries()].filter(([k]) => k.startsWith('outreach_queue/')).map(([, v]) => v);

    it('runs from today to Sunday', () => {
        expect(weekendOf('2026-12-31')).toEqual({ from: '2026-12-31', to: '2027-01-03' });
        expect(weekendOf('2027-01-03')).toEqual({ from: '2027-01-03', to: '2027-01-03' });
    });

    it('goes only to people who asked, can be reached, and have something that matches', async () => {
        const { data } = await call('weekend-note-preview');
        expect(data.people).toBe(2);
        expect(data.counts).toMatchObject({ asked: 6, nothing: 1, noNumber: 1, off: 1, stopped: 1, already: 0 });
        expect(data.shows.map(s => [s.title, s.people])).toEqual([['Indie Night', 0], ['Laugh Riot', 1], ['Nightshift', 2]]);
        expect(data.cities).toEqual([{ name: 'Delhi', count: 2 }]);
        expect(JSON.stringify(data)).not.toMatch(/riya|aman|90000000/i);
        expect(jobs()).toHaveLength(0);
    });

    it('queues each person’s own shows, once per weekend', async () => {
        expect((await call('weekend-note-send', { expect: 2 })).data.queued).toBe(2);
        const byPhone = Object.fromEntries(jobs().map(j => [j.data.phone, j.data]));
        expect(byPhone['+919000000001']).toMatchObject({ template: 'weekend_note_1', bodyParams: ['Riya', 'Delhi', 'Nightshift, Sat 2 Jan, The Warehouse, from ₹799'] });
        expect(byPhone['+919000000002'].template).toBe('weekend_note_2');
        expect((await call('weekend-note-send', { expect: 2 })).code).toBe(409);
        expect(jobs()).toHaveLength(2);
        expect(fetch.mock.calls.some(([u]) => String(u).includes('facebook.com'))).toBe(false);
        expect((await call('weekend-note-preview')).data.counts.already).toBe(2);
    });

    it('drops a note still waiting once the weekend is over', async () => {
        await call('weekend-note-send', { expect: 2 });
        vi.setSystemTime(new Date('2027-01-04T06:00:00Z'));
        await runQueue({ db, deadline: Date.now() + 1000 });
        expect(jobs().map(j => j.status)).not.toContain('sent');
        expect(jobs().map(j => j.status)).not.toContain('queued');
        expect(fetch.mock.calls.some(([u]) => String(u).includes('facebook.com'))).toBe(false);
    });

    it('leaves out a show the team unticked, and stops if the list changed a lot', async () => {
        const { data } = await call('weekend-note-preview', { exclude: ['show:hip'] });
        expect(data.people).toBe(1);
        expect((await call('weekend-note-send', { expect: 40 })).data.code).toBe('CHANGED');
        expect(jobs()).toHaveLength(0);
    });

    it('sends nothing until Meta has approved the messages it needs', async () => {
        setApprovedTemplatesForTests(['weekend_note_1']);
        const res = await call('weekend-note-send', { expect: 2 });
        expect(res.data.code).toBe('TEMPLATE');
        expect(jobs()).toHaveLength(0);
    });

    it('sends a paid show only where it matches, and says so', () => {
        const shows = [{ title: 'A', city: 'Delhi', types: ['Hip-hop'], date: '2027-01-02', going: 9 }, { title: 'Paid', city: 'Delhi', types: ['Comedy'], promoted: true, date: '2027-01-03', going: 0 }];
        expect(pickFor({ city: 'Delhi', types: ['Hip-hop'] }, shows).map(s => s.title)).toEqual(['A']);
        expect(pickFor({ city: 'Delhi', types: [] }, shows)).toHaveLength(2);
        expect(lineFor(shows[1])).toBe('Paid (Promoted), Sun 3 Jan');
    });

    it('keeps a record of asking and stopping, and needs a verified number to ask', async () => {
        await expect(savePicks(db, 'nonum', { city: 'Delhi', note: true })).rejects.toThrow(/Verify/);
        const on = await savePicks(db, 'noask', { city: 'bangalore', types: ['Indie', 'Nonsense'], note: true });
        expect(on).toMatchObject({ picks: { city: 'Bengaluru', types: ['Indie'], note: true }, phone: '••0004', stopped: false });
        await savePicks(db, 'noask', { city: 'Bengaluru', note: false });
        expect(db.store.get('users/noask').showPicks).toMatchObject({ note: false, noteOnAt: expect.any(String), noteOffAt: expect.any(String) });
        expect((await savePicks(db, 'stop', { city: 'Delhi', note: true })).stopped).toBe(true);
    });

    it('has a template for each number of shows, with every blank filled', () => {
        [1, 2, 3].forEach((n) => {
            const t = TEMPLATES.find(x => x.name === `weekend_note_${n}`);
            expect(t.samples).toHaveLength(n + 2);
            expect(new Set(t.body.match(/\{\{\d\}\}/g)).size).toBe(n + 2);
            expect(t.buttons.findIndex(b => b.type === 'QUICK_REPLY')).toBe(2);
        });
    });
});
