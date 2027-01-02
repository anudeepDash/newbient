/**
 * Squads: "we're going" links for a group chat. One person starts a squad for a
 * show, shares newbi.live's /s/:code link, and friends who tap "I'm in" see each
 * other's first names there.
 *
 *   GET  /api/forms?type=squads&action=view&code=…     the show and who's in (anyone with the link)
 *   GET  /api/forms?type=squads&action=mine&kind=&id=  your squad for a show, if you're in one
 *   POST /api/forms?type=squads&action=start           { kind, id }   signed in; gives back the one you have
 *   POST /api/forms?type=squads&action=join            { code }       signed in
 *   POST /api/forms?type=squads&action=leave           { code }
 *   POST /api/forms?type=squads&action=remove          { code, member } the person who started it
 *
 * kind: 'show' (sold on another app, show_listings) or 'event' (one we sell,
 * upcoming_events: shows and trips). Kept in `squads`, written only here.
 *
 * Only first names ever leave the server, never an account id, phone or email.
 * The link is the only way in: squads aren't listed anywhere.
 */
import crypto from 'node:crypto';
import { getDb, istDate, nowIso } from './db.js';
import { ShowError, setGoing } from './showListings.js';
import { lastDay } from '../../src/lib/showListings.js';

const SQUADS = 'squads';
const MAX_MEMBERS = 30;
const MAX_STARTED = 25; // squads one person can have open at once
const CODE = 'abcdefghjkmnpqrstuvwxyz23456789';
export const pickCode = (n) => Array.from({ length: n }, () => CODE[crypto.randomInt(0, CODE.length)]).join('');

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const firstName = (v) => str(v, 60).split(' ')[0].slice(0, 20);
const dayOf = (v) => (typeof v?.toDate === 'function' ? v.toDate().toISOString() : String(v || '')).slice(0, 10);

/* The show a squad is for, or null when it's gone or hidden. `day` is its last day. */
export const showOf = async (db, kind, id) => {
    if (kind === 'show') {
        const snap = await db.collection('show_listings').doc(id).get();
        const l = snap.exists ? snap.data() : null;
        if (!l || !['live', 'over'].includes(l.status)) return null;
        return { title: l.title, image: l.image || '', date: l.date, time: l.time || '', venue: l.venue || '', city: l.city || '', day: lastDay(l), path: `/shows/${id}` };
    }
    if (kind === 'event') {
        const snap = await db.collection('upcoming_events').doc(id).get();
        const e = snap.exists ? snap.data() : null;
        if (!e || e.isTicketed !== true || e.isHidden === true || e.hidden === true || e.isActive === false || e.hiddenByTeam === true || ['draft', 'archived'].includes(e.status)) return null;
        const date = dayOf(e.date);
        return { title: str(e.title, 140), image: e.hubImage || e.image || e.poster || '', date, time: str(e.time, 5), venue: str(e.location || e.venue, 140), city: str(e.city, 60), day: [date, dayOf(e.endDate)].sort().pop(), path: `/tickets/${id}`, trip: e.saleKind === 'trip' || undefined };
    }
    return null;
};

export const target = (b = {}) => {
    const kind = b.kind === 'show' || b.kind === 'event' ? b.kind : null;
    const id = str(b.id, 80);
    if (!kind || !id || id.includes('/')) throw new ShowError('VALIDATION', 'Which show is this for?');
    return { kind, id };
};

export const codeRef = (db, collection, code, message) => {
    const c = String(code || '').toLowerCase();
    if (!/^[a-z0-9]{6,12}$/.test(c)) throw new ShowError('NOT_FOUND', message, 404);
    return db.collection(collection).doc(c);
};
const refOf = (db, code) => codeRef(db, SQUADS, code, 'This squad link isn’t right.');

const publicSquad = (code, s, uid) => ({
    code,
    kind: s.kind,
    id: s.id,
    startedBy: s.members.find(m => m.uid === s.owner)?.name || null,
    mine: Boolean(uid && s.owner === uid),
    in: Boolean(uid && s.uids.includes(uid)),
    full: s.members.length >= MAX_MEMBERS,
    // The plan they made together (./plans.js), for those in it.
    plan: (uid && s.uids.includes(uid) && s.plan) || null,
    members: s.members.map(m => ({ key: m.key, name: m.name, you: Boolean(uid && m.uid === uid) || undefined, first: m.uid === s.owner || undefined })),
});

const view = async (db, code, uid) => {
    const ref = refOf(db, code);
    const snap = await ref.get();
    if (!snap.exists) throw new ShowError('NOT_FOUND', 'This squad isn’t here any more.', 404);
    const s = snap.data();
    const show = await showOf(db, s.kind, s.id);
    return { squad: publicSquad(ref.id, s, uid), show: show ? { ...show, day: undefined, over: show.day < istDate() || undefined } : null };
};

export const nameOf = async (db, user) => {
    const snap = await db.collection('users').doc(user.uid).get().catch(() => null);
    const u = snap?.exists ? snap.data() : {};
    return firstName(u.name || u.displayName || user.name) || 'Someone';
};
export const member = (user, name) => ({ key: pickCode(8), uid: user.uid, name, at: nowIso() });
// Being in a squad is saying you're going. Only listed shows keep a public count.
const alsoGoing = (db, s, uid) => (s.kind === 'show' ? setGoing(db, { id: s.id, on: true }, uid).catch(() => null) : null);

export const squadsOf = async (db, uid) => (await db.collection(SQUADS).where('uids', 'array-contains', uid).limit(100).get()).docs;
const mineFor = async (db, { kind, id }, uid) => {
    const found = (await squadsOf(db, uid)).filter(d => d.data().kind === kind && d.data().id === id)
        .sort((a, b) => String(b.data().createdAt).localeCompare(String(a.data().createdAt)));
    return found[0] || null;
};

const start = async (db, body, user) => {
    const t = target(body);
    const show = await showOf(db, t.kind, t.id);
    if (!show) throw new ShowError('NOT_FOUND', 'This show isn’t listed any more.', 404);
    if (show.day < istDate()) throw new ShowError('OVER', 'This one has already happened.');
    const had = await mineFor(db, t, user.uid);
    if (had) return { squad: publicSquad(had.id, had.data(), user.uid) };
    const open = (await squadsOf(db, user.uid)).filter(d => d.data().owner === user.uid && d.data().day >= istDate());
    if (open.length >= MAX_STARTED) throw new ShowError('LIMIT', 'You have a lot of squads open already. Leave one first.');
    const s = { ...t, day: show.day, owner: user.uid, uids: [user.uid], members: [member(user, await nameOf(db, user))], removed: [], createdAt: nowIso() };
    const ref = db.collection(SQUADS).doc(pickCode(8));
    await ref.set(s);
    await alsoGoing(db, s, user.uid);
    return { squad: publicSquad(ref.id, s, user.uid) };
};

const change = (db, code, fn) => db.runTransaction(async (tx) => {
    const ref = refOf(db, code);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ShowError('NOT_FOUND', 'This squad isn’t here any more.', 404);
    const s = snap.data();
    const next = fn(s);
    if (!next) return { ref, s };
    if (!next.members.length) {
        // A plan made in this squad goes with it, unless someone joined the plan itself.
        const plan = s.plan ? await tx.get(db.collection('plans').doc(s.plan)) : null;
        if (plan?.exists) { if (plan.data().members.length) tx.update(plan.ref, { squad: null }); else tx.delete(plan.ref); }
        tx.delete(ref);
        return { ref, s: null };
    }
    const patch = { members: next.members, uids: next.members.map(m => m.uid), owner: next.owner || s.owner, removed: next.removed || s.removed || [] };
    tx.update(ref, patch);
    return { ref, s: { ...s, ...patch } };
});

const join = async (db, body, user) => {
    const before = await refOf(db, body.code).get();
    if (!before.exists) throw new ShowError('NOT_FOUND', 'This squad isn’t here any more.', 404);
    if (before.data().day < istDate()) throw new ShowError('OVER', 'This one has already happened.');
    const me = member(user, await nameOf(db, user));
    const { ref, s } = await change(db, body.code, (q) => {
        if (q.uids.includes(user.uid)) return null;
        if ((q.removed || []).includes(user.uid)) throw new ShowError('REMOVED', 'You can’t join this squad. You can start your own.', 403);
        if (q.members.length >= MAX_MEMBERS) throw new ShowError('FULL', `This squad is full (${MAX_MEMBERS}). You can start your own.`);
        return { members: [...q.members, me] };
    });
    await alsoGoing(db, s, user.uid);
    return { squad: publicSquad(ref.id, s, user.uid) };
};

export const leaveSquad = (db, code, uid) => change(db, code, (q) => {
    if (!q.uids.includes(uid)) return null;
    const members = q.members.filter(m => m.uid !== uid);
    // The squad goes on without whoever started it: the next one in looks after it.
    return { members, owner: q.owner === uid ? members[0]?.uid : q.owner };
});
const leave = async (db, body, user) => {
    const { ref, s } = await leaveSquad(db, body.code, user.uid);
    return { squad: s ? publicSquad(ref.id, s, user.uid) : null };
};

const remove = async (db, body, user) => {
    const { ref, s } = await change(db, body.code, (q) => {
        if (q.owner !== user.uid) throw new ShowError('FORBIDDEN', 'Only the person who started the squad can do that.', 403);
        const out = q.members.find(m => m.key === body.member && m.uid !== user.uid);
        if (!out) return null;
        return { members: q.members.filter(m => m !== out), removed: [...(q.removed || []), out.uid].slice(-100) };
    });
    return { squad: publicSquad(ref.id, s, user.uid) };
};

/* Two accounts becoming one (accountMerge.js): their squads, the shows they're going to (each person counted once) and a creator's show links. */
export const moveSquadsAndGoing = async (db, fromUid, toUid) => {
    let moved = 0;
    for (const d of await squadsOf(db, fromUid)) {
        await change(db, d.id, (q) => {
            if (!q.uids.includes(fromUid)) return null;
            const both = q.uids.includes(toUid);
            return {
                members: both ? q.members.filter(m => m.uid !== fromUid) : q.members.map(m => (m.uid === fromUid ? { ...m, uid: toUid } : m)),
                owner: q.owner === fromUid ? toUid : q.owner,
            };
        });
        moved += 1;
    }
    const going = await db.collection('show_going').where('uid', '==', fromUid).limit(500).get();
    for (const d of going.docs) {
        const id = d.data().show;
        await db.runTransaction(async (tx) => {
            const listing = db.collection('show_listings').doc(id);
            const theirs = db.collection('show_going').doc(`${id}_${toUid}`);
            const [l, had] = [await tx.get(listing), await tx.get(theirs)];
            if (!had.exists) tx.set(theirs, { ...d.data(), uid: toUid });
            else if (l.exists) tx.update(listing, { going: Math.max(0, (l.data().going || 0) - 1) });
            tx.delete(d.ref);
        });
        moved += 1;
    }
    // Who they follow comes along too.
    moved += await (await import('./showFollows.js')).moveFollows(db, fromUid, toUid);
    // Links already shared keep counting for the account that stays.
    const links = await db.collection('show_links').where('uid', '==', fromUid).limit(500).get();
    for (const d of links.docs) {
        const theirs = db.collection('show_links').doc(`${d.data().show}_${toUid}`);
        if ((await theirs.get()).exists) await d.ref.update({ uid: toUid });
        else { await theirs.set({ ...d.data(), uid: toUid }); await d.ref.delete(); }
        moved += 1;
    }
    return moved;
};

const POST = { start, join, leave, remove };

export const handleSquads = async (req, res, { db = getDb(), verify } = {}) => {
    const action = String(req.query?.action || '');
    try {
        res.setHeader('Cache-Control', 'private, no-store');
        const verifyToken = verify || (await import('./auth.js')).verifyToken;
        const user = await verifyToken(req);
        if (req.method === 'GET' && action === 'view') return res.status(200).json({ success: true, ...(await view(db, req.query?.code, user?.uid)) });
        if (!user) throw new ShowError('SIGN_IN', 'Sign in first.', 401);
        if (req.method === 'GET' && action === 'mine') {
            const found = await mineFor(db, target(req.query), user.uid);
            return res.status(200).json({ success: true, squad: found ? publicSquad(found.id, found.data(), user.uid) : null });
        }
        if (req.method === 'POST' && POST[action]) return res.status(200).json({ success: true, ...(await POST[action](db, req.body || {}, user)) });
        return res.status(400).json({ success: false, error: 'Unknown action' });
    } catch (e) {
        if (e instanceof ShowError) return res.status(e.status).json({ success: false, code: e.code, error: e.message });
        console.error('[squads]', action, e.message);
        return res.status(500).json({ success: false, code: 'ERROR', error: 'That didn’t work. Please try again.' });
    }
};
