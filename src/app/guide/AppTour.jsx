import React, { useEffect } from 'react';
import TourLayer from '../../tour/TourLayer';
import { APP_TOURS, nextTour } from '../../tour/tours/app';
import { useSeenTours } from '../../tour/store';
import { appPath, stripAppBase } from '../host';
import { markPathsSeen } from '../paths/paths';
import { extraTabs, useWho } from './who';

// Said and lit at the end of every tour. The row's words are on You (pages/ProfilePage.jsx).
const KEEP = { target: { text: 'You', within: 'nav[aria-label="App sections"]' }, line: 'Want it again? It’s on You, under “Take a tour”, with all the others.' };

const hasTab = (id) => extraTabs().split(',').includes(id);

/* The app's live tours, drawn over its pages. The shell loads this only while a tour is running. */
const AppTour = () => {
    const who = useWho();
    const seen = useSeenTours();
    // They've been shown around: the welcome film doesn't play after it.
    useEffect(markPathsSeen, []);
    return <TourLayer tours={APP_TOURS} toPath={appPath} fromPath={stripAppBase} nextOf={id => nextTour(id, who, seen)} hasTab={hasTab} keep={KEEP} />;
};

export default AppTour;
