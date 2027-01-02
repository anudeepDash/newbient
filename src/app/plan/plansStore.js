import { useEffect, useSyncExternalStore } from 'react';
import { plansApi } from '../../lib/showsApi';
import { useAppStore } from '../../lib/store/appStore';

/*
 * Your plans that aren't over, once per visit: a show's page asks whether you have one to add
 * to, and You lists them. Any change to a plan makes the next look ask again.
 */
let state = { uid: null, plans: null };
let asking = null;
const subs = new Set();
const set = (next) => { state = next; subs.forEach(f => f()); };

const load = (uid) => {
    if (asking === uid) return;
    asking = uid;
    plansApi('mine', null, { method: 'GET' }).then((r) => {
        if (asking !== uid) return;
        asking = null;
        // A failed look keeps what was there; nothing yet stays "not known".
        if (r.ok) set({ uid, plans: r.data.plans });
    });
};

export const plansChanged = () => { asking = null; if (state.uid) load(state.uid); };

/* null until known (or signed out). */
export const useMyPlans = () => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const now = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);
    useEffect(() => { if (uid && state.uid !== uid) load(uid); }, [uid]);
    return uid && now.uid === uid ? now.plans : null;
};
