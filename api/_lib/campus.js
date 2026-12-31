/**
 * Newbi Campus: verified students, their tasks and student prices.
 * Rules shared with the screens are in src/lib/campus.js.
 *
 *   GET  /api/forms?type=campus&action=me         where your verification stands
 *   GET  /api/forms?type=campus&action=home       verified: tasks and student prices
 *   POST …&action=email-send   { …details, email }  a code to a college address
 *   POST …&action=email-check  { code }             right code: verified straight away
 *   POST …&action=id-send      { …details, photo }  an ID photo, checked by the team
 *   POST …&action=leave                             removes your student details
 *   POST …&action=task-send    { id, text | link | photo }
 *   POST …&action=price        { id }               the student code for one show
 *   POST …&action=admin-…      the team's screens (CAMPUS_ROLES)
 *
 * Collections, written and read only here (firestore.rules denies them):
 *   campus_students/{uid}, campus_codes/{uid}, campus_mail/{hash of address},
 *   campus_tasks/{id}, campus_entries/{task_uid}, campus_claims/{show_uid},
 *   campus_prices/{show} (how many took a price), campus_config/colleges.
 *
 * What we keep about a student: name, college, course, city, the year they
 * finish, and that they're verified. A college address is kept only as a hash,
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
import { isNear } from '../../src/lib/cityGeo.js';
import { ID_KEEP_DAYS, PROOFS, collegeEmail, collegeKey, emailDomain, missingFromTask, readStudent, readTask, studentPriceOn, verifiedUntil } from '../../src/lib/campus.js';

// The same people who can open WhatsApp and outreach: they see ID photos.
export const CAMPUS_ROLES = ['founder', 'super_admin', 'developer', 'admin'];

const STUDENTS = 'campus_students';
const TASKS = 'campus_tasks';
const ENTRIES = 'campus_entries';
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
    until: s.until || null, reason: s.status === 'again' ? s.reason || '' : '',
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
    const [snap, colleges] = await Promise.all([db.collection(STUDENTS).doc(uid).get(), knownColleges(db)]);
    const s = snap.data();
    // The year is up: the tab goes until they verify again.
    if (statusOf(s, today) === 'ended') await db.collection('users').doc(uid).set({ capabilities: { campus: false } }, { merge: true });
    return { student: publicStudent(s, today), colleges: [...new Set(Object.values(colleges))].filter(Boolean).sort() };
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
    const sent = await mail('campus-code', email, { code, college }, { uid, idempotencyKey: `campus_${uid}_${now}` });
    if (sent?.ok === false) {
        console.error('[campus] code not sent:', sent.error);
        throw new CampusError('NOT_SENT', 'We couldn’t send the code just now. Try again, or use your student ID.', 502);
    }
    return { sent: true, college };
};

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
        const s = verified(sentTo.details, today, { uid, method: 'email', askedAt: nowIso() });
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

const idSend = async (db, body, uid, { today, saveFile, removeFile, tellTeam }) => {
    const details = detailsFrom(body, today);
    const ref = db.collection(STUDENTS).doc(uid);
    const before = (await ref.get()).data();
    notAlready(before, today);
    if (before?.status === 'pending') throw new CampusError('PENDING', 'We already have your ID and are checking it.', 409);
    const photo = await readPhoto(body.photo);
    const idFile = `campus-ids/${uid}/${randomUUID()}.jpg`;
    await saveFile(idFile, photo, 'image/jpeg');
    const s = { ...details, uid, collegeKey: collegeKey(details.college), status: 'pending', method: 'id', reason: '', hasId: true, idFile, askedAt: nowIso(), until: null };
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
    return { student: publicStudent(s, today) };
};

/* One line in the bell for the team, only when nobody else is already waiting. */
const tellTeamDefault = async (db, s) => {
    if ((await db.collection(STUDENTS).where('status', '==', 'pending').limit(2).get()).size > 1) return;
    const admins = await db.collection('admins').get();
    await Promise.all(admins.docs.map(d => d.data()).filter(a => a.uid && CAMPUS_ROLES.includes(a.role)).map(a => db.collection('notifications').add({
        userId: a.uid, type: 'info', title: 'A student ID to check', message: `${s.name}, ${s.college}`, content: `${s.name}, ${s.college}`, link: '/admin/campus', image: '', isRead: false, createdAt: nowIso(),
    })));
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
    const [mails, entries, codes] = await Promise.all([
        db.collection('campus_mail').where('uid', '==', uid).get(),
        db.collection(ENTRIES).where('uid', '==', uid).get(),
        codeRef.get(),
    ]);
    const batch = db.batch();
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
    return { student: publicStudent(null, today) };
};

// ── the Campus tab ──────────────────────────────────────────────────────────

const publicTask = (id, t, entry) => ({
    id, ...Object.fromEntries(['title', 'kind', 'by', 'about', 'steps', 'link', 'points', 'extra', 'ends', 'proof'].map(k => [k, t[k]])),
    left: t.places ? Math.max(0, t.places - (t.taken || 0)) : null,
    mine: entry ? { status: entry.status, note: entry.status === 'again' ? entry.note || '' : '' } : null,
});

const home = async (db, uid, { today }) => {
    const s = await requireStudent(db, uid, today);
    const [tasks, entries, shows, claims, taken] = await Promise.all([
        db.collection(TASKS).where('status', '==', 'live').limit(200).get(),
        db.collection(ENTRIES).where('uid', '==', uid).limit(300).get(),
        db.collection('show_listings').where('status', '==', 'live').limit(600).get(),
        db.collection('campus_claims').where('uid', '==', uid).limit(300).get(),
        db.collection('campus_prices').limit(600).get(),
    ]);
    const mine = new Map(entries.docs.map(d => [d.data().task, d.data()]));
    const had = new Set(claims.docs.map(d => d.data().show));
    const count = new Map(taken.docs.map(d => [d.id, d.data().taken || 0]));
    const near = (city) => !city || !s.city || isNear(city, s.city);
    return {
        student: publicStudent(s, today),
        // Theirs to do now, and ones they've already sent. Soonest to end first.
        tasks: tasks.docs.map(d => ({ id: d.id, ...d.data() }))
            .filter(t => t.ends >= today && (mine.has(t.id) || near(t.city)))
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
        if (had && had.status !== 'again') throw new CampusError('ALREADY', had.status === 'done' ? 'You’ve already done this one.' : 'You’ve already sent this one. We’re checking it.', 409);
        if (t.places && (t.taken || 0) >= t.places) throw new CampusError('FULL', 'All the places on this task are taken.', 409);
        const proof = readProof(t, body);
        const entry = { task: id, uid, title: t.title, points: t.points || 0, name: s.name, college: s.college, status: 'sent', proof, note: '', at: nowIso() };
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

const adminStudent = (d, today) => { const s = d.data(); return { uid: d.id, ...publicStudent(s, today), method: s.method, askedAt: s.askedAt, verifiedAt: s.verifiedAt || null, hasId: Boolean(s.idFile) }; };

const adminList = async (db, body, { today }) => {
    const [pending, done, tasks, sent, domains] = await Promise.all([
        db.collection(STUDENTS).where('status', '==', 'pending').limit(200).get(),
        db.collection(STUDENTS).where('status', '==', 'verified').limit(1000).get(),
        db.collection(TASKS).limit(300).get(),
        db.collection(ENTRIES).where('status', '==', 'sent').limit(300).get(),
        knownColleges(db),
    ]);
    const oldest = (a, b) => String(a.askedAt || a.at).localeCompare(String(b.askedAt || b.at));
    return {
        today,
        pending: pending.docs.map(d => adminStudent(d, today)).sort(oldest),
        students: done.docs.map(d => adminStudent(d, today)).sort((a, b) => String(b.verifiedAt).localeCompare(String(a.verifiedAt))),
        tasks: tasks.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
        entries: sent.docs.map(d => ({ id: d.id, ...d.data() })).sort(oldest),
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
        const next = ok ? { ...verified({ ...old, college }, today, {}), ...by } : { ...old, ...by, status: 'again', reason, until: null };
        tx.set(ref, next);
        showCampus(tx, db, uid, ok, next);
        return { s: next, file: old.idFile };
    });
    // If the delete fails the file stays on the record, and the daily clean-up tries again.
    if (file) await removeFile(file).then(() => ref.set({ idFile: null, hasId: false }, { merge: true })).catch(e => console.error('[campus] ID photo not deleted:', e.message));
    await tell(ok ? 'campus-verified' : 'campus-again', uid, { college: s.college, reason }).catch(e => console.warn('[campus] not told:', e.message));
    return { uid, student: publicStudent(s, today) };
};

const adminTaskSave = async (db, body, { today, staffEmail }) => {
    const t = readTask(body.task);
    const live = body.live === true;
    if (!t.title) throw new CampusError('VALIDATION', 'Add a title.');
    const missing = missingFromTask(t, today);
    if (live && missing.length) throw new CampusError('VALIDATION', `Before it goes live, add ${missing.join(', ')}.`);
    const ref = body.id ? db.collection(TASKS).doc(idOf(body.id)) : db.collection(TASKS).doc();
    const next = await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data();
        if (body.id && !old) throw new CampusError('NOT_FOUND', 'That task isn’t here any more.', 404);
        const row = { ...t, status: live ? 'live' : 'draft', taken: old?.taken || 0, done: old?.done || 0, createdAt: old?.createdAt || nowIso(), createdBy: old?.createdBy || staffEmail, updatedAt: nowIso(), updatedBy: staffEmail };
        tx.set(ref, row);
        return row;
    });
    return { task: { id: ref.id, ...next } };
};

/* Off the app for good. What students already sent stays, so it can still be checked and paid. */
const adminTaskClose = async (db, body, { staffEmail }) => {
    const ref = db.collection(TASKS).doc(idOf(body.id));
    if (!(await ref.get()).exists) throw new CampusError('NOT_FOUND', 'That task isn’t here any more.', 404);
    await ref.update({ status: 'closed', updatedAt: nowIso(), updatedBy: staffEmail });
    return { task: { id: ref.id, ...(await ref.get()).data() } };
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
        tx.update(ref, { status: ok ? 'done' : 'again', note, checkedBy: staffEmail, checkedAt: nowIso() });
        // Sent back: the place is free again until they resend.
        if (task) tx.update(taskRef, ok ? { done: (task.done || 0) + 1 } : { taken: Math.max(0, (task.taken || 0) - 1) });
        if (balance) addPoints(tx, db, entry.uid, balance, { key: `campus_${entry.task}`, delta: entry.points, source: 'campus-task', reason: entry.title });
        return entry;
    });
    await tell(ok ? 'campus-task-done' : 'campus-task-again', e.uid, { title: e.title, points: e.points, note }).catch(err => console.warn('[campus] not told:', err.message));
    return { id: ref.id };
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

const GETS = { me, home };
const POSTS = { 'email-send': emailSend, 'email-check': emailCheck, 'id-send': idSend, leave, 'task-send': taskSend, price };
const ADMIN = { 'admin-list': adminList, 'admin-id': adminId, 'admin-decide': adminDecide, 'admin-task-save': adminTaskSave, 'admin-task-close': adminTaskClose, 'admin-entry': adminEntry, 'admin-domains': adminDomains };

const defaults = {
    mail: async (...a) => (await import('./mail/send.js')).sendTransactional(...a),
    tell: async (...a) => (await import('./notify.js')).notify(...a),
    tellTeam: tellTeamDefault,
    saveFile: savePrivate, readFile: readPrivate, removeFile: deletePrivate,
};

export const handleCampus = async (req, res, { db = getDb(), verify, roleOf, now = Date.now(), ...swap } = {}) => {
    const action = String(req.query?.action || '');
    res.setHeader('Cache-Control', 'private, no-store');
    try {
        const user = await (verify || (await import('./auth.js')).verifyToken)(req);
        if (!user) throw new CampusError('SIGN_IN', 'Sign in first.', 401);
        const ctx = { ...defaults, ...swap, now, today: istDate(new Date(now)), staffEmail: user.email || user.uid };
        const done = (body) => res.status(200).json({ success: true, ...body });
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

/* From the daily job: ID photos nobody checked in time, any whose delete failed, and codes that ran out. */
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
    return { deleted };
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
    return from ? 1 : 0;
};
