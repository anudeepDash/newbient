import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { FakeFirestore, fakeReq, fakeRes } from '../helpers/fakeFirestore.js';
import { setDbForTests } from '../../api/_lib/db.js';
import { setWhatsAppFetchForTests } from '../../api/_lib/whatsapp.js';
import { tellPostsOpened } from '../../api/_lib/postsOpen.js';
import { runQueue, queueStatus } from '../../api/_lib/outreachQueue.js';
import { handleOutreachAction } from '../../api/_lib/outreach.js';
import { plainBrief, taskLinksOf, briefLine, briefSummary, linksLine } from '../../src/lib/outreach/taskBrief.js';
import { runTaskReminders } from '../../api/_lib/taskReminders.js';
import { deliverablesFor } from '../../src/lib/outreach/deliverables.js';
import { TEMPLATES, problemsWith } from '../../scripts/submit-wa-templates.mjs';
import { WA_TEMPLATES } from '../../src/lib/outreach/whatsappTemplate.js';

/* A task made live sends its brief on WhatsApp; the team can send a task, group link or update by hand. */

const ADMIN = { uid: 'u-admin', email: 'ops@newbi.live', email_verified: true };
const NOW = Date.parse('2026-11-11T05:00:00Z');

// As saved by the campaign editor (Pinnaca's first story).
const STORY = {
    id: 's1', title: 'Instagram story 1', taskType: 'story', submissionsOpen: true, priority: 'required',
    description: '<div><b>Task 1 is Live </b>🎉</div><div><b><br></b></div><div><b>Repost this post on your stories</b></div><div><b>Visible Tag:</b></div><div>@pinnaca.in</div><div>@newbi.live</div>',
    referencePostUrl: 'https://www.instagram.com/p/De1pFFnMQCG/', referencePostLabel: 'Repost this poster',
    ticketLink: 'https://link.district.in/DSTRKT/t711e1bi', ticketLabel: 'Add this ticket link (story sticker)',
    googleFormLink: '', taskLinks: [{ label: 'Guidelines', url: 'https://drive.google.com/x' }, { label: 'Bad', url: 'not a link' }],
};

let db;
let sent;
const jobs = () => Object.entries(db.dump('outreach_queue'));
const call = async (action, body) => {
    const res = fakeRes();
    await handleOutreachAction(action, fakeReq({ body }), res, { decodedToken: ADMIN, db });
    return res;
};

beforeEach(() => {
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'test-token');
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '123');
    vi.stubEnv('LINK_SIGNING_SECRET', 'test-secret');
    vi.stubEnv('OUTREACH_WA_PER_MINUTE', '50');
    vi.stubEnv('CRON_SECRET', '');
    ['CAMPAIGN_TASK_LIVE', 'CAMPAIGN_GROUP_LINK', 'CAMPAIGN_UPDATE', 'CAMPAIGN_POSTS_OPEN'].forEach(n => vi.stubEnv(`WHATSAPP_TEMPLATE_${n}`, n.toLowerCase()));
    db = new FakeFirestore({
        'campaigns/c1': { title: 'Pinnaca 2026', status: 'Open', whatsappLink: 'https://chat.whatsapp.com/BMFfOyhb', tasks: [STORY, { id: 'r1', title: 'Instagram reel 1', submissionsOpen: false }] },
        // Approved but not messaged yet, in the group, already sent this story, applied only, paid, removed.
        'campaigns/c1/applications/a1': { fullName: 'Riya Sharma', phone: '+919876500001', status: 'shortlisted' },
        'campaigns/c1/applications/a2': { fullName: 'Arjun K', phone: '+919876500002', status: 'joined', joinedAt: '2026-11-01' },
        'campaigns/c1/applications/a3': { fullName: 'Meera', phone: '+919876500003', status: 'joined', deliverables: { s1: { status: 'submitted' } } },
        'campaigns/c1/applications/a4': { fullName: 'Kabir', phone: '+919876500004', status: 'applied' },
        'campaigns/c1/applications/a5': { fullName: 'Zoya', phone: '+919876500005', status: 'paid' },
        'campaigns/c1/applications/a6': { fullName: 'Dev', phone: '+919876500006', status: 'removed' },
        'admins/x': { email: 'ops@newbi.live', role: 'admin' },
    });
    setDbForTests(db);
    sent = [];
    setWhatsAppFetchForTests(async (url, init) => {
        sent.push(JSON.parse(init.body));
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.${sent.length}` }] }) };
    });
});

afterEach(() => {
    vi.unstubAllEnvs();
    setDbForTests(null);
    setWhatsAppFetchForTests(null);
});

describe('task brief', () => {
    it('turns the rich text into lines and collects the real links', () => {
        expect(plainBrief(STORY.description)).toBe('Task 1 is Live 🎉\n\nRepost this post on your stories\nVisible Tag:\n@pinnaca.in\n@newbi.live');
        expect(taskLinksOf(STORY).map(l => l.label)).toEqual(['Repost this poster', 'Add this ticket link (story sticker)', 'Guidelines']);
        // The "Task 1 is Live" heading goes (the message says so), and the tags join their label.
        expect(briefLine(STORY)).toBe('Repost this post on your stories · Visible Tag: @pinnaca.in @newbi.live');
        expect(linksLine(taskLinksOf(STORY), 120)).toBe('Repost this poster: https://www.instagram.com/p/De1pFFnMQCG/');
    });

    it('keeps the task message short: whole lines up to the limit, then …', () => {
        const long = { description: '<p>Repost the poster on your story</p><p>Tag @pinnaca.in and @newbi.live</p><p>Add the ticket link as a link sticker and keep it up for 24 hours, do not delete it before the event</p>' };
        expect(briefSummary(long, 80)).toBe('Repost the poster on your story · Tag @pinnaca.in and @newbi.live …');
        expect(briefSummary(STORY)).toBe('Repost this post on your stories · Visible Tag: @pinnaca.in @newbi.live');
        expect(briefSummary({ description: 'x'.repeat(300) }, 50)).toHaveLength(50);
    });

    it('shows the links on the creator page only once the task is open', () => {
        const [story, reel] = deliverablesFor({ tasks: [STORY, { ...STORY, id: 'r1', submissionsOpen: false }] });
        expect(story.links).toHaveLength(3);
        expect(reel.links).toEqual([]);
    });
});

describe('a task made live', () => {
    it('sends its brief to every approved creator who still owes it, once', async () => {
        expect(await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1', 'r1'], now: NOW, start: false })).toEqual({ queued: 2, kind: 'task_live', off: false });
        const queued = jobs();
        expect(queued.map(([id]) => id).sort()).toEqual(['task_live_c1_a1_s1', 'task_live_c1_a2_s1']);
        expect(queued[0][1]).toMatchObject({ kind: 'task_live', data: { taskIds: ['s1'], taskTitle: 'Instagram story 1', dueAt: 'No fixed date' } });
        expect(queued[0][1].data.links).toContain('https://link.district.in/DSTRKT/t711e1bi');

        await runQueue({ db, deadline: Date.now() + 5000, sleep: async () => {} });
        expect(sent).toHaveLength(2);
        const msg = sent[0];
        expect(msg.template.name).toBe('campaign_task_live');
        const [header, body, button] = msg.template.components;
        expect(header.parameters[0].type).toBe('image');
        expect(body.parameters.map(p => p.text).slice(0, 3)).toEqual(['Riya', 'Pinnaca 2026', 'Instagram story 1']);
        expect(body.parameters.every(p => !/[\n\t]/.test(p.text))).toBe(true);
        expect(button).toMatchObject({ sub_type: 'url', index: '0' });

        // Opening it again (closed and reopened) doesn't send it twice.
        expect((await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1'], now: NOW + 86_400_000, start: false })).queued).toBe(0);
    });

    it('falls back to the short notice while the brief template is off', async () => {
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_TASK_LIVE', '');
        // Every approved creator who owes it, the just-shortlisted included (the old notice only reached the group).
        expect(await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1'], now: NOW, start: false })).toEqual({ queued: 2, kind: 'posts_open', off: false });
        const queued = jobs();
        expect(queued.map(([id]) => id).sort()).toEqual(['task_live_c1_a1_s1', 'task_live_c1_a2_s1']);
        expect(queued[0][1]).toMatchObject({ kind: 'posts_open', data: { opensAt: 'today', whatToPost: 'Instagram story 1', taskIds: ['s1'] } });

        await runQueue({ db, deadline: Date.now() + 5000, sleep: async () => {} });
        expect(sent.map(m => m.template.name)).toEqual(['campaign_posts_open', 'campaign_posts_open']);
        // Once a person had it on either template, opening it again doesn't send it twice.
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_TASK_LIVE', 'campaign_task_live');
        expect((await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1'], now: NOW, start: false })).queued).toBe(0);
    });

    it('says nobody was told when neither template is on', async () => {
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_TASK_LIVE', '');
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_POSTS_OPEN', '');
        expect(await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1'], now: NOW, start: false })).toEqual({ queued: 0, kind: null, off: true });
        expect(jobs()).toHaveLength(0);
    });
});

describe('a task made live, for creators shortlisted in the app', () => {
    beforeEach(() => {
        // Shortlisted in the app; also on the outreach list (same number as a2); sent the story in; paid; no number; only applied.
        db.store.set('creators/cr1', { uid: 'u1', name: 'Tara Singh', whatsapp: '9876511111', shortlistedCampaigns: ['c1'] });
        db.store.set('creators/cr2', { uid: 'u2', name: 'Arjun K', phone: '+91 98765 00002', shortlistedCampaigns: ['c1'] });
        db.store.set('creators/cr3', { uid: 'u3', name: 'Ira', phone: '9876533333', shortlistedCampaigns: ['c1'] });
        db.store.set('campaigns/c1/submissions/u3', { tasks: { s1: { status: 'approved' } } });
        db.store.set('creators/cr4', { uid: 'u4', name: 'Om', phone: '9876544444', shortlistedCampaigns: ['c1'], campaignPayouts: { c1: { status: 'paid' } } });
        db.store.set('creators/cr5', { uid: 'u5', name: 'Noor', shortlistedCampaigns: ['c1'] });
        db.store.set('creators/cr6', { uid: 'u6', name: 'Sam', phone: '9876566666', joinedCampaigns: ['c1'] });
    });

    it('sends them the brief too, with a button that opens the campaign in the app', async () => {
        // a1 and a2 from outreach, Tara from the app; Arjun isn't told twice.
        expect((await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1'], start: false })).queued).toBe(3);
        const appJobs = jobs().filter(([id]) => id.includes('_cr_'));
        expect(appJobs.map(([id]) => id)).toEqual(['task_live_c1_cr_cr1_s1']);
        expect(appJobs[0][1]).toMatchObject({ kind: 'template', data: { phone: '+919876511111', template: 'campaign_task_live', creatorId: 'cr1', taskIds: ['s1'], buttons: [{ index: 0, param: 'c-c1' }] } });
        expect(appJobs[0][1].data.bodyParams.slice(0, 3)).toEqual(['Tara', 'Pinnaca 2026', 'Instagram story 1']);

        await runQueue({ db, deadline: Date.now() + 5000, sleep: async () => {} });
        const tara = sent.find(m => m.to === '919876511111');
        expect(tara.template.name).toBe('campaign_task_live');
        expect((await queueStatus(db, 'c1')).taskTold.s1).toContain('creator:cr1');

        // Opening it again doesn't send it twice.
        expect((await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1'], start: false })).queued).toBe(0);
    });

    it('can be sent by hand, saying why someone was skipped', async () => {
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'task_live', taskId: 's1', appIds: [], creatorIds: ['cr1', 'cr2', 'cr3', 'cr4', 'cr5', 'cr6'] });
        expect(res.statusCode).toBe(200);
        expect(res.body.queued).toBe(1);
        expect(res.body.skipped).toEqual([
            { id: 'cr2', reason: 'on_outreach' }, { id: 'cr3', reason: 'posts_in' }, { id: 'cr4', reason: 'paid' },
            { id: 'cr5', reason: 'no_phone' }, { id: 'cr6', reason: 'not_approved' },
        ]);
    });

    it('isn’t sent once the task closes', async () => {
        await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1'], start: false });
        const c = db.store.get('campaigns/c1');
        db.store.set('campaigns/c1', { ...c, tasks: c.tasks.map(t => ({ ...t, submissionsOpen: false })) });
        await runQueue({ db, deadline: Date.now() + 5000, sleep: async () => {} });
        expect(sent.find(m => m.to === '919876511111')).toBeUndefined();
    });
});

describe('Send on WhatsApp (outreach-wa-send)', () => {
    it('sends a task again to the people picked, skipping who isn’t approved', async () => {
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'task_live', taskId: 's1', appIds: ['a1', 'a4', 'a3'] });
        expect(res.statusCode).toBe(200);
        expect(res.body.queued).toBe(1);
        expect(res.body.skipped).toEqual([{ id: 'a4', reason: 'not_approved' }, { id: 'a3', reason: 'posts_in' }]);
        expect(sent[0].template.name).toBe('campaign_task_live');
    });

    it('sends a task anyone missed on the short notice while the brief waits for Meta', async () => {
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_TASK_LIVE', '');
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'task_live', taskId: 's1', appIds: ['a1', 'a2'] });
        expect(res.statusCode).toBe(200);
        expect(res.body.queued).toBe(2);
        expect(sent.map(m => m.template.name)).toEqual(['campaign_posts_open', 'campaign_posts_open']);
        // The admin sees who has had this task's message.
        expect((await queueStatus(db, 'c1')).taskTold.s1.sort()).toEqual(['a1', 'a2']);
    });

    it('won’t send a task while neither of its templates is on', async () => {
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_TASK_LIVE', '');
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_POSTS_OPEN', '');
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'task_live', taskId: 's1', appIds: ['a1'] });
        expect(res.statusCode).toBe(409);
    });

    it('won’t send a task that isn’t open', async () => {
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'task_live', taskId: 'r1', appIds: ['a1'] });
        expect(res.statusCode).toBe(409);
    });

    it('sends the campaign’s group link with a signed Joined button', async () => {
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'group_link', appIds: ['a1', 'a6'] });
        expect(res.body).toMatchObject({ queued: 1, skipped: [{ id: 'a6', reason: 'not_approved' }] });
        const [, body, joined, stop] = sent[0].template.components;
        expect(body.parameters[2].text).toBe('https://chat.whatsapp.com/BMFfOyhb');
        expect(joined.parameters[0].payload).toMatch(/^j1\.c1\.a1\./);
        expect(stop.parameters[0].payload).toBe('stop');
    });

    it('sends an update with a link, and refuses one without a link', async () => {
        expect((await call('outreach-wa-send', { campaignId: 'c1', kind: 'update', note: 'Passes\nat 3 PM', appIds: ['a2'] })).statusCode).toBe(400);
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'update', note: 'Passes\nat 3 PM', link: 'https://maps.app.goo.gl/x', appIds: ['a2'] });
        expect(res.body.queued).toBe(1);
        expect(sent[0].template.components[1].parameters.map(p => p.text)).toEqual(['Arjun', 'Pinnaca 2026', 'Passes at 3 PM', 'https://maps.app.goo.gl/x']);
    });

    it('says how to switch a template on when it isn’t approved yet', async () => {
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_GROUP_LINK', '');
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'group_link', appIds: ['a1'] });
        expect(res.statusCode).toBe(409);
        expect(res.body.error).toContain('WHATSAPP_TEMPLATE_CAMPAIGN_GROUP_LINK');
    });

    it('matches the templates submitted to Meta', () => {
        for (const kind of ['task_live', 'task_brief', 'task_reminder', 'group_link', 'update']) {
            const t = TEMPLATES.find(x => x.name === WA_TEMPLATES[kind].name);
            expect(t.body).toBe(WA_TEMPLATES[kind].body);
            expect(problemsWith(t)).toEqual([]);
        }
    });
});

describe('the shorter task message (campaign_task_brief)', () => {
    it('takes over from the long one once switched on', async () => {
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_TASK_BRIEF', 'campaign_task_brief');
        expect((await tellPostsOpened({ db, campaignId: 'c1', taskIds: ['s1'], start: false })).kind).toBe('task_brief');
        await runQueue({ db, deadline: Date.now() + 5000, sleep: async () => {} });
        expect(sent.map(m => m.template.name)).toEqual(['campaign_task_brief', 'campaign_task_brief']);
        expect(sent[0].template.components[1].parameters.map(p => p.text)).toEqual(['Riya', 'Pinnaca 2026', 'Instagram story 1', 'No fixed date', 'Repost this post on your stories · Visible Tag: @pinnaca.in @newbi.live']);
    });
});

describe('task reminders', () => {
    const HOUR = 3_600_000;
    beforeEach(() => {
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_TASK_REMINDER', 'campaign_task_reminder');
        db.store.set('creators/cr1', { uid: 'u1', name: 'Tara Singh', whatsapp: '9876511111', shortlistedCampaigns: ['c1'] });
    });

    it('saves the times the team picks, and refuses times in the past', async () => {
        const soon = new Date(Date.now() + 2 * HOUR).toISOString();
        const later = new Date(Date.now() + 26 * HOUR).toISOString();
        expect((await call('outreach-task-reminders', { campaignId: 'c1', taskId: 's1', times: [new Date(Date.now() - HOUR).toISOString()] })).statusCode).toBe(400);
        expect((await call('outreach-task-reminders', { campaignId: 'c1', taskId: 's1', times: Array.from({ length: 6 }, (_, i) => new Date(Date.now() + (i + 1) * HOUR).toISOString()) })).statusCode).toBe(400);
        const res = await call('outreach-task-reminders', { campaignId: 'c1', taskId: 's1', times: [later, soon] });
        expect(res.statusCode).toBe(200);
        expect(res.body.reminders.map(r => r.taskId)).toEqual(['s1', 's1']);
        expect(res.body.reminders[0].at <= res.body.reminders[1].at).toBe(true);
        // Saving again replaces them; an empty list turns them off.
        await call('outreach-task-reminders', { campaignId: 'c1', taskId: 's1', times: [] });
        expect(Object.keys(db.dump('task_reminders'))).toHaveLength(0);
    });

    it('reminds everyone approved who still owes the task when its time comes, once', async () => {
        const at = new Date(Date.now() + 2 * HOUR).toISOString();
        await call('outreach-task-reminders', { campaignId: 'c1', taskId: 's1', times: [at] });
        // Not yet.
        expect(await runTaskReminders({ db })).toEqual({ slots: 0, queued: 0 });
        // Its time: a1 and a2 from outreach and Tara from the app (Meera sent it, Kabir isn't approved, Zoya is paid).
        const report = await runTaskReminders({ db, now: Date.parse(at) + 60_000 });
        expect(report).toEqual({ slots: 1, queued: 3 });
        expect(jobs().map(([, j]) => j.kind).sort()).toEqual(['task_reminder', 'task_reminder', 'template']);
        await runQueue({ db, deadline: Date.now() + 5000, sleep: async () => {} });
        expect(sent.map(m => m.template.name)).toEqual(['campaign_task_reminder', 'campaign_task_reminder', 'campaign_task_reminder']);
        expect(sent.find(m => m.to === '919876500001').template.components[1].parameters.map(p => p.text)).toEqual(['Riya', 'Instagram story 1', 'Pinnaca 2026', 'No fixed date']);
        // Done: the time is gone and logged; running again sends nothing.
        expect(await runTaskReminders({ db, now: Date.parse(at) + 120_000 })).toEqual({ slots: 0, queued: 0 });
        expect(db.store.get('campaigns/c1/private/outreach').taskReminderLog.s1[0]).toMatchObject({ at: `${at.slice(0, 16)}:00.000Z`, queued: 3, note: '3 queued' });
        // A reminder doesn't count as having had the task message.
        expect((await queueStatus(db, 'c1')).taskTold.s1 || []).not.toContain('creator:cr1');
    });

    it('skips anyone whose post came in after it was queued, and sends nothing for a closed task', async () => {
        const at = new Date(Date.now() + HOUR).toISOString();
        await call('outreach-task-reminders', { campaignId: 'c1', taskId: 's1', times: [at] });
        const c = db.store.get('campaigns/c1');
        db.store.set('campaigns/c1', { ...c, tasks: c.tasks.map(t => ({ ...t, submissionsClosed: true })) });
        expect(await runTaskReminders({ db, now: Date.parse(at) + 60_000 })).toEqual({ slots: 1, queued: 0 });
        expect(db.store.get('campaigns/c1/private/outreach').taskReminderLog.s1[0].note).toBe('the task was closed');
    });

    it('sends nothing for a task set back to not open yet, and says so', async () => {
        const at = new Date(Date.now() + HOUR).toISOString();
        await call('outreach-task-reminders', { campaignId: 'c1', taskId: 's1', times: [at] });
        const c = db.store.get('campaigns/c1');
        db.store.set('campaigns/c1', { ...c, tasks: c.tasks.map(t => ({ ...t, submissionsOpen: false })) });
        expect(await runTaskReminders({ db, now: Date.parse(at) + 60_000 })).toEqual({ slots: 1, queued: 0 });
        expect(db.store.get('campaigns/c1/private/outreach').taskReminderLog.s1[0].note).toBe('the task isn’t open yet');
    });

    it('goes as the task message again while the reminder template waits for Meta', async () => {
        vi.stubEnv('WHATSAPP_TEMPLATE_CAMPAIGN_TASK_REMINDER', '');
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'task_reminder', taskId: 's1', appIds: ['a1'], creatorIds: [] });
        expect(res.body.queued).toBe(1);
        expect(sent[0].template.name).toBe('campaign_task_live');
    });

    it('can be sent now by hand, once per person per day', async () => {
        const res = await call('outreach-wa-send', { campaignId: 'c1', kind: 'task_reminder', taskId: 's1', appIds: ['a1', 'a3'], creatorIds: ['cr1'] });
        expect(res.statusCode).toBe(200);
        expect(res.body.queued).toBe(2);
        expect(res.body.skipped).toEqual([{ id: 'a3', reason: 'posts_in' }]);
        const again = await call('outreach-wa-send', { campaignId: 'c1', kind: 'task_reminder', taskId: 's1', appIds: ['a1'], creatorIds: [] });
        expect(again.body).toMatchObject({ queued: 0, skipped: [{ id: 'a1', reason: 'reminded' }] });
    });
});
