import { usePublicFeed } from '../usePublicFeed';

/*
 * Whether the welcome film plays at all: the switch in Admin > Site > App ("Welcome film",
 * site_settings/general showWelcome). Off unless it has been turned on. Off only stops the
 * film: the tabs, the two cards on Home and the rows on You work as before, and anyone who
 * hasn't seen it gets it once when it is turned on. It comes with the cached public feed, so
 * a change takes a few minutes to reach everyone.
 *
 * Answers null until the feed is in, so nothing decides before it knows. On the dev server
 * it's on; set nb-welcome-off in sessionStorage to see the app without it.
 */
const devOff = () => { try { return window.sessionStorage.getItem('nb-welcome-off') === '1'; } catch { return false; } };

export const useWelcomeOn = () => {
    const feed = usePublicFeed();
    if (import.meta.env.DEV) return !devOff();
    return feed ? feed.settings?.showWelcome === true : null;
};
