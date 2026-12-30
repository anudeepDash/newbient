import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { payCreators, missingPayouts, settlePayouts, handleCreatorPayoutAction, spendIdFor } from '../api/_lib/creatorPayouts.js';

/* Creators marked paid in a campaign's Applicants tab, and their Spends. */

const actor = { uid: 'u', email: 'team@newbi.live' };
const PAY = { amount: 1500, paidAt: '2026-12-30', note: 'UPI 4321', method: 'upi', accountType: 'newbi' };
let db;
beforeEach(() => {
    db = new FakeFirestore({
        'campaigns/c1': { title: 'Big Night' },
        'campaigns/c1/applications/a3': { creatorId: 'k3', payout: { status: 'paid', amount: 900, spendId: 's-out' } },
        'creators/k1': { uid: 'u1', name: 'Riya Shah' },
        'creators/k2': { uid: 'u2', name: 'Kabir Rao', campaignPayouts: { c1: { status: 'paid', amount: 700, paidAt: '2026-11-02', note: 'cash' } } },
        'creators/k3': { uid: 'u3', name: 'Sam Roy', campaignPayouts: { c1: { status: 'paid', amount: 900, paidAt: '2026-11-03' } } },
        'creators/k4': { uid: 'u4', name: 'Asha Iyer', campaignPayouts: { c1: { status: 'paid', amount: 0, paidAt: '2026-11-03' }, c9: { status: 'paid', amount: 400, paidAt: '2026-11-05T10:00:00Z' } } },
        'spends/hand': { title: 'Kabir reel', amount: 700, receiverName: 'Kabir', status: 'Paid', date: '2026-11-03' },
        'spends/other': { title: 'Sound', amount: 700, receiverName: 'Vendor Co', status: 'Paid', date: '2026-11-03' },
    });
});
const pay = async (ids, payout) => (await payCreators(db, { campaignId: 'c1', creatorIds: ids, payout }, actor)).body.results;
const payoutOf = (id, c = 'c1') => db.store.get(`creators/${id}`).campaignPayouts?.[c];
const spend = (id) => db.store.get(`spends/${spendIdFor('c1', id)}`);
const spendCount = () => Object.keys(db.dump('spends')).length;

describe('a new payout', () => {
    it('adds one Spend, updates it when edited, and cancels it when undone', async () => {
        expect(await pay(['k1'], PAY)).toMatchObject([{ ok: true, spend: 'added' }]);
        expect(spend('k1')).toMatchObject({
            title: 'Creator payout: Big Night', amount: 1500, payoutType: 'Creator Payout', date: '2026-12-30', status: 'Paid',
            paymentMode: 'UPI', accountType: 'newbi', receiverName: 'Riya Shah', linkedCampaignId: 'c1', createdByEmail: actor.email,
        });
        expect(payoutOf('k1')).toMatchObject({ status: 'paid', amount: 1500, spendId: spendIdFor('c1', 'k1') });
        // Found by login id too, and saved again: still one Spend.
        expect(await pay(['u1'], { ...PAY, amount: 1800 })).toMatchObject([{ ok: true, spend: 'updated' }]);
        expect(spend('k1').amount).toBe(1800);
        expect(spendCount()).toBe(3);
        expect(await pay(['k1'], null)).toMatchObject([{ spend: 'cancelled' }]);
        expect(spend('k1').status).toBe('Cancelled');
        expect(payoutOf('k1')).toBe(null);
        await pay(['k1'], PAY);
        expect(spend('k1')).toMatchObject({ status: 'Paid', amount: 1500 });
        expect(spend('k1').cancelledAt).toBeUndefined();
    });

    it('adds nothing for ₹0, a bad amount or no date', async () => {
        expect(await pay(['k1'], { ...PAY, amount: 0 })).toMatchObject([{ ok: true, spend: 'none' }]);
        expect((await payCreators(db, { campaignId: 'c1', creatorIds: ['k1'], payout: { ...PAY, amount: -5 } }, actor)).status).toBe(400);
        expect((await payCreators(db, { campaignId: 'c1', creatorIds: ['k1'], payout: { amount: 5 } }, actor)).status).toBe(400);
        expect(spendCount()).toBe(2);
    });

    it('does not count someone twice who was paid through Outreach', async () => {
        await pay(['k3'], null);
        expect(await pay(['k3'], PAY)).toMatchObject([{ ok: true, spend: 'outreach' }]);
        expect(spend('k3')).toBeUndefined();
    });

    it('keeps a deleted Spend deleted, and says who could not be saved', async () => {
        await pay(['k1'], PAY);
        db.store.delete(`spends/${spendIdFor('c1', 'k1')}`);
        expect(await pay(['k1', 'nobody'], { ...PAY, amount: 10 })).toMatchObject([{ ok: true, spend: 'unchanged' }, { ok: false }]);
        expect(spend('k1')).toBeUndefined();
    });
});

describe('payouts from before', () => {
    it('are not added by an edit', async () => {
        expect(await pay(['k2'], PAY)).toMatchObject([{ ok: true, spend: 'unchanged' }]);
        expect(spendCount()).toBe(2);
        expect((await missingPayouts(db)).map(p => p.creatorId)).toContain('k2');
    });

    it('are listed with the Spends they could be', async () => {
        const list = await missingPayouts(db);
        // Not the ₹0 one, nor the one paid through Outreach.
        expect(list.map(p => [p.name, p.campaign, p.amount, p.paidAt])).toEqual([
            ['Asha Iyer', 'A deleted campaign', 400, '2026-11-05'], ['Kabir Rao', 'Big Night', 700, '2026-11-02'],
        ]);
        expect(list[1].matches.map(m => m.id)).toEqual(['hand']);
        expect(list[0].matches).toEqual([]);
    });

    it('are added on the day they were paid, once, or taken off the list', async () => {
        const items = [{ creatorId: 'k2', campaignId: 'c1' }];
        await settlePayouts(db, { items, add: true }, actor);
        expect((await settlePayouts(db, { items, add: true }, actor)).results[0].done).toBe('done already');
        expect(spend('k2')).toMatchObject({ amount: 700, date: '2026-11-02', status: 'Paid' });
        expect(spendCount()).toBe(3);
        await settlePayouts(db, { items: [{ creatorId: 'k4', campaignId: 'c9' }], add: false }, actor);
        expect(spendCount()).toBe(3);
        expect(await missingPayouts(db)).toEqual([]);
        expect(payoutOf('k4', 'c9')).toMatchObject({ amount: 400, spendCheck: 'logged' });
    });
});

describe('who can', () => {
    const call = async (action, role, body = {}) => {
        const res = fakeRes();
        await handleCreatorPayoutAction(action, fakeReq({ body }), res, { db, decodedToken: role && { uid: 'u', email: 'x@y.z' }, isStaff: async () => ['founder', 'admin'].includes(role), role: async () => role });
        return res.statusCode;
    };
    it('staff mark paid; only founders and developers see and settle the list', async () => {
        const body = { campaignId: 'c1', creatorIds: ['k1'], payout: PAY };
        expect(await call('creator-payout', null, body)).toBe(401);
        expect(await call('creator-payout', 'scanner', body)).toBe(403);
        expect(await call('creator-payout', 'admin', body)).toBe(200);
        expect(await call('creator-payouts-missing', 'admin')).toBe(403);
        expect(await call('creator-payouts-settle', 'admin')).toBe(403);
        expect(await call('creator-payouts-missing', 'founder')).toBe(200);
    });
});
