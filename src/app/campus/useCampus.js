import { useEffect } from 'react';
import { create } from 'zustand';
import { useAppStore, hasCapability } from '../../lib/store/appStore';
import { campusApi } from '../../lib/showsApi';

/*
 * Your side of Campus (api/_lib/campus.js), read once per account and kept while
 * the app is open.
 *
 *   useCampus()      → { student, brands, colleges, error, reload }: student is null until read;
 *                      brands are the ones you're, or were, an ambassador for
 *   useCampusOpen()  → { open: { programs, tasks }, error, reload }: what anyone sees before verifying
 *   useCampusHome()  → { home: { tasks, prices, programs }, error, reload }: verified students only
 */
const EMPTY = { uid: null, student: null, brands: [], colleges: [], error: '', home: null, homeError: '', open: null, openError: '' };
const useStore = create(() => EMPTY);

export const setStudent = (student) => useStore.setState({ student, error: '', ...(student.status === 'none' ? { brands: [] } : {}), ...(student.status === 'verified' ? {} : { home: null }) });
/* A task as the server now has it, without reading the whole list again. */
export const setTask = (task) => useStore.setState(s => (s.home ? { home: { ...s.home, tasks: s.home.tasks.map(t => (t.id === task.id ? task : t)) } } : {}));
/* One more of something the badges count, so a badge doesn't wait for the next visit. */
const plus = (stats, key) => (stats ? { ...stats, [key]: (stats[key] || 0) + 1 } : stats);
/* A programme after applying or stepping down. One applied to from its own page may not have been in the list (another city's). */
export const setProgram = (program, brands) => useStore.setState(s => ({ ...(brands ? { brands } : {}), ...(s.home ? { home: { ...s.home, stats: program.mine?.status === 'sent' ? plus(s.home.stats, 'applied') : s.home.stats, programs: s.home.programs.some(p => p.id === program.id) ? s.home.programs.map(p => (p.id === program.id ? program : p)) : [...s.home.programs, program] } } : {}) }));
export const setPriceTaken = (id) => useStore.setState(s => (s.home ? { home: { ...s.home, stats: s.home.prices.some(p => p.id === id && !p.mine) ? plus(s.home.stats, 'prices') : s.home.stats, prices: s.home.prices.map(p => (p.id === id ? { ...p, mine: true } : p)) } } : {}));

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
    if (still(uid)) useStore.setState(r.ok ? { student: r.data.student, brands: r.data.brands || [], colleges: r.data.colleges || [], error: '' } : { error: r.error });
});
const loadHome = (uid) => once('home', uid, async () => {
    const r = await campusApi('home', null, { method: 'GET' });
    if (!still(uid)) return;
    if (r.ok) useStore.setState({ home: { tasks: r.data.tasks, prices: r.data.prices, programs: r.data.programs || [], stats: r.data.stats || null }, student: r.data.student, brands: r.data.brands || [], homeError: '' });
    else useStore.setState({ homeError: r.error });
});

export const useCampus = () => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const s = useStore();
    useEffect(() => { forAccount(uid); if (uid && !useStore.getState().student) loadMe(uid); }, [uid]);
    const mine = s.uid === uid ? s : EMPTY;
    return { student: mine.student, brands: mine.brands, colleges: mine.colleges, error: mine.error, reload: () => uid && loadMe(uid) };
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

const loadOpen = (uid) => once('open', uid, async () => {
    const r = await campusApi('open', null, { method: 'GET' });
    if (still(uid)) useStore.setState(r.ok ? { open: { programs: r.data.programs || [], tasks: r.data.tasks || [] }, openError: '' } : { openError: r.error });
});

export const useCampusOpen = (wanted = true) => {
    const ready = useAppStore(s => s.authReady);
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const s = useStore();
    const on = Boolean(ready && wanted);
    useEffect(() => { forAccount(uid); if (on) loadOpen(uid); }, [uid, on]);
    const mine = s.uid === uid ? s : EMPTY;
    return { open: mine.open, error: mine.openError, reload: () => loadOpen(uid) };
};

/* Stepping down closes that brand's tasks too, so the list is read again. */
export const reloadHome = () => { const { uid } = useStore.getState(); if (uid) loadHome(uid); };

/* The brands they're with, for Home; read with the rest of Campus's home. */
export const useCampusBrands = () => useStore(s => s.brands);
