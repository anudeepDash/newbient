import { useEffect, useState } from 'react';
import { useAppStore } from '../../../lib/store/appStore';
import { STATUS_META } from '../../../lib/outreach/status';
import { callCreatorApi } from '../api';

/*
 * The campaigns you applied to with an open form, for the Creator tab and Home.
 * Asked for once a minute at most per account, so going between the two doesn't ask again.
 */

const FRESH_MS = 60 * 1000;
let last = { uid: null, at: 0, items: [], promise: null };

const load = (uid) => {
    if (last.uid === uid && (last.promise || Date.now() - last.at < FRESH_MS)) return last.promise || Promise.resolve(last.items);
    const promise = callCreatorApi('outreach-mine').then((r) => {
        const items = r.ok ? r.data.items || [] : [];
        if (last.promise === promise) last = { uid, at: r.ok ? Date.now() : 0, items, promise: null };
        return items;
    });
    last = { uid, at: 0, items: [], promise };
    return promise;
};

export const useOutreachMine = (enabled = true) => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const [items, setItems] = useState([]);
    useEffect(() => {
        if (!uid || !enabled) { setItems([]); return undefined; }
        let alive = true;
        load(uid).then((list) => { if (alive) setItems(list); });
        return () => { alive = false; };
    }, [uid, enabled]);
    return items;
};

const TONE = { violet: 'blue', pink: 'green', teal: 'green', orange: 'amber', rose: 'red' };
const LABEL = { message_queued: 'Shortlisted', message_sent: 'Shortlisted', replied: 'Shortlisted' };

/* Its label and tone for a chip, and your campaign page's path (null while there's none). */
export const outreachStatus = (item) => {
    const meta = STATUS_META[item.status] || STATUS_META.applied;
    return { label: LABEL[item.status] || meta.label, tone: TONE[meta.tone] || meta.tone, path: item.hubUrl ? new URL(item.hubUrl).pathname : null };
};
