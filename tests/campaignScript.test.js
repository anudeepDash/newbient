import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { handleCampaignScript } from '../api/_lib/creatorApp.js';

const UID = 'u-riya';
let db;

const pick = async (body, uid = UID) => {
    const res = fakeRes();
    await handleCampaignScript(fakeReq({ body: { campaignId: 'c1', ...body } }), res, { db, token: { uid } });
    return res;
};
const record = async () => (await db.collection('campaigns').doc('c1').collection('submissions').doc(UID).get()).data();

beforeEach(() => {
    db = new FakeFirestore({
        [`users/${UID}`]: { name: 'Riya' },
        [`creators/${UID}`]: { uid: UID, creatorId: 'NB-1', shortlistedCampaigns: ['c1'] },
        'creators/u-other': { uid: 'u-other', shortlistedCampaigns: [] },
        'campaigns/c1': {
            title: 'Launch',
            scriptPick: true,
            scripts: [{ no: 1, title: 'Morning' }, { no: 2, title: 'Gym' }],
            tasks: [
                { id: 't1', title: 'Reel', scriptPick: true, scripts: [{ no: 1, title: 'Dance' }, { no: 4, title: 'Skit' }] },
                { id: 't2', title: 'Story' },
            ],
        },
    });
});

describe('campaign-script', () => {
    it('saves a campaign pick', async () => {
        const res = await pick({ scriptNo: 2 });
        expect(res.statusCode).toBe(200);
        expect((await record()).script).toMatchObject({ no: 2, title: 'Gym' });
    });

    it('saves a deliverable pick from that deliverable’s own scripts', async () => {
        const res = await pick({ taskId: 't1', scriptNo: 4 });
        expect(res.statusCode).toBe(200);
        expect(res.body.taskId).toBe('t1');
        const rec = await record();
        expect(rec.taskScripts.t1).toMatchObject({ no: 4, title: 'Skit' });
        expect(rec.script).toBeUndefined();
    });

    it('refuses a number that isn’t in the list', async () => {
        const res = await pick({ taskId: 't1', scriptNo: 2 });
        expect(res.statusCode).toBe(400);
        expect(res.body.error).toMatch(/1, 4/);
    });

    it('refuses a deliverable without scripts, or one that doesn’t exist', async () => {
        expect((await pick({ taskId: 't2', scriptNo: 1 })).statusCode).toBe(409);
        expect((await pick({ taskId: 'nope', scriptNo: 1 })).statusCode).toBe(404);
    });

    it('only lets shortlisted creators pick', async () => {
        expect((await pick({ scriptNo: 1 }, 'u-other')).statusCode).toBe(403);
    });

    it('locks a deliverable’s pick once that deliverable is approved, but not the others', async () => {
        await db.collection('campaigns').doc('c1').collection('submissions').doc(UID).set({ tasks: { t1: { status: 'approved' } } });
        expect((await pick({ taskId: 't1', scriptNo: 1 })).statusCode).toBe(409);
        // The campaign-level pick locks once any deliverable is approved.
        expect((await pick({ scriptNo: 1 })).statusCode).toBe(409);
        await db.collection('campaigns').doc('c1').collection('submissions').doc(UID).set({ tasks: { t2: { status: 'submitted' } } });
        expect((await pick({ taskId: 't1', scriptNo: 1 })).statusCode).toBe(200);
    });
});
