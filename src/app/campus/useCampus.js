import { useEffect } from 'react';
import { create } from 'zustand';
import { useAppStore, hasCapability } from '../../lib/store/appStore';
import { campusApi } from '../../lib/showsApi';

/*
 * Your side of Campus (api/_lib/campus.js), read once per account and kept while
 * the app is open.
 *
 *   useCampus()      → { student, colleges, error, reload }: student is null until read
 *   useCampusHome()  → { home: { tasks, prices }, error, reload }: verified students only
 */
const EMPTY = { uid: null, student: null, colleges: [], error: '', home: null, homeError: '' };
const useStore = create(() => EMPTY);

export const setStudent = (student) => useStore.setState({ student, error: '', ...(student.status === 'verified' ? {} : { home: null }) });
/* A task as the server now has it, without reading the whole list again. */
export const setTask = (task) => useStore.setState(s => (s.home ? { home: { ...s.home, tasks: s.home.tasks.map(t => (t.id === task.id ? task : t)) } } : {}));
export const setPriceTaken = (id) => useStore.setState(s => (s.home ? { home: { ...s.home, prices: s.home.prices.map(p => (p.id === id ? { ...p, mine: true } : p)) } } : {}));

const forAccount = (uid) => { if (useStore.getState().uid !== uid) useStore.setState({ ...EMPTY, uid }); };
const asking = {};
const once = (key, uid, fn) => {
    const k = `${key}:${uid}`;
    asking[k] = asking[k] || fn().finally(() => { delete asking[k]; });
    return asking[k];
};
const still = (uid) => useStore.getState().uid === uid;

const loadMe = (uid) => once('me', uid, async () => {
    const r = await campusApi('me', null, { method: 'GET' });
    if (still(uid)) useStore.setState(r.ok ? { student: r.data.student, colleges: r.data.colleges || [], error: '' } : { error: r.error });
});
const loadHome = (uid) => once('home', uid, async () => {
    const r = await campusApi('home', null, { method: 'GET' });
    if (!still(uid)) return;
    if (r.ok) useStore.setState({ home: { tasks: r.data.tasks, prices: r.data.prices }, student: r.data.student, homeError: '' });
    else useStore.setState({ homeError: r.error });
});

export const useCampus = () => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const s = useStore();
    useEffect(() => { forAccount(uid); if (uid && !useStore.getState().student) loadMe(uid); }, [uid]);
    const mine = s.uid === uid ? s : EMPTY;
    return { student: mine.student, colleges: mine.colleges, error: mine.error, reload: () => uid && loadMe(uid) };
};

export const useCampusHome = (wanted = true) => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const isStudent = useAppStore(s => hasCapability(s, 'campus'));
    const s = useStore();
    const on = Boolean(uid && wanted && (isStudent || (s.uid === uid && s.student?.status === 'verified')));
    useEffect(() => { forAccount(uid); if (on && !useStore.getState().home) loadHome(uid); }, [uid, on]);
    const mine = s.uid === uid ? s : EMPTY;
    return { home: mine.home, error: mine.homeError, reload: () => uid && loadHome(uid) };
};
