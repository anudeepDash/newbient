import { usePublicFeed } from '../usePublicFeed';

/*
 * Whether Newbi's tours exist for people: the switch in Admin > Site > App ("Newbi's
 * tutorial", site_settings/general showTutorial). Off unless it has been turned on, and off
 * means all of it: the N. never offers, "Take a tour" and its links are gone, and Ask Newbi
 * doesn't offer a guide either. It comes with the cached public feed, so a change takes a few
 * minutes to reach everyone. On the dev server it's on; set nb-tutorial-off in sessionStorage
 * to see the app without it.
 */
const devOff = () => { try { return window.sessionStorage.getItem('nb-tutorial-off') === '1'; } catch { return false; } };

export const useTutorialOn = () => {
    const feed = usePublicFeed();
    if (import.meta.env.DEV) return !devOff();
    return feed?.settings?.showTutorial === true;
};
