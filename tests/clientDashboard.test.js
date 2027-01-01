import { describe, it, expect, beforeEach } from 'vitest';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { handleClientAction, clearSalesCache } from '../api/_lib/clientDashboard.js';
import { parseDelimited } from '../src/lib/outreach/importSheet.js';
import { mainColor } from '../src/pages/Client/logoColor.js';
import clientMail from '../api/_lib/mail/templates/client-dashboard.js';
import {
    CLIENT_SECTIONS, clientMenu, adsTableText, sectionsOf, readAdsTable, adTotals, explainAds, previousReport, ticketSummary, fillDays, clientTodos, driveFolderId, httpsLink, cellDate,
    adGoals, campaignNames, compareAds, adFunnel, adHighlights, adHeadline, adSeries, clientUpdates,
} from '../src/lib/clientDashboard.js';

const T = (uid, email, extra = {}) => ({ uid, email, email_verified: true, ...extra });
const FOUNDER = T('cd-founder', 'boss@newbi.live');
const SUPER = T('cd-super', 'super@newbi.live');
const EDITOR = T('cd-editor', 'editor@newbi.live');
const SCANNER = T('cd-scanner', 'gate@newbi.live');
const CLIENT = T('cd-client', 'Priya@Brand.com');
const VIEWER = T('cd-viewer', 'intern@brand.com');
const STRANGER = T('cd-x', 'someone@else.com');

let db;
let mails;
const deps = {
    mail: async (to, data, opts) => { mails.push({ to, data, opts }); return { ok: true }; },
    review: { sendWelcome: async () => ({ results: [] }), tellReviewed: async () => {}, emailPoc: async () => ({ ok: true }) },
};
const call = async (action, body, token) => {
    const res = fakeRes();
    await handleClientAction(action, fakeReq({ body }), res, { decodedToken: token, db, deps });
    return res;
};
const doc = async (path) => db.store.get(path);
const W = 'client_workspaces/w1';

beforeEach(() => {
    mails = [];
    clearSalesCache();
    db = new FakeFirestore({
        'admins/boss@newbi.live': { uid: 'cd-founder', email: 'boss@newbi.live', role: 'founder' },
        'admins/super@newbi.live': { uid: 'cd-super', email: 'super@newbi.live', role: 'super_admin' },
        'admins/editor@newbi.live': { uid: 'cd-editor', email: 'editor@newbi.live', role: 'editor' },
        'admins/gate@newbi.live': { uid: 'cd-scanner', email: 'gate@newbi.live', role: 'scanner' },
        [W]: {
            name: 'Brand', type: 'full', status: 'active',
            emails: ['priya@brand.com', 'intern@brand.com'],
            people: [{ email: 'priya@brand.com', name: 'Priya', approve: true, billing: true }, { email: 'intern@brand.com', name: '', approve: false, billing: false }],
            campaignIds: ['c1'], eventIds: ['e1'], invoiceIds: ['i1'], proposalIds: ['p1', 'p2'], agreementIds: ['a1'],
            settlements: [{ id: 's1', date: '2026-12-01', amount: 5000, reference: 'NEFT', note: '' }],
        },
        'client_workspaces/w2': { name: 'Rival', type: 'ads', emails: ['someone@else.com'], people: [{ email: 'someone@else.com' }] },
        [`${W}/creatives/cr1`]: { title: 'Poster', status: 'review', versions: [{ n: 1, url: 'https://x.test/1.png', by: 'editor@newbi.live' }], comments: [], updatedAt: '2026-12-01' },
        'campaigns/c1': { title: 'Launch', status: 'Open', tasks: [{ id: 't1', title: 'Reel', taskType: 'reel' }, { id: 't2', title: 'Story' }] },
        'campaigns/c1/submissions/u-riya': { uid: 'u-riya', tasks: { t1: { status: 'submitted', contentLink: 'https://instagram.com/reel/1' }, t2: { status: 'submitted', contentLink: 'https://instagram.com/reel/2', test: true } } },
        'creators/u-riya': { uid: 'u-riya', name: 'Riya', phone: '+919999999999', email: 'riya@mail.com', instagram: '@riya', instagramFollowers: 5000, joinedCampaigns: ['c1'], shortlistedCampaigns: ['c1'], campaignPayouts: { c1: { amount: 777 } } },
        'creators/u-aman': { uid: 'u-aman', name: 'Aman', phone: '+918888888888', joinedCampaigns: ['c1'] },
        'upcoming_events/e1': { title: 'Show', date: '2027-01-10', ticketCategories: [{ id: 'g', name: 'General', price: 500, capacity: 100 }] },
        'ticket_orders/o1': { eventId: 'e1', status: 'confirmed', customerName: 'Buyer Person', customerPhone: '+917777777777', totalAmount: 1000, items: [{ categoryId: 'g', name: 'General', count: 2, price: 500 }], createdAt: '2026-12-02T10:00:00Z' },
        'invoices/i1': { invoiceNumber: 'NB-1', clientName: 'Brand', items: [{ name: 'Ads', qty: 1, price: 10000 }], amount: 10000, status: 'Pending', issueDate: '2026-12-01', internalNote: 'secret margin' },
        'invoices/i9': { invoiceNumber: 'NB-9', clientName: 'Brand', items: [{ name: 'Extra', qty: 1, price: 900 }], amount: 900, status: 'Pending' },
        'proposals/p1': { campaignName: 'Draft idea', status: 'Draft' },
        'proposals/p2': { campaignName: 'Winter plan', status: 'Sent' },
        'agreements/a1': { status: 'Sent', agreementNumber: 'AG-1' },
    });
});

describe('the client menu', () => {
    it('never has more than four places besides Home, and reaches every section', () => {
        const all = Object.keys(CLIENT_SECTIONS);
        const menu = clientMenu(all);
        expect(menu).toHaveLength(4);
        expect(menu.flatMap(m => m.sections).sort()).toEqual([...all].sort());
    });
    it('leaves out places with nothing in them', () => {
        expect(clientMenu(['creatives', 'messages']).map(m => m.id)).toEqual(['work', 'chat']);
    });
    it('keeps the brief ad summary to what the numbers don’t already say', () => {
        expect(explainAds({ rows: [{ spend: 100, impressions: 1000, clicks: 10, results: 2, value: 400 }] }, null, { brief: true })).toHaveLength(1);
    });
});

describe('money by ticket type', () => {
    it('follows the type’s name when the order has an old id, as the count does', () => {
        const event = { id: 'e', ticketCategories: [{ id: 'g', name: 'General', price: 500 }, { id: 'v', name: 'VIP', price: 2000 }] };
        const { tiers } = ticketSummary(event, [{ status: 'confirmed', totalAmount: 2000, items: [{ id: 'old', name: 'VIP', count: 1, price: 2000 }] }]);
        expect(tiers.map(t => [t.sold, t.revenue])).toEqual([[0, 0], [1, 2000]]);
    });
});

describe('who gets in', () => {
    it('shows people only their own dashboards', async () => {
        expect((await call('client-list', {}, CLIENT)).body.clients.map(c => c.id)).toEqual(['w1']);
        expect((await call('client-view', { id: 'w1' }, STRANGER)).body.code).toBe('no_access');
        expect((await call('client-view', { id: 'nope' }, CLIENT)).body.code).toBe('no_access');
        expect((await call('client-view', { id: 'w1' }, null)).statusCode).toBe(401);
    });
    it('needs a verified email, unless Google vouches for it', async () => {
        expect((await call('client-view', { id: 'w1' }, { ...CLIENT, email_verified: false })).body.code).toBe('unverified');
        expect((await call('client-view', { id: 'w1' }, { ...CLIENT, email_verified: false, firebase: { sign_in_provider: 'google.com' } })).statusCode).toBe(200);
        // An unverified sign-in with a team email is not the team.
        expect((await call('client-admin-list', {}, { ...FOUNDER, email_verified: false })).statusCode).toBe(403);
    });
    it('closes a paused dashboard to the client but not the team', async () => {
        await call('client-admin-save', { id: 'w1', patch: { status: 'paused' } }, FOUNDER);
        expect((await call('client-view', { id: 'w1' }, CLIENT)).body.code).toBe('paused');
        expect((await call('client-list', {}, CLIENT)).body.clients).toEqual([]);
        expect((await call('client-view', { id: 'w1' }, EDITOR)).statusCode).toBe(200);
    });
    it('keeps the admin side to the right roles', async () => {
        for (const token of [CLIENT, STRANGER, SCANNER]) {
            for (const action of ['client-admin-list', 'client-admin-get', 'client-admin-options', 'client-admin-save', 'client-admin-create', 'client-admin-delete', 'client-admin-people', 'client-admin-creative', 'client-admin-report']) {
                expect((await call(action, { id: 'w1', op: 'add', email: 'a@b.co', name: 'x', patch: { intro: 'x' } }, token)).statusCode, `${action} ${token.email}`).toBe(403);
            }
        }
        expect((await call('client-admin-save', { id: 'w1', patch: { intro: 'Hello' } }, EDITOR)).statusCode).toBe(200);
        expect((await call('client-admin-save', { id: 'w1', patch: { campaignIds: [] } }, EDITOR)).statusCode).toBe(403);
        expect((await call('client-admin-save', { id: 'w1', patch: { invoiceIds: [] } }, SUPER)).statusCode).toBe(403);
        expect((await call('client-admin-save', { id: 'w1', patch: { emails: ['x@y.z'] } }, FOUNDER)).statusCode).toBe(400);
        const got = (await call('client-admin-get', { id: 'w1' }, EDITOR)).body;
        expect(got.client.invoiceIds).toBeUndefined();
        expect(got.client.settlements).toBeUndefined();
        expect((await call('client-admin-options', {}, EDITOR)).body.invoices).toEqual([]);
    });
});

describe('the sign-in page', () => {
    it('gets the name and logo from the link, and nothing else', async () => {
        db.store.set(W, { ...(await doc(W)), logo: 'https://x.test/logo.png' });
        const res = await call('client-door', { id: 'w1' }, null);
        expect(res.statusCode).toBe(200);
        expect(res.body).toEqual({ success: true, client: { name: 'Brand', logo: 'https://x.test/logo.png' } });
    });
    it('answers a closed dashboard like a link that doesn’t exist', async () => {
        db.store.set(W, { ...(await doc(W)), status: 'paused' });
        expect((await call('client-door', { id: 'w1' }, null)).body).toEqual({ success: true, client: null });
        expect((await call('client-door', { id: 'nope' }, null)).body).toEqual({ success: true, client: null });
        expect((await call('client-door', { id: 'a/b' }, null)).statusCode).toBe(400);
    });
    it('takes the logo’s colour, and none from a black and white one', () => {
        const px = (...list) => list.flat();
        expect(mainColor(px([255, 255, 255, 255], [220, 20, 20, 255], [220, 20, 20, 255]))).toMatchObject({ h: 0 });
        expect(mainColor(px([255, 255, 255, 255], [0, 0, 0, 255], [90, 90, 90, 255], [255, 0, 0, 0]))).toBe(null);
    });
});

describe('what the client sees', () => {
    it('has the work, and no private details', async () => {
        const { view } = (await call('client-view', { id: 'w1' }, CLIENT)).body;
        expect(view.tickets[0]).toMatchObject({ title: 'Show', sold: 2, revenue: 1000 });
        expect(view.campaigns[0].creators.map(c => c.name)).toEqual(['Riya']);
        expect(Object.keys(view.campaigns[0].creators[0].work)).toEqual(['t1']);
        expect(view.invoices[0]).toMatchObject({ number: 'NB-1', total: 10000, due: 10000 });
        expect(view.documents.map(d => d.title)).toContain('Winter plan');
        expect(view.documents.map(d => d.title)).not.toContain('Draft idea');
        const text = JSON.stringify(view);
        ['+91', 'riya@mail.com', 'Buyer Person', '777', 'secret margin', '@newbi.live', 'Aman'].forEach(s => expect(text, s).not.toContain(s));
    });
    it('hides money from people without billing', async () => {
        const { view } = (await call('client-view', { id: 'w1' }, VIEWER)).body;
        expect(view.sections).not.toContain('invoices');
        expect(view.sections).not.toContain('documents');
        expect(view.invoices).toEqual([]);
        expect(view.documents).toEqual([]);
        expect(view.settlements).toEqual([]);
    });
    it('hides invoices from team members outside finance', async () => {
        expect((await call('client-view', { id: 'w1' }, EDITOR)).body.view.invoices).toEqual([]);
        expect((await call('client-view', { id: 'w1' }, FOUNDER)).body.view.invoices).toHaveLength(1);
    });
    it('leaves out sections that are off', async () => {
        await call('client-admin-save', { id: 'w1', patch: { sections: ['ads'] } }, FOUNDER);
        const { view } = (await call('client-view', { id: 'w1' }, CLIENT)).body;
        expect(view.sections).toEqual(['ads', 'messages']);
        expect(view.creatives).toEqual([]);
        expect(view.campaigns).toEqual([]);
    });
    it('remembers when they looked, but not when the team did', async () => {
        await call('client-view', { id: 'w1' }, EDITOR);
        expect((await doc(W)).seen).toBeUndefined();
        await call('client-view', { id: 'w1' }, CLIENT);
        const { client } = (await call('client-admin-get', { id: 'w1' }, FOUNDER)).body;
        expect(client.people[0].lastSeen).toBeTruthy();
        expect(client.people[1].lastSeen).toBeNull();
    });
});

describe('approving', () => {
    const decide = (body, token = CLIENT) => call('client-decide', { id: 'w1', creativeId: 'cr1', version: 1, decision: 'approved', ...body }, token);
    it('approves the version they saw and tells the team', async () => {
        const res = await decide();
        expect(res.body.creative).toMatchObject({ status: 'approved', decidedBy: 'Priya' });
        const notes = Object.values(db.dump('notifications'));
        expect(notes.map(n => n.userId).sort()).toEqual(['cd-editor', 'cd-founder', 'cd-super']);
    });
    it('refuses an old version, an empty change request, a viewer and the team', async () => {
        await call('client-admin-creative', { id: 'w1', op: 'version', creativeId: 'cr1', file: { url: 'https://x.test/2.png', name: '2.png' } }, EDITOR);
        expect((await decide()).statusCode).toBe(409);
        expect((await decide({ version: 2, decision: 'changes' })).body.field).toBe('note');
        expect((await decide({ version: 2 }, VIEWER)).statusCode).toBe(403);
        expect((await decide({ version: 2 }, FOUNDER)).body.code).toBe('preview');
        expect((await decide({ version: 2 }, STRANGER)).statusCode).toBe(403);
    });
    it('goes back for approval when a new version is added', async () => {
        await decide();
        const res = await call('client-admin-creative', { id: 'w1', op: 'version', creativeId: 'cr1', tell: true, file: { url: 'https://x.test/2.png', name: '2.png' } }, EDITOR);
        expect(res.body.creative.status).toBe('review');
        expect(res.body.emailed).toBe(1);
        expect(mails.map(m => m.to)).toEqual(['priya@brand.com']);
        expect(mails[0].data.creatives).toMatchObject([{ version: 2, image: 'https://x.test/2.png' }]);
    });
    it('approves creator posts only on campaigns of this dashboard', async () => {
        const post = { creatorKey: 'u-riya', key: 'u-riya', taskId: 't1', decision: 'approved', status: 'approved' };
        const other = await call('client-review-posts', { id: 'w1', campaignId: 'c2', reviews: [post] }, CLIENT);
        expect(other.statusCode).toBe(403);
        expect((await call('client-review-posts', { id: 'w1', campaignId: 'c1', reviews: [post] }, VIEWER)).statusCode).toBe(403);
        const ok = await call('client-review-posts', { id: 'w1', campaignId: 'c1', reviews: [post] }, CLIENT);
        expect(ok.statusCode, JSON.stringify(ok.body)).toBe(200);
        expect((await doc('campaigns/c1/submissions/u-riya')).tasks.t1.status).toBe('approved');
    });
});

describe('talking', () => {
    it('emails the client when the team writes, and notifies the team when they do', async () => {
        const mine = await call('client-message', { id: 'w1', text: 'Hello' }, CLIENT);
        expect(mine.body.message).toMatchObject({ from: 'client', name: 'Priya' });
        expect(mails).toHaveLength(0);
        expect((await call('client-admin-list', {}, FOUNDER)).body.clients.find(c => c.id === 'w1').unanswered).toBe(true);
        const reply = await call('client-message', { id: 'w1', text: 'Hi Priya' }, EDITOR);
        expect(reply.body.message).toMatchObject({ from: 'team', name: 'Newbi team' });
        expect(reply.body.emailed).toBe(2);
        expect((await call('client-comment', { id: 'w1', creativeId: 'cr1', text: 'Nice' }, VIEWER)).body.creative.comments).toHaveLength(1);
    });
});

describe('the team side', () => {
    it('creates, invites, updates and removes', async () => {
        const { id } = (await call('client-admin-create', { name: 'Organiser', type: 'ticketing' }, FOUNDER)).body;
        const add = await call('client-admin-people', { id, op: 'add', email: 'Org@Show.in', name: 'Org' }, FOUNDER);
        expect(add.body.emailed).toBe(1);
        expect(mails[0]).toMatchObject({ to: 'org@show.in', data: { kind: 'invite', client: 'Organiser' } });
        expect(mails[0].data.sections.map(x => x.label)).toContain('Invoices');
        mails.length = 0;
        await call('client-admin-people', { id, op: 'add', email: 'crew@show.in', billing: false }, FOUNDER);
        expect(mails[0].data.sections.map(x => x.label)).not.toContain('Invoices');
        const org = T('cd-org', 'org@show.in');
        expect((await call('client-view', { id }, org)).body.view.sections[0]).toBe('tickets');
        await call('client-admin-people', { id, op: 'update', email: 'org@show.in', billing: false }, FOUNDER);
        expect((await call('client-view', { id }, org)).body.view.me).toMatchObject({ billing: false, approve: true });
        await call('client-admin-people', { id, op: 'remove', email: 'org@show.in' }, FOUNDER);
        expect((await call('client-view', { id }, org)).statusCode).toBe(403);
        expect((await call('client-admin-people', { id, op: 'add', email: 'editor@newbi.live' }, FOUNDER)).body.field).toBe('email');
    });
    it('emails only billing people about a new invoice', async () => {
        const res = await call('client-admin-save', { id: 'w1', patch: { invoiceIds: ['i1', 'i9'] }, tell: true }, FOUNDER);
        expect(res.body.emailed).toBe(1);
        expect(mails[0]).toMatchObject({ to: 'priya@brand.com', data: { kind: 'invoice', items: ['NB-9'], name: 'Priya' } });
        expect(mails[0].data.invoices).toHaveLength(1);
        expect(mails[0].data.invoices[0]).toMatchObject({ number: 'NB-9' });
    });
    it('saves a report and says it in words', async () => {
        const report = { platform: 'meta', from: '2026-12-01', to: '2026-12-07', rows: [{ campaign: 'A', spend: 1000, impressions: 50000, clicks: 500 }] };
        const res = await call('client-admin-report', { id: 'w1', op: 'save', report, tell: true }, EDITOR);
        expect(res.body.report.title).toBe('Instagram & Facebook ads');
        expect(mails[0].data.text[0]).toBe('We spent ₹1,000 on ads.');
        expect(mails[0].data.report.stats.map(s => s.value)).toEqual(['₹1,000', '50,000']);
        expect(mails[0].data.report.main).toMatchObject({ value: '500', label: 'clicks', cost: '₹2' });
        expect((await call('client-admin-report', { id: 'w1', op: 'save', report: { ...report, rows: [] } }, EDITOR)).body.field).toBe('rows');
        expect((await call('client-admin-report', { id: 'w1', op: 'save', report: { ...report, to: '2026-11-01' } }, EDITOR)).body.field).toBe('from');
    });
    it('only takes https links', async () => {
        expect((await call('client-admin-save', { id: 'w1', patch: { drives: [{ url: 'javascript:alert(1)' }] } }, EDITOR)).statusCode).toBe(400);
        expect((await call('client-admin-creative', { id: 'w1', op: 'add', files: [{ url: 'http://x.test/a.png' }] }, EDITOR)).statusCode).toBe(400);
    });
    it('deletes a dashboard with everything in it, and nothing else', async () => {
        expect((await call('client-admin-delete', { id: 'w1' }, EDITOR)).statusCode).toBe(403);
        await call('client-admin-delete', { id: 'w1' }, FOUNDER);
        expect([...db.store.keys()].filter(k => k.startsWith(W))).toEqual([]);
        expect(await doc('campaigns/c1')).toBeTruthy();
        expect(await doc('client_workspaces/w2')).toBeTruthy();
    });
});

describe('ads', () => {
    it('reads a Meta export with a total row', () => {
        const r = readAdsTable([
            ['Reporting starts', 'Reporting ends', 'Campaign name', 'Results', 'Reach', 'Impressions', 'Amount spent (INR)', 'Link clicks'],
            ['2026-12-01', '2026-12-07', 'Diwali', '40', '9,000', '20,000', '2,000.50', '300'],
            ['2026-12-01', '2026-12-07', 'New Year', '10', '4,000', '8,000', '1,000', '100'],
            ['2026-12-01', '2026-12-07', '', '50', '11,000', '28,000', '3,000.50', '400'],
        ]);
        expect(r).toMatchObject({ from: '2026-12-01', to: '2026-12-07', reach: 11000 });
        expect(r.rows).toHaveLength(2);
        expect(adTotals(r)).toMatchObject({ spend: 3000.5, clicks: 400, results: 50, reach: 11000 });
    });
    it('reads a Google export with title lines, and keeps a campaign called Total Fitness', () => {
        const r = readAdsTable([['Campaign report'], ['1 December 2026 - 7 December 2026'], ['Day', 'Campaign', 'Cost', 'Impr.', 'Clicks'], ['2026-12-01', 'Total Fitness', '500', '1000', '20'], ['Total: Account', '', '500', '1000', '20']]);
        expect(r.rows).toEqual([expect.objectContaining({ campaign: 'Total Fitness', date: '2026-12-01', spend: 500 })]);
    });
    it('finds the table in a tab-separated Google file', () => {
        const text = 'Campaign report\n1 December 2026, all time\nCampaign\tCost\tImpr.\nDiwali, North\t500\t1000\n';
        expect(readAdsTable(parseDelimited(adsTableText(text))).rows[0]).toMatchObject({ campaign: 'Diwali, North', spend: 500 });
    });
    it('says so when it is not an ads file', () => {
        expect(readAdsTable([['Name', 'Phone'], ['A', '1']]).error).toBeTruthy();
        expect(readAdsTable([]).error).toBeTruthy();
    });
    it('explains in words, compares like with like', () => {
        const before = { id: 'a', platform: 'meta', to: '2026-11-30', resultLabel: 'Purchases', rows: [{ spend: 1000, results: 10 }] };
        const now = { id: 'b', platform: 'meta', to: '2026-12-31', resultLabel: 'Purchases', rows: [{ spend: 1000, impressions: 10000, clicks: 100, results: 20, value: 4000 }] };
        const lines = explainAds(now, previousReport([before, now], now));
        expect(lines).toContain('20 purchases, at ₹50 each.');
        expect(lines).toContain('Each purchase cost 50% less than in the last report.');
        expect(lines.join(' ')).toContain('₹4 for every ₹1 spent');
        expect(explainAds({ rows: [] })).toEqual([]);
    });
    it('reads dates', () => {
        expect(cellDate('05/12/2026')).toBe('2026-12-05');
        expect(cellDate('12/25/2026')).toBe('2026-12-25');
        expect(cellDate('Dec 5, 2026')).toBe('2026-12-05');
        expect(cellDate('hello')).toBe('');
    });
});

describe('a full ad report', () => {
    const META = [
        ['Campaign name', 'Ad name', 'Age', 'Platform', 'Day', 'Reporting starts', 'Reporting ends', 'Results', 'Result indicator', 'Impressions', 'Amount spent (INR)', 'Link clicks', 'Website landing page views'],
        ['Sale', 'Reel A', '25-34', 'instagram', '2026-12-01', '2026-12-01', '2026-12-02', '20', 'actions:offsite_conversion.fb_pixel_purchase', '4000', '400', '100', '60'],
        ['Sale', 'Reel B', '18-24', 'audience_network', '2026-12-01', '2026-12-01', '2026-12-02', '10', 'actions:offsite_conversion.fb_pixel_purchase', '3000', '600', '50', '30'],
        ['Sale', 'Reel A', '25-34', 'instagram', '2026-12-02', '2026-12-01', '2026-12-02', '10', 'actions:offsite_conversion.fb_pixel_purchase', '2000', '200', '50', '20'],
    ];
    it('adds up by day and campaign, and once more for each breakdown', () => {
        const r = readAdsTable(META);
        expect(r.rows).toHaveLength(2);
        expect(adTotals(r)).toMatchObject({ spend: 1200, results: 40, clicks: 200 });
        expect(r).toMatchObject({ resultLabel: 'purchases', from: '2026-12-01', to: '2026-12-02', extras: { landingViews: 110 } });
        expect(r.breakdowns.ad.map(a => [a.name, a.spend, a.results])).toEqual([['Reel A', 600, 30], ['Reel B', 600, 10]].sort((a, b) => b[1] - a[1]));
        expect(r.breakdowns.placement.map(p => p.name)).toEqual(['Instagram', 'Other apps']);
        expect(adFunnel(r).map(s => s.value)).toEqual([9000, 200, 110, 40]);
        expect(adHighlights(r)[0]).toMatchObject({ id: 'ad', title: 'Best ad: Reel A' });
        expect(adHeadline(r)).toBe('Your ads were shown 9,000 times, and they brought 40 purchases.');
    });
    it('does not count subtotal rows twice', () => {
        const all = ['Sale', 'All', 'All', 'All', '', '2026-12-01', '2026-12-02', '40', '', '9000', '1200', '200', '110'];
        expect(adTotals(readAdsTable([META[0], all, ...META.slice(1)])).spend).toBe(1200);
        // A row that is not the sum of the others is real money.
        const real = ['Sale', 'Reel C', '', 'instagram', '2026-12-01', '2026-12-01', '2026-12-02', '1', '', '500', '90', '5', '2'];
        expect(adTotals(readAdsTable([...META, real])).spend).toBe(1290);
    });
    it('refuses another currency, and says when results are of different kinds', () => {
        expect(readAdsTable([['Campaign name', 'Amount spent (USD)', 'Impressions'], ['A', '10', '100']]).error).toContain('USD');
        expect(readAdsTable([['Campaign', 'Currency code', 'Cost', 'Impr.'], ['A', 'AED', '10', '100']]).error).toContain('AED');
        const two = readAdsTable([['Campaign name', 'Results', 'Result indicator', 'Amount spent (INR)', 'Impressions'], ['A', '5', 'actions:lead', '10', '100'], ['B', '900', 'reach', '10', '1000']]);
        expect(two.mixed).toEqual(['leads', 'people reached']);
        expect(two.resultLabel).toBe('');
        // Leads and people reached are never added up.
        expect(adTotals(two).results).toBe(0);
        expect(adGoals(two).map(g => [g.kind, g.results, g.cost])).toEqual([['leads', 5, 2], ['people reached', 900, 0.01]]);
        expect(explainAds(two)).toContain('5 leads, at ₹2 each.');
    });
    it('reads campaign names without the account’s shorthand', () => {
        const names = campaignNames(['Brand | Sale - Video | SD: 03-12-2026', 'Brand | Leads', 'Brand | Sale - Video | SD: 07-12-2026', 'Agency | Sales | Brand']);
        expect([...names.values()]).toEqual([{ name: 'Sale - Video', started: '2026-12-03' }, { name: 'Leads', started: '' }, { name: 'Sale - Video', started: '2026-12-07' }, { name: 'Agency, Sales, Brand', started: '' }]);
        expect(campaignNames(['Diwali']).get('Diwali').name).toBe('Diwali');
    });
    it('takes the days from Google’s title lines', () => {
        const text = 'Campaign report\n"December 1, 2026 - December 7, 2026"\nCampaign,Cost,Impr.,Conversions\nDiwali,500,1000,4\n';
        expect(readAdsTable(parseDelimited(text))).toMatchObject({ from: '2026-12-01', to: '2026-12-07', google: true, resultLabel: 'conversions' });
        expect(readAdsTable(parseDelimited(adsTableText(text))).rows).toHaveLength(1);
    });
    it('compares totals only over as many days', () => {
        const make = (id, from, to, spend, results) => ({ id, platform: 'meta', from, to, rows: [{ spend, results, clicks: 0, impressions: 0 }] });
        const week = make('b', '2026-12-08', '2026-12-14', 1000, 20);
        expect(compareAds(week, make('a', '2026-12-01', '2026-12-07', 2000, 10))).toEqual({ spend: -50, results: 100, costPerResult: -75 });
        expect(compareAds(week, make('a', '2026-11-01', '2026-11-30', 2000, 10))).toEqual({ costPerResult: -75 });
        expect(compareAds(week, null)).toEqual({});
    });
    it('fills quiet days, and turns long reports into weeks', () => {
        const rows = [{ date: '2026-12-02', spend: 5 }, { date: '2026-12-30', spend: 7 }];
        const s = adSeries({ from: '2026-12-01', to: '2026-12-31', rows }, 'spend');
        expect([s.unit, s.points.length, s.points[0].value]).toEqual(['day', 31, 0]);
        const w = adSeries({ from: '2026-10-01', to: '2026-12-31', rows }, 'spend');
        expect(w.unit).toBe('week');
        expect(w.points.reduce((a, p) => a + p.value, 0)).toBe(12);
        expect(w.points.at(-1).end).toBe('2026-12-31');
    });
    it('keeps the files, the breakdowns and the plan, and takes a report that is only a file', async () => {
        const file = { url: 'https://x.test/report.pdf', name: 'December.pdf', type: 'application/pdf', size: 2000, by: 'x' };
        const report = { ...readAdsTable(META), platform: 'meta', next: 'More of Reel A', files: [file] };
        const saved = (await call('client-admin-report', { id: 'w1', op: 'save', report }, EDITOR)).body.report;
        expect(saved).toMatchObject({ next: 'More of Reel A', files: [{ name: 'December.pdf', size: 2000 }], extras: { landingViews: 110 } });
        const { view } = (await call('client-view', { id: 'w1' }, CLIENT)).body;
        expect(view.reports[0].breakdowns.age).toHaveLength(2);
        mails = [];
        const only = await call('client-admin-report', { id: 'w1', op: 'save', tell: true, report: { platform: 'meta', from: '2026-12-01', to: '2026-12-31', files: [file] } }, EDITOR);
        expect(only.statusCode).toBe(200);
        const mail = JSON.stringify(clientMail(mails[0].data));
        expect(mail).toContain('December.pdf');
        expect(mail).not.toContain('undefined');
        expect((await call('client-admin-report', { id: 'w1', op: 'save', report: { ...report, files: [{ url: 'javascript:alert(1)' }] } }, EDITOR)).statusCode).toBe(400);
    });
    it('lists what happened lately, newest first', () => {
        const list = clientUpdates({ reports: [{ id: 'r', title: 'Dec ads', createdAt: '2026-12-20' }], creatives: [{ id: 'c', title: 'Poster', status: 'review', updatedAt: '2026-12-22', versions: [{ n: 2 }] }], messages: [{ id: 'm', from: 'client', text: 'x', at: '2026-12-25' }] });
        expect(list.map(u => u.title)).toEqual(['Version 2 added', 'New ads report']);
    });
});

describe('small rules', () => {
    it('orders sections by the kind of client', () => {
        expect(sectionsOf({ type: 'ticketing' })[0]).toBe('tickets');
        expect(sectionsOf({ type: 'creators', sections: ['files', 'creators', 'bogus'] })).toEqual(['creators', 'files', 'messages']);
        expect(sectionsOf({ type: 'toString' })).toEqual(sectionsOf({ type: 'full' }));
    });
    it('counts sales and fills quiet days', () => {
        const s = ticketSummary({ id: 'e', title: 'Show', ticketCategories: [] }, [
            { status: 'confirmed', totalAmount: 500, items: [{ name: 'A', count: 1 }], createdAt: '2026-12-01T10:00:00Z' },
            { status: 'confirmed', totalAmount: 0, items: [{ name: 'A', count: 3 }], createdAt: '2026-12-03T10:00:00Z' },
            { status: 'cancelled', totalAmount: 900, items: [{ name: 'A', count: 9 }], createdAt: '2026-12-03T10:00:00Z' },
        ]);
        expect(s).toMatchObject({ revenue: 500, sold: 1, free: 3, waiting: 0, bookings: 1 });
        expect(s.days.map(d => d.tickets)).toEqual([1]);
        expect(fillDays([{ date: '2026-12-01', tickets: 1 }, { date: '2026-12-03', tickets: 3 }], 'tickets').map(d => d.value)).toEqual([1, 0, 3]);
    });
    it('puts overdue money first in the to-do list', () => {
        const todos = clientTodos({
            me: { approve: true }, creatives: [{ status: 'review', title: 'A' }], campaigns: [], documents: [],
            invoices: [{ id: '1', number: 'N1', due: 10, state: 'pending' }, { id: '2', number: 'N2', due: 20, state: 'overdue' }],
        });
        expect(todos[0].id).toBe('invoice-2');
        expect(todos.map(t => t.kind)).toEqual(['invoice', 'invoice', 'creative']);
    });
    it('knows a Drive folder and a safe link', () => {
        expect(driveFolderId('https://drive.google.com/drive/folders/1AbCdEfGhIjK?usp=sharing')).toBe('1AbCdEfGhIjK');
        expect(driveFolderId('https://evil.com/folders/1AbCdEfGhIjK')).toBe('');
        expect(httpsLink('javascript:alert(1)')).toBe('');
    });
    it('writes an email for every kind', () => {
        ['invite', 'approval', 'report', 'message', 'invoice'].forEach(kind => {
            const m = clientMail({ kind, client: 'Brand', items: ['One'], text: kind === 'report' ? ['Line'] : 'Hi', url: 'https://newbi.live/client/1' });
            expect(m.subject && m.title && m.cta.label && m.blocks.length).toBeTruthy();
            expect(JSON.stringify(m)).not.toContain('undefined');
        });
    });
    it('shows a paid invoice as paid, and the days a report covers', () => {
        const paid = JSON.stringify(clientMail({ kind: 'invoice', client: 'Brand', items: ['NB-1'], invoices: [{ number: 'NB-1', total: '₹500', due: '', payOnline: false }] }));
        expect(paid).toContain('Paid in full');
        expect(paid).toContain('See the invoice');
        const days = (from, to) => clientMail({ kind: 'report', client: 'Brand', report: { from, to, main: { value: '4', label: 'clicks' } } }).blocks[0].figure.label;
        expect(days('2026-12-01', '2026-12-07')).toContain('1 to 7 Dec 2026');
        expect(days('2026-12-28', '2027-01-03')).toContain('28 Dec 2026 to 3 Jan 2027');
    });
});
