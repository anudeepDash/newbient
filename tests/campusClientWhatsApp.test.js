import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { imageHeaderFor, setApprovedTemplatesForTests, setWhatsAppFetchForTests } from '../api/_lib/whatsapp.js';
import { tellStudent } from '../api/_lib/campus.js';
import { handleClientAction } from '../api/_lib/clientDashboard.js';
import { textClient } from '../api/_lib/clientWhatsApp.js';
import { contactIdFor } from '../api/_lib/outreachThreads.js';
import { TEMPLATES, problemsWith } from '../scripts/submit-wa-templates.mjs';

/* Campus and client dashboard messages on WhatsApp: what goes out matches what Meta approves, and only to people who should get it. */

const OURS = TEMPLATES.filter(t => /^(campus|client)_/.test(t.name));
const byName = (name) => OURS.find(t => t.name === name);
let db;
let sent;

beforeEach(() => {
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'test-token');
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '123');
    setApprovedTemplatesForTests(OURS.map(t => t.name));
    db = new FakeFirestore({
        'users/riya': { name: 'Riya Sharma', phone: '+919876500001' },
        'campus_students/riya': { status: 'verified', profile: { whatsapp: '98765 00002' } },
        'users/aman': { name: 'Aman', phone: '+919876500003' },
        'campus_students/aman': { status: 'verified' },
    });
    setDbForTests(db);
    sent = [];
    setWhatsAppFetchForTests(async (_url, init) => {
        if (!init?.body) return { ok: true, status: 200, json: async () => ({ data: [] }) };
        sent.push(JSON.parse(init.body));
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.${sent.length}` }] }) };
    });
});
afterEach(() => { vi.unstubAllEnvs(); setDbForTests(null); setWhatsAppFetchForTests(null); setApprovedTemplatesForTests([]); });

const part = (m, type) => m.template.components.find(c => c.type === type);
/* The same number of variables, a picture, and a button value exactly when the template's button takes one. */
const fits = (m) => {
    const t = byName(m.template.name);
    expect(part(m, 'body').parameters, t.name).toHaveLength(t.samples.length);
    expect(part(m, 'header').parameters[0].type).toBe('image');
    expect(Boolean(part(m, 'button')), t.name).toBe(Boolean(t.buttons?.[0]?.url.includes('{{1}}')));
};

describe('the templates', () => {
    it('pass Meta’s checks and have their picture', () => {
        expect(OURS).toHaveLength(13);
        for (const t of OURS) {
            expect(problemsWith(t), t.name).toEqual([]);
            expect(fs.existsSync(t.header.image), t.header.image).toBe(true);
            expect(imageHeaderFor(t.name).link.endsWith(t.header.image.replace('public', '')), t.name).toBe(true);
        }
    });
});

describe('students', () => {
    const say = {
        'campus-verified': ['campus_verified', { college: 'North City College', until: '2027-12-31' }],
        'campus-again': ['campus_id_again', { reason: 'Too blurry' }],
        'campus-task-done': ['campus_task_approved', { title: 'Try Fizz', points: 50, badge: 'First Task', task: 't1' }],
        'campus-task-again': ['campus_task_changes', { title: 'Try Fizz', note: 'Add a photo', task: 't1' }],
        'campus-ambassador-yes': ['campus_selected', { brand: 'Fizz', kind: 'ambassador', ends: '2027-03-31' }],
        'campus-ambassador-off': ['campus_role_ended', { brand: 'Fizz', kind: 'ambassador', note: 'You left' }],
        'campus-ambassador-task': ['campus_new_task', { brand: 'Fizz', title: 'Put up a poster', task: 't2', ends: '2027-01-20' }],
        'campus-certificate': ['campus_certificate_ready', { brand: 'Fizz', kind: 'ambassador', program: 'p1', ends: '2027-03-31' }],
    };
    it('get each answer on the number they gave as their WhatsApp', async () => {
        for (const [event, [template, data]] of Object.entries(say)) {
            sent = [];
            await tellStudent(event, 'riya', data);
            expect(sent.map(m => [m.to, m.template.name])).toEqual([['919876500002', template]]);
            fits(sent[0]);
        }
    });
    it('fall back to the account’s number, and hear nothing there after STOP', async () => {
        await tellStudent('campus-again', 'aman', { reason: 'Blurry' });
        expect(sent[0].to).toBe('919876500003');
        db.store.set(`creator_contacts/${contactIdFor('+919876500003')}`, { whatsappOptOut: { at: '2027-01-01' } });
        const r = await tellStudent('campus-again', 'aman', { reason: 'Blurry' });
        expect(sent).toHaveLength(1);
        expect(r.inApp.status).toBe('sent');
    });
    it('aren’t sent news or a no', async () => {
        await tellStudent('campus-ambassador-no', 'riya', { brand: 'Fizz' });
        await tellStudent('campus-news', 'riya', { title: 'New', body: 'x', link: '/campus' });
        expect(sent).toHaveLength(0);
    });
});

describe('clients', () => {
    const w = { id: 'w1', name: 'Brand' };
    const people = [{ email: 'priya@brand.com', name: 'Priya', phone: '+919876500009' }, { email: 'b@brand.com', name: 'B' }];
    it('get each message only where there’s a number', async () => {
        for (const d of [{ kind: 'invite' }, { kind: 'approval', items: ['Reel', 'Story'] }, { kind: 'report', items: ['Ads'], text: ['We spent ₹10.'] }, { kind: 'message', text: 'Hi\nthere' }, { kind: 'invoice', items: ['NB-1'], due: 45000 }]) {
            sent = [];
            expect(await textClient(w, people, d, { section: 'work', db })).toBe(1);
            fits(sent[0]);
            expect(part(sent[0], 'button').parameters[0].text).toBe('w1/work');
        }
        expect(part(sent[0], 'body').parameters[3].text).toBe('45,000');
    });
    it('aren’t asked for a paid invoice, or messaged after STOP or before approval', async () => {
        expect(await textClient(w, people, { kind: 'invoice', items: ['NB-1'], due: 0 }, { db })).toBe(0);
        setApprovedTemplatesForTests([]);
        expect(await textClient(w, people, { kind: 'invite' }, { db })).toBe(0);
        setApprovedTemplatesForTests(OURS.map(t => t.name));
        db.store.set(`creator_contacts/${contactIdFor('+919876500009')}`, { whatsappOptOut: { at: '2027-01-01' } });
        expect(await textClient(w, people, { kind: 'invite' }, { db })).toBe(0);
        expect(sent).toHaveLength(0);
    });
    it('have their number saved, checked and cleared from the admin, and the email still goes without WhatsApp', async () => {
        db.store.set('admins/boss@newbi.live', { uid: 'boss', email: 'boss@newbi.live', role: 'founder' });
        db.store.set('client_workspaces/w1', { name: 'Brand', type: 'full', emails: [], people: [] });
        const mails = [];
        const deps = { mail: async (to) => { mails.push(to); return { ok: true }; }, text: (...a) => textClient(...a) };
        const ask = async (body) => { const res = fakeRes(); await handleClientAction('client-admin-people', fakeReq({ body: { id: 'w1', email: 'priya@brand.com', ...body } }), res, { decodedToken: { uid: 'boss', email: 'boss@newbi.live', email_verified: true }, db, deps }); return res; };
        expect((await ask({ op: 'add', phone: '12' })).body.field).toBe('phone');
        expect((await ask({ op: 'add', name: 'Priya', phone: '98765 00009' })).body.client.people[0].phone).toBe('+919876500009');
        expect(mails).toEqual(['priya@brand.com']);
        expect(sent.map(m => m.template.name)).toEqual(['client_dashboard_ready']);
        expect((await ask({ op: 'update', billing: false })).body.client.people[0].phone).toBe('+919876500009');
        expect((await ask({ op: 'update', phone: '' })).body.client.people[0].phone).toBe('');
    });
});
