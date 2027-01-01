/**
 * Newbi Campus: verified students, their tasks and student prices.
 * Rules shared with the screens are in src/lib/campus.js.
 *
 *   GET  /api/forms?type=campus&action=me         where your verification stands
 *   GET  …&action=program&id=                       one programme's public page: anyone, signed in or not
 *   GET  /api/forms?type=campus&action=home       verified: tasks and student prices
 *   POST …&action=email-send   { …details, email }  a code to a college address
 *   POST …&action=email-check  { code }             right code: verified straight away
 *   POST …&action=id-send      { …details, photo }  an ID photo, checked by the team
 *   POST …&action=leave                             removes your student details
 *   POST …&action=alerts       { on }               news from Campus, on or off
 *   POST …&action=task-send    { id, text | link | photo }
 *   POST …&action=price        { id }               the student code for one show
 *   POST …&action=profile      { profile, needs }   details they keep for applications (campusProfile.js)
 *   POST …&action=ambassador-apply { id, why, answer }   to join a programme: ambassador, intern or crew
 *   POST …&action=ambassador-leave { id }           takes back an application, or steps down
 *   GET  …&action=certificate&id=                   what's on your certificate, once a programme has ended
 *   POST …&action=admin-…      the team's screens (CAMPUS_ROLES)
 *
 * Collections, written and read only here (firestore.rules denies them):
 *   campus_students/{uid}, campus_codes/{uid}, campus_mail/{hash of address},
 *   campus_tasks/{id}, campus_entries/{task_uid}, campus_claims/{show_uid},
 *   campus_prices/{show} (how many took a price), campus_config/colleges,
 *   campus_programs/{id} (a brand looking for ambassadors, interns or crew),
 *   campus_ambassadors/{program_uid} (who applied: sent, picked or no).
 *
 * What we keep about a student: name, college, course, city, the year they
 * finish, that they're verified, and what they choose to add for applications
 * (campusProfile.js). A college address is kept only as a hash,
 * so one address can't verify two people. An ID photo is private, seen only by
 * the team, and deleted when they decide (or after ID_KEEP_DAYS).
 *
 * The Campus tab shows for users.capabilities.campus, which only this file
 * sets. Every student action checks campus_students itself, never that flag.
 */
import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { FieldValue, getDb, istDate, nowIso } from './db.js';
import { deletePrivate, readPrivate, savePrivate } from './media.js';
import { addPoints, readPoints } from './nbPoints.js';
import { saidStop } from './outreachThreads.js';
import { toE164 } from './whatsapp.js';
import { isNear } from '../../src/lib/cityGeo.js';
import { CAMPUS_BADGES } from '../../src/lib/campusBadges.js';
import { NEEDS, instagramName, labelOf, missingFrom, readProfile } from '../../src/lib/campusProfile.js';
import { kindOf } from '../../src/lib/campusRoles.js';
import { ID_KEEP_DAYS, PROOFS, collegeEmail, collegeKey, emailDomain, missingFromProgram, missingFromTask, programOpen, programOver, readProgram, readStudent, readTask, studentPriceOn, verifiedUntil } from '../../src/lib/campus.js';

// The same people who can open WhatsApp and outreach: they see ID photos.
export const CAMPUS_ROLES = ['founder', 'super_admin', 'developer', 'admin'];

const STUDENTS = 'campus_students';
const TASKS = 'campus_tasks';
const ENTRIES = 'campus_entries';
const PROGRAMS = 'campus_programs';
const PEOPLE = 'campus_ambassadors';
const CODE_MS = 10 * 60 * 1000;
const RESEND_MS = 45 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SENDS_A_DAY = 6;
const TRIES = 5;
const MAX_PHOTO_CHARS = 4_000_000;

export class CampusError extends Error {
    constructor(code, message, status = 400, extra = {}) { super(message); this.code = code; this.status = status; this.extra = extra; }
}

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const idOf = (v) => (/^[\w-]{1,80}$/.test(String(v || '')) ? String(v) : '-');
const secret = () => process.env.LINK_SIGNING_SECRET || process.env.WHATSAPP_APP_SECRET || 'newbi';
const mailHash = (email) => createHash('sha256').update(`${secret()}:campus:${email}`).digest('hex').slice(0, 40);
const codeHash = (uid, code) => createHmac('sha256', secret()).update(`campus:${uid}:${code}`).digest('hex');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const knownColleges = async (db) => (await db.collection('campus_config').doc('colleges').get()).data()?.domains || {};

// ── who is a student ────────────────────────────────────────────────────────

const isVerified = (s, today) => s?.status === 'verified' && s.until >= today;
const statusOf = (s, today) => (!s ? 'none' : s.status === 'verified' && s.until < today ? 'ended' : s.status);

const publicStudent = (s, today) => (s ? {
    status: statusOf(s, today), name: s.name, college: s.college, course: s.course, city: s.city, gradYear: s.gradYear,
    until: s.until || null, reason: s.status === 'again' ? s.reason || '' : '', alerts: s.alerts !== false, profile: s.profile || {},
} : { status: 'none' });

const requireStudent = async (db, uid, today) => {
    const s = (await db.collection(STUDENTS).doc(uid).get()).data();
    if (!isVerified(s, today)) throw new CampusError('NOT_VERIFIED', 'Verify your college first.', 403);
    return s;
};

// The tab in the app, and the college on their profile.
const showCampus = (tx, db, uid, on, s) => tx.set(db.collection('users').doc(uid), {
    capabilities: { campus: on }, ...(on ? { college: s.college, isStudent: true } : {}),
}, { merge: true });

const me = async (db, uid, { today }) => {
    const [snap, colleges, brands] = await Promise.all([db.collection(STUDENTS).doc(uid).get(), knownColleges(db), brandsOf(db, uid, today)]);
    const s = snap.data();
    // The year is up: the tab goes until they verify again.
    if (statusOf(s, today) === 'ended') await db.collection('users').doc(uid).set({ capabilities: { campus: false } }, { merge: true });
    return { student: publicStudent(s, today), brands, colleges: [...new Set(Object.values(colleges))].filter(Boolean).sort() };
};

const detailsFrom = (body, today) => {
    const { details, errors, ok } = readStudent(body, today);
    if (!ok) throw new CampusError('VALIDATION', Object.values(errors)[0], 400, { errors });
    return details;
};
const notAlready = (s, today) => { if (isVerified(s, today)) throw new CampusError('ALREADY', 'You’re already verified.', 409); };

// ── by college email ────────────────────────────────────────────────────────

const emailSend = async (db, body, uid, { today, now, mail }) => {
    const details = detailsFrom(body, today);
    const email = str(body.email, 160).toLowerCase();
    if (!emailDomain(email)) throw new CampusError('VALIDATION', 'Enter your college email.', 400, { errors: { email: 'Enter your college email.' } });
    const from = collegeEmail(email, await knownColleges(db));
    if (!from.ok) throw new CampusError('NOT_COLLEGE', 'We can’t tell that address is from a college. Use your student ID instead.');
    const college = from.college || details.college;
    const hash = mailHash(email);
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const codeRef = db.collection('campus_codes').doc(uid);
    const mailRef = db.collection('campus_mail').doc(hash);
    await db.runTransaction(async (tx) => {
        const [student, sentTo, used] = [(await tx.get(db.collection(STUDENTS).doc(uid))).data(), (await tx.get(codeRef)).data(), (await tx.get(mailRef)).data()];
        notAlready(student, today);
        if (used?.uid && used.uid !== uid && used.until >= today) throw new CampusError('EMAIL_USED', 'That college email is already on another Newbi account.', 409);
        // Limited by person and by address, so nobody can fill someone else's inbox from many accounts.
        const mine = (sentTo?.sends || []).filter(t => now - t < DAY_MS);
        const theirs = (used?.sends || []).filter(t => now - t < DAY_MS);
        if (mine.length && now - mine[mine.length - 1] < RESEND_MS) throw new CampusError('WAIT', 'We’ve just sent one. Give it a minute, then try again.', 429);
        if (mine.length >= SENDS_A_DAY || theirs.length >= SENDS_A_DAY) throw new CampusError('WAIT', 'That’s the most codes we can send in a day. Try tomorrow, or use your student ID.', 429);
        tx.set(codeRef, { hash: codeHash(uid, code), mail: hash, details: { ...details, college }, tries: 0, sends: [...mine, now], ends: now + CODE_MS });
        tx.set(mailRef, { ...(used || {}), sends: [...theirs, now] });
    });
    const sent = await mail('campus-code', email, { code, college }, { uid, idempotencyKey: `campus_${uid}_${now}`, private: true });
    if (sent?.ok === false) {
        console.error('[campus] code not sent:', sent.error);
        throw new CampusError('NOT_SENT', 'We couldn’t send the code just now. Try again, or use your student ID.', 502);
    }
    return { sent: true, college };
};

/* The day they were first verified. verifiedAt moves each year, when they verify again. */
const sinceOf = (s) => s?.since || s?.verifiedAt || null;

/* Their own switch, their details, and what they've been told, outlive verifying again. */
const kept = (s) => ({ ...(s?.profile ? { profile: s.profile } : {}), ...(s?.alerts === false ? { alerts: false } : {}), ...(s?.news ? { news: s.news } : {}) });

const verified = (details, today, extra) => ({
    ...details, collegeKey: collegeKey(details.college), status: 'verified', reason: '', hasId: false, idFile: null,
    verifiedAt: nowIso(), until: verifiedUntil(today, details.gradYear), ...extra,
});

const emailCheck = async (db, body, uid, { today, now, removeFile }) => {
    const code = String(body.code || '').replace(/\D/g, '');
    const codeRef = db.collection('campus_codes').doc(uid);
    const out = await db.runTransaction(async (tx) => {
        const sentTo = (await tx.get(codeRef)).data();
        if (!sentTo?.hash || sentTo.ends < now) return { error: ['CODE_ENDED', 'That code has run out. Send a new one.'] };
        if (sentTo.tries >= TRIES) return { error: ['CODE_ENDED', 'Too many tries. Send a new code.'] };
        const mailRef = db.collection('campus_mail').doc(sentTo.mail);
        const ref = db.collection(STUDENTS).doc(uid);
        const [used, before] = [(await tx.get(mailRef)).data(), (await tx.get(ref)).data()];
        if (!same(sentTo.hash, codeHash(uid, code))) {
            tx.update(codeRef, { tries: sentTo.tries + 1 });
            return { error: ['CODE_WRONG', 'That’s not the code. Check the email and try again.'] };
        }
        if (used?.uid && used.uid !== uid && used.until >= today) return { error: ['EMAIL_USED', 'That college email is already on another Newbi account.'] };
        const s = verified(sentTo.details, today, { uid, method: 'email', askedAt: nowIso(), since: sinceOf(before) || nowIso(), ...kept(before) });
        tx.set(ref, s);
        tx.set(mailRef, { uid, until: s.until, sends: used?.sends || [] });
        tx.set(codeRef, { sends: sentTo.sends || [] });
        showCampus(tx, db, uid, true, s);
        return { s, oldId: before?.idFile };
    });
    if (out.error) throw new CampusError(out.error[0], out.error[1]);
    // They'd sent an ID first: it isn't needed any more.
    if (out.oldId) await removeFile(out.oldId).catch(e => console.error('[campus] ID photo not deleted:', e.message));
    return { student: publicStudent(out.s, today) };
};

// ── by student ID ───────────────────────────────────────────────────────────

/* Drawn again from scratch: proves it's a picture, and drops the place and phone details inside a photo. */
const readPhoto = async (dataUrl) => {
    const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m || dataUrl.length > MAX_PHOTO_CHARS) throw new CampusError('VALIDATION', 'Add a clear photo of your student ID.', 400, { errors: { photo: 'Add a clear photo of your student ID.' } });
    try {
        const { default: sharp } = await import('sharp');
        return await sharp(Buffer.from(m[1], 'base64'), { limitInputPixels: 50_000_000 }).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
    } catch { throw new CampusError('VALIDATION', 'We couldn’t open that photo. Try another one.', 400, { errors: { photo: 'We couldn’t open that photo. Try another one.' } }); }
};

const idSend = async (db, body, uid, { today, saveFile, removeFile, tellTeam, tell }) => {
    const details = detailsFrom(body, today);
    const ref = db.collection(STUDENTS).doc(uid);
    const before = (await ref.get()).data();
    notAlready(before, today);
    if (before?.status === 'pending') throw new CampusError('PENDING', 'We already have your ID and are checking it.', 409);
    const photo = await readPhoto(body.photo);
    const idFile = `campus-ids/${uid}/${randomUUID()}.jpg`;
    await saveFile(idFile, photo, 'image/jpeg');
    const s = { ...details, uid, collegeKey: collegeKey(details.college), status: 'pending', method: 'id', reason: '', hasId: true, idFile, askedAt: nowIso(), until: null, since: sinceOf(before), ...kept(before) };
    try {
        await db.runTransaction(async (tx) => {
            const now = (await tx.get(ref)).data();
            notAlready(now, today);
            if (now?.status === 'pending') throw new CampusError('PENDING', 'We already have your ID and are checking it.', 409);
            tx.set(ref, s);
        });
    } catch (e) { await removeFile(idFile).catch(() => {}); throw e; }
    if (before?.idFile) await removeFile(before.idFile).catch(() => {});
    await tellTeam(db, s).catch(e => console.warn('[campus] team not told:', e.message));
    await tell('campus-id-received', uid, { college: s.college }).catch(e => console.warn('[campus] not told:', e.message));
    return { student: publicStudent(s, today) };
};

export const ringTeam = async (db, title, message) => {
    const admins = await db.collection('admins').get();
    await Promise.all(admins.docs.map(d => d.data()).filter(a => a.uid && CAMPUS_ROLES.includes(a.role)).map(a => db.collection('notifications').add({
        userId: a.uid, type: 'info', title, message, content: message, link: '/admin/campus', image: '', isRead: false, createdAt: nowIso(),
    })));
};

/* One line in the bell for the team, only when nobody else is already waiting. */
const tellTeamDefault = async (db, s) => {
    if ((await db.collection(STUDENTS).where('status', '==', 'pending').limit(2).get()).size > 1) return;
    await ringTeam(db, 'A student ID to check', `${s.name}, ${s.college}`);
};
/* The same for ambassadors: the first one waiting on each programme. */
const tellWaitingDefault = async (db, a) => {
    const rows = await db.collection(PEOPLE).where('program', '==', a.program).get();
    if (rows.docs.filter(d => d.data().status === 'sent').length > 1) return;
    await ringTeam(db, a.kind === 'ambassador' ? `Someone wants to be ${a.brand}’s ambassador` : `Someone applied: ${a.role}, ${a.brand}`, `${a.name}, ${a.college}`);
};

/*
 * Takes away their student details, ID photo, college address and anything they sent.
 * What stays says nothing about them as a student: which tasks they were given points
 * for and which student prices they took, so neither can be had twice.
 */
const leave = async (db, body, uid, { today, removeFile }) => {
    const s = (await db.collection(STUDENTS).doc(uid).get()).data();
    if (s?.idFile) await removeFile(s.idFile);
    const codeRef = db.collection('campus_codes').doc(uid);
    const [mails, entries, codes, asked] = await Promise.all([
        db.collection('campus_mail').where('uid', '==', uid).get(),
        db.collection(ENTRIES).where('uid', '==', uid).get(),
        codeRef.get(),
        db.collection(PEOPLE).where('uid', '==', uid).get(),
    ]);
    const batch = db.batch();
    for (const d of asked.docs) {
        batch.delete(d.ref);
        if (d.data().status === 'picked') batch.set(db.collection(PROGRAMS).doc(d.data().program), { picked: FieldValue.increment(-1) }, { merge: true });
    }
    for (const d of entries.docs) {
        const e = d.data();
        if (e.status === 'done') batch.set(d.ref, { task: e.task, uid, title: e.title, points: e.points, status: 'done', checkedAt: e.checkedAt });
        else batch.delete(d.ref);
        if (e.status === 'sent') batch.set(db.collection(TASKS).doc(e.task), { taken: FieldValue.increment(-1) }, { merge: true });
    }
    // Only how many codes were sent, so leaving doesn't reset the daily limit.
    mails.docs.forEach(d => batch.set(d.ref, { sends: d.data().sends || [] }));
    if (codes.exists) batch.set(codeRef, { sends: codes.data().sends || [] });
    batch.delete(db.collection(STUDENTS).doc(uid));
    batch.set(db.collection('users').doc(uid), { capabilities: { campus: false } }, { merge: true });
    await batch.commit();
    return { student: publicStudent(null, today), brands: [] };
};

// ── brand ambassadors ───────────────────────────────────────────────────────

const personRef = (db, program, uid) => db.collection(PEOPLE).doc(`${program}_${uid}`);

/* The brands someone is, or was, an ambassador for. Open to them after college too, so the certificate stays theirs. */
const brandsOf = async (db, uid, today, rows = null) => {
    const mine = (rows || (await db.collection(PEOPLE).where('uid', '==', uid).limit(100).get()).docs.map(d => d.data())).filter(a => a.status === 'picked');
    const programs = await Promise.all(mine.map(a => db.collection(PROGRAMS).doc(a.program).get()));
    return programs.filter(p => p.exists).map(p => {
        const { brand, logo, starts, ends, status, role = '' } = p.data();
        return { id: p.id, kind: kindOf(p.data()), role, brand, logo, starts, ends, over: programOver({ status, ends }, today) };
    }).sort((a, b) => b.ends.localeCompare(a.ends));
};

const publicProgram = (id, p, a, today) => ({
    id, ...Object.fromEntries(['brand', 'logo', 'about', 'work', 'gets', 'ask', 'city', 'closes', 'starts', 'ends'].map(k => [k, p[k]])),
    kind: kindOf(p), role: p.role || '', place: p.place || '', hours: p.hours || '', needs: (p.needs || []).filter(id => NEEDS.includes(id)), followers: p.followers || '',
    left: Math.max(0, p.places - (p.picked || 0)), open: programOpen(p, today), mine: a ? { status: a.status } : null,
});

/* What /campus/apply/<id> shows. A draft doesn't exist to anyone outside the team. */
const publicPage = async (db, uid, { today, query }) => {
    const id = idOf(query.id);
    const p = (await db.collection(PROGRAMS).doc(id).get()).data();
    if (!p || p.status === 'draft') throw new CampusError('NOT_FOUND', 'This one isn’t here any more.', 404);
    const a = uid ? (await personRef(db, id, uid).get()).data() : null;
    return { program: publicProgram(id, p, a, today) };
};

/* Their details for applications, all of them at once. `needs`: what the programme they're applying to can't do without. */
const saveProfile = async (db, body, uid, { today }) => {
    const { profile, errors, ok } = readProfile(body.profile, Array.isArray(body.needs) ? body.needs : []);
    if (!ok) throw new CampusError('VALIDATION', 'Check the ones marked in red.', 400, { errors });
    const ref = db.collection(STUDENTS).doc(uid);
    return db.runTransaction(async (tx) => {
        const s = (await tx.get(ref)).data();
        if (!isVerified(s, today)) throw new CampusError('NOT_VERIFIED', 'Verify your college first.', 403);
        // The course is one thing, whether typed while verifying or here.
        const { course = '', ...rest } = profile;
        tx.update(ref, { profile: rest, course });
        return { student: publicStudent({ ...s, profile: rest, course }, today) };
    });
};

const ambassadorApply = async (db, body, uid, { today, tellWaiting, tell }) => {
    const s = await requireStudent(db, uid, today);
    const id = idOf(body.id);
    const why = String(body.why ?? '').trim().slice(0, 600);
    const answer = String(body.answer ?? '').trim().slice(0, 600);
    const typed = str(body.instagram, 200);
    const handle = instagramName(typed) || (typed ? '' : s.profile?.instagram || '');
    if (why.length < 20) throw new CampusError('VALIDATION', 'Tell us a little more about why you.');
    if (typed && !handle) throw new CampusError('VALIDATION', 'That doesn’t look like an Instagram name.');
    const [ref, mine] = [db.collection(PROGRAMS).doc(id), personRef(db, id, uid)];
    const out = await db.runTransaction(async (tx) => {
        const [p, had] = [(await tx.get(ref)).data(), (await tx.get(mine)).exists];
        if (had) throw new CampusError('ALREADY', 'You’ve already applied to this one.', 409);
        if (!p || !programOpen(p, today)) throw new CampusError('OVER', 'This one isn’t taking applications any more.', 410);
        if (p.ask && !answer) throw new CampusError('VALIDATION', 'Answer the brand’s question too.');
        const missing = missingFrom({ ...s.profile, course: s.course }, p.needs);
        if (missing.length) throw new CampusError('DETAILS', `First add ${missing.map(m => labelOf(m)).join(', ')}.`, 400, { missing });
        const a = { program: id, uid, brand: p.brand, kind: kindOf(p), role: p.role || '', name: s.name, college: s.college, course: s.course || '', city: s.city, gradYear: s.gradYear, why, answer, instagram: handle, status: 'sent', done: 0, at: nowIso() };
        tx.set(mine, a);
        return { a, p, program: publicProgram(id, p, a, today) };
    });
    await tellWaiting(db, out.a).catch(e => console.warn('[campus] team not told:', e.message));
    await tell('campus-applied', uid, { brand: out.a.brand, kind: out.a.kind, role: out.a.role, program: id, logo: out.p.logo || '', gets: out.p.gets || '', closes: out.p.closes }).catch(e => console.warn('[campus] not told:', e.message));
    return { program: out.program };
};

/* Before it ends only: after that there's nothing to step down from, and the certificate is theirs. */
const ambassadorLeave = async (db, body, uid, { today }) => {
    const id = idOf(body.id);
    const [ref, mine] = [db.collection(PROGRAMS).doc(id), personRef(db, id, uid)];
    const program = await db.runTransaction(async (tx) => {
        const [p, a] = [(await tx.get(ref)).data(), (await tx.get(mine)).data()];
        if (!p || !a || a.status === 'no' || programOver(p, today)) throw new CampusError('OVER', 'There’s nothing to take back here.', 409);
        const picked = Math.max(0, (p.picked || 0) - (a.status === 'picked' ? 1 : 0));
        tx.delete(mine);
        if (a.status === 'picked') tx.update(ref, { picked });
        return publicProgram(id, { ...p, picked }, null, today);
    });
    return { program, brands: await brandsOf(db, uid, today) };
};

const certificate = async (db, uid, { today, query }) => {
    const id = idOf(query.id);
    const [p, a] = [(await db.collection(PROGRAMS).doc(id).get()).data(), (await personRef(db, id, uid).get()).data()];
    if (!p || a?.status !== 'picked') throw new CampusError('NOT_FOUND', 'There’s no certificate here.', 404);
    if (!programOver(p, today)) throw new CampusError('NOT_YET', 'Your certificate is ready when the programme ends.', 409);
    return { certificate: { id, kind: kindOf(p), role: p.role || '', brand: p.brand, logo: p.logo, starts: p.starts, ends: p.ends, name: a.name, college: a.college, done: a.done || 0 } };
};

/* Their switch for Campus news (campusNews.js). Answers to what they sent themselves always come. */
const alerts = async (db, body, uid, { today }) => {
    const ref = db.collection(STUDENTS).doc(uid);
    return db.runTransaction(async (tx) => {
        const s = (await tx.get(ref)).data();
        if (!isVerified(s, today)) throw new CampusError('NOT_VERIFIED', 'Verify your college first.', 403);
        const on = body.on === true;
        tx.update(ref, { alerts: on });
        return { student: publicStudent({ ...s, alerts: on }, today) };
    });
};

/*
 * What anyone sees on Campus before they verify, signed in or not: every programme taking
 * applications, and the tasks open to all students. A task here is only its outline; what to do
 * and the link are for verified students, and student prices stay with them too.
 */
const openToAll = async (db, uid, { today }) => {
    const [programs, tasks, asked] = await Promise.all([
        db.collection(PROGRAMS).where('status', '==', 'live').limit(100).get(),
        db.collection(TASKS).where('status', '==', 'live').limit(200).get(),
        uid ? db.collection(PEOPLE).where('uid', '==', uid).limit(100).get() : { docs: [] },
    ]);
    const asks = new Map(asked.docs.map(d => [d.data().program, d.data()]));
    return {
        programs: programs.docs.filter(d => programOpen(d.data(), today))
            .sort((a, b) => a.data().closes.localeCompare(b.data().closes))
            .map(d => publicProgram(d.id, d.data(), asks.get(d.id), today)),
        tasks: tasks.docs.map(d => ({ id: d.id, ...d.data() }))
            .filter(t => t.ends >= today && !t.program && !(t.places && (t.taken || 0) >= t.places))
            .sort((a, b) => a.ends.localeCompare(b.ends))
            .map(t => ({ id: t.id, title: t.title, by: t.by || '', points: t.points || 0, extra: t.extra || '', ends: t.ends, city: t.city || '' })),
    };
};

// ── the Campus tab ──────────────────────────────────────────────────────────

const publicTask = (id, t, entry) => ({
    id, ...Object.fromEntries(['title', 'kind', 'by', 'about', 'steps', 'link', 'points', 'extra', 'ends', 'proof'].map(k => [k, t[k]])),
    ambassadors: Boolean(t.program),
    left: t.places ? Math.max(0, t.places - (t.taken || 0)) : null,
    mine: entry ? { status: entry.status, note: entry.status === 'again' ? entry.note || '' : '' } : null,
});

const home = async (db, uid, { today }) => {
    const s = await requireStudent(db, uid, today);
    const [tasks, entries, shows, claims, taken, programs, asked] = await Promise.all([
        db.collection(TASKS).where('status', '==', 'live').limit(200).get(),
        db.collection(ENTRIES).where('uid', '==', uid).limit(300).get(),
        db.collection('show_listings').where('status', '==', 'live').limit(2000).get(),
        db.collection('campus_claims').where('uid', '==', uid).limit(300).get(),
        db.collection('campus_prices').limit(600).get(),
        db.collection(PROGRAMS).where('status', '==', 'live').limit(100).get(),
        db.collection(PEOPLE).where('uid', '==', uid).limit(100).get(),
    ]);
    const asks = new Map(asked.docs.map(d => [d.data().program, d.data()]));
    const running = programs.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => !programOver(p, today));
    const mineToDo = new Set(running.filter(p => asks.get(p.id)?.status === 'picked').map(p => p.id));
    const mine = new Map(entries.docs.map(d => [d.data().task, d.data()]));
    const had = new Set(claims.docs.map(d => d.data().show));
    const count = new Map(taken.docs.map(d => [d.id, d.data().taken || 0]));
    const near = (city) => !city || !s.city || isNear(city, s.city);
    return {
        student: publicStudent(s, today),
        // For their badges (src/lib/campusBadges.js): finished tasks leave the list below once they end, so they're counted here.
        stats: { done: entries.docs.filter(d => d.data().status === 'done').length, prices: had.size, applied: asks.size, since: sinceOf(s) },
        brands: await brandsOf(db, uid, today, [...asks.values()]),
        // Ones they can apply to near them, and ones they've applied to. An answer of no stays until applications close.
        programs: running.filter(p => (asks.has(p.id) ? asks.get(p.id).status !== 'no' || p.closes >= today : near(p.city) && programOpen(p, today)))
            .sort((a, b) => a.closes.localeCompare(b.closes))
            .map(({ id, ...p }) => publicProgram(id, p, asks.get(id), today)),
        // Theirs to do now, and ones they've already sent. Soonest to end first.
        tasks: tasks.docs.map(d => ({ id: d.id, ...d.data() }))
            .filter(t => t.ends >= today && (mine.has(t.id) || (t.program ? mineToDo.has(t.program) : near(t.city))))
            .sort((a, b) => a.ends.localeCompare(b.ends))
            .map(({ id, ...t }) => publicTask(id, t, mine.get(id))),
        prices: shows.docs.map(d => ({ id: d.id, ...d.data() }))
            .filter(l => studentPriceOn(l.student, l, today))
            .sort((a, b) => (near(b.city) || b.national === true) - (near(a.city) || a.national === true) || a.date.localeCompare(b.date))
            .map(l => ({
                id: l.id, title: l.title, image: l.image || '', date: l.date, venue: l.venue || '', city: l.city || '', platform: l.platform || '',
                price: l.student.price, was: l.priceFrom > l.student.price ? l.priceFrom : null, note: l.student.note || '', until: l.student.until || null,
                left: l.student.places ? Math.max(0, l.student.places - (count.get(l.id) || 0)) : null, mine: had.has(l.id),
            })),
    };
};

const OUR_PICTURE = /^https:\/\/(firebasestorage\.googleapis\.com|res\.cloudinary\.com)\//;
const readProof = (task, body) => {
    const kind = PROOFS[task.proof] ? task.proof : 'photo';
    const text = String(body.text ?? '').trim().slice(0, 1000);
    if (kind === 'photo') {
        if (!OUR_PICTURE.test(String(body.photo || ''))) throw new CampusError('VALIDATION', 'Add a photo or screenshot first.');
        return { photo: String(body.photo).slice(0, 1000), text };
    }
    if (kind === 'link') {
        const url = str(body.link, 500);
        if (!/^https:\/\/\S+\.\S+$/i.test(url)) throw new CampusError('VALIDATION', 'Paste the full link, starting with https://');
        return { link: url, text };
    }
    if (text.length < 10) throw new CampusError('VALIDATION', 'Write a line or two first.');
    return { text };
};

const taskSend = async (db, body, uid, { today }) => {
    const s = await requireStudent(db, uid, today);
    const id = idOf(body.id);
    const ref = db.collection(TASKS).doc(id);
    const mine = db.collection(ENTRIES).doc(`${id}_${uid}`);
    return db.runTransaction(async (tx) => {
        const [t, had] = [(await tx.get(ref)).data(), (await tx.get(mine)).data()];
        if (!t || t.status !== 'live' || t.ends < today) throw new CampusError('OVER', 'This task is over.', 410);
        if (t.program) {
            const [p, a] = [(await tx.get(db.collection(PROGRAMS).doc(t.program))).data(), (await tx.get(personRef(db, t.program, uid))).data()];
            if (a?.status !== 'picked') throw new CampusError('FORBIDDEN', 'This task is for people in the brand’s programme.', 403);
            if (!p || programOver(p, today)) throw new CampusError('OVER', 'This task is over.', 410);
        }
        if (had && had.status !== 'again') throw new CampusError('ALREADY', had.status === 'done' ? 'You’ve already done this one.' : 'You’ve already sent this one. We’re checking it.', 409);
        if (t.places && (t.taken || 0) >= t.places) throw new CampusError('FULL', 'All the places on this task are taken.', 409);
        const proof = readProof(t, body);
        const entry = { task: id, uid, title: t.title, points: t.points || 0, name: s.name, college: s.college, status: 'sent', proof, note: '', at: nowIso(), ...(t.program ? { program: t.program } : {}) };
        tx.set(mine, entry);
        tx.update(ref, { taken: (t.taken || 0) + 1 });
        return { task: publicTask(id, { ...t, taken: (t.taken || 0) + 1 }, entry) };
    });
};

/* The code for one show's student price: the same one each time, counted once per student. */
const price = async (db, body, uid, { today }) => {
    await requireStudent(db, uid, today);
    const id = idOf(body.id);
    const claim = db.collection('campus_claims').doc(`${id}_${uid}`);
    const count = db.collection('campus_prices').doc(id);
    return db.runTransaction(async (tx) => {
        const [l, had, n] = [(await tx.get(db.collection('show_listings').doc(id))).data(), (await tx.get(claim)).exists, (await tx.get(count)).data()?.taken || 0];
        if (!l || l.status !== 'live' || !studentPriceOn(l.student, l, today)) throw new CampusError('OVER', 'This student price has ended.', 410);
        if (!had) {
            if (l.student.places && n >= l.student.places) throw new CampusError('FULL', 'All the student prices for this show are taken.', 409);
            tx.set(claim, { show: id, uid, at: nowIso() });
            tx.set(count, { taken: n + 1 });
        }
        return { code: l.student.code, price: l.student.price, note: l.student.note || '', platform: l.platform || '' };
    });
};

// ── the team ────────────────────────────────────────────────────────────────

/* Without how to reach them: that's read when one person is opened (admin-contact). */
const adminStudent = (d, today) => { const s = d.data(); const { profile: _, ...shown } = publicStudent(s, today); return { uid: d.id, ...shown, method: s.method, askedAt: s.askedAt, verifiedAt: s.verifiedAt || null, hasId: Boolean(s.idFile) }; };

const adminList = async (db, body, { today }) => {
    const [pending, done, tasks, sent, domains, programs, people] = await Promise.all([
        db.collection(STUDENTS).where('status', '==', 'pending').limit(200).get(),
        db.collection(STUDENTS).where('status', '==', 'verified').limit(1000).get(),
        db.collection(TASKS).limit(300).get(),
        db.collection(ENTRIES).where('status', '==', 'sent').limit(300).get(),
        knownColleges(db),
        db.collection(PROGRAMS).limit(300).get(),
        db.collection(PEOPLE).limit(3000).get(),
    ]);
    const oldest = (a, b) => String(a.askedAt || a.at).localeCompare(String(b.askedAt || b.at));
    return {
        today,
        pending: pending.docs.map(d => adminStudent(d, today)).sort(oldest),
        students: done.docs.map(d => adminStudent(d, today)).sort((a, b) => String(b.verifiedAt).localeCompare(String(a.verifiedAt))),
        tasks: tasks.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
        entries: sent.docs.map(d => ({ id: d.id, ...d.data() })).sort(oldest),
        programs: programs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
        ambassadors: people.docs.map(d => ({ id: d.id, ...d.data() })).sort(oldest),
        domains,
    };
};

const adminId = async (db, body, { readFile }) => {
    const s = (await db.collection(STUDENTS).doc(idOf(body.uid)).get()).data();
    if (!s?.idFile) throw new CampusError('NOT_FOUND', 'The photo has been deleted.', 404);
    return { photo: `data:image/jpeg;base64,${(await readFile(s.idFile)).toString('base64')}` };
};

/* Yes: verified. No: they're told why and can send another, or a verified student is taken off. Either way the photo goes. */
const adminDecide = async (db, body, { today, staffEmail, removeFile, tell }) => {
    const uid = idOf(body.uid);
    const ok = body.ok === true;
    const reason = str(body.reason, 200);
    if (!ok && !reason) throw new CampusError('VALIDATION', 'Say why, so they know what to fix.');
    const ref = db.collection(STUDENTS).doc(uid);
    const { s, file } = await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data();
        if (!old) throw new CampusError('NOT_FOUND', 'They’ve removed their student details.', 404);
        if (ok && old.status !== 'pending') throw new CampusError('ALREADY', 'Someone has already checked this one.', 409);
        if (!ok && !['pending', 'verified'].includes(old.status)) throw new CampusError('ALREADY', 'Someone has already checked this one.', 409);
        // The team can tidy the college's name, so one college isn't listed twice.
        const college = str(body.college, 120) || old.college;
        const by = { checkedBy: staffEmail, checkedAt: nowIso(), idFile: old.idFile || null, hasId: Boolean(old.idFile) };
        const next = ok ? { ...verified({ ...old, college }, today, { since: sinceOf(old) || nowIso() }), ...by } : { ...old, ...by, status: 'again', reason, until: null };
        tx.set(ref, next);
        showCampus(tx, db, uid, ok, next);
        return { s: next, file: old.idFile };
    });
    // If the delete fails the file stays on the record, and the daily clean-up tries again.
    if (file) await removeFile(file).then(() => ref.set({ idFile: null, hasId: false }, { merge: true })).catch(e => console.error('[campus] ID photo not deleted:', e.message));
    await tell(ok ? 'campus-verified' : 'campus-again', uid, { college: s.college, reason, until: s.until || '' }).catch(e => console.warn('[campus] not told:', e.message));
    const { profile: _, ...shown } = publicStudent(s, today);
    return { uid, student: shown };
};

const adminTaskSave = async (db, body, { today, staffEmail, tell }) => {
    const t = readTask(body.task);
    const live = body.live === true;
    if (!t.title) throw new CampusError('VALIDATION', 'Add a title.');
    const missing = missingFromTask(t, today);
    if (live && missing.length) throw new CampusError('VALIDATION', `Before it goes live, add ${missing.join(', ')}.`);
    const ref = body.id ? db.collection(TASKS).doc(idOf(body.id)) : db.collection(TASKS).doc();
    let fresh = false;
    let logo = '';
    const next = await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data();
        if (body.id && !old) throw new CampusError('NOT_FOUND', 'That task isn’t here any more.', 404);
        if (t.program) {
            const p = (await tx.get(db.collection(PROGRAMS).doc(t.program))).data();
            logo = p?.logo || '';
            if (!p || (live && (p.status !== 'live' || programOver(p, today)))) throw new CampusError('OVER', 'That programme isn’t running, so nobody would see this task.', 409);
        }
        fresh = live && old?.status !== 'live';
        const row = { ...t, status: live ? 'live' : 'draft', liveAt: live ? (fresh ? nowIso() : old?.liveAt || old?.updatedAt || nowIso()) : null, taken: old?.taken || 0, done: old?.done || 0, createdAt: old?.createdAt || nowIso(), createdBy: old?.createdBy || staffEmail, updatedAt: nowIso(), updatedBy: staffEmail };
        tx.set(ref, row);
        return row;
    });
    // Its ambassadors hear about a new one; other tasks are found in the tab.
    if (fresh && t.program) await tellAll(await pickedFor(db, t.program), a => tell('campus-ambassador-task', a.uid, { brand: t.by, title: t.title, task: ref.id, ends: t.ends, points: t.points, logo }));
    return { task: { id: ref.id, ...next } };
};

/* Off the app for good. What students already sent stays, so it can still be checked and paid. */
const adminTaskClose = async (db, body, { staffEmail }) => {
    const ref = db.collection(TASKS).doc(idOf(body.id));
    if (!(await ref.get()).exists) throw new CampusError('NOT_FOUND', 'That task isn’t here any more.', 404);
    await ref.update({ status: 'closed', updatedAt: nowIso(), updatedBy: staffEmail });
    return { task: { id: ref.id, ...(await ref.get()).data() } };
};

/* The badge this approval just earned them, by name, if any. */
const taskBadge = async (db, uid) => {
    const done = (await db.collection(ENTRIES).where('uid', '==', uid).get()).docs.filter(d => d.data().status === 'done').length;
    return CAMPUS_BADGES.find(b => b.set === 'tasks' && b.metric({ stats: { done } }).target === done)?.name || '';
};

/* Approving adds the points in the same step, once. The points are what the task said when the student sent it. */
const adminEntry = async (db, body, { staffEmail, tell }) => {
    const ref = db.collection(ENTRIES).doc(idOf(body.id));
    const ok = body.ok === true;
    const note = str(body.note, 200);
    if (!ok && !note) throw new CampusError('VALIDATION', 'Say what to fix.');
    const e = await db.runTransaction(async (tx) => {
        const entry = (await tx.get(ref)).data();
        if (!entry || entry.status !== 'sent') throw new CampusError('ALREADY', 'Someone has already checked this one.', 409);
        const taskRef = db.collection(TASKS).doc(entry.task);
        const task = (await tx.get(taskRef)).data();
        const balance = ok && entry.points ? await readPoints(tx, db, entry.uid) : null;
        const person = ok && entry.program ? (await tx.get(personRef(db, entry.program, entry.uid))).data() : null;
        tx.update(ref, { status: ok ? 'done' : 'again', note, checkedBy: staffEmail, checkedAt: nowIso() });
        // Sent back: the place is free again until they resend.
        if (task) tx.update(taskRef, ok ? { done: (task.done || 0) + 1 } : { taken: Math.max(0, (task.taken || 0) - 1) });
        if (person) tx.update(personRef(db, entry.program, entry.uid), { done: (person.done || 0) + 1 });
        if (balance) addPoints(tx, db, entry.uid, balance, { key: `campus_${entry.task}`, delta: entry.points, source: 'campus-task', reason: entry.title });
        return entry;
    });
    const badge = ok ? await taskBadge(db, e.uid).catch(() => '') : '';
    await tell(ok ? 'campus-task-done' : 'campus-task-again', e.uid, { title: e.title, points: e.points, note, badge, task: e.task }).catch(err => console.warn('[campus] not told:', err.message));
    return { id: ref.id };
};

// ── the team: brand ambassadors ─────────────────────────────────────────────

const pickedFor = async (db, program) => (await db.collection(PEOPLE).where('program', '==', program).get()).docs.map(d => d.data()).filter(a => a.status === 'picked');
/* A few at a time. Someone who can't be told doesn't stop the rest. */
const tellAll = async (people, send) => {
    for (let i = 0; i < people.length; i += 20) {
        await Promise.all(people.slice(i, i + 20).map(a => send(a).catch(e => console.warn('[campus] not told:', e.message))));
    }
};

const adminProgramSave = async (db, body, { today, staffEmail }) => {
    const p = readProgram(body.program);
    const live = body.live === true;
    if (!p.brand) throw new CampusError('VALIDATION', 'Add the brand.');
    const missing = missingFromProgram(p, today);
    if (live && missing.length) throw new CampusError('VALIDATION', `Before it goes live, add ${missing.join(', ')}.`);
    const ref = body.id ? db.collection(PROGRAMS).doc(idOf(body.id)) : db.collection(PROGRAMS).doc();
    const next = await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data();
        if (body.id && !old) throw new CampusError('NOT_FOUND', 'That programme isn’t here any more.', 404);
        if (old && programOver(old, today) && old.status !== 'draft') throw new CampusError('OVER', 'It has ended, and its certificates are out.', 409);
        if (old?.status === 'live' && !live) throw new CampusError('ALREADY', 'It’s already live.', 409);
        if (p.places && p.places < (old?.picked || 0)) throw new CampusError('VALIDATION', `You’ve already picked ${old.picked}.`);
        const row = { ...p, status: live ? 'live' : 'draft', liveAt: live ? (old?.status === 'live' ? old.liveAt || old.updatedAt : nowIso()) : null, picked: old?.picked || 0, createdAt: old?.createdAt || nowIso(), createdBy: old?.createdBy || staffEmail, updatedAt: nowIso(), updatedBy: staffEmail };
        tx.set(ref, row);
        return row;
    });
    return { program: { id: ref.id, ...next } };
};

/* Over: tasks close, the logos go, and everyone still picked is told their certificate is ready. Once. */
const endProgram = async (db, id, { by, tell, today }) => {
    const ref = db.collection(PROGRAMS).doc(id);
    const p = await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data();
        if (old?.status !== 'live') throw new CampusError('ALREADY', 'It isn’t running.', 409);
        // Ended early: the certificate says the day it really ended.
        const ends = old.ends < today ? old.ends : today;
        const change = { status: 'ended', ends, starts: old.starts < ends ? old.starts : ends, endedAt: nowIso(), endedBy: by };
        tx.update(ref, change);
        return { ...old, ...change };
    });
    const people = await pickedFor(db, id);
    await tellAll(people, a => tell('campus-certificate', a.uid, { brand: p.brand, kind: kindOf(p), role: p.role || '', program: id, ends: p.ends, logo: p.logo || '' }));
    return { program: { id, ...p }, told: people.length };
};
const adminProgramEnd = (db, body, { staffEmail, tell, today }) => endProgram(db, idOf(body.id), { by: staffEmail, tell, today });

/* Picks someone, says no, or takes them off. Never past the number the brand asked for. */
const adminAmbassador = async (db, body, { today, staffEmail, tell }) => {
    const ref = db.collection(PEOPLE).doc(idOf(body.id));
    const ok = body.ok === true;
    const note = str(body.note, 200);
    const { a, was, p } = await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data();
        if (!old) throw new CampusError('NOT_FOUND', 'They’ve taken their application back.', 404);
        const programRef = db.collection(PROGRAMS).doc(old.program);
        const prog = (await tx.get(programRef)).data();
        if (!prog || prog.status !== 'live' || programOver(prog, today)) throw new CampusError('OVER', 'This programme has ended.', 409);
        if (old.status === (ok ? 'picked' : 'no')) throw new CampusError('ALREADY', 'Someone has already answered this one.', 409);
        if (ok && (prog.picked || 0) >= prog.places) throw new CampusError('FULL', `All ${prog.places} places are filled. Raise the number first.`, 409);
        if (old.status === 'picked' && !note) throw new CampusError('VALIDATION', 'Say why. They’ll read this.');
        const next = { ...old, status: ok ? 'picked' : 'no', decidedBy: staffEmail, decidedAt: nowIso() };
        tx.set(ref, next);
        const change = ok ? 1 : old.status === 'picked' ? -1 : 0;
        if (change) tx.update(programRef, { picked: Math.max(0, (prog.picked || 0) + change) });
        return { a: next, was: old.status, p: prog };
    });
    await tell(ok ? 'campus-ambassador-yes' : was === 'picked' ? 'campus-ambassador-off' : 'campus-ambassador-no', a.uid, { brand: p.brand, kind: kindOf(p), role: p.role || '', note, ends: p.ends, starts: p.starts, gets: p.gets || '', logo: p.logo || '' }).catch(e => console.warn('[campus] not told:', e.message));
    return { ambassador: { id: ref.id, ...a } };
};

/* How to reach one student, and the details they keep: read when their sheet is opened, not sent with the list. */
const contactOf = async (db, uid) => {
    const [u, s] = (await Promise.all([db.collection('users').doc(uid).get(), db.collection(STUDENTS).doc(uid).get()])).map(d => d.data() || {});
    return { email: u.email || '', phone: s.profile?.whatsapp || u.phone || u.phoneNumber || '', course: s.course || '', profile: s.profile || {} };
};
const adminContact = (db, body) => contactOf(db, idOf(body.uid));

/* Everyone who applied to one programme, with their details as they are now, for the team's sheet. */
const adminProgramPeople = async (db, body) => {
    const rows = (await db.collection(PEOPLE).where('program', '==', idOf(body.id)).get()).docs.map(d => d.data()).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const people = [];
    for (let i = 0; i < rows.length; i += 25) people.push(...await Promise.all(rows.slice(i, i + 25).map(async a => ({ ...a, ...(await contactOf(db, a.uid)) }))));
    return { people };
};

/* Email endings the team has checked belong to a college. Each one lets anyone with such an address verify by themselves. */
const adminDomains = async (db, body, { staffEmail }) => {
    const domains = {};
    for (const [d, name] of Object.entries(body.domains || {}).slice(0, 1000)) {
        const domain = str(d, 100).toLowerCase().replace(/^.*@/, '');
        if (!emailDomain(`a@${domain}`)) throw new CampusError('VALIDATION', `“${str(d, 60)}” isn’t an email ending.`);
        if (/^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|icloud|me|proton|protonmail|rediffmail|aol|zoho)\./.test(domain)) throw new CampusError('VALIDATION', `Anyone can get a ${domain} address, so it can’t be used.`);
        if (!str(name, 120)) throw new CampusError('VALIDATION', `Add the college for ${domain}.`);
        domains[domain] = str(name, 120);
    }
    await db.collection('campus_config').doc('colleges').set({ domains, updatedAt: nowIso(), updatedBy: staffEmail });
    return { domains };
};

// Read by anyone, signed in or not.
const OPEN = { program: publicPage, open: openToAll };
const GETS = { me, home, certificate };
const POSTS = { alerts, profile: saveProfile, 'email-send': emailSend, 'email-check': emailCheck, 'id-send': idSend, leave, 'task-send': taskSend, price, 'ambassador-apply': ambassadorApply, 'ambassador-leave': ambassadorLeave };
const ADMIN = { 'admin-list': adminList, 'admin-id': adminId, 'admin-decide': adminDecide, 'admin-task-save': adminTaskSave, 'admin-task-close': adminTaskClose, 'admin-entry': adminEntry, 'admin-domains': adminDomains, 'admin-program-save': adminProgramSave, 'admin-program-end': adminProgramEnd, 'admin-ambassador': adminAmbassador, 'admin-contact': adminContact, 'admin-program-people': adminProgramPeople };

/*
 * One student, on every channel the event has. WhatsApp goes to the number on their student details (they typed
 * it there as their WhatsApp number), else the account's, and never to one that replied STOP.
 */
export const tellStudent = async (event, uid, data, { db = getDb() } = {}) => {
    const { notify, loadRecipient } = await import('./notify.js');
    const own = toE164((await db.collection(STUDENTS).doc(uid).get()).data()?.profile?.whatsapp);
    const phone = own || toE164((await loadRecipient(uid)).phone);
    const stopped = await saidStop(db, phone);
    return notify(event, uid, data, { ...(own ? { to: { phone: own } } : {}), ...(stopped ? { skip: ['whatsapp'] } : {}) });
};

const defaults = {
    mail: async (...a) => (await import('./mail/send.js')).sendTransactional(...a),
    tell: tellStudent,
    tellTeam: tellTeamDefault, tellWaiting: tellWaitingDefault,
    saveFile: savePrivate, readFile: readPrivate, removeFile: deletePrivate,
};

export const handleCampus = async (req, res, { db = getDb(), verify, roleOf, now = Date.now(), ...swap } = {}) => {
    const action = String(req.query?.action || '');
    res.setHeader('Cache-Control', 'private, no-store');
    try {
        const user = await (verify || (await import('./auth.js')).verifyToken)(req);
        const open = req.method === 'GET' && Object.hasOwn(OPEN, action);
        if (!user && !open) throw new CampusError('SIGN_IN', 'Sign in first.', 401);
        const ctx = { ...defaults, ...swap, query: req.query || {}, now, today: istDate(new Date(now)), staffEmail: user?.email || user?.uid || '' };
        const done = (body) => res.status(200).json({ success: true, ...body });
        if (open) return done(await OPEN[action](db, user?.uid || '', ctx));
        if (req.method === 'GET' && Object.hasOwn(GETS, action)) return done(await GETS[action](db, user.uid, ctx));
        if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        if (Object.hasOwn(POSTS, action)) return done(await POSTS[action](db, body, user.uid, ctx));
        if (Object.hasOwn(ADMIN, action)) {
            const role = await (roleOf || (await import('./mailing.js')).staffRoleOf)(user, db);
            if (!CAMPUS_ROLES.includes(role)) throw new CampusError('FORBIDDEN', 'Your team role can’t open Campus.', 403);
            return done(await ADMIN[action](db, body, ctx));
        }
        return res.status(400).json({ success: false, error: 'Unknown action' });
    } catch (e) {
        if (e instanceof CampusError) return res.status(e.status).json({ success: false, code: e.code, error: e.message, ...e.extra });
        console.error('[campus]', action, e.message);
        return res.status(500).json({ success: false, code: 'ERROR', error: 'That didn’t work. Please try again.' });
    }
};

// ── housekeeping ────────────────────────────────────────────────────────────

/* From the daily job: ID photos nobody checked in time, any whose delete failed, codes that ran out, and ambassador programmes past their last day. */
export const runCampusCleanup = async (db = getDb(), { now = Date.now(), removeFile = deletePrivate, tell = defaults.tell } = {}) => {
    const before = new Date(now - ID_KEEP_DAYS * DAY_MS).toISOString();
    const snap = await db.collection(STUDENTS).where('hasId', '==', true).limit(100).get();
    let deleted = 0;
    const old = await db.collection('campus_codes').where('ends', '<', now).limit(200).get();
    for (const d of old.docs) {
        const sends = (d.data().sends || []).filter(t => now - t < DAY_MS);
        await (sends.length ? d.ref.set({ sends }) : d.ref.delete());
    }
    for (const d of snap.docs) {
        const s = d.data();
        const waiting = s.status === 'pending';
        if (waiting && s.askedAt > before) continue;
        try {
            await removeFile(s.idFile);
            await d.ref.set({ idFile: null, hasId: false, ...(waiting ? { status: 'again', reason: 'We didn’t get to your ID in time and deleted the photo. Sorry. Please send it again.' } : {}) }, { merge: true });
            deleted += 1;
            if (waiting) await tell('campus-again', d.id, { reason: 'We didn’t get to your ID in time and deleted the photo. Sorry. Please send it again.' }).catch(() => {});
        } catch (e) { console.error('[campus] ID photo not deleted:', e.message); }
    }
    const today = istDate(new Date(now));
    let ended = 0;
    const live = await db.collection(PROGRAMS).where('status', '==', 'live').limit(200).get();
    for (const d of live.docs.filter(x => programOver(x.data(), today))) {
        await endProgram(db, d.id, { by: 'daily job', tell, today }).then(() => { ended += 1; }).catch(e => console.error('[campus] programme not ended:', e.message));
    }
    return { deleted, ended };
};

/* Two accounts merged into one (accountMerge.js): the student record follows, unless the kept account is verified already. */
export const moveCampus = async (db, fromUid, toUid) => {
    const today = istDate();
    const [fromRef, toRef] = [db.collection(STUDENTS).doc(fromUid), db.collection(STUDENTS).doc(toUid)];
    const from = (await fromRef.get()).data();
    if (from) {
        const to = (await toRef.get()).data();
        if (isVerified(to, today) || (to?.status === 'pending' && !isVerified(from, today))) {
            if (from.idFile) await deletePrivate(from.idFile).catch(() => {});
        } else {
            if (to?.idFile) await deletePrivate(to.idFile).catch(() => {});
            await toRef.set({ ...from, uid: toUid });
            if (isVerified(from, today)) await db.collection('users').doc(toUid).set({ capabilities: { campus: true } }, { merge: true });
        }
        await fromRef.delete();
    }
    await db.collection('campus_codes').doc(fromUid).delete();
    const mails = await db.collection('campus_mail').where('uid', '==', fromUid).get();
    for (const d of mails.docs) await d.ref.set({ uid: toUid }, { merge: true });
    for (const [name, key] of [[ENTRIES, 'task'], ['campus_claims', 'show']]) {
        const rows = await db.collection(name).where('uid', '==', fromUid).get();
        for (const d of rows.docs) {
            const next = db.collection(name).doc(`${d.data()[key]}_${toUid}`);
            if (!(await next.get()).exists) await next.set({ ...d.data(), uid: toUid });
            await d.ref.delete();
        }
    }
    const asked = await db.collection(PEOPLE).where('uid', '==', fromUid).get();
    for (const d of asked.docs) {
        const a = d.data();
        const next = personRef(db, a.program, toUid);
        const kept = (await next.get()).data();
        if (!kept || (a.status === 'picked' && kept.status !== 'picked')) await next.set({ ...a, uid: toUid });
        // Picked on both: one person now holds one place.
        else if (a.status === 'picked') await db.collection(PROGRAMS).doc(a.program).set({ picked: FieldValue.increment(-1) }, { merge: true });
        await d.ref.delete();
    }
    return from ? 1 : 0;
};
