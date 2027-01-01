import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { handlePocAction } from '../api/_lib/campaignPocs.js';
import { buildPocView, pocAccessOpen } from '../src/lib/campaignPoc.js';

const FOUNDER = { uid: 'u-founder', email: 'boss@newbi.live', email_verified: true };
const EDITOR = { uid: 'u-editor', email: 'editor@newbi.live', email_verified: true };
const SUPER = { uid: 'u-super', email: 'super@newbi.live', email_verified: true };
const POC = { uid: 'u-poc', email: 'Priya@Brand.com', email_verified: true };
const STRANGER = { uid: 'u-x', email: 'someone@else.com', email_verified: true };

let db;
let welcomes;
let told;
let mails;
const deps = {
    sendWelcome: async (campaignId, ids) => { welcomes.push({ campaignId, ids }); return { results: ids.map(id => ({ id, delivery: { email: 'sent' } })) }; },
    tellReviewed: async (campaignId, reviews) => { told.push({ campaignId, reviews }); },
    emailPoc: async (to, data, opts) => { mails.push({ to, data, opts }); return { ok: true, status: 'sent' }; },
};
const call = async (action, body, token) => {
    const res = fakeRes();
    await handlePocAction(action, fakeReq({ body }), res, { decodedToken: token, db, deps });
    return res;
};
const creator = async (id) => (await db.collection('creators').doc(id).get()).data();
const campaign = async (id = 'c1') => (await db.collection('campaigns').doc(id).get()).data();

beforeEach(() => {
    welcomes = [];
    told = [];
    mails = [];
    db = new FakeFirestore({
        'admins/boss@newbi.live': { email: 'boss@newbi.live', role: 'founder' },
        'admins/editor@newbi.live': { email: 'editor@newbi.live', role: 'editor' },
        'admins/super@newbi.live': { email: 'super@newbi.live', role: 'super_admin' },
        'campaigns/c1': {
            title: 'Launch', brand: 'Brand', status: 'Open', minInstagramFollowers: 1000, targetCity: 'Any',
            tasks: [
                { id: 't1', title: 'Reel', taskType: 'reel', submissions: { 'u-old': { status: 'submitted', contentLink: 'https://instagram.com/reel/old' } } },
                { id: 't2', title: 'Story', taskType: 'story' },
            ],
        },
        'campaigns/c2': { title: 'Other', status: 'Open', tasks: [] },
        'campaigns/c1/submissions/u-riya': { uid: 'u-riya', tasks: { t1: { status: 'submitted', contentLink: 'https://instagram.com/reel/1' } } },
        'creators/u-riya': {
            uid: 'u-riya', name: 'Riya', phone: '+919999999999', email: 'riya@mail.com', instagram: '@riya', instagramFollowers: 5000,
            city: 'Delhi', joinedCampaigns: ['c1'], shortlistedCampaigns: ['c1'], campaignPayouts: { c1: { status: 'paid', amount: 777 } },
        },
        'creators/u-aman': { uid: 'u-aman', name: 'Aman', phone: '+918888888888', instagramFollowers: 200, joinedCampaigns: ['c1'], campaignStages: { c1: 'shortlisted' } },
        'creators/u-nope': { uid: 'u-nope', name: 'Nope', joinedCampaigns: ['c2'] },
        'creators/profile-old': { uid: 'u-old', name: 'Old Timer', joinedCampaigns: ['c1'], shortlistedCampaigns: ['c1'] },
    });
});

const grant = (email = POC.email, campaignId = 'c1') => call('poc-access-add', { campaignId, email }, FOUNDER);

describe('giving access', () => {
    it('lets a founder add and remove a POC, per campaign', async () => {
        const res = await grant();
        expect(res.statusCode).toBe(200);
        expect(res.body.people.map(p => p.email)).toEqual(['priya@brand.com']);
        expect(res.body.active).toBe(true);
        expect((await call('poc-access', { campaignId: 'c2' }, FOUNDER)).body.people).toEqual([]);
        const removed = await call('poc-access-remove', { campaignId: 'c1', email: 'priya@brand.com' }, FOUNDER);
        expect(removed.body.people).toEqual([]);
    });

    it('emails a new POC the review link, once', async () => {
        const res = await grant();
        expect(res.body.emailed).toBe(true);
        expect(mails).toHaveLength(1);
        expect(mails[0].to).toBe('priya@brand.com');
        expect(mails[0].data).toMatchObject({ campaignTitle: 'Launch', brand: 'Brand', reviewUrl: 'https://admin.newbi.live/admin/review/c1' });
        // Adding them again (already there) sends nothing; removing sends nothing.
        await grant();
        await call('poc-access-remove', { campaignId: 'c1', email: POC.email }, FOUNDER);
        expect(mails).toHaveLength(1);
    });

    it('still gives access when the email fails', async () => {
        const res = await handlePocAction('poc-access-add', fakeReq({ body: { campaignId: 'c1', email: 'a@b.com' } }), fakeRes(), {
            decodedToken: FOUNDER, db, deps: { ...deps, emailPoc: async () => { throw new Error('smtp down'); } },
        }).then(() => call('poc-access', { campaignId: 'c1' }, FOUNDER));
        expect(res.body.people.map(p => p.email)).toEqual(['a@b.com']);
    });

    it('renders the access email with the campaign and link', async () => {
        const { render } = await import('../api/_lib/mail/templates/index.js');
        const out = render('campaign-review-access', { campaignTitle: 'Launch', brand: 'Brand', reviewUrl: 'https://admin.newbi.live/admin/review/c1' }, { origin: 'https://www.newbi.live' });
        expect(out.subject).toMatch(/Launch/);
        expect(out.html).toContain('https://admin.newbi.live/admin/review/c1');
        expect(out.text).toMatch(/choose the ones you like/);
        expect(out.kind).toBe('transactional');
    });

    it('lets a super admin give access too', async () => {
        const res = await call('poc-access-add', { campaignId: 'c1', email: 'kiran@brand.com' }, SUPER);
        expect(res.statusCode).toBe(200);
        expect(res.body.people.map(p => p.email)).toEqual(['kiran@brand.com']);
    });

    it('refuses anyone but founders, super admins and developers', async () => {
        expect((await call('poc-access-add', { campaignId: 'c1', email: 'a@b.com' }, EDITOR)).statusCode).toBe(403);
        expect((await call('poc-access', { campaignId: 'c1' }, POC)).statusCode).toBe(403);
        expect((await call('poc-access', { campaignId: 'c1' }, null)).statusCode).toBe(401);
    });

    it('refuses a bad email or someone already on the team', async () => {
        expect((await call('poc-access-add', { campaignId: 'c1', email: 'nope' }, FOUNDER)).statusCode).toBe(400);
        expect((await call('poc-access-add', { campaignId: 'c1', email: 'editor@newbi.live' }, FOUNDER)).statusCode).toBe(400);
    });
});

describe('what a POC can open', () => {
    it('opens only the campaigns they were given, with no phone, email or payments', async () => {
        await grant();
        const list = await call('poc-campaigns', {}, POC);
        expect(list.body.campaigns.map(c => c.id)).toEqual(['c1']);
        expect((await call('poc-campaign', { campaignId: 'c2' }, POC)).statusCode).toBe(403);

        const res = await call('poc-campaign', { campaignId: 'c1' }, POC);
        expect(res.statusCode).toBe(200);
        const text = JSON.stringify(res.body);
        expect(text).not.toMatch(/9999999999|8888888888|riya@mail\.com|campaignPayouts|777/);
        const riya = res.body.entries.find(e => e.key === 'u-riya');
        expect(riya).toMatchObject({ name: 'Riya', instagram: 'riya', shortlisted: true, meetsCriteria: true });
        expect(riya.work.t1).toMatchObject({ status: 'submitted', contentLink: 'https://instagram.com/reel/1' });
        // The team's private "Considering" list isn't shown: Aman is just an applicant.
        const aman = res.body.entries.find(e => e.key === 'u-aman');
        expect(aman).toMatchObject({ applied: true, shortlisted: false, notSelected: false });
        expect(aman).not.toHaveProperty('considering');
        // Work saved under the login uid of a profile with another id is found.
        expect(res.body.entries.find(e => e.key === 'profile-old').work.t1.status).toBe('submitted');
    });

    it('refuses people who aren’t on the list, and unverified emails', async () => {
        await grant();
        expect((await call('poc-campaign', { campaignId: 'c1' }, STRANGER)).body.code).toBe('no_access');
        expect((await call('poc-campaign', { campaignId: 'c1' }, { ...POC, email_verified: false })).body.code).toBe('unverified');
        expect((await call('poc-campaign', { campaignId: 'c1' }, { ...POC, email_verified: false, firebase: { sign_in_provider: 'google.com' } })).statusCode).toBe(200);
    });

    it('ends access once the campaign is closed, for every action', async () => {
        await grant();
        await db.collection('campaigns').doc('c1').update({ status: 'Closed' });
        for (const [action, body] of [
            ['poc-campaign', {}],
            ['poc-shortlist', { keys: ['u-aman'] }],
            ['poc-review', { reviews: [{ key: 'u-riya', taskId: 't1', status: 'approved' }] }],
        ]) {
            const res = await call(action, { campaignId: 'c1', ...body }, POC);
            expect(res.statusCode).toBe(403);
            expect(res.body.code).toBe('closed');
        }
        expect((await call('poc-campaigns', {}, POC)).body.campaigns[0]).toMatchObject({ id: 'c1', active: false });
        // Live (applications closed, event on) still works.
        await db.collection('campaigns').doc('c1').update({ status: 'Live' });
        expect((await call('poc-campaign', { campaignId: 'c1' }, POC)).statusCode).toBe(200);
    });

    it('ends access when the founder takes them off', async () => {
        await grant();
        await call('poc-access-remove', { campaignId: 'c1', email: POC.email }, FOUNDER);
        expect((await call('poc-campaign', { campaignId: 'c1' }, POC)).body.code).toBe('no_access');
    });
});

describe('shortlisting', () => {
    beforeEach(() => grant());

    it('shortlists an applicant and sends the welcome', async () => {
        const res = await call('poc-shortlist', { campaignId: 'c1', keys: ['u-aman'], shortlist: true }, POC);
        expect(res.body.done).toEqual(['u-aman']);
        expect((await creator('u-aman')).shortlistedCampaigns).toEqual(['c1']);
        expect((await creator('u-aman')).campaignShortlistedBy.c1).toMatchObject({ by: 'priya@brand.com', poc: true });
        expect(welcomes).toEqual([{ campaignId: 'c1', ids: ['u-aman'] }]);
    });

    it('won’t shortlist someone who didn’t apply to this campaign', async () => {
        const res = await call('poc-shortlist', { campaignId: 'c1', keys: ['u-nope'] }, POC);
        expect(res.body.done).toEqual([]);
        expect((await creator('u-nope')).shortlistedCampaigns).toBeUndefined();
    });

    it('takes someone off only before they send work', async () => {
        await call('poc-shortlist', { campaignId: 'c1', keys: ['u-aman'] }, POC);
        const off = await call('poc-shortlist', { campaignId: 'c1', keys: ['u-aman', 'u-riya'], shortlist: false }, POC);
        expect(off.body.done).toEqual(['u-aman']);
        expect(off.body.skipped[0].key).toBe('u-riya');
        expect((await creator('u-aman')).shortlistedCampaigns).toEqual([]);
        expect((await creator('u-riya')).shortlistedCampaigns).toEqual(['c1']);
    });
});

describe('reviewing deliverables', () => {
    beforeEach(() => grant());

    it('approves an app submission and tells the creator', async () => {
        const res = await call('poc-review', { campaignId: 'c1', reviews: [{ key: 'u-riya', taskId: 't1', status: 'approved' }] }, POC);
        expect(res.body.reviewed).toBe(1);
        const rec = (await db.collection('campaigns').doc('c1').collection('submissions').doc('u-riya').get()).data();
        expect(rec.tasks.t1).toMatchObject({ status: 'approved', contentLink: 'https://instagram.com/reel/1', reviewedBy: 'priya@brand.com', reviewedByPoc: true });
        expect(told[0].reviews).toEqual([{ uid: 'u-riya', taskId: 't1', status: 'approved', reason: '' }]);
    });

    it('asks for changes on work kept on the campaign doc, with a reason', async () => {
        expect((await call('poc-review', { campaignId: 'c1', reviews: [{ key: 'profile-old', taskId: 't1', status: 'rejected' }] }, POC)).statusCode).toBe(400);
        const res = await call('poc-review', { campaignId: 'c1', reviews: [{ key: 'profile-old', taskId: 't1', status: 'rejected', reason: 'Tag the brand' }] }, POC);
        expect(res.body.reviewed).toBe(1);
        const sub = (await campaign()).tasks[0].submissions['u-old'];
        expect(sub).toMatchObject({ status: 'rejected', rejectionReason: 'Tag the brand', reviewedByPoc: true });
        expect(told[0].reviews[0]).toMatchObject({ uid: 'u-old', status: 'changes', reason: 'Tag the brand' });
    });

    it('can’t review work that wasn’t sent, or a deliverable of another campaign', async () => {
        const none = await call('poc-review', { campaignId: 'c1', reviews: [{ key: 'u-aman', taskId: 't1', status: 'approved' }] }, POC);
        expect(none.body.reviewed).toBe(0);
        expect(none.body.missing).toEqual([{ key: 'u-aman', taskId: 't1' }]);
        expect((await call('poc-review', { campaignId: 'c1', reviews: [{ key: 'u-riya', taskId: 'other', status: 'approved' }] }, POC)).statusCode).toBe(400);
        expect(told).toEqual([]);
    });

    it('can’t touch anything a POC isn’t meant to: other actions are unknown', async () => {
        const res = await call('poc-edit', { campaignId: 'c1' }, POC);
        expect(res.statusCode).toBe(400);
    });
});

describe('the shared rules', () => {
    it('keeps access while the campaign is open, a draft or live, never once it’s closed', () => {
        expect(pocAccessOpen({ status: 'Open' })).toBe(true);
        expect(pocAccessOpen({ status: 'Draft' })).toBe(true);
        expect(pocAccessOpen({ status: 'Live' })).toBe(true);
        expect(pocAccessOpen({ status: 'Closed' })).toBe(false);
        expect(pocAccessOpen(null)).toBe(false);
    });

    it('shows sheet guests’ work without their contact details', () => {
        const view = buildPocView('c1', {
            tasks: [{ id: 't1', title: 'Reel' }],
        }, [], { 'sheet-ig-riya-k': { guest: { instagram: 'riya.k', name: 'Riya K', phone: '9999999999' }, tasks: { t1: { status: 'approved', contentLink: 'https://x.com/1' } } } });
        expect(view.entries).toHaveLength(1);
        expect(view.entries[0]).toMatchObject({ key: 'sheet-ig-riya-k', instagram: 'riya.k', orphan: true });
        expect(JSON.stringify(view)).not.toMatch(/9999999999/);
    });
});
