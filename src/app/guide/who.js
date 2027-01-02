import { useMemo, useSyncExternalStore } from 'react';
import { useAppStore, hasCapability } from '../../lib/store/appStore';

/*
 * Who the tours are for. The tab bar is the one place that decides what someone has
 * (modules.js visibleTabs), so the tours read it rather than deciding again: a person with
 * no Creator tab isn't shown the creator tours, and when the tab joins the bar its tours
 * join the list.
 */
const BAR = 'nav[aria-label="App sections"]';
const TABS = ['creator', 'campus'];

/* Which of the two extra tabs are in the bar now: 'creator,campus', 'creator', ''. */
export const extraTabs = () => (typeof document === 'undefined' ? '' : TABS.filter(id => document.querySelector(`${BAR} a[href$="/${id}"]`)).join());

const watchBar = (fn) => {
    const bars = [...document.querySelectorAll(BAR)];
    const seen = new MutationObserver(fn);
    bars.forEach(bar => seen.observe(bar, { childList: true, subtree: true }));
    return () => seen.disconnect();
};
export const useExtraTabs = () => useSyncExternalStore(watchBar, extraTabs, () => '');

/* What they said on their first visit ("I'm a creator", "I'm a student"), kept on this phone under nb-paths. */
const picked = (id) => { try { return Boolean(JSON.parse(window.localStorage.getItem('nb-paths') || '{}').picked?.[id]); } catch { return false; } };

/* { creator, campus }: 'is' (approved or verified), 'picked' (said so, not there yet) or null (here for the shows). */
export const useWho = () => {
    const isCreator = useAppStore(s => hasCapability(s, 'creator'));
    const isCampus = useAppStore(s => hasCapability(s, 'campus'));
    return useMemo(() => ({
        creator: isCreator ? 'is' : picked('creator') ? 'picked' : null,
        campus: isCampus ? 'is' : picked('campus') ? 'picked' : null,
    }), [isCreator, isCampus]);
};
