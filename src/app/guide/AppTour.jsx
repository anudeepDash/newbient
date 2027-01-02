import React from 'react';
import TourLayer from '../../tour/TourLayer';
import { APP_TOURS, nextTour } from '../../tour/tours/app';
import { appPath, stripAppBase } from '../host';
import { extraTabs, useWho } from './who';

const hasTab = (id) => extraTabs().split(',').includes(id);

/* The app's live tours, drawn over its pages. The shell loads this only while a tour is running. */
const AppTour = () => {
    const who = useWho();
    return <TourLayer tours={APP_TOURS} toPath={appPath} fromPath={stripAppBase} nextOf={id => nextTour(id, who)} hasTab={hasTab} />;
};

export default AppTour;
