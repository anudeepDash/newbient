import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { render, TEMPLATES } from '../api/_lib/mail/templates/index.js';
import { EVENTS, notify } from '../api/_lib/notify.js';
import { campaignMailData, openCampaignCards } from '../src/lib/outreach/campaignMail.js';
import { openCampaigns } from '../api/_lib/mail/openCampaigns.js';

vi.mock('../api/_lib/mail/send.js', () => ({ sendTransactional: vi.fn(async () => ({ ok: true, status: 'sent' })) }));
const { sendTransactional } = await import('../api/_lib/mail/send.js');
const opts = { origin: 'https://www.newbi.live', appOrigin: 'https://app.newbi.live' };
const pic = (n) => `https://x.test/${n}.jpg`;

describe('Campus emails', () => {
    beforeEach(() => { vi.mocked(sendTransactional).mockClear(); setDbForTests(new FakeFirestore({ 'users/riya': { name: 'Riya', email: 'riya@mail.com' } })); });
    afterEach(() => setDbForTests(null));

    const events = Object.keys(EVENTS).filter(e => e.startsWith('campus-') && EVENTS[e].email);
    it('there is one for every event that emails, and a no and the news stay in the app', () => {
        expect(events).toHaveLength(10);
        events.forEach(e => expect(TEMPLATES[e], e).toBeTypeOf('function'));
        expect(EVENTS['campus-ambassador-no'].email).toBeUndefined();
        expect(EVENTS['campus-news'].email).toBeUndefined();
    });
    it('go to the account address, from Newbi Campus', async () => {
        await notify('campus-verified', 'riya', { college: 'North City College', until: '2027-07-31' });
        expect(vi.mocked(sendTransactional).mock.calls[0].slice(0, 2)).toEqual(['campus-verified', 'riya@mail.com']);
        const mail = render('campus-verified', { name: 'Riya', college: 'North <b>City</b>', until: '2027-07-31' }, opts);
        expect(mail.sender).toBe('campus');
        expect(mail.html).toContain('Until 31 Jul 2027');
        expect(mail.html).not.toContain('<b>City');
    });
    it('link into the app, at the task or programme they are about', () => {
        expect(render('campus-task-again', { title: 'Posters', task: 't1' }, opts).html).toContain('https://app.newbi.live/campus?task=t1');
        expect(render('campus-certificate', { brand: 'Fizz', program: 'p1' }, opts).html).toContain('https://app.newbi.live/campus/certificate/p1');
        expect(render('campus-ambassador-yes', { brand: 'Fizz', kind: 'internship', role: 'Design intern' }, opts).subject).toBe('You’re in: Design intern at Fizz');
    });
});

describe('campaigns in creator emails', () => {
    const open = (id, extra) => ({ id, title: id, status: 'Open', targetCity: 'Any', thumbnail: pic(id), createdAt: `2026-12-0${id.length}`, ...extra });
    it('takes only pictures a mail app can load', () => {
        const d = campaignMailData({ thumbnail: pic('t'), brandLogo: 'data:image/png;base64,xx', payoutPerCreator: 3000, lineup: [{ name: 'A', image: pic('a') }, { name: 'B', spotify: 'x' }], tasks: [{ title: 'Reel', platform: 'instagram', deadline: '2027-01-10', description: 'secret brief' }] });
        expect(d).toMatchObject({ image: pic('t'), brandLogo: '', payout: '₹3,000', artists: [{ name: 'A', image: pic('a') }], posts: [{ title: 'Reel', platform: 'Instagram', due: '2027-01-10' }] });
        expect(JSON.stringify(d)).not.toContain('secret');
    });
    it('offers up to three open campaigns in their city', () => {
        const list = [open('a'), open('bb', { targetCity: 'Mumbai' }), open('ccc', { targetCity: 'Pune' }), open('dddd', { status: 'Draft' }), open('eeeee', { thumbnail: '' }), open('ffffff', { websiteApplyEnabled: false })];
        expect(openCampaignCards(list, 'Pune', 'https://app.newbi.live').map(c => c.title)).toEqual(['ccc', 'a']);
        expect(openCampaignCards([1, 2, 3, 4, 5].map(n => open('x'.repeat(n))), 'Pune')).toHaveLength(3);
    });
    it('never stops an email when they can’t be read', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(await openCampaigns({ collection: () => { throw new Error('down'); } }, 'Pune')).toEqual([]);
        vi.restoreAllMocks();
    });
    it('shows the picture, the brand’s logo and who is playing', () => {
        const { html, text } = render('campaign-shortlisted', { name: 'Riya', campaignTitle: 'Pinnaca', brand: 'Pinnaca', campaignUrl: 'https://app.newbi.live/c/1', ...campaignMailData({ thumbnail: pic('t'), brandLogo: pic('logo'), lineup: [{ name: 'Raftaar', image: pic('r') }] }) }, opts);
        ['t', 'logo', 'r'].forEach(n => expect(html).toContain(pic(n)));
        expect(text).toContain('Who’s playing: Raftaar');
    });
});
