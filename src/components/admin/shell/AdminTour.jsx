import React from 'react';
import TourLayer from '../../../tour/TourLayer';
import { TEAM_TOURS } from '../../../tour/tours/team';

/* The team's live tours, drawn over the admin. The shell loads this only while a tour is running. */
const KEEP = { target: 'header [aria-label="Your account, team and system"]', line: 'Want it again? It’s under your photo, “Take a tour”, with all the others.' };

const AdminTour = () => <TourLayer tours={TEAM_TOURS} keep={KEEP} />;

export default AdminTour;
