import { useEffect } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { askedIds, canOffer, dropOffer, markAsked, offerTour, toursToAdopt, toursToSave, useAsked } from '../../tour/store';
import { isIn } from './who';

/*
 * Someone new opening a tab for the first time: the N. asks if they'd like a hand with it
 * (owner, 2027-01-02). Once per tab for a person, whatever they answer, and never to a creator
 * or student about their own tab. This phone remembers it, and for someone signed in so does
 * their account (users/{uid}.onboarding.tours), so another phone doesn't ask again.
 *
 *   off      no asking now: a tour is playing, or the tutorial is switched off
 *   filmOff  the welcome film is switched off, so there's no first meeting to go by: anyone
 *            who hasn't been asked yet is
 */
const GUIDES = {
    // Usually offered as the welcome film lifts; here for someone who was never asked.
    '/': { tour: 'around', title: 'Hi, I’m *Newbi.*', body: 'Let me show you around. It’s quick.' },
    '/explore': { tour: 'explore', title: 'Need a hand *here?*', body: 'I can show you how to find a show and book it.' },
    '/creator': { tour: 'creator', title: 'Want to get *picked?*', body: 'I’ll open a campaign and show you how it works.', tab: 'creator' },
    '/campus': { tour: 'campus', title: 'New on *campus?*', body: 'I can show you what’s here for students.', tab: 'campus' },
    '/profile': { tour: 'you', title: 'This one’s *yours.*', body: 'Want to see where your passes and settings are?', signedIn: true },
};

export const useTabGuide = ({ path, pathname, signedIn, off, filmOff }) => {
    const asked = useAsked();
    const known = useAppStore(s => Boolean(s.authReady && (!s.authUser || s.profileLoaded)));
    const saved = useAppStore(s => s.profile?.onboarding?.tours);
    const setFlag = useAppStore(s => s.setOnboardingFlag);

    useEffect(() => {
        if (!signedIn || !known) return;
        const adopt = toursToAdopt(askedIds(), saved);
        if (adopt.length) markAsked(...adopt);
        const add = toursToSave(askedIds(), saved);
        if (add.length) Promise.resolve(setFlag('tours', Object.fromEntries(add.map(id => [id, true])))).catch(() => {});
    }, [signedIn, known, saved, asked, setFlag]);

    useEffect(() => {
        const guide = GUIDES[path];
        if (!guide || off || !known || !canOffer(guide.tour, filmOff) || (guide.signedIn && !signedIn) || (guide.tab && isIn(guide.tab))) return undefined;
        const timer = setTimeout(() => { if (canOffer(guide.tour, filmOff)) offerTour({ ...guide, path: pathname }); }, 1100);
        return () => clearTimeout(timer);
    }, [path, pathname, signedIn, off, known, filmOff]);
    useEffect(() => dropOffer, []);
};
