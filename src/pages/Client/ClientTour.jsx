import React from 'react';
import TourLayer from '../../tour/TourLayer';
import { CLIENT_TOURS } from '../../tour/tours/client';

/* The client dashboard's live tour. The dashboard loads this only while the tour is running. */
const KEEP = { target: '[aria-label="Take a tour of your dashboard"]', line: 'Want it again? It’s this button, at the top of every page.' };

const ClientTour = () => <TourLayer tours={CLIENT_TOURS} keep={KEEP} />;

export default ClientTour;
