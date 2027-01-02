import React from 'react';
import TourList from '../../tour/TourList';
import { TEAM_TOURS, TEAM_TRACKS } from '../../tour/tours/team';

/*
 * The team's guide: /admin/guide, and /admin/guide/team/<tour>, which starts that tour at
 * once. The tours run on the admin's real pages (src/tour, drawn by AdminTour in the shell).
 */
const AdminGuide = () => (
    <div className="mx-auto w-full max-w-[1480px] space-y-7 px-4 py-6 sm:px-6 lg:space-y-10 lg:px-8 lg:py-10">
        <TourList tracks={TEAM_TRACKS} tours={TEAM_TOURS} base="/admin/guide" before="The admin, live." title="Pick a job, we’ll" word="show you." />
    </div>
);

export default AdminGuide;
