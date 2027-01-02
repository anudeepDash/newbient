import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { payCampaign, payReferral } from '../api/_lib/earnPoints.js';
import { handleEvent } from '../api/_lib/mail/events.js';
import { CAMPAIGN_POINTS, REFERRAL_POINTS } from '../src/lib/pointsRules.js';

let db;
const tasks = [{ id: 't1' }, { id: 't2' }, { id: 't3', priority: 'optional' }];
const ok = { status: 'approved' };
const points = (uid) => db.store.get(`nb_balances/${uid}`)?.balance || 0;
const camp = (key, c = { title: 'Fizz', tasks }) => payCampaign(db, 'c1', c, key);

beforeEach(() => {
    db = new FakeFirestore({
        'users/u1': {}, 'users/u2': {}, 'users/gone': { mergedInto: 'u1' },
        'nb_balances/u1': { uid: 'u1', balance: 40, earned: 40, streak: { current: 4, best: 4, lastDay: '2027-01-02' } },
        'creators/doc1': { uid: 'u1', creatorId: 'RIYA01', instagram: 'riya', name: 'Riya S', profileStatus: 'approved' },
        'creators/u2': { uid: 'u2', name: 'Kabir Rao', profileStatus: 'approved', referredBy: 'riya01' },
        'campaigns/c1': { title: 'Fizz', tasks },
        'campaigns/c1/submissions/u1': { tasks: { t1: ok, t2: ok } },
    });
    setDbForTests(db);
});
afterEach(() => setDbForTests(null));

describe('points for a finished campaign', () => {
    it('pays once when every required task is approved, and keeps the streak', async () => {
        expect(await camp('u1')).toBe(CAMPAIGN_POINTS);
        expect(await camp('doc1')).toBe(0);
        expect(db.store.get('nb_balances/u1')).toMatchObject({ balance: 40 + CAMPAIGN_POINTS, earned: 40 + CAMPAIGN_POINTS, streak: { current: 4 }, recent: [{ delta: CAMPAIGN_POINTS, reason: 'Finished Fizz' }] });
        expect(Object.keys(db.dump('nb_ledger'))).toEqual(['u1_campaign_c1']);
    });

    it('pays nothing for unfinished work, test work, or a campaign finished before this', async () => {
        for (const sub of [
            { tasks: { t1: ok, t2: { status: 'submitted' } } },
            { tasks: { t1: ok, t2: { ...ok, test: true } } },
            { tasks: { t1: ok, t2: ok }, mail: { allApprovedNotifiedAt: '2026-12-01' } },
        ]) {
            db.store.set('campaigns/c1/submissions/u1', sub);
            expect(await camp('u1')).toBe(0);
        }
        expect(await payCampaign(db, 'c1', { tasks: [] }, 'u1')).toBe(0);
    });

    it('counts work kept on the campaign itself, under either of their ids', async () => {
        db.store.delete('campaigns/c1/submissions/u1');
        expect(await camp('u1', { tasks: [{ id: 't1', submissions: { doc1: ok } }, { id: 't2', verifiedBy: ['u1'] }] })).toBe(CAMPAIGN_POINTS);
    });

    it('pays only people with an account', async () => {
        const c = { tasks: [{ id: 't1', submissions: { 'sheet-ig-x': ok, gone: ok } }] };
        expect(await camp('sheet-ig-x', c)).toBe(0);
        expect(await camp('gone', c)).toBe(0);
    });

    it('is paid by an approval, and by work the team marks done', async () => {
        const staff = { uid: 'a', staff: true };
        await handleEvent('submission-reviewed', { campaignId: 'c1', reviews: [{ uid: 'u1', taskId: 't2', status: 'approved' }] }, staff);
        expect(points('u1')).toBe(40 + CAMPAIGN_POINTS);
        db.store.set('campaigns/c1/submissions/u2', { tasks: { t1: ok, t2: ok } });
        expect((await handleEvent('points-campaign', { campaignId: 'c1', creatorIds: ['u1', 'u2'] }, staff)).body.paid).toBe(1);
        expect(points('u2')).toBe(CAMPAIGN_POINTS);
    });
});

describe('points for a friend', () => {
    it('pays the person who invited them, once, when they are approved', async () => {
        expect(await payReferral(db, 'u2')).toBe(REFERRAL_POINTS);
        expect(await payReferral(db, 'u2')).toBe(0);
        expect(db.store.get('nb_balances/u1').recent[0].reason).toBe('Kabir joined with your link');
        expect(points('u2')).toBe(0);
    });

    it('pays nothing while pending, when voided, or for yourself', async () => {
        const base = db.store.get('creators/u2');
        for (const patch of [{ profileStatus: 'pending' }, { referralVoid: true }, { referredBy: 'u2' }, { referredBy: 'nobody' }]) {
            db.store.set('creators/u2', { ...base, ...patch });
            expect(await payReferral(db, 'u2')).toBe(0);
        }
    });

    it('is asked for by the team only', async () => {
        for (const e of ['points-campaign', 'points-referral']) expect((await handleEvent(e, {}, { uid: 'u1', staff: false })).status).toBe(403);
    });
});
