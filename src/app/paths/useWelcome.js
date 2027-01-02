import { useEffect } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { adoptPaths, pickPath, picksToAdopt, picksToSave, usePaths, welcomeDue } from './paths';
import { useWelcomeOn } from './welcomeOn';

/*
 * The welcome film plays once for a person, not once for a phone. This phone remembers it
 * (paths.js), and for someone signed in so does their account, in two of the small flags a
 * person may set on their own profile (users/{uid}.onboarding, store/profile.js):
 *
 *   welcomed   the day the film played, as a date
 *   paths      { creator, campus }: the tabs they added
 *
 * Someone signed out has only this phone to remember it; once they sign in here, their
 * account learns it too.
 */

/* Home asks this: does the film play now? Not until we know who they are, so it never flashes by. */
export const useWelcomeDue = () => {
    const on = useWelcomeOn();
    const { seen, replay } = usePaths();
    const known = useAppStore(s => s.authReady && (!s.authUser || (s.profileLoaded && s.creatorLoaded)));
    const onAccount = useAppStore(s => Boolean(s.profile?.onboarding?.welcomed));
    return welcomeDue({ on, known, seen, onAccount, replay });
};

/* The shell runs this: it keeps this phone and the account telling each other what they know. */
export const usePathsSync = () => {
    const paths = usePaths();
    const uid = useAppStore(s => s.authUser?.uid);
    const loaded = useAppStore(s => Boolean(s.authUser && s.profileLoaded));
    const saved = useAppStore(s => s.profile?.onboarding);
    const setFlag = useAppStore(s => s.setOnboardingFlag);
    useEffect(() => {
        if (!uid || !loaded || paths.replay) return;
        const welcomed = saved?.welcomed;
        const savedPicks = saved?.paths || {};
        // Seen on another phone: this one doesn't play it, and gets the tabs they added there.
        if (welcomed && !paths.seen) adoptPaths({ since: Date.parse(welcomed) || Date.now() });
        picksToAdopt(paths.picked, savedPicks).forEach(id => pickPath(id));
        // Seen here first (signed out, or before this was saved): the account learns it now.
        const quiet = () => {};
        if (paths.seen && !welcomed) Promise.resolve(setFlag('welcomed', new Date(paths.since || Date.now()).toISOString())).catch(quiet);
        const add = picksToSave(paths.picked, savedPicks);
        if (add.length) Promise.resolve(setFlag('paths', Object.fromEntries(add.map(id => [id, true])))).catch(quiet);
    }, [uid, loaded, saved, paths, setFlag]);
};
