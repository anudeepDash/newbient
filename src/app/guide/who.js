import { useSyncExternalStore } from 'react';
import { useAppStore, hasCapability } from '../../lib/store/appStore';

/*
 * Who the tours are for. The tab bar is the one place that decides what someone has
 * (modules.js visibleTabs, paths.js shownTabs), so the tours read it rather than deciding
 * again: a person with no Creator tab isn't shown anything about it.
 */
const BAR = 'nav[aria-label="App sections"]';
const TABS = ['creator', 'campus'];

/* Which of the two extra tabs are in the bar now: 'creator,campus', 'creator', ''. */
const extraTabs = () => (typeof document === 'undefined' ? '' : TABS.filter(id => document.querySelector(`${BAR} a[href$="/${id}"]`)).join());
export const hasTab = (id) => extraTabs().split(',').includes(id);

const watchBar = (fn) => {
    const seen = new MutationObserver(fn);
    document.querySelectorAll(BAR).forEach(bar => seen.observe(bar, { childList: true, subtree: true }));
    return () => seen.disconnect();
};
export const useExtraTabs = () => useSyncExternalStore(watchBar, extraTabs, () => '');

/* Already in: an approved creator, a verified student. */
export const isIn = (tab) => hasCapability(useAppStore.getState(), tab);
