import React from 'react';
import TourLayer from '../../../tour/TourLayer';
import { TEAM_TOURS } from '../../../tour/tours/team';

/* The team's live tours, drawn over the admin. The shell loads this only while a tour is running. */
const AdminTour = () => <TourLayer tours={TEAM_TOURS} />;

export default AdminTour;
