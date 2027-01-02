import React from 'react';
import { Navigate } from 'react-router-dom';
import { useStore } from '../../lib/store';
import TourList from '../../tour/TourList';
import { TEAM_TOURS } from '../../tour/tours/team';

/*
 * The team's guide: /admin/guide, and /admin/guide/<tour>, which starts that tour at
 * once. The tours run on the admin's real pages (src/tour, drawn by AdminTour in the shell).
 */
const Guide = () => (
    <div className="mx-auto w-full max-w-[1480px] space-y-7 px-4 py-6 sm:px-6 lg:space-y-10 lg:px-8 lg:py-10">
        <TourList list={Object.values(TEAM_TOURS)} tours={TEAM_TOURS} base="/admin/guide" before="The admin, live." title="Pick a job, we’ll" word="show you." />
    </div>
);

/* Nothing here while the tutorial is switched off (Site > App). */
const AdminGuide = () => {
    const on = useStore(s => s.siteSettings?.showTutorial === true) || import.meta.env.DEV;
    return on ? <Guide /> : <Navigate to="/admin" replace />;
};

export default AdminGuide;
