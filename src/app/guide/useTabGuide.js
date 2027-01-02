import { useEffect } from 'react';
import { canOffer, dropOffer, offerTour } from '../../tour/store';
import { isIn } from './who';

/*
 * Someone new opening a tab for the first time: the N. asks if they'd like a hand with it
 * (owner, 2027-01-02). Once per tab, and never to a creator or student about their own tab.
 */
const GUIDES = {
    // Usually offered as the welcome film lifts; here for someone who saw the film but was never asked.
    '/': { tour: 'around', title: 'Hi, I’m *Newbi.*', body: 'Let me show you around. It’s quick.' },
    '/explore': { tour: 'explore', title: 'Need a hand *here?*', body: 'I can show you how to find a show and book it.' },
    '/creator': { tour: 'creator', title: 'Want to get *picked?*', body: 'I’ll open a campaign and show you how it works.', tab: 'creator' },
    '/campus': { tour: 'campus', title: 'New on *campus?*', body: 'I can show you what’s here for students.', tab: 'campus' },
    '/profile': { tour: 'you', title: 'This one’s *yours.*', body: 'Want to see where your passes and settings are?', signedIn: true },
};

export const useTabGuide = ({ path, pathname, signedIn, busy }) => {
    useEffect(() => {
        const guide = GUIDES[path];
        if (!guide || busy || !canOffer(guide.tour) || (guide.signedIn && !signedIn) || (guide.tab && isIn(guide.tab))) return undefined;
        const timer = setTimeout(() => offerTour({ ...guide, path: pathname }), 1100);
        return () => clearTimeout(timer);
    }, [path, pathname, signedIn, busy]);
    useEffect(() => dropOffer, []);
};
