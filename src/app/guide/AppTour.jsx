import React, { useEffect, useState } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import TourLayer from '../../tour/TourLayer';
import { APP_TOURS } from '../../tour/tours/app';
import { appPath, stripAppBase } from '../host';
import { markPathsSeen } from '../paths/paths';
import { askDemo } from './askDemo';
import { hasTab, isIn } from './who';

// Said and lit at the end of every tour. The row's words are on You (pages/ProfilePage.jsx).
const KEEP = { target: { text: 'You', within: 'nav[aria-label="App sections"]' }, line: 'Need it again? It’s on You, under “Take a tour”.' };
const ACTS = { askDemo };
const keepsIn = (tour) => (step) => (!step.tab || hasTab(step.tab)) && (!step.who || (step.who === 'in') === isIn(tour?.tab));

/*
 * Which scenes someone gets is settled as the film starts, from the tabs they have. Opened from
 * a link, the app is still finding out who they are: it waits for that, and for the bar to be drawn.
 */
const useKnown = () => {
    const known = useAppStore(s => Boolean(s.authReady && (!s.authUser || (s.profileLoaded && s.creatorLoaded))));
    const [ready, setReady] = useState(known && performance.now() > 8000);
    useEffect(() => {
        if (ready) return undefined;
        const timer = setTimeout(() => setReady(true), known ? 900 : 5000);
        return () => clearTimeout(timer);
    }, [ready, known]);
    return ready;
};

/* The app's live tours, drawn over its pages. The shell loads this only while a tour is running. */
const AppTour = () => {
    // They've been shown around: the welcome film doesn't play after it.
    useEffect(markPathsSeen, []);
    const known = useKnown();
    if (!known) return null;
    return <TourLayer tours={APP_TOURS} toPath={appPath} fromPath={stripAppBase} keepsIn={keepsIn} keep={KEEP} acts={ACTS} />;
};

export default AppTour;
