/**
 * Plans: a night out, stop by stop. Shows from the app, and stops of their own (dinner, an
 * afterparty). Whoever makes one shares /plans/:code, and friends tap "I'm in".
 *
 *   GET  /api/forms?type=plans&action=view&code=…     the stops (anyone with the link); names only once you're in
 *   GET  /api/forms?type=plans&action=mine            your plans that aren't over
 *   POST /api/forms?type=plans&action=start           { shows: [{ kind, id }] } | { stop } | { squad }
 *   POST …&action=join | leave                        { code }
 *   POST …&action=remove                              { code, member }   whoever made it
 *   POST …&action=add                                 { code, show | stop }   anyone who's in
 *   POST …&action=edit | drop                         { code, id, stop }   whoever added that stop, or made the plan
 *   POST …&action=link | unlink                       { code, squad }   join it to a squad, or separate the two
 *   POST …&action=forget                              an account being deleted: out of every plan and squad
 *
 * A plan and a squad (./squads.js) each work alone. Linked, everyone in the squad is in the plan
 * too, without being copied: `squad` on the plan and `plan` on the squad point at each other, and
 * who's in is worked out from both. Separating them keeps everyone in both.
 *
 * Kept in `plans`, written only here. Only first names ever leave the server.
 */
import { getDb, istDate, nowIso } from './db.js';
import { ShowError } from './showListings.js';
import { codeRef, leaveSquad, member, nameOf, pickCode, showOf, squadsOf, target } from './squads.js';
import { MAX_STOPS, inOrder, readStop } from '../../src/lib/planStops.js';

const PLANS = 'plans';
const MAX_PEOPLE = 30;
const MAX_OPEN = 25; // plans one person can have open at once
const GONE = 'This plan isn’t here any more.';

const refOf = (db, code) => codeRef(db, PLANS, code, 'This plan link isn’t right.');
const squadRef = (db, code) => codeRef(db, 'squads', code, 'This squad link isn’t right.');
const dayOf = (stops) => stops.map(s => s.lastDay || s.date).sort().pop();

/* Everyone in it: those who joined the plan, then those who are only in its squad. */
const peopleOf = (p, squad) => {
    // Nobody taken out of the plan comes back in through the squad.
    const had = new Set([...p.members.map(m => m.uid), ...(p.removed || [])]);
    return [...p.members, ...(squad?.members || []).filter(m => !had.has(m.uid)).map(m => ({ ...m, viaSquad: true }))];
};
/* Who looks after it: the maker, or the next one in if they've left. */
const makerOf = (p, people) => (people.some(m => m.uid === p.owner) ? p.owner : people[0]?.uid || null);

const squadOf = async (db, p, get = (r) => r.get()) => {
    if (!p.squad) return null;
    const snap = await get(db.collection('squads').doc(p.squad));
    return snap.exists && snap.data().plan ? { code: snap.id, ...snap.data() } : null;
};

const shaped = async (db, code, p, squad, uid) => {
    const people = peopleOf(p, squad);
    const maker = makerOf(p, people);
    const me = uid ? people.find(m => m.uid === uid) : null;
    const nameFor = (id) => people.find(m => m.uid === id)?.name || null;
    const stops = await Promise.all(p.stops.map(async (s) => {
        const base = { id: s.id, type: s.type, can: Boolean(me && (s.by === uid || maker === uid)), ...(me && s.by !== maker ? { by: s.by === uid ? undefined : nameFor(s.by) || undefined } : {}) };
        if (s.type === 'own') return { ...base, title: s.title, place: s.place, map: s.map, date: s.date, time: s.time, cost: s.cost };
        const show = await showOf(db, s.kind, s.ref);
        // Called off or taken down: it keeps its place, and says so.
        if (!show) return { ...base, kind: s.kind, ref: s.ref, title: s.title, date: s.date, time: '', gone: true };
        return { ...base, kind: s.kind, ref: s.ref, title: show.title, date: show.date, lastDay: show.day, time: show.time, place: show.venue || show.city, city: show.city, image: show.image, path: show.path, trip: show.trip };
    }));
    const open = me && maker === uid && !p.squad
        ? (await squadsOf(db, uid)).map(d => ({ code: d.id, ...d.data() })).filter(q => !q.plan && p.stops.some(s => s.type === 'show' && s.kind === q.kind && s.ref === q.id))
        : [];
    return {
        code,
        madeBy: nameFor(maker),
        mine: Boolean(me && maker === uid),
        in: Boolean(me),
        viaSquad: Boolean(me?.viaSquad),
        count: people.length,
        full: people.length >= MAX_PEOPLE,
        over: dayOf(stops) < istDate(),
        stops: inOrder(stops).map(({ lastDay, ...s }) => s), // eslint-disable-line no-unused-vars
        // A link gets forwarded, so names wait until you're in yourself.
        people: me ? people.map(m => ({ key: m.key, name: m.name, you: m.uid === uid || undefined, maker: m.uid === maker || undefined, viaSquad: m.viaSquad })) : null,
        squad: me && squad && squad.uids.includes(uid) ? { code: squad.code } : null,
        canLink: open.map(q => ({ code: q.code, title: p.stops.find(s => s.kind === q.kind && s.ref === q.id).title })),
    };
};

const load = async (db, code) => {
    const ref = refOf(db, code);
    const snap = await ref.get();
    if (!snap.exists) throw new ShowError('NOT_FOUND', GONE, 404);
    const p = snap.data();
    const squad = await squadOf(db, p);
    // Made in a squad that everyone has since left.
    if (!peopleOf(p, squad).length) throw new ShowError('NOT_FOUND', GONE, 404);
    return { ref, p, squad };
};
const view = async (db, code, uid) => {
    const { ref, p, squad } = await load(db, code);
    return { plan: await shaped(db, ref.id, p, squad, uid) };
};

/* One change, with everyone who's in read inside the same transaction. fn gives back what to write, or null for nothing. */
const change = (db, code, user, fn, { outsider = false } = {}) => db.runTransaction(async (tx) => {
    const ref = refOf(db, code);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ShowError('NOT_FOUND', GONE, 404);
    const p = snap.data();
    const squad = await squadOf(db, p, r => tx.get(r));
    const people = peopleOf(p, squad);
    if (!people.length) throw new ShowError('NOT_FOUND', GONE, 404);
    if (!outsider && !people.some(m => m.uid === user.uid)) throw new ShowError('NOT_IN', 'Tap “I’m in” first.', 403);
    const patch = fn({ p, squad, people, maker: makerOf(p, people) });
    if (!patch) return;
    if (patch.gone) { tx.delete(ref); return; }
    if (patch.stops) patch.day = dayOf(patch.stops);
    if (patch.members) patch.uids = patch.members.map(m => m.uid);
    tx.update(ref, { ...patch, updatedAt: nowIso() });
});
const notOver = (p) => { if (p.day < istDate()) throw new ShowError('OVER', 'This one has already happened.'); };

/* What they sent, as a stop to save. */
const stopFrom = async (db, body, uid) => {
    const id = pickCode(6);
    if (body.show) {
        const t = target(body.show);
        const show = await showOf(db, t.kind, t.id);
        if (!show) throw new ShowError('NOT_FOUND', 'This show isn’t listed any more.', 404);
        if (show.day < istDate()) throw new ShowError('OVER', 'This one has already happened.');
        return { id, type: 'show', by: uid, kind: t.kind, ref: t.id, title: show.title, date: show.date, time: show.time || '', lastDay: show.day };
    }
    const { stop, error } = readStop(body.stop);
    if (error) throw new ShowError('VALIDATION', error);
    if (stop.date < istDate()) throw new ShowError('VALIDATION', 'Pick a day that hasn’t passed.');
    return { id, type: 'own', by: uid, ...stop };
};

const plansOf = async (db, uid) => {
    const [own, squads] = await Promise.all([db.collection(PLANS).where('uids', 'array-contains', uid).limit(100).get(), squadsOf(db, uid)]);
    const found = new Map(own.docs.map(d => [d.id, d.data()]));
    const linked = [...new Set(squads.map(d => d.data().plan).filter(Boolean))].filter(code => !found.has(code));
    (await Promise.all(linked.map(code => db.collection(PLANS).doc(code).get()))).filter(d => d.exists).forEach(d => found.set(d.id, d.data()));
    return [...found].map(([code, p]) => ({ code, ...p }));
};

const mine = async (db, uid) => {
    const today = istDate();
    const open = (await plansOf(db, uid)).filter(p => p.day >= today).sort((a, b) => a.day.localeCompare(b.day));
    return { plans: open.map(p => ({ code: p.code, stops: inOrder(p.stops).map(s => ({ type: s.type, title: s.title, date: s.date, time: s.time, kind: s.kind, ref: s.ref })) })) };
};

const start = async (db, body, user) => {
    if ((await plansOf(db, user.uid)).filter(p => p.owner === user.uid && p.day >= istDate()).length >= MAX_OPEN) throw new ShowError('LIMIT', 'You have a lot of plans open already. Leave one first.');
    const code = pickCode(8);
    const base = { owner: user.uid, removed: [], createdAt: nowIso(), updatedAt: nowIso() };

    if (body.squad) {
        const q = await squadRef(db, body.squad).get();
        if (!q.exists || !q.data().uids.includes(user.uid)) throw new ShowError('NOT_IN', 'Join the squad first.', 403);
        const first = await stopFrom(db, { show: { kind: q.data().kind, id: q.data().id } }, user.uid);
        // Two of them tapping at once get the same plan.
        const made = await db.runTransaction(async (tx) => {
            const snap = await tx.get(q.ref);
            if (!snap.exists || !snap.data().uids.includes(user.uid)) throw new ShowError('NOT_IN', 'Join the squad first.', 403);
            const had = snap.data().plan;
            if (had && (await tx.get(db.collection(PLANS).doc(had))).exists) return had;
            tx.set(db.collection(PLANS).doc(code), { ...base, uids: [], members: [], stops: [first], day: dayOf([first]), squad: q.id });
            tx.update(q.ref, { plan: code });
            return code;
        });
        return view(db, made, user.uid);
    }

    const wanted = Array.isArray(body.shows) ? body.shows.slice(0, MAX_STOPS) : [];
    const stops = [];
    for (const show of wanted) {
        const stop = await stopFrom(db, { show }, user.uid).catch((e) => { if (wanted.length > 1 && e instanceof ShowError) return null; throw e; });
        if (stop && !stops.some(s => s.kind === stop.kind && s.ref === stop.ref)) stops.push(stop);
    }
    if (body.stop) stops.push(await stopFrom(db, { stop: body.stop }, user.uid));
    if (!stops.length) throw new ShowError('VALIDATION', wanted.length ? 'These shows aren’t listed any more.' : 'Add something to the plan first.');
    const members = [member(user, await nameOf(db, user))];
    await db.collection(PLANS).doc(code).set({ ...base, uids: [user.uid], members, stops, day: dayOf(stops), squad: null });
    return view(db, code, user.uid);
};

const join = async (db, body, user) => {
    const me = member(user, await nameOf(db, user));
    await change(db, body.code, user, ({ p, squad, people }) => {
        notOver(p);
        if (people.some(m => m.uid === user.uid)) return null;
        if ([...(p.removed || []), ...(squad?.removed || [])].includes(user.uid)) throw new ShowError('REMOVED', 'You can’t join this plan. You can make your own.', 403);
        if (people.length >= MAX_PEOPLE) throw new ShowError('FULL', `This plan is full (${MAX_PEOPLE}). You can make your own.`);
        return { members: [...p.members, me] };
    }, { outsider: true });
    return view(db, body.code, user.uid);
};

const leave = async (db, body, user) => {
    await change(db, body.code, user, ({ p, squad, people }) => {
        if (!people.some(m => m.uid === user.uid)) return null;
        if (squad?.uids.includes(user.uid)) throw new ShowError('IN_SQUAD', 'You’re in through your squad. Leave the squad, or separate the two first.');
        const members = p.members.filter(m => m.uid !== user.uid);
        if (people.length === 1) return { gone: true };
        return { members };
    }, { outsider: true });
    return { plan: null };
};

const remove = async (db, body, user) => {
    await change(db, body.code, user, ({ p, maker }) => {
        if (maker !== user.uid) throw new ShowError('FORBIDDEN', 'Only the person who made the plan can do that.', 403);
        const out = p.members.find(m => m.key === body.member && m.uid !== user.uid);
        return out ? { members: p.members.filter(m => m !== out), removed: [...(p.removed || []), out.uid].slice(-100) } : null;
    });
    return view(db, body.code, user.uid);
};

const add = async (db, body, user) => {
    const stop = await stopFrom(db, body, user.uid);
    await change(db, body.code, user, ({ p }) => {
        notOver(p);
        if (stop.type === 'show' && p.stops.some(s => s.type === 'show' && s.kind === stop.kind && s.ref === stop.ref)) return null;
        if (p.stops.length >= MAX_STOPS) throw new ShowError('LIMIT', `A plan holds ${MAX_STOPS} stops. Take one out first.`);
        return { stops: [...p.stops, stop] };
    });
    return view(db, body.code, user.uid);
};

const own = ({ p, maker }, id, user) => {
    const s = p.stops.find(x => x.id === id);
    if (!s) throw new ShowError('NOT_FOUND', 'That stop isn’t in the plan any more.', 404);
    if (s.by !== user.uid && maker !== user.uid) throw new ShowError('FORBIDDEN', 'Only whoever added it can change it.', 403);
    return s;
};
const edit = async (db, body, user) => {
    const next = await stopFrom(db, { stop: body.stop }, user.uid);
    await change(db, body.code, user, (x) => {
        notOver(x.p);
        const s = own(x, body.id, user);
        if (s.type !== 'own') throw new ShowError('VALIDATION', 'A show’s details come from its page.');
        return { stops: x.p.stops.map(o => (o === s ? { ...next, id: s.id, by: s.by } : o)) };
    });
    return view(db, body.code, user.uid);
};
const drop = async (db, body, user) => {
    await change(db, body.code, user, (x) => {
        const s = own(x, body.id, user);
        if (x.p.stops.length === 1) throw new ShowError('LAST', 'A plan needs at least one stop. Add another first, or leave the plan.');
        return { stops: x.p.stops.filter(o => o !== s) };
    });
    return view(db, body.code, user.uid);
};

const link = async (db, body, user) => {
    await db.runTransaction(async (tx) => {
        const [pRef, qRef] = [refOf(db, body.code), squadRef(db, body.squad)];
        const [pSnap, qSnap] = [await tx.get(pRef), await tx.get(qRef)];
        if (!pSnap.exists) throw new ShowError('NOT_FOUND', GONE, 404);
        if (!qSnap.exists || !qSnap.data().uids.includes(user.uid)) throw new ShowError('NOT_IN', 'Join the squad first.', 403);
        const [p, q] = [pSnap.data(), qSnap.data()];
        if (p.squad === qSnap.id && q.plan === pSnap.id) return;
        if (p.squad || q.plan) throw new ShowError('TAKEN', p.squad ? 'This plan already has a squad.' : 'That squad already has a plan.');
        if (makerOf(p, p.members) !== user.uid) throw new ShowError('FORBIDDEN', 'Only the person who made the plan can do that.', 403);
        if (!p.stops.some(s => s.type === 'show' && s.kind === q.kind && s.ref === q.id)) throw new ShowError('VALIDATION', 'That squad is for a show that isn’t in this plan.');
        // Someone taken out of the plan doesn't come back in through the squad.
        if (q.uids.some(u => (p.removed || []).includes(u))) throw new ShowError('REMOVED', 'Someone you took out of this plan is in that squad.');
        tx.update(pRef, { squad: qSnap.id, updatedAt: nowIso() });
        tx.update(qRef, { plan: pSnap.id });
    });
    return view(db, body.code, user.uid);
};

const unlink = async (db, body, user) => {
    await db.runTransaction(async (tx) => {
        const ref = refOf(db, body.code);
        const snap = await tx.get(ref);
        if (!snap.exists) throw new ShowError('NOT_FOUND', GONE, 404);
        const p = snap.data();
        if (!p.squad) return;
        const squad = await squadOf(db, p, r => tx.get(r));
        const people = peopleOf(p, squad);
        if (makerOf(p, people) !== user.uid && squad?.owner !== user.uid) throw new ShowError('FORBIDDEN', 'Only whoever made the plan or the squad can do that.', 403);
        const members = people.map(({ viaSquad, ...m }) => m); // eslint-disable-line no-unused-vars
        tx.update(ref, { squad: null, members, uids: members.map(m => m.uid), owner: makerOf(p, people), updatedAt: nowIso() });
        if (squad) tx.update(db.collection('squads').doc(squad.code), { plan: null });
    });
    return view(db, body.code, user.uid);
};

/* Out of every plan and squad, before the account is deleted: no first name stays behind. */
export const forgetPerson = async (db, uid) => {
    for (const d of await squadsOf(db, uid)) await leaveSquad(db, d.id, uid);
    const snaps = (await db.collection(PLANS).where('uids', 'array-contains', uid).limit(500).get()).docs;
    for (const d of snaps) {
        await change(db, d.id, { uid }, ({ p, people }) => (people.length === 1 ? { gone: true } : { members: p.members.filter(m => m.uid !== uid) }), { outsider: true })
            .catch((e) => { if (e.code !== 'NOT_FOUND') throw e; });
    }
};

/* Two accounts becoming one (accountMerge.js). Run after the squads have moved. */
export const movePlans = async (db, fromUid, toUid) => {
    const both = async (field, op) => (await db.collection(PLANS).where(field, op, fromUid).limit(500).get()).docs;
    const ids = [...new Set([...await both('uids', 'array-contains'), ...await both('owner', '==')].map(d => d.id))];
    for (const id of ids) {
        await db.runTransaction(async (tx) => {
            const ref = db.collection(PLANS).doc(id);
            const snap = await tx.get(ref);
            if (!snap.exists) return;
            const p = snap.data();
            const members = p.uids.includes(toUid) ? p.members.filter(m => m.uid !== fromUid) : p.members.map(m => (m.uid === fromUid ? { ...m, uid: toUid } : m));
            tx.update(ref, { members, uids: members.map(m => m.uid), owner: p.owner === fromUid ? toUid : p.owner, stops: p.stops.map(s => (s.by === fromUid ? { ...s, by: toUid } : s)) });
        });
    }
    return ids.length;
};

const POST = { start, join, leave, remove, add, edit, drop, link, unlink, forget: async (db, body, user) => { await forgetPerson(db, user.uid); return {}; } };

export const handlePlans = async (req, res, { db = getDb(), verify } = {}) => {
    const action = String(req.query?.action || '');
    try {
        res.setHeader('Cache-Control', 'private, no-store');
        const verifyToken = verify || (await import('./auth.js')).verifyToken;
        const user = await verifyToken(req);
        if (req.method === 'GET' && action === 'view') return res.status(200).json({ success: true, ...(await view(db, req.query?.code, user?.uid)) });
        if (!user) throw new ShowError('SIGN_IN', 'Sign in first.', 401);
        if (req.method === 'GET' && action === 'mine') return res.status(200).json({ success: true, ...(await mine(db, user.uid)) });
        if (req.method === 'POST' && Object.hasOwn(POST, action)) return res.status(200).json({ success: true, ...(await POST[action](db, req.body || {}, user)) });
        return res.status(400).json({ success: false, error: 'Unknown action' });
    } catch (e) {
        if (e instanceof ShowError) return res.status(e.status).json({ success: false, code: e.code, error: e.message });
        console.error('[plans]', action, e.message);
        return res.status(500).json({ success: false, code: 'ERROR', error: 'That didn’t work. Please try again.' });
    }
};
