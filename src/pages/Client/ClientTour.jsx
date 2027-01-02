import React from 'react';
import TourLayer from '../../tour/TourLayer';
import { CLIENT_TOURS } from '../../tour/tours/client';

/* The client dashboard's live tour. The dashboard loads this only while the tour is running. */
const ClientTour = () => <TourLayer tours={CLIENT_TOURS} />;

export default ClientTour;
