import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { routeFromPath } from '../api/og.js';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { handleCampus, moveCampus, runCampusCleanup } from '../api/_lib/campus.js';
import { cutDown, mapOf, prefixFor, profileLink, readProfile } from '../src/lib/campusProfile.js';
import { EVENTS } from '../api/_lib/notify.js';
import { handleNbAction } from '../api/_lib/nbPoints.js';
import { liveListings, fullListing, readListing } from '../api/_lib/showListings.js';
import { collegeEmail, collegeKey, gradYears, readStudentPrice, verifiedUntil } from '../src/lib/campus.js';

const NOW = Date.parse('2026-12-31T06:00:00Z');
const DAY = 86400000;
const people = { riya: { uid: 'riya', email: 'riya@gmail.com' }, aman: { uid: 'aman' }, boss: { uid: 'boss', email: 'boss@newbi.live' }, gate: { uid: 'gate', email: 'gate@newbi.live' } };
const roles = { boss: 'founder', gate: 'scanner' };
const details = { name: 'Riya Sharma', college: 'North City College', course: 'B.Com', city: 'Delhi', gradYear: 2028 };
const task = { title: 'Try Fizz', kind: 'newbi', steps: ['Do it'], points: 50, ends: '2027-01-20', proof: 'text' };

describe('Campus rules', () => {
    it('knows a college address from one anyone can get', () => {
        for (const e of ['a@iitd.ac.in', 'a@cs.x.edu.in', 'a@mit.edu']) expect(collegeEmail(e).ok).toBe(true);
        for (const e of ['a@gmail.com', 'a@edu.in.evil.com', 'a@myac.in', 'a@ac.in', 'a@edu.in', 'a@christuniversity.in', 'nope']) expect(collegeEmail(e).ok).toBe(false);
        const known = { 'christuniversity.in': 'Christ University' };
        expect(collegeEmail('a@bba.christuniversity.in', known)).toMatchObject({ ok: true, college: 'Christ University' });
        expect(collegeEmail('a@notchristuniversity.in', known).ok).toBe(false);
    });
    it('lasts a year, and never past the end of college', () => {
        expect(verifiedUntil('2026-12-31', 2028)).toBe('2027-12-31');
        expect(verifiedUntil('2026-12-31', 2027)).toBe('2027-07-31');
        expect(gradYears('2026-12-31')[0]).toBe(2027);
        expect(gradYears('2026-05-01')[0]).toBe(2026);
        expect(collegeKey('St. Stephen’s College')).toBe(collegeKey('st stephens  college'));
    });
});

describe('Campus', () => {
    let db; let files; let mails; let told; let now;
    beforeEach(() => { db = new FakeFirestore({ 'users/riya': { name: 'Riya', capabilities: { member: true } } }); files = new Map(); mails = []; told = []; now = NOW; });
    const call = async (action, who, body, method = body ? 'POST' : 'GET', query = {}) => {
        const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
        await handleCampus({ method, query: { action, ...query }, body, headers: {} }, res, {
            db, now, verify: async () => people[who] || null, roleOf: async (u) => roles[u.uid] || '',
            mail: async (_, to, data, opts) => { mails.push({ to, private: opts.private, ...data }); return { ok: true }; },
            tell: async (event, uid, data) => { told.push({ event, uid, ...data }); }, tellTeam: async () => {}, tellWaiting: async () => {},
            saveFile: async (p, b) => { files.set(p, b); }, readFile: async (p) => files.get(p), removeFile: async (p) => { files.delete(p); },
        });
        return res;
    };
    const byEmail = async (who = 'riya', email = `${who}@north.edu.in`) => {
        await call('email-send', who, { ...details, email });
        return call('email-check', who, { code: mails.at(-1).code });
    };
    const photo = async () => `data:image/png;base64,${(await sharp({ create: { width: 40, height: 30, channels: 3, background: '#fff' } }).png().toBuffer()).toString('base64')}`;
    const newTask = async (extra = {}) => (await call('admin-task-save', 'boss', { task: { ...task, ...extra }, live: true })).data.task;

    it('needs an account, and keeps the rest from people who aren’t verified', async () => {
        expect((await call('me', null)).code).toBe(401);
        expect((await call('me', 'riya')).data.student.status).toBe('none');
        expect((await call('home', 'riya')).data.code).toBe('NOT_VERIFIED');
        expect((await call('task-send', 'riya', { id: 'x' })).code).toBe(403);
        expect((await call('price', 'riya', { id: 'x' })).code).toBe(403);
        for (const who of ['riya', 'gate']) expect((await call('admin-list', who, {})).code).toBe(403);
    });

    it('verifies by college email, and never stores the address or the code', async () => {
        const r = await byEmail();
        expect(r.data.student).toMatchObject({ status: 'verified', college: 'North City College', until: '2027-12-31' });
        expect(db.store.get('users/riya')).toMatchObject({ capabilities: { member: true, campus: true }, college: 'North City College' });
        const kept = JSON.stringify([...db.store.entries()]);
        // The mail log has to be told not to keep it either (tests/mailPrivate.test.js).
        expect(mails[0].private).toBe(true);
        expect(kept).not.toContain('north.edu.in');
        expect(kept).not.toContain(mails[0].code);
    });

    it('refuses other addresses, wrong and old codes, and a second account on one address', async () => {
        expect((await call('email-send', 'riya', { ...details, email: 'riya@gmail.com' })).data.code).toBe('NOT_COLLEGE');
        await call('email-send', 'riya', { ...details, email: 'riya@north.edu.in' });
        const { code } = mails[0];
        const wrong = code === '000000' ? '111111' : '000000';
        for (let i = 0; i < 5; i += 1) expect((await call('email-check', 'riya', { code: wrong })).data.code).toBe('CODE_WRONG');
        expect((await call('email-check', 'riya', { code })).data.code).toBe('CODE_ENDED');
        expect((await call('email-send', 'riya', { ...details, email: 'riya@north.edu.in' })).code).toBe(429);
        now += 60000;
        await call('email-send', 'riya', { ...details, email: 'riya@north.edu.in' });
        now += 11 * 60000;
        expect((await call('email-check', 'riya', { code: mails[1].code })).data.code).toBe('CODE_ENDED');
        await byEmail();
        expect((await call('email-send', 'aman', { ...details, email: 'riya@north.edu.in' })).data.code).toBe('EMAIL_USED');
    });

    it('stops at six codes a day to one address, whoever asks', async () => {
        for (let i = 0; i < 4; i += 1) { now += 60000; await call('email-send', 'riya', { ...details, email: 'x@north.edu.in' }); }
        await call('leave', 'riya', {});
        for (let i = 0; i < 4; i += 1) { now += 60000; await call('email-send', 'aman', { ...details, email: 'x@north.edu.in' }); }
        expect(mails).toHaveLength(6);
    });

    it('an ID photo waits for the team, and is deleted once they decide', async () => {
        expect((await call('id-send', 'riya', { ...details, photo: 'data:image/png;base64,aGVsbG8=' })).code).toBe(400);
        expect((await call('id-send', 'riya', { ...details, photo: await photo() })).data.student.status).toBe('pending');
        expect((await call('home', 'riya')).code).toBe(403);
        expect(files.size).toBe(1);
        expect((await call('admin-id', 'gate', { uid: 'riya' })).code).toBe(403);
        expect((await call('admin-id', 'boss', { uid: 'riya' })).data.photo).toMatch(/^data:image\/jpeg/);
        expect((await call('admin-decide', 'boss', { uid: 'riya', ok: false })).code).toBe(400);
        await call('admin-decide', 'boss', { uid: 'riya', ok: false, reason: 'The photo is blurred.' });
        expect(files.size).toBe(0);
        expect((await call('me', 'riya')).data.student).toMatchObject({ status: 'again', reason: 'The photo is blurred.' });
        await call('id-send', 'riya', { ...details, photo: await photo() });
        const ok = await call('admin-decide', 'boss', { uid: 'riya', ok: true, college: 'North City College, Delhi' });
        expect(ok.data.student).toMatchObject({ status: 'verified', college: 'North City College, Delhi' });
        expect(files.size).toBe(0);
        expect(db.store.get('campus_students/riya').idFile).toBe(null);
        expect(told.map(t => t.event)).toEqual(['campus-id-received', 'campus-again', 'campus-id-received', 'campus-verified']);
        expect((await call('admin-decide', 'boss', { uid: 'riya', ok: true })).code).toBe(409);
    });

    it('deletes ID photos nobody checked in time', async () => {
        await call('id-send', 'riya', { ...details, photo: await photo() });
        const opts = { removeFile: async (p) => { files.delete(p); }, tell: async () => {} };
        const asked = Date.parse(db.store.get('campus_students/riya').askedAt);
        expect((await runCampusCleanup(db, { now: asked + 13 * DAY, ...opts })).deleted).toBe(0);
        expect((await runCampusCleanup(db, { now: asked + 15 * DAY, ...opts })).deleted).toBe(1);
        expect(files.size).toBe(0);
        expect(db.store.get('campus_students/riya').status).toBe('again');
        await call('email-send', 'aman', { ...details, email: 'aman@north.edu.in' });
        await runCampusCleanup(db, { now: now + 11 * 60000, ...opts });
        expect(db.store.get('campus_codes/aman')).toEqual({ sends: [now] });
    });

    it('ends after a year, and the tab goes', async () => {
        await byEmail();
        now = Date.parse('2028-01-02T06:00:00Z');
        expect((await call('home', 'riya')).code).toBe(403);
        expect((await call('me', 'riya')).data.student.status).toBe('ended');
        expect(db.store.get('users/riya').capabilities.campus).toBe(false);
        // Verifying again keeps the day they first joined, and what they finished still counts.
        const { since } = db.store.get('campus_students/riya');
        await byEmail();
        expect(db.store.get('campus_students/riya').since).toBe(since);
        expect((await call('home', 'riya')).data.stats.since).toBe(since);
    });

    it('gives a task’s points once, when the team approves it', async () => {
        await byEmail();
        const { id } = await newTask();
        expect((await call('home', 'riya')).data.tasks[0]).toMatchObject({ id, points: 50, mine: null });
        expect((await call('task-send', 'riya', { id, text: 'short' })).code).toBe(400);
        await call('task-send', 'riya', { id, text: 'I tried it with friends.' });
        expect((await call('task-send', 'riya', { id, text: 'I tried it with friends.' })).code).toBe(409);
        const entry = `${id}_riya`;
        await call('admin-entry', 'boss', { id: entry, ok: false, note: 'Say which flavour.' });
        expect(db.store.get('nb_balances/riya')).toBeUndefined();
        expect((await call('home', 'riya')).data.tasks[0].mine).toEqual({ status: 'again', note: 'Say which flavour.' });
        await call('task-send', 'riya', { id, text: 'Lime, and it was good.' });
        await call('admin-entry', 'boss', { id: entry, ok: true });
        expect((await call('admin-entry', 'boss', { id: entry, ok: true })).code).toBe(409);
        expect(db.store.get('nb_balances/riya')).toMatchObject({ balance: 50, earned: 50 });
        // Leaving and coming back doesn't open it again.
        await call('leave', 'riya', {});
        expect(JSON.stringify(db.store.get(`campus_entries/${entry}`))).not.toMatch(/Lime|North City|Sharma/);
        now += DAY;
        await byEmail();
        expect((await call('task-send', 'riya', { id, text: 'Lime, and it was good.' })).code).toBe(409);
        // The daily streak still starts for someone whose first points came from a task.
        const res = { status() { return this; }, json(d) { this.data = d; return this; } };
        await handleNbAction({ method: 'POST' }, res, { db, token: { uid: 'riya' }, now: () => new Date(now) });
        expect(res.data).toMatchObject({ balance: 60, streak: { current: 1 } });
    });

    it('holds a task to its places, city and last day', async () => {
        await byEmail(); await byEmail('aman');
        const { id } = await newTask({ places: 1 });
        await newTask({ title: 'Far away', city: 'Chennai' });
        expect((await call('home', 'aman')).data.tasks.map(t => t.title)).toEqual(['Try Fizz']);
        await call('task-send', 'riya', { id, text: 'I tried it with friends.' });
        expect((await call('task-send', 'aman', { id, text: 'I tried it with friends.' })).data.code).toBe('FULL');
        await call('leave', 'riya', {});
        expect((await call('task-send', 'aman', { id, text: 'I tried it with friends.' })).code).toBe(200);
        now = Date.parse('2027-01-21T06:00:00Z');
        expect((await call('home', 'aman')).data.tasks).toEqual([]);
        expect((await call('admin-task-save', 'boss', { task: { title: 'Empty' }, live: true })).data.error).toMatch(/what to do/);
    });

    it('shows a student price to verified students only, and counts it once each', async () => {
        const student = readStudentPrice({ price: '499', code: 'STU499', places: 1, note: 'On District' });
        const show = { title: 'Nightshift', status: 'live', date: '2099-02-13', city: 'Delhi', priceFrom: 799, platform: 'District', student };
        db.store.set('show_listings/ns', show);
        const open = JSON.stringify([await liveListings(db, '2026-12-31'), fullListing('ns', show)]);
        expect(open).toContain('"student":true');
        expect(open).not.toMatch(/STU499|499/);
        await byEmail(); await byEmail('aman');
        const { prices } = (await call('home', 'riya')).data;
        expect(prices[0]).toMatchObject({ id: 'ns', price: 499, was: 799, left: 1, mine: false });
        expect(JSON.stringify(prices)).not.toContain('STU499');
        expect((await call('price', 'riya', { id: 'ns' })).data.code).toBe('STU499');
        expect((await call('price', 'riya', { id: 'ns' })).code).toBe(200);
        expect(db.store.get('campus_prices/ns').taken).toBe(1);
        expect((await call('price', 'aman', { id: 'ns' })).data.code).toBe('FULL');
        expect(readStudentPrice({ price: 499 })).toBe(null);
    });

    it('says which shows are for Campus, only when the team said so', async () => {
        const show = { title: 'Open Mic', status: 'live', date: '2099-02-13', city: 'Delhi' };
        db.store.set('show_listings/yes', { ...show, campus: true });
        db.store.set('show_listings/no', show);
        const live = await liveListings(db, '2026-12-31');
        expect(Object.fromEntries(live.map(l => [l.id, l.campus]))).toEqual({ yes: true, no: undefined });
        expect(readListing({ campus: 'yes' }).campus).toBe(false);
        expect(readListing({ campus: true }).campus).toBe(true);
    });

    it('takes email endings only a college could own', async () => {
        expect((await call('admin-domains', 'boss', { domains: { 'gmail.com': 'Gmail' } })).code).toBe(400);
        await call('admin-domains', 'boss', { domains: { '@christuniversity.in': 'Christ University' } });
        const r = await byEmail('riya', 'r@christuniversity.in');
        expect(r.data.student.college).toBe('Christ University');
    });

    it('follows someone whose accounts are merged', async () => {
        await byEmail();
        const { id } = await newTask();
        await call('task-send', 'riya', { id, text: 'I tried it with friends.' });
        await moveCampus(db, 'riya', 'aman');
        expect(db.store.has('campus_students/riya')).toBe(false);
        expect(db.store.get('campus_students/aman')).toMatchObject({ status: 'verified', uid: 'aman' });
        expect(db.store.get('users/aman').capabilities.campus).toBe(true);
        expect(db.store.get(`campus_entries/${id}_aman`).uid).toBe('aman');
    });

    const program = { brand: 'Fizz Co.', logo: 'https://firebasestorage.googleapis.com/logo', work: ['Tell your class'], gets: '₹2,000 a month', places: 1, closes: '2027-01-10', starts: '2027-01-15', ends: '2027-03-31' };
    const newProgram = async (extra = {}) => (await call('admin-program-save', 'boss', { program: { ...program, ...extra }, live: true })).data.program;
    const why = 'I run the music society and know every batch.';
    const pick = async (id, who = 'riya') => { await call('ambassador-apply', who, { id, why }); return call('admin-ambassador', 'boss', { id: `${id}_${who}`, ok: true }); };

    it('a brand programme needs everything before it goes live, and only the team can touch it', async () => {
        expect((await call('admin-program-save', 'boss', { program: { brand: 'Fizz Co.' }, live: true })).data.error).toMatch(/its logo/);
        expect((await call('admin-program-save', 'boss', { program: { ...program, closes: '2027-05-01' }, live: true })).code).toBe(400);
        await byEmail();
        const { id } = await newProgram();
        for (const action of ['admin-program-save', 'admin-program-end', 'admin-ambassador', 'admin-contact']) expect((await call(action, 'riya', { id, uid: 'aman' })).code).toBe(403);
        expect((await call('ambassador-apply', 'aman', { id, why })).data.code).toBe('NOT_VERIFIED');
    });

    it('takes one application each, and picks no more than the brand asked for', async () => {
        await byEmail(); await byEmail('aman');
        const { id } = await newProgram({ ask: 'Which clubs are you in?' });
        expect((await call('ambassador-apply', 'riya', { id, why: 'me' })).code).toBe(400);
        expect((await call('ambassador-apply', 'riya', { id, why })).data.error).toMatch(/question/);
        const r = await call('ambassador-apply', 'riya', { id, why, answer: 'Music', instagram: 'https://www.instagram.com/riya.sings/?hl=en' });
        expect(r.data.program).toMatchObject({ id, mine: { status: 'sent' }, open: true });
        expect(db.store.get(`campus_ambassadors/${id}_riya`).instagram).toBe('riya.sings');
        expect((await call('ambassador-apply', 'riya', { id, why, answer: 'Music' })).code).toBe(409);
        await call('ambassador-apply', 'aman', { id, why, answer: 'None' });
        expect((await call('home', 'riya')).data.brands).toEqual([]);
        await call('admin-ambassador', 'boss', { id: `${id}_riya`, ok: true });
        expect((await call('admin-ambassador', 'boss', { id: `${id}_riya`, ok: true })).code).toBe(409);
        expect((await call('admin-ambassador', 'boss', { id: `${id}_aman`, ok: true })).data.code).toBe('FULL');
        expect((await call('home', 'riya')).data.brands).toMatchObject([{ id, brand: 'Fizz Co.', over: false }]);
        // Taking someone off needs a reason, frees the place, and they can't slip back in by reapplying.
        expect((await call('admin-ambassador', 'boss', { id: `${id}_riya`, ok: false })).code).toBe(400);
        await call('admin-ambassador', 'boss', { id: `${id}_riya`, ok: false, note: 'No tasks done.' });
        expect(db.store.get(`campus_programs/${id}`).picked).toBe(0);
        expect((await call('ambassador-leave', 'riya', { id })).code).toBe(409);
        expect((await call('ambassador-apply', 'riya', { id, why, answer: 'Music' })).code).toBe(409);
        expect((await call('admin-ambassador', 'boss', { id: `${id}_aman`, ok: true })).code).toBe(200);
        expect(told.map(t => t.event)).toEqual(['campus-applied', 'campus-applied', 'campus-ambassador-yes', 'campus-ambassador-off', 'campus-ambassador-yes']);
    });

    const mine = { whatsapp: '098765 43210', course: 'BBA', year: '2nd year', instagram: 'https://instagram.com/riya.sings', followers: '5', linkedin: 'linkedin.com/in/riya', collegeMap: 'https://maps.app.goo.gl/abc' };
    it('asks for a programme’s details once, keeps them, and never lists how to reach someone', async () => {
        expect((await call('profile', 'riya', { profile: mine })).code).toBe(403);
        await byEmail();
        const { id } = await newProgram({ needs: ['whatsapp', 'instagram', 'linkedin', 'youtube', 'nope'] });
        expect(db.store.get(`campus_programs/${id}`).needs).toEqual(['whatsapp', 'instagram', 'linkedin']);
        expect((await call('ambassador-apply', 'riya', { id, why })).data).toMatchObject({ code: 'DETAILS', missing: ['whatsapp', 'instagram', 'linkedin'] });
        const bad = await call('profile', 'riya', { profile: { ...mine, linkedin: 'https://evil.com/linkedin.com/in/x', whatsapp: '12' }, needs: ['collegeAddress'] });
        expect(Object.keys(bad.data.errors).sort()).toEqual(['collegeAddress', 'linkedin', 'whatsapp']);
        const { student } = (await call('profile', 'riya', { profile: mine })).data;
        expect(student).toMatchObject({ course: 'BBA', profile: { whatsapp: '+919876543210', instagram: 'riya.sings', linkedin: 'https://www.linkedin.com/in/riya' } });
        expect((await call('ambassador-apply', 'riya', { id, why })).code).toBe(200);
        expect(db.store.get(`campus_ambassadors/${id}_riya`)).toMatchObject({ instagram: 'riya.sings', course: 'BBA' });
        // The team's list has no number in it; one person's sheet and the download do.
        expect(JSON.stringify((await call('admin-list', 'boss', {})).data)).not.toContain('9876543210');
        expect((await call('admin-contact', 'boss', { uid: 'riya' })).data).toMatchObject({ phone: '+919876543210', profile: { followers: '5' } });
        expect((await call('admin-program-people', 'riya', { id })).code).toBe(403);
        expect((await call('admin-program-people', 'boss', { id })).data.people).toMatchObject([{ name: 'Riya Sharma', phone: '+919876543210', why }]);
        // Kept through verifying again, gone when they leave.
        now = Date.parse('2028-01-02T06:00:00Z');
        await byEmail();
        expect((await call('me', 'riya')).data.student.profile.linkedin).toBe('https://www.linkedin.com/in/riya');
        await call('leave', 'riya', {});
        expect(JSON.stringify([...db.store.entries()])).not.toContain('9876543210');
    });

    it('makes a working profile link from a name, an @name or any link to it', () => {
        const read = (id, v) => readProfile({ [id]: v }).profile[id];
        for (const v of ['riya-s', 'linkedin.com/in/riya-s', 'https://in.linkedin.com/in/riya-s/?utm_source=x', 'https://www.linkedin.com/in/riya-s/details/skills/']) expect(read('linkedin', v)).toBe('https://www.linkedin.com/in/riya-s');
        for (const v of ['riya.s', '@riya.s', 'https://www.instagram.com/riya.s/?hl=en']) expect(profileLink('instagram', v)).toBe('https://www.instagram.com/riya.s/');
        for (const v of ['riyasings', '@riyasings', 'https://youtube.com/@riyasings/videos']) expect(read('youtube', v)).toBe('https://www.youtube.com/@riyasings');
        expect(read('youtube', 'https://www.youtube.com/channel/UC123')).toBe('https://www.youtube.com/channel/UC123');
        for (const v of ['evil.com/in/x', 'https://linkedin.com.evil.com/in/x', 'javascript:alert(1)', 'my name', 'x']) expect(read('linkedin', v)).toBeUndefined();
        // What the box shows is saved as the same thing again, however often it's opened.
        for (const [id, v] of [['whatsapp', '+919876543210'], ['whatsapp', '+447700900123'], ['instagram', 'riya.s'], ['linkedin', 'https://www.linkedin.com/in/ren%C3%A9e-d'], ['youtube', 'https://www.youtube.com/@riyasings']]) expect(read(id, cutDown(id, v))).toBe(v);
        expect([prefixFor('whatsapp', '9876543210'), prefixFor('whatsapp', '+447700900123'), cutDown('linkedin', 'https://www.linkedin.com/in/riya-s')]).toEqual(['+91', '', 'riya-s']);
    });

    it('never holds someone up for a detail the form no longer asks for', async () => {
        await byEmail();
        const { id } = await newProgram({ needs: ['year'] });
        db.store.set(`campus_programs/${id}`, { ...db.store.get(`campus_programs/${id}`), needs: ['year', 'collegeMap'] });
        expect((await call('home', 'riya')).data.programs[0].needs).toEqual(['year']);
        expect((await call('profile', 'riya', { profile: { year: '2nd year' }, needs: ['year', 'collegeMap'] })).code).toBe(200);
        expect((await call('ambassador-apply', 'riya', { id, why })).code).toBe(200);
        expect(mapOf({ collegeAddress: '1 North Road, Delhi' }, 'North City College')).toBe('https://www.google.com/maps/search/?api=1&query=North%20City%20College%2C%201%20North%20Road%2C%20Delhi');
        expect(mapOf({ collegeMap: 'https://maps.app.goo.gl/abc', collegeAddress: 'x' })).toBe('https://maps.app.goo.gl/abc');
    });

    it('lets anyone look through what is open before verifying, and no more than that', async () => {
        const { id } = await newProgram({ city: 'Chennai' });
        await call('admin-program-save', 'boss', { program });
        await newTask();
        await newTask({ program: id, kind: 'brand', by: 'Fizz Co.' });
        const seen = (await call('open', null, null, 'GET')).data;
        expect(seen.programs).toMatchObject([{ id, brand: 'Fizz Co.', open: true, mine: null }]);
        expect(seen.programs[0]).not.toHaveProperty('createdBy');
        // Only the task for every student, and only its outline.
        expect(seen.tasks).toHaveLength(1);
        expect(Object.keys(seen.tasks[0]).sort()).toEqual(['by', 'city', 'ends', 'extra', 'id', 'points', 'title']);
        expect(seen).not.toHaveProperty('prices');
        expect((await call('open', 'riya', null, 'GET')).data.programs).toHaveLength(1);
        expect((await call('home', null, null, 'GET')).code).toBe(401);
        await call('admin-program-end', 'boss', { id });
        expect((await call('open', null, null, 'GET')).data.programs).toEqual([]);
    });

    it('shows a live programme to anyone with its link, never a draft, and nothing about who applied', async () => {
        await byEmail();
        const { id } = await newProgram({ city: 'Chennai' });
        const page = (who, pid = id) => call('program', who, null, 'GET', { id: pid });
        const seen = await page(null);
        expect(seen.data.program).toMatchObject({ id, brand: 'Fizz Co.', open: true, mine: null });
        expect(Object.keys(seen.data.program)).not.toContain('createdBy');
        const draft = (await call('admin-program-save', 'boss', { program })).data.program;
        expect((await page(null, draft.id)).code).toBe(404);
        expect((await page(null, '../x')).code).toBe(404);
        // From another city: the link works, and once applied it's in their Campus.
        expect((await call('home', 'riya')).data.programs).toEqual([]);
        expect((await call('ambassador-apply', 'riya', { id, why })).code).toBe(200);
        expect((await page('riya')).data.program.mine).toEqual({ status: 'sent' });
        expect((await page(null)).data.program.mine).toBe(null);
        expect((await call('home', 'riya')).data.programs).toMatchObject([{ id, mine: { status: 'sent' } }]);
        await call('admin-program-end', 'boss', { id });
        expect((await page(null)).data.program.open).toBe(false);
        expect((await call('program', null, {}, 'POST')).code).toBe(401);
    });

    it('sends the link’s preview to its own card', () => {
        expect(routeFromPath('app.newbi.live', '/campus/apply/abc')).toEqual({ route: 'campus-program', id: 'abc' });
        expect(routeFromPath('app.newbi.live', '/campus/badges').route).toBe('campus');
        const to = JSON.parse(readFileSync('vercel.json', 'utf8')).rewrites.map(r => r.source);
        expect(to.indexOf('/campus/apply/:id')).toBeGreaterThan(-1);
        expect(to.indexOf('/campus/apply/:id')).toBeLessThan(to.indexOf('/campus/:path*'));
    });

    it('runs an internship the same way, with its role on everything', async () => {
        await byEmail();
        expect((await call('admin-program-save', 'boss', { program: { ...program, kind: 'internship' }, live: true })).data.error).toMatch(/the role, where/);
        const { id } = await newProgram({ kind: 'internship', role: 'Design intern', place: 'remote' });
        expect((await call('home', 'riya')).data.programs).toMatchObject([{ id, kind: 'internship', role: 'Design intern', place: 'remote' }]);
        await pick(id);
        expect(told.at(-1)).toMatchObject({ event: 'campus-ambassador-yes', kind: 'internship', role: 'Design intern' });
        expect(EVENTS['campus-ambassador-yes'].inApp(told.at(-1)).title).toBe('You’re in: Design intern at Fizz Co.');
        expect(EVENTS['campus-ambassador-yes'].inApp({ brand: 'Fizz' }).title).toBe('You’re Fizz’s ambassador');
        await call('admin-program-end', 'boss', { id });
        expect((await call('certificate', 'riya', null, 'GET', { id })).data.certificate).toMatchObject({ kind: 'internship', role: 'Design intern' });
    });

    it('keeps a brand’s tasks to its ambassadors, and counts what they finish', async () => {
        await byEmail(); await byEmail('aman');
        const { id } = await newProgram();
        await pick(id);
        const t = await newTask({ program: id, kind: 'brand', by: 'Fizz Co.' });
        expect(told.filter(x => x.event === 'campus-ambassador-task').map(x => x.uid)).toEqual(['riya']);
        await call('admin-task-save', 'boss', { id: t.id, task: t, live: true });
        expect(told.filter(x => x.event === 'campus-ambassador-task')).toHaveLength(1);
        expect((await call('home', 'riya')).data.tasks).toMatchObject([{ id: t.id, ambassadors: true }]);
        expect((await call('home', 'aman')).data.tasks).toEqual([]);
        expect((await call('task-send', 'aman', { id: t.id, text: 'I tried it with friends.' })).code).toBe(403);
        await call('task-send', 'riya', { id: t.id, text: 'I tried it with friends.' });
        await call('admin-entry', 'boss', { id: `${t.id}_riya`, ok: true });
        expect(db.store.get(`campus_ambassadors/${id}_riya`).done).toBe(1);
        expect(db.store.get('nb_balances/riya').balance).toBe(50);
        expect((await call('home', 'riya')).data.stats).toMatchObject({ done: 1, applied: 1, prices: 0 });
        await call('admin-program-end', 'boss', { id });
        expect((await call('admin-task-save', 'boss', { task: { ...task, program: id, kind: 'brand', by: 'Fizz Co.' }, live: true })).data.code).toBe('OVER');
    });

    it('gives a certificate at the end, only to those who stayed', async () => {
        await byEmail(); await byEmail('aman');
        const { id } = await newProgram({ places: 2 });
        await pick(id); await pick(id, 'aman');
        const cert = (who) => call('certificate', who, null, 'GET', { id });
        expect((await cert('riya')).data.code).toBe('NOT_YET');
        await call('ambassador-leave', 'aman', { id });
        expect(db.store.get(`campus_programs/${id}`).picked).toBe(1);
        now = Date.parse('2027-04-01T06:00:00Z');
        const seen = [];
        const opts = { now, removeFile: async () => {}, tell: async (event, uid) => { seen.push([event, uid]); } };
        expect((await runCampusCleanup(db, opts)).ended).toBe(1);
        expect((await runCampusCleanup(db, opts)).ended).toBe(0);
        expect(seen).toEqual([['campus-certificate', 'riya']]);
        expect((await cert('riya')).data.certificate).toMatchObject({ name: 'Riya Sharma', brand: 'Fizz Co.', ends: '2027-03-31' });
        expect((await cert('aman')).code).toBe(404);
        // Still theirs once they've left college, and it can't be given up by accident or reopened.
        now = Date.parse('2029-01-01T06:00:00Z');
        expect((await call('me', 'riya')).data).toMatchObject({ student: { status: 'ended' }, brands: [{ id, over: true }] });
        expect((await cert('riya')).code).toBe(200);
        expect((await call('ambassador-leave', 'riya', { id })).code).toBe(409);
        expect((await call('admin-program-save', 'boss', { id, program: { ...program, ends: '2030-01-01' }, live: true })).code).toBe(409);
    });

    it('ending early puts the real last day on the certificate', async () => {
        await byEmail();
        const { id } = await newProgram();
        await pick(id);
        now = Date.parse('2027-02-01T06:00:00Z');
        await call('admin-program-end', 'boss', { id });
        expect((await call('certificate', 'riya', null, 'GET', { id })).data.certificate).toMatchObject({ starts: '2027-01-15', ends: '2027-02-01' });
    });

    it('leaving Campus gives the place back, and a merge keeps it', async () => {
        await byEmail();
        const { id } = await newProgram();
        await pick(id);
        await moveCampus(db, 'riya', 'aman');
        expect(db.store.get(`campus_ambassadors/${id}_aman`)).toMatchObject({ uid: 'aman', status: 'picked' });
        expect(db.store.has(`campus_ambassadors/${id}_riya`)).toBe(false);
        await call('leave', 'aman', {});
        expect(db.store.get(`campus_programs/${id}`).picked).toBe(0);
        expect(db.store.has(`campus_ambassadors/${id}_aman`)).toBe(false);
    });

    it('turns Campus news off and on, and keeps the choice when they verify again', async () => {
        expect((await call('alerts', 'riya', { on: false })).code).toBe(403);
        await byEmail();
        expect((await call('me', 'riya')).data.student.alerts).toBe(true);
        expect((await call('alerts', 'riya', { on: false })).data.student.alerts).toBe(false);
        now = Date.parse('2028-01-02T06:00:00Z');
        await byEmail();
        expect((await call('me', 'riya')).data.student).toMatchObject({ status: 'verified', alerts: false });
    });

    it('names the badge a finished task earns', async () => {
        await byEmail();
        const { id } = await newTask();
        await call('task-send', 'riya', { id, text: 'I tried it with friends.' });
        await call('admin-entry', 'boss', { id: `${id}_riya`, ok: true });
        expect(told.at(-1)).toMatchObject({ event: 'campus-task-done', badge: 'First Submission' });
        expect(db.store.get(`campus_tasks/${id}`).liveAt).toBeTruthy();
    });
});
