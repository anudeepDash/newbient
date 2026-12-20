import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Delivery (email, WhatsApp, push) is notify's job; here we only check what it's asked to send.
vi.mock('../api/_lib/notify.js', () => ({
    notify: vi.fn(async () => ({ email: { status: 'sent' }, whatsapp: { status: 'sent' }, push: { status: 'skipped' } })),
}));

import { FakeFirestore } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { notify } from '../api/_lib/notify.js';
import { _internal, codeOf, findPass } from '../api/_lib/passes.js';

/* Passes for another day of the show (api/_lib/passes.js, reentry-state / reentry). */

const { actions } = _internal;
const staff = { staff: true, email: 'gate@newbi.live' };
const event = { title: 'Holi Fest', date: '2027-03-20', time: '12:00', location: 'Jio Gardens', city: 'Mumbai', isTicketed: true, ticketCategories: [{ id: 'ga', name: 'GA', price: 999 }] };
const ev = { title: 'Holi Fest', date: '2027-03-20', venue: 'Jio Gardens', city: 'Mumbai' };

let db;
beforeEach(() => {
    vi.stubEnv('LINK_SIGNING_SECRET', 'test-secret');
    db = new FakeFirestore({
        'upcoming_events/e1': event,
        // A buyer's QR pass, scanned on day 1.
        'ticket_orders/o1': { eventId: 'e1', bookingRef: 'NB-AAA111', status: 'confirmed', customerName: 'Riya Sharma', customerPhone: '9876500001', customerEmail: 'riya@example.com', isScanned: true, scannedAt: '2027-03-20T13:00:00Z', items: [{ name: 'GA', count: 2 }] },
        'passes/NB-AAA111': { eventId: 'e1', source: 'order', sourceId: 'o1', holderName: 'Riya Sharma', holderPhone: '+919876500001', holderEmail: 'riya@example.com', status: 'checked_in', checkedInAt: '2027-03-20T13:00:00Z', qr: true, mode: 'qr', qty: 2, tier: 'GA', segment: { index: 0, tierId: 'ga', tierName: 'GA', dayKey: 'all', day: 'All days', count: 2 }, event: ev },
        // A creator's campaign pass on the same event, scanned on day 1.
        'passes/CAMPAIGN22': { eventId: 'e1', source: 'campaign', sourceId: 'c1', holderName: 'Kabir Mehta', holderUid: 'u-kabir', holderPhone: '+919876500005', status: 'checked_in', checkedInAt: '2027-03-20T14:00:00Z', qr: true, mode: 'qr', qty: 1, tier: 'Creator pass', campaignTitle: 'Holi Creators', event: ev },
        // A ticket-sheet QR handed out by a POC: no one to send it to.
        'passes/SHEETPASS3': { eventId: 'e1', source: 'sheet', sourceId: 'e1', holderName: 'Red Bull India', status: 'issued', qr: true, mode: 'qr', qty: 1, tier: 'GA', event: ev },
        // The partner's ticket: its QR isn't ours.
        'passes/PARTNERPS4': { eventId: 'e1', source: 'order', sourceId: 'o2', holderName: 'Asha', holderPhone: '+919876500009', status: 'issued', qr: false, mode: 'external', externalTicket: { kind: 'pdf', storagePath: 'x.pdf' }, event: ev },
        // A paid order from before every order had a pass, checked in at the desk.
        'ticket_orders/o3': { eventId: 'e1', bookingRef: 'NB-CCC333', status: 'attended', attended: true, attendedAt: '2027-03-20T15:00:00Z', customerName: 'Meera', customerEmail: 'meera@example.com', items: [{ name: 'GA', count: 1 }] },
    });
    setDbForTests(db);
    vi.mocked(notify).mockClear();
});
afterEach(() => { vi.unstubAllEnvs(); setDbForTests(null); });

const checkin = (code) => actions.checkin(db, { code, eventId: 'e1' }, staff);

describe('passes for another day of the show', () => {
    it('lists the event’s ticket-sale, sheet and campaign passes, and old orders without a pass', async () => {
        const { passes } = await actions['reentry-state'](db, { eventId: 'e1' }, staff);
        const byRef = Object.fromEntries(passes.map(p => [p.ref, p]));
        expect(Object.keys(byRef).sort()).toEqual(['CAMPAIGN22', 'NB-AAA111', 'NB-CCC333', 'PARTNERPS4', 'SHEETPASS3']);
        expect(byRef['NB-AAA111']).toMatchObject({ source: 'order', checkedIn: true, round: 1, reachable: true });
        expect(byRef.CAMPAIGN22).toMatchObject({ source: 'campaign', checkedIn: true });
        expect(byRef['NB-CCC333']).toMatchObject({ legacy: true, checkedIn: true });
        expect(byRef.PARTNERPS4.blocked).toMatch(/Partner/);
        expect(byRef.SHEETPASS3.reachable).toBeUndefined();

        const campaign = await actions['reentry-state'](db, { campaignId: 'c1' }, staff);
        expect(campaign.passes.map(p => p.ref)).toEqual(['CAMPAIGN22']);
    });

    it('is for the team only', async () => {
        await expect(actions['reentry-state'](db, { eventId: 'e1' }, { uid: 'u1' })).rejects.toThrow(/Newbi team/);
        await expect(actions.reentry(db, { eventId: 'e1', refs: ['NB-AAA111'] }, { uid: 'u1' })).rejects.toThrow(/Newbi team/);
    });

    it('restarts passes: the same QR gets in again, the order is no longer checked in, and holders get it again', async () => {
        expect((await checkin('NB-AAA111')).reason).toBe('already');
        const { results } = await actions.reentry(db, { eventId: 'e1', refs: ['NB-AAA111', 'CAMPAIGN22', 'SHEETPASS3', 'PARTNERPS4'], label: 'Day 2' }, staff);
        const byRef = Object.fromEntries(results.map(r => [r.ref, r]));
        expect(byRef['NB-AAA111']).toMatchObject({ outcome: 'restarted', code: 'NB-AAA111', wasIn: true, channels: { email: 'sent', whatsapp: 'sent' } });
        expect(byRef.CAMPAIGN22).toMatchObject({ outcome: 'restarted', wasIn: true });
        expect(byRef.SHEETPASS3).toMatchObject({ outcome: 'restarted', channels: null });
        expect(byRef.PARTNERPS4).toMatchObject({ outcome: 'skipped' });

        expect(db.store.get('passes/NB-AAA111')).toMatchObject({ status: 'issued', checkedInAt: null, entryRound: 2, reentry: { label: 'Day 2', by: 'gate@newbi.live' } });
        expect(db.store.get('ticket_orders/o1')).toMatchObject({ isScanned: false, attended: false, status: 'confirmed' });
        expect(notify).toHaveBeenCalledWith('pass-confirmed', null, expect.objectContaining({ ref: 'NB-AAA111', reentryLabel: 'Day 2' }), expect.anything());
        expect(notify).toHaveBeenCalledWith('campaign-ticket', 'u-kabir', expect.objectContaining({ ref: 'CAMPAIGN22', reentryLabel: 'Day 2' }), expect.anything());
        expect(notify).toHaveBeenCalledTimes(2);

        expect((await checkin('NB-AAA111')).reason).toBe('admitted');
        expect((await checkin('NB-AAA111')).reason).toBe('already');
    });

    it('can restart without sending anything', async () => {
        const { results } = await actions.reentry(db, { eventId: 'e1', refs: ['CAMPAIGN22'], send: false }, staff);
        expect(results[0]).toMatchObject({ outcome: 'restarted', channels: null });
        expect(notify).not.toHaveBeenCalled();
    });

    it('sends new QR codes: the new one gets in, the old one is refused and no longer shows the pass', async () => {
        const { results } = await actions.reentry(db, { eventId: 'e1', refs: ['NB-AAA111'], fresh: true, label: 'Day 2' }, staff);
        const [r] = results;
        expect(r.outcome).toBe('renewed');
        expect(r.code).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
        const pass = db.store.get('passes/NB-AAA111');
        expect(pass).toMatchObject({ qrCode: r.code, status: 'issued', reentry: { label: 'Day 2', fresh: true } });
        expect(codeOf({ ...pass, ref: 'NB-AAA111' })).toBe(r.code);
        expect(db.store.get(`pass_codes/${r.code}`)).toMatchObject({ ref: 'NB-AAA111' });
        // The holder is sent the new code.
        expect(notify).toHaveBeenCalledWith('pass-confirmed', null, expect.objectContaining({ ref: r.code, newCode: true, passUrl: expect.stringContaining(`/p/${r.code}`) }), expect.anything());

        expect(await findPass(db, r.code)).toMatchObject({ stale: false, pass: { ref: 'NB-AAA111' } });
        expect(await findPass(db, 'NB-AAA111')).toMatchObject({ stale: true });

        const old = await checkin('NB-AAA111');
        expect(old).toMatchObject({ valid: false, reason: 'rejected' });
        expect(old.message).toMatch(/old QR code/);
        const fresh = await checkin(`https://app.newbi.live/p/${r.code}`);
        expect(fresh).toMatchObject({ valid: true, reason: 'admitted' });
        expect(db.store.get('passes/NB-AAA111').status).toBe('checked_in');

        // Someone else with the old code sees it was replaced, not the new QR; staff see the new pass.
        const publicView = await actions.get(db, { ref: 'NB-AAA111' }, {});
        expect(publicView.pass).toMatchObject({ ref: 'NB-AAA111', replaced: true, qr: false });
        const staffView = await actions.get(db, { ref: 'NB-AAA111' }, staff);
        expect(staffView.pass).toMatchObject({ ref: r.code, entryLabel: 'Day 2' });
        expect(staffView.pass.replaced).toBeUndefined();
        const byNewCode = await actions.get(db, { ref: r.code }, {});
        expect(byNewCode.pass.ref).toBe(r.code);

        // A third day: another new code, and the second one stops working too.
        const third = (await actions.reentry(db, { eventId: 'e1', refs: [r.code], fresh: true, label: 'Day 3' }, staff)).results[0];
        expect(third.outcome).toBe('renewed');
        expect(third.code).not.toBe(r.code);
        expect((await checkin(r.code)).reason).toBe('rejected');
        expect((await checkin(third.code)).reason).toBe('admitted');
    });

    it('gives an old order its pass first, then lets it in again', async () => {
        const { results } = await actions.reentry(db, { eventId: 'e1', refs: ['NB-CCC333'], label: 'Day 2' }, staff);
        expect(results[0]).toMatchObject({ outcome: 'restarted', wasIn: true });
        expect(db.store.get('passes/NB-CCC333')).toMatchObject({ source: 'order', sourceId: 'o3', status: 'issued' });
        expect(db.store.get('ticket_orders/o3')).toMatchObject({ attended: false, status: 'confirmed' });
        expect(notify).toHaveBeenCalledWith('pass-confirmed', null, expect.objectContaining({ ref: 'NB-CCC333' }), expect.anything());
    });

    it('keeps to the campaign or event it was asked for', async () => {
        const { results } = await actions.reentry(db, { campaignId: 'c1', refs: ['NB-AAA111', 'CAMPAIGN22'], send: false }, staff);
        expect(results.find(r => r.ref === 'NB-AAA111')).toMatchObject({ outcome: 'failed', error: 'Not a pass of this campaign' });
        expect(results.find(r => r.ref === 'CAMPAIGN22').outcome).toBe('restarted');
    });

    it('cancels day passes sent by mistake: the gate refuses them, the holder is told, and it can be undone', async () => {
        // Day 2 passes went to everyone, a new QR for one of them.
        await actions.reentry(db, { eventId: 'e1', refs: ['CAMPAIGN22'], label: 'Day 2' }, staff);
        const fresh = (await actions.reentry(db, { eventId: 'e1', refs: ['NB-AAA111'], label: 'Day 2', fresh: true }, staff)).results[0];
        vi.mocked(notify).mockClear();

        const { results } = await actions['reentry-void'](db, { eventId: 'e1', refs: ['NB-AAA111', 'SHEETPASS3'], label: 'Day 2' }, staff);
        expect(results.find(r => r.ref === 'NB-AAA111')).toMatchObject({ outcome: 'cancelled', day: 'Day 2', channels: { email: 'sent' } });
        expect(results.find(r => r.ref === 'SHEETPASS3')).toMatchObject({ outcome: 'skipped' }); // never sent for another day
        expect(notify).toHaveBeenCalledWith('pass-day-void', null, expect.objectContaining({ day: 'Day 2', ref: fresh.code, change: expect.stringMatching(/not valid/) }), expect.anything());
        expect(db.store.get('passes/NB-AAA111').reentryVoid).toMatchObject({ label: 'Day 2', by: 'gate@newbi.live' });

        // Refused at the gate, by the new code and the old one alike.
        const byNew = await checkin(fresh.code);
        expect(byNew).toMatchObject({ valid: false, reason: 'rejected' });
        expect(byNew.message).toMatch(/Not valid for Day 2/);
        expect((await checkin('NB-AAA111')).reason).toBe('rejected');
        // The season-pass holder's (here the campaign pass) still gets in.
        expect((await checkin('CAMPAIGN22')).reason).toBe('admitted');

        // The pass page says so, to anyone.
        expect((await actions.get(db, { ref: fresh.code }, {})).pass.voided).toBe('Day 2');
        // Listed as cancelled, and not twice.
        const row = (await actions['reentry-state'](db, { eventId: 'e1' }, staff)).passes.find(p => p.ref === 'NB-AAA111');
        expect(row.voided).toBe('Day 2');
        expect((await actions['reentry-void'](db, { eventId: 'e1', refs: ['NB-AAA111'] }, staff)).results[0].outcome).toBe('skipped');

        // Undo: valid again, nothing sent.
        vi.mocked(notify).mockClear();
        expect((await actions['reentry-void'](db, { eventId: 'e1', refs: ['NB-AAA111'], undo: true }, staff)).results[0].outcome).toBe('restored');
        expect(notify).not.toHaveBeenCalled();
        expect((await checkin(fresh.code)).reason).toBe('admitted');
    });

    it('lets the team write the message', async () => {
        await actions.reentry(db, { eventId: 'e1', refs: ['CAMPAIGN22'], label: 'Day 2', send: false }, staff);
        await actions['reentry-void'](db, { eventId: 'e1', refs: ['CAMPAIGN22'], message: 'Day 2 is for Season Pass holders only. Sorry!' }, staff);
        expect(notify).toHaveBeenCalledWith('pass-day-void', 'u-kabir', expect.objectContaining({ change: 'Day 2 is for Season Pass holders only. Sorry!' }), expect.anything());
    });
});
