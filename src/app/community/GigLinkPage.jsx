import React, { Suspense, lazy } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { appPath } from '../host';
import GigSheet from './GigSheet';

const HomePage = lazy(() => import('../pages/HomePage'));

/*
 * /gig/:id: a volunteer gig from its shared link. Gigs aren't listed in the
 * app, so this is the only way in: the gig opens as a sheet over Home, and
 * closing it leaves you on Home.
 */
const GigLinkPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    return (
        <>
            <Suspense fallback={null}><HomePage /></Suspense>
            <GigSheet key={id} gigId={id} item={null} onClose={() => navigate(appPath('/'), { replace: true })} />
        </>
    );
};

export default GigLinkPage;
