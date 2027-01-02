/*
 * Dev server only (src/lib/showsApi.js loads it when the stand-in account is on). Plans kept in
 * the tab's sessionStorage under 'nb-sample-plans', beside the sample squads, so the screens can
 * be tried without saving anything. The real rules are in api/_lib/plans.js.
 */
import { inOrder, readStop } from '../lib/planStops';
import { showOf } from './sampleSquads';

const KEY = 'nb-sample-plans';
const SQUADS = 'nb-sample-squads';
const read = (k = KEY) => { try { return JSON.parse(sessionStorage.getItem(k) || '{}'); } catch { return {}; } };
const write = (v, k = KEY) => sessionStorage.setItem(k, JSON.stringify(v));
const ok = (data) => ({ ok: true, data: { success: true, ...data } });
const no = (error, code = 'VALIDATION') => ({ ok: false, code, error });
const id = (n) => Math.random().toString(36).slice(2, 2 + n).padEnd(n, 'x');
const ME = { key: 'me', name: 'Preview' };

const stopOf = async (body) => {
    if (body.show) {
        const s = await showOf(body.show);
        return s ? { id: id(6), type: 'show', by: 'me', kind: body.show.kind, ref: body.show.id, title: s.title, date: s.date, time: s.time || '' } : null;
    }
    const r = readStop(body.stop);
    return r.error ? r : { id: id(6), type: 'own', by: 'me', ...r.stop };
};
const shape = async (p) => {
    const squad = p.squad ? read(SQUADS)[p.squad] : null;
    const people = [...p.members, ...(squad?.members || []).filter(m => !p.members.some(x => x.key === m.key)).map(m => ({ ...m, viaSquad: true }))];
    const me = people.find(m => m.key === 'me');
    const mine = Boolean(me && p.owner === 'me');
    const stops = await Promise.all(p.stops.map(async (s) => {
        const show = s.type === 'show' ? await showOf({ kind: s.kind, id: s.ref }) : null;
        return { ...s, by: me && s.by !== p.owner && s.by !== 'me' ? s.by : undefined, can: Boolean(me && (mine || s.by === 'me')), ...(show ? { title: show.title, place: show.venue || show.city, city: show.city, image: show.image, path: show.path, time: show.time || '' } : s.type === 'show' ? { gone: true } : {}) };
    }));
    return {
        code: p.code, mine, in: Boolean(me), viaSquad: Boolean(me?.viaSquad), count: people.length, full: false, over: false, madeBy: p.owner === 'me' ? 'Preview' : people[0]?.name,
        stops: inOrder(stops), people: me ? people.map(m => ({ ...m, you: m.key === 'me' || undefined, maker: m.key === p.owner || undefined })) : null, squad: squad ? { code: p.squad } : null,
        canLink: mine && !p.squad ? Object.values(read(SQUADS)).filter(q => !q.plan && p.stops.some(s => s.ref === q.id)).map(q => ({ code: q.code, title: p.stops.find(s => s.ref === q.id).title })) : [],
    };
};

export const answer = async (action, body, { query } = {}) => {
    const all = read();
    const keep = async (p) => { write({ ...read(), [p.code]: p }); return ok({ plan: await shape(p) }); };
    if (action === 'mine') return ok({ plans: Object.values(all).filter(p => p.squad || p.members.some(m => m.key === 'me')).map(p => ({ code: p.code, stops: inOrder(p.stops) })) });
    if (action === 'forget') { write({}); return ok({}); }
    if (action === 'start') {
        const squads = read(SQUADS);
        const q = body.squad ? squads[body.squad] : null;
        if (q?.plan && all[q.plan]) return ok({ plan: await shape(all[q.plan]) });
        const stops = (await Promise.all([...(q ? [{ show: { kind: q.kind, id: q.id } }] : []), ...(body.shows || []).map(show => ({ show })), ...(body.stop ? [{ stop: body.stop }] : [])].map(stopOf))).filter(Boolean);
        const bad = stops.find(s => s.error);
        if (bad || !stops.length) return no(bad?.error || 'These shows aren’t listed any more.');
        const p = { code: `samp${id(4)}`, owner: 'me', members: q ? [] : [ME], stops, squad: q?.code || null };
        if (q) write({ ...squads, [q.code]: { ...q, plan: p.code } }, SQUADS);
        return keep(p);
    }
    const p = all[query?.code || body?.code];
    if (!p) return no('This plan isn’t here any more.', 'NOT_FOUND');
    if (action === 'view') return ok({ plan: await shape(p) });
    if (action === 'join') p.members.push(ME);
    if (action === 'leave') p.members = p.members.filter(m => m.key !== 'me');
    if (action === 'remove') p.members = p.members.filter(m => m.key !== body.member);
    if (action === 'add' || action === 'edit') {
        const s = await stopOf(body);
        if (!s || s.error) return no(s?.error || 'This show isn’t listed any more.');
        p.stops = action === 'add' ? [...p.stops, s] : p.stops.map(o => (o.id === body.id ? { ...s, id: o.id, by: o.by } : o));
    }
    if (action === 'drop') p.stops = p.stops.filter(s => s.id !== body.id);
    if (action === 'link' || action === 'unlink') {
        const squads = read(SQUADS);
        const q = squads[action === 'link' ? body.squad : p.squad];
        if (action === 'unlink') p.members = [...p.members, ...q.members.filter(m => !p.members.some(x => x.key === m.key))];
        p.squad = action === 'link' ? q.code : null;
        write({ ...squads, [q.code]: { ...q, plan: action === 'link' ? p.code : null } }, SQUADS);
    }
    if (!p.members.length && !p.squad) { const { [p.code]: gone, ...rest } = all; write(rest); return ok({ plan: null, gone }); } // eslint-disable-line no-unused-vars
    return action === 'leave' ? (await keep(p), ok({ plan: null })) : keep(p);
};
