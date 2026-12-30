import { useEffect } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { logOpen } from '../picks/usePicks';

/*
 * Tells Home what kind of show was just opened, once the page has it. Whether it
 * counts is decided in picks/usePicks (they can turn it off; it's saved with the account).
 * item: { key, kind, title, genre, category, words, lineup }, or null while loading.
 */
export const useLearnFrom = (item) => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const ready = useAppStore(s => s.authReady);
    const key = item?.key || null;
    useEffect(() => {
        if (ready && key) logOpen(uid, item);
        // Once per show, not on every render of its page.
        // eslint-disable-next-line
    }, [ready, uid, key]);
};
