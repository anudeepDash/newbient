import React, { Suspense, useEffect } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Sheet } from '../components/app';
import { ExpandedSkeleton } from './pages/ExpandedCard';
import AppLayout from './AppLayout';
import { appRoutes } from './modules';
import AppNotFound from './pages/AppNotFound';
import LegacyRedirect from './redirects';

/*
 * The app's route tree. App.jsx mounts it at the root on app.newbi.live and
 * under /app (VITE_APP_BASE) on the landing host in dev and previews, so paths
 * here are relative.
 *
 * Pages that open over a list (the campaign page /c/:id, the creator
 * application /creator/apply, a guestlist, giveaway, form, pass, show or artist) are linked with
 * state { backgroundLocation }: the list keeps rendering underneath and the
 * page shows as a sheet. Opened from a shared link, the same page renders
 * over its own default background.
 */
const OVERLAY_PATHS = ['c/:id', 'creator/apply', 'community/g/:id', 'community/giveaways/:slug', 'forms/:id', 'p/:ref', 'tickets/:id', 'shows/:id', 's/:code', 'artists/:key'];

// Every sheet's and tab's code loads while the browser is idle, so a tap opens it at once.
const prefetchOverlayPages = () => Promise.all([
    import('./creator/campaign/CampaignPage'),
    import('./community/GuestlistPage'),
    import('./tickets/EventPage'),
    import('./shows/ShowPage'),
    import('./squads/SquadPage'),
    import('./community/GiveawayPage'),
    import('./community/FormPage'),
    import('./passes/PassPage'),
    // The tab pages too, so switching tabs never stops on the loading splash.
    import('./pages/HomePage'),
    import('./pages/ExplorePage'),
    import('./creator/home/CreatorHome'),
    import('./pages/ProfilePage'),
]);

/* A sheet tapped before its code arrived: the empty sheet slides up now, and
   the page takes its place without a second slide (Sheet's hand-off). Without
   this the whole app was swapped for the loading screen. */
const OverlayLoading = () => {
    const navigate = useNavigate();
    return (
        <Sheet open onClose={() => navigate(-1)} size="full" width="lg" header={<span className="sr-only">Loading</span>}>
            <ExpandedSkeleton />
        </Sheet>
    );
};

const AppRoutes = () => {
    const location = useLocation();
    useEffect(() => {
        const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
        const id = idle(() => { prefetchOverlayPages().catch(() => {}); });
        return () => (window.cancelIdleCallback ? window.cancelIdleCallback(id) : clearTimeout(id));
    }, []);
    const background = location.state?.backgroundLocation || null;
    const routes = appRoutes();
    return (
        <>
            <Routes location={background || location}>
                <Route element={<AppLayout />}>
                    {routes.map(({ key, path, index, Component }) => (
                        index
                            ? <Route key={key} index element={<Component />} />
                            : <Route key={key} path={path} element={<Component />} />
                    ))}
                    <Route path="*" element={<LegacyRedirect fallback={<AppNotFound />} />} />
                </Route>
            </Routes>
            {background && (
                <Suspense fallback={<OverlayLoading />}>
                    <Routes>
                        {routes.filter(r => OVERLAY_PATHS.includes(r.path)).map(({ key, path, Component }) => (
                            <Route key={key} path={path} element={<Component overlay />} />
                        ))}
                        <Route path="*" element={null} />
                    </Routes>
                </Suspense>
            )}
        </>
    );
};

export default AppRoutes;
