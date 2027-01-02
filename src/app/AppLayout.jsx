import React, { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import Bell from '../icons/bell';
import Sun from '../icons/sun';
import Moon from '../icons/moon';
import LayoutDashboard from '../icons/layout-dashboard';
import { isAdminRole } from '../constants/roles';
import { cn } from '../lib/utils';
import { useTheme } from '../hooks/useTheme';
import { useSafariChrome } from '../hooks/useSafariChrome';
import { useAppStore, useAppSession, hasCapability } from '../lib/store/appStore';
import { visibleTabs, moduleForPath, warmPages } from './modules';
import { pathForPage, pickPath, shownTabs, usePaths } from './paths/paths';
import { usePathsSync } from './paths/useWelcome';
import { useWelcomeOn } from './paths/welcomeOn';
import { visibleUnreadCount } from '../lib/store/notifications';
import { appPath, stripAppBase, landingUrl } from './host';
import { AuthResumer } from './auth/AuthGate';
import NotificationsSheet from './NotificationsSheet';
import PointsChip from './rewards/PointsChip';
import PointsSheet from './rewards/PointsSheet';
import SignInSheet from './auth/SignInSheet';
import NewYear from './newyear/NewYear';
import { canPlayOn } from './newyear/season';
import { WeekendWish } from './picks/WeekendCard';
import NewbiLogo from '../components/brand/NewbiLogo';
import SplashHold from '../components/ui/SplashHold';
import ErrorBoundary from '../components/ErrorBoundary';
import AppFooter from './AppFooter';
import AskButton from './ask/AskButton';
import { useAskOn } from './ask/askOn';
import { useAsk } from './ask/askStore';
import { useT } from '../i18n';
import { useTour, useTourOffer } from '../tour/store';
import { useTabGuide } from './guide/useTabGuide';
import { useTutorialOn } from './guide/tutorialOn';

// The live tour (src/tour): its code and words load only once someone starts one.
const AppTour = lazy(() => import('./guide/AppTour'));
// The N. asking whether to show them something: after the welcome film, and on a tab's first visit.
const TourOffer = lazy(() => import('./guide/TourOffer'));

/*
 * The app shell (app.newbi.live, or /app on localhost).
 *
 * Phones and tablets: a top bar (logo, streak, notification bell)
 * and a floating glass pill of tabs, both clear of the notch and home bar;
 * only the active tab shows its label.
 * Desktop (lg+): one top bar like the landing site's, with the tabs in the
 * middle, and wider pages. Tabs come from the module registry (modules.js).
 */

// The unified newbi.live logo (outlined, so one file works on light and dark).
const Logo = ({ className }) => (
    <NewbiLogo className={cn('w-auto', className)} />
);

// Every icon in the top bar looks the same: no pills, no fills.
const BAR_ICON = 'relative h-11 w-11 items-center justify-center rounded-xl text-gray-700 transition-colors hover:bg-black/[0.04] active:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:active:bg-white/10';

const BellButton = ({ count, onClick, className }) => {
    const t = useT();
    return (
    <button
        type="button"
        onClick={onClick}
        aria-label={count ? t('Notifications, {count} unread', { count }) : t('Notifications')}
        className={cn(BAR_ICON, 'flex', className)}
    >
        <Bell size={20} />
        {count > 0 && (
            <span className="absolute right-0.5 top-1 min-w-[16px] rounded-full bg-neon-pink px-1 text-center text-[10px] font-black leading-[16px] text-black ring-2 ring-[#f4f4f1] dark:ring-[#050608]">
                {count > 9 ? '9+' : count}
            </span>
        )}
    </button>
    );
};

// The chat's code is fetched when it is first opened, not with every page.
const AskSheet = React.lazy(() => import('./ask/AskSheet'));

/* With the Ask button beside them the tabs have less room, so the open tab's name goes sooner on a narrow phone. */
const TAB_FITS = {
    plain: { tab: 'max-[359px]:w-12 max-[359px]:px-0', label: 'max-[359px]:sr-only' },
    four: { tab: 'max-[389px]:w-12 max-[389px]:px-0', label: 'max-[389px]:sr-only' },
    five: { tab: 'max-[439px]:w-12 max-[439px]:px-0', label: 'max-[439px]:sr-only' },
};

// A page still downloading: the N. splash, played to the end of a cycle before the page shows.
const PageFallback = () => <SplashHold color="#39FF14" />;

const AppLayout = () => {
    const t = useT();
    const location = useLocation();
    const path = stripAppBase(location.pathname);
    const authUser = useAppStore(s => s.authUser);
    const unreadCount = useAppStore(s => (s.authUser ? visibleUnreadCount(s) : 0));
    const isCreator = useAppStore(s => hasCapability(s, 'creator'));
    const isCampus = useAppStore(s => hasCapability(s, 'campus'));
    // Staff get a way into the admin (served on this same host, so no second sign-in).
    const isStaff = isAdminRole(authUser?.role);
    const { isDark, toggleTheme } = useTheme();
    const [bellOpen, setBellOpen] = useState(false);
    // Nothing of the tours without the admin's switch (guide/tutorialOn.js).
    const tutorial = useTutorialOn();
    const touring = Boolean(useTour()) && tutorial;
    const offering = Boolean(useTourOffer()) && tutorial;

    const askOn = useAskOn();
    // Once opened it stays in the page, so the thread is there when it's opened again.
    const askUsed = useAsk(s => s.used);

    useAppSession();
    useSafariChrome(location.pathname);

    // Page colour behind everything (Safari overscroll, the status bar), and the
    // app's manifest and home-screen icon, so "Add to Home Screen" installs the app.
    useEffect(() => {
        const root = document.documentElement;
        root.classList.add('app-route');
        const swaps = [
            ['meta[name="apple-mobile-web-app-title"]', 'content', 'Newbi'],
            ['link[rel="manifest"]', 'href', '/app.webmanifest'],
            ['link[rel="apple-touch-icon"]', 'href', '/brand/newbi-icon-app-180.png'],
        ].map(([selector, attr, value]) => {
            const el = document.querySelector(selector);
            const previous = el?.getAttribute(attr);
            if (el) el.setAttribute(attr, value);
            return () => { if (el && previous != null) el.setAttribute(attr, previous); };
        });
        return () => {
            root.classList.remove('app-route');
            swaps.forEach(restore => restore());
        };
    }, []);

    useEffect(() => { setBellOpen(false); }, [location.pathname]);
    // The other tabs, downloaded once this page has had time to load its pictures.
    useEffect(() => { const timer = setTimeout(warmPages, 3500); return () => clearTimeout(timer); }, []);

    /* A tab's page fades in once it's on screen. Not by re-mounting the page (a
       key): that gave every tab switch a new Suspense boundary, so a tab whose
       code wasn't downloaded yet showed the full N. splash instead of keeping
       the current page up. Opacity on the GPU, via the Web Animations API. */
    const pageFadeRef = useRef(null);
    const fadedModule = useRef(null);
    const moduleId = moduleForPath(path)?.id || null;
    // Before paint, so the new page never flashes at full opacity first.
    useLayoutEffect(() => {
        const previous = fadedModule.current;
        fadedModule.current = moduleId;
        if (previous === null || previous === moduleId) return;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        pageFadeRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }, [moduleId]);

    // Home, Explore and You for everyone. Creator and Campus are there for a creator, a verified
    // student, someone who picked them (paths.js), and while you're on one of their pages.
    const { picked, seen: welcomed } = usePaths();
    // The film plays once for a person: this phone and their account keep each other told.
    usePathsSync();
    const welcomeOn = useWelcomeOn();
    useTabGuide({ path, pathname: location.pathname, signedIn: Boolean(authUser), touring, off: touring || !tutorial, filmWaiting: welcomeOn !== false && !welcomed });
    const activeModule = moduleForPath(path);
    const activeId = activeModule?.id;
    const tabs = useMemo(
        () => shownTabs(visibleTabs(c => ({ creator: isCreator, campus: isCampus })[c] || false), picked, activeId),
        [isCreator, isCampus, picked, activeId],
    );
    // Someone who starts applying or verifying keeps that tab from then on.
    useEffect(() => { const id = pathForPage(path); if (id) pickPath(id); }, [path]);
    // A tab that joins the bar after the first draw pops in (nb-tab-in); the ones it opened with don't.
    const knownTabs = useRef(null);
    if (knownTabs.current === null) knownTabs.current = new Set(tabs.map(({ module }) => module.id));
    useEffect(() => {
        const timer = setTimeout(() => { knownTabs.current = new Set(tabs.map(({ module }) => module.id)); }, 1600);
        return () => clearTimeout(timer);
    }, [tabs]);
    const onTabPage = canPlayOn(path, tabs.map(({ module }) => module.path));
    // A campaign (and its brief), guestlist, giveaway, form, show (ticket), feedback, payout details or event payment page has its own bottom bar; the tab pill steps aside there on phones.
    const ownBottomBar = /^\/(c|community\/g|community\/giveaways|forms|tickets|shows|s|f|pay|pay\/c|pay\/t)\/[^/]+\/?$/.test(path) || /^\/c\/[^/]+\/brief\/?$/.test(path);

    const fits = !askOn ? TAB_FITS.plain : tabs.length >= 5 ? TAB_FITS.five : tabs.length === 4 ? TAB_FITS.four : TAB_FITS.plain;

    return (
        <div className="relative isolate min-h-dvh bg-[#f4f4f1] text-gray-900 dark:bg-[#050608] dark:text-white">
            {/* The landing site's soft colour wash (gradients only, no blur filter). */}
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 dark:hidden" style={{ background: 'radial-gradient(60% 40% at 100% 0%, rgba(57,255,20,0.22), transparent 70%), radial-gradient(50% 40% at 0% 100%, rgba(56,189,248,0.14), transparent 70%)' }} />
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 hidden dark:block" style={{ background: 'radial-gradient(60% 40% at 100% 0%, rgba(57,255,20,0.14), transparent 70%), radial-gradient(50% 40% at 0% 100%, rgba(56,189,248,0.08), transparent 70%)' }} />
            <AuthResumer />

            {/* ── Top bar ── */}
            <header className="fixed inset-x-0 top-0 z-40 border-b border-black/[0.05] bg-[#f4f4f1]/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-white/[0.05] dark:bg-[#050608]/80">
                <div className="mx-auto flex h-14 max-w-6xl items-center justify-between pl-4 pr-1.5 sm:px-4 lg:gap-4 lg:h-[4.5rem] lg:px-8">
                    <a href={landingUrl('/')} aria-label={t('Go to newbi.live')} className="flex h-11 items-center lg:flex-1"><Logo className="h-7 lg:h-8" /></a>
                    {/* Desktop: the tabs live in the top bar. */}
                    <nav aria-label={t('App sections')} className="hidden items-center gap-1 rounded-full bg-black/[0.04] p-1 ring-1 ring-inset ring-black/[0.04] dark:bg-white/[0.05] dark:ring-white/[0.06] lg:flex">
                        {tabs.map(({ module, label }) => {
                            const Icon = module.tab.icon;
                            const active = activeModule?.id === module.id;
                            return (
                                <Link
                                    key={module.id}
                                    to={appPath(module.path)}
                                    data-tab={module.id}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'relative flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14px] font-bold transition-colors',
                                        !knownTabs.current.has(module.id) && 'nb-tab-in-wide',
                                        active ? 'text-gray-900 dark:text-white' : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'
                                    )}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="app-top-tab"
                                            transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                                            className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.1)] dark:bg-white/[0.14] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                                        />
                                    )}
                                    <Icon size={17} variant={active ? 'solid' : 'line'} className={cn('relative', active && 'text-emerald-600 dark:text-neon-green')} />
                                    <span className="relative">{t(label)}</span>
                                </Link>
                            );
                        })}
                    </nav>
                    <div className="flex items-center lg:flex-1 lg:justify-end">
                        {/* Phones: the streak and the bell, nothing else. Admin, the theme and the New Year
                            replay are on You; desktop has room for the first two here as well. */}
                        <PointsChip note={onTabPage} />
                        {isStaff && (
                            // Staff only: into the admin (admin.newbi.live in production).
                            <Link to="/admin" aria-label={t('Open admin')} title={t('Admin')} className={cn(BAR_ICON, 'hidden lg:flex')}>
                                <LayoutDashboard size={19} />
                            </Link>
                        )}
                        <button type="button" onClick={() => toggleTheme()} aria-label={isDark ? t('Light mode') : t('Dark mode')} className={cn(BAR_ICON, 'hidden lg:flex')}>
                            {isDark ? <Sun size={19} /> : <Moon size={19} />}
                        </button>
                        <BellButton count={unreadCount} onClick={() => setBellOpen(true)} />
                    </div>
                </div>
            </header>

            {/* ── Page ── */}
            <main className="min-w-0 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(3.5rem+env(safe-area-inset-top))] lg:pb-16 lg:pt-[4.5rem]">
                {/* Each tab's page fades in when you switch to it (pageFadeRef, below). */}
                <div ref={pageFadeRef} className="min-h-[90dvh]">
                    {/* A page that crashes shows its error here, inside the shell; another tab clears it. */}
                    <ErrorBoundary inline resetKey={location.pathname}>
                        {/* The same boundary for every tab: a tab switch is a transition, so the
                            current page stays up while the next one's code downloads, and the
                            N. splash only shows on the first load. */}
                        <Suspense fallback={<PageFallback />}>
                            <Outlet />
                        </Suspense>
                    </ErrorBoundary>
                </div>
                <AppFooter />
            </main>

            {/* ── Tab bar (phones and tablets): a floating glass pill; only the active tab shows its label ── */}
            <nav
                aria-label={t('App sections')}
                className={cn('pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2.5 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-5 lg:hidden', ownBottomBar && 'hidden')}
            >
                <div
                    className={cn(
                        'pointer-events-auto relative flex items-center gap-1 rounded-full p-1.5',
                        // Liquid glass: translucent fill, one backdrop blur, a bright top edge and a soft drop shadow.
                        'border border-white/60 bg-white/80 shadow-[0_10px_40px_-8px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.9)]',
                        'supports-[backdrop-filter]:bg-white/55 supports-[backdrop-filter]:backdrop-blur-2xl supports-[backdrop-filter]:backdrop-saturate-[1.8]',
                        'dark:border-white/[0.12] dark:bg-[#15171d]/90 dark:shadow-[0_10px_40px_-8px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)]',
                        'dark:supports-[backdrop-filter]:bg-[#15171d]/55'
                    )}
                >
                    {tabs.map(({ module, label }) => {
                        const Icon = module.tab.icon;
                        const active = activeModule?.id === module.id;
                        return (
                            <Link
                                key={module.id}
                                to={appPath(module.path)}
                                data-tab={module.id}
                                aria-current={active ? 'page' : undefined}
                                aria-label={active ? undefined : t(label)}
                                className={cn(
                                    'relative flex h-12 items-center justify-center rounded-full transition-[padding,color] duration-300',
                                    !knownTabs.current.has(module.id) && 'nb-tab-in',
                                    // Under 360px five tabs plus a label don't fit, so the active tab is icon-only there too.
                                    active ? cn('gap-2 pl-4 pr-5 text-gray-900 dark:text-white', fits.tab) : 'w-12 text-gray-600 active:scale-95 dark:text-zinc-400'
                                )}
                                style={{ WebkitTapHighlightColor: 'transparent' }}
                            >
                                {active && (
                                    <motion.span
                                        layoutId="app-tab-pill"
                                        transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                                        className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.12)] dark:bg-white/[0.14] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                                    />
                                )}
                                <span className="relative">
                                    <Icon size={21} variant={active ? 'solid' : 'line'} className={active ? 'text-emerald-600 dark:text-neon-green' : undefined} />
                                </span>
                                {active && <span className={cn('relative whitespace-nowrap text-[14px] font-bold', fits.label)}>{t(module.tab.label)}</span>}
                            </Link>
                        );
                    })}
                </div>
                {/* Ask Newbi, beside the tabs. On the narrowest phones with every tab, it sits just above them. */}
                {askOn && <AskButton className={cn(tabs.length >= 5 && 'max-[359px]:absolute max-[359px]:bottom-[calc(100%-0.25rem)] max-[359px]:right-3')} />}
            </nav>
            {/* On a computer it waits in the corner. */}
            {askOn && <div className="pointer-events-none fixed bottom-6 right-6 z-40 hidden lg:block"><AskButton size={64} /></div>}
            {askOn && askUsed && <Suspense fallback={null}><AskSheet /></Suspense>}

            <NotificationsSheet open={bellOpen} onClose={() => setBellOpen(false)} />
            <PointsSheet />
            <SignInSheet />
            <WeekendWish />
            {/* Not over the welcome film (unless it's switched off), a tour, or the N. asking: the fireworks wait for them. */}
            <NewYear auto={onTabPage && (welcomed || welcomeOn === false) && !touring && !offering} />
            {touring && <Suspense fallback={null}><AppTour /></Suspense>}
            {offering && <Suspense fallback={null}><TourOffer /></Suspense>}
        </div>
    );
};

export default AppLayout;
