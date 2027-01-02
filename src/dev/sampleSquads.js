/*
 * Dev server only (src/lib/showsApi.js loads it when the stand-in account is
 * on). Squads kept in the tab's sessionStorage under 'nb-sample-squads', with
 * two made-up friends, so the screens can be tried without saving anything.
 */
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

const KEY = 'nb-sample-squads';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const write = (v) => sessionStorage.setItem(KEY, JSON.stringify(v));
const ok = (data) => ({ ok: true, data: { success: true, ...data } });
const ME = { key: 'me', name: 'Preview' };
const shape = (s) => {
    const mine = s.members[0]?.key === 'me';
    return { ...s, mine, in: s.members.some(m => m.key === 'me'), full: false, startedBy: s.members[0]?.name, members: s.members.map((m, i) => ({ ...m, you: m.key === 'me' || undefined, first: i === 0 || undefined })) };
};

export const showOf = async ({ kind, id }) => {
    if (kind === 'show') {
        const l = JSON.parse(sessionStorage.getItem('nb-sample-listings') || '[]').find(x => x.id === id);
        return l ? { title: l.title, image: l.image || '', date: l.date, time: l.time, venue: l.venue, city: l.city, path: `/shows/${id}` } : null;
    }
    const sample = JSON.parse(sessionStorage.getItem('nb-sample-events') || '[]').find(x => x.id === id);
    const e = sample || (await getDoc(doc(db, 'upcoming_events', id))).data();
    return e ? { title: e.title, image: e.hubImage || e.image || '', date: String(e.date).slice(0, 10), time: e.time, venue: e.location || e.venue, city: e.city, path: `/tickets/${id}`, trip: e.saleKind === 'trip' || undefined } : null;
};

export const answer = async (action, body, { query } = {}) => {
    const all = read();
    if (action === 'mine') return ok({ squad: (() => { const s = Object.values(all).find(x => x.id === query.id && x.members.some(m => m.key === 'me')); return s ? shape(s) : null; })() });
    if (action === 'start') {
        const s = { code: `sample${Math.random().toString(36).slice(2, 6)}`, kind: body.kind, id: body.id, members: [ME, { key: 'a', name: 'Aman' }, { key: 'z', name: 'Zoya' }] };
        write({ ...all, [s.code]: s });
        return ok({ squad: shape(s) });
    }
    const s = all[query?.code || body?.code];
    if (!s) return { ok: false, code: 'NOT_FOUND', error: 'This squad isn’t here any more.' };
    if (action === 'join') s.members.push(ME);
    if (action === 'leave') s.members = s.members.filter(m => m.key !== 'me');
    if (action === 'remove') s.members = s.members.filter(m => m.key !== body.member);
    write(all);
    return ok({ squad: shape(s), show: await showOf(s) });
};
