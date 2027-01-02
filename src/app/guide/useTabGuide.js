import { useEffect, useRef } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { askedIds, dropOffer, isOffered, markAsked, offerTour, toursToAdopt, toursToSave, useAsked } from '../../tour/store';
import { guideFor } from './tabGuides';
import { isIn } from './who';

/*
 * Someone opening a tab for the first time: the N. asks if they'd like a hand with it (owner,
 * 2027-01-02). Once per tab for a person, whatever they answer. This phone remembers it, and for
 * someone signed in so does their account (users/{uid}.onboarding.tours), so another phone
 * doesn't ask again.
 *
 *   off          no asking now: a tour is playing, or the tutorial is switched off
 *   filmWaiting  the welcome film is still to play for them (tabGuides.js)
 */
export const useTabGuide = ({ path, pathname, signedIn, off, touring, filmWaiting }) => {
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

    // Where a tour has just ended, it doesn't ask again straight away: that waits for the next visit.
    const endedOn = useRef(null);
    useEffect(() => { if (touring) endedOn.current = pathname; else if (endedOn.current !== pathname) endedOn.current = null; }, [touring, pathname]);

    useEffect(() => {
        if (off || !known) return undefined;
        const guide = () => guideFor({ path, signedIn, isIn, filmWaiting, done: isOffered });
        if (!guide() || endedOn.current === pathname) return undefined;
        const timer = setTimeout(() => { const now = guide(); if (now) offerTour({ ...now, path: pathname }); }, 1100);
        return () => clearTimeout(timer);
    }, [path, pathname, signedIn, off, known, filmWaiting]);
    useEffect(() => dropOffer, []);
};
