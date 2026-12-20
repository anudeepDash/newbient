import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { passesGet, pollPasses } from '../passesApi';

/*
 * Passes slice, shared by both ticket flows (Phase 5):
 *   source 'guestlist' → shown in Community → My guestlists
 *   source 'campaign'  → shown inside that creator's campaign
 *
 * passes/{ref} is written only by api/passes.js. Holders read their own
 * (holderUid == uid); this never lists other people's passes. If the
 * Firestore rules don't allow that read, the same list comes from the API
 * (GET mine), refreshed every minute, on return to the tab and after changes.
 */

const sortByIssued = (a, b) => new Date(b.issuedAt || 0) - new Date(a.issuedAt || 0);

export const createPassesSlice = (set, get) => ({
    passes: [],
    passesLoaded: false,
    _passesUnsub: null,

    subscribePasses: (uid) => {
        get()._passesUnsub?.();
        if (!uid || !db) {
            set({ passes: [], passesLoaded: Boolean(!uid), _passesUnsub: null });
            return () => {};
        }
        set({ passesLoaded: false });
        let stopPoll = null;
        let alive = true;
        const listener = onSnapshot(
            query(collection(db, 'passes'), where('holderUid', '==', uid)),
            // ref: the code on its QR now (a new one, qrCode, if the team sent new QR passes); docRef: the document.
            (snap) => set({ passes: snap.docs.map(d => ({ ...d.data(), docRef: d.id, ref: d.data().qrCode || d.id })).sort(sortByIssued), passesLoaded: true }),
            (error) => {
                if (error?.code !== 'permission-denied') {
                    console.warn('[app/passes] passes listener:', error?.code || error);
                    set({ passes: [], passesLoaded: true });
                    return;
                }
                stopPoll = pollPasses(async () => {
                    const res = await passesGet('mine');
                    if (!alive) return;
                    if (res.ok) set({ passes: (res.data.passes || []).sort(sortByIssued), passesLoaded: true });
                    else set({ passesLoaded: true });
                }, 60000);
            }
        );
        const unsub = () => { alive = false; listener(); stopPoll?.(); };
        set({ _passesUnsub: unsub });
        return () => {
            unsub();
            if (get()._passesUnsub === unsub) set({ _passesUnsub: null });
        };
    },
});

/*
 * Filters over the passes list. Use them inside useMemo, never as a store
 * selector: a selector that returns a new array every time re-renders forever.
 *   const passes = useAppStore(s => s.passes);
 *   const mine = useMemo(() => guestlistPasses(passes), [passes]);
 */
export const guestlistPasses = (passes = []) => passes.filter(p => p.source === 'guestlist');
export const campaignPasses = (passes = [], campaignId) =>
    passes.filter(p => p.source === 'campaign' && (!campaignId || p.sourceId === campaignId));
