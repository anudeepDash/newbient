import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import Search from '../../../icons/search';
import MenuIcon from '../../../icons/menu';
import Plus from '../../../icons/plus';
import Sun from '../../../icons/sun';
import Moon from '../../../icons/moon';
import ExternalLink from '../../../icons/external-link';
import Smartphone from '../../../icons/smartphone';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { useTour } from '../../../tour/store';
import { useTheme } from '../../../hooks/useTheme';
import { useStoreSubscription } from '../../../hooks/useStoreSubscription';
import { isAdminRole } from '../../../constants/roles';
import {
    getAdminNav, getNavPages, getQuickActions, findActiveNavItem, findActiveArea, isImmersiveAdminPath,
} from '../../../constants/adminNavigation';
import CommandPalette from './CommandPalette';
import { PageBadgesContext } from './pageBadges';
import { AccentContext } from '../theme';
import Sheet from '../Sheet';
import { Menu, MenuItem } from '../ui';
import NewbiLogo from '../../brand/NewbiLogo';
import { appUrl, landingUrl } from '../../../app/host';
import { sizedImage } from '../../../lib/image';

// The live tours of the admin (src/tour): loaded only once someone starts one.
const AdminTour = lazy(() => import('./AdminTour'));

/*
 * The admin shell, built like the app's (src/app/AppLayout.jsx): the same paper and
 * colour wash, a top bar with the areas in the middle, and on phones a floating glass
 * pill of tabs. An area's pages are one row of words under the bar.
 * Areas and pages come from constants/adminNavigation.js.
 */

// Areas in the phone's tab pill, in priority order. The rest are under More.
const PHONE_TABS = ['overview', 'app-creators', 'events', 'finance', 'messages', 'campus', 'community', 'ghumi', 'site'];

export const FRAME = 'mx-auto w-full max-w-[1480px] px-4 sm:px-6 lg:px-8';
const BAR_ICON = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-700 transition-colors hover:bg-black/[0.04] active:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:active:bg-white/10';
const NO_TAP = { WebkitTapHighlightColor: 'transparent' };
const roleLabel = (role) => String(role || '').replace(/_/g, ' ');

const Dot = ({ className }) => <span className={cn('absolute h-2 w-2 rounded-full bg-neon-pink', className)} />;

const Face = ({ user, size = 32 }) => (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-950 text-[13px] font-bold uppercase text-white dark:bg-white dark:text-black">
        {user?.photoURL ? <img src={sizedImage(user.photoURL, 96)} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : (user?.displayName || user?.email || '?').charAt(0)}
    </span>
);

/* The pages of the area you're in. */
const PageRow = ({ area, page, badges }) => {
    const rowRef = useRef(null);
    useEffect(() => {
        const row = rowRef.current;
        const on = row?.querySelector('[aria-current="page"]');
        // Sideways only: scrollIntoView would also move the page.
        if (on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.clientWidth) / 2;
    }, [page]);
    return (
        <nav aria-label={`${area.title} pages`} className={cn(FRAME, 'max-sm:px-0')}>
            <div ref={rowRef} className="relative flex gap-6 overflow-x-auto border-b border-black/[0.08] px-4 [scrollbar-width:none] dark:border-white/[0.1] sm:px-0 [&::-webkit-scrollbar]:hidden">
                {area.items.map(item => {
                    const on = item === page;
                    const count = badges[item.id];
                    return (
                        <Link
                            key={item.id}
                            to={item.path}
                            aria-current={on ? 'page' : undefined}
                            style={NO_TAP}
                            className={cn('flex h-12 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 text-[15px] font-semibold transition-colors',
                                on ? 'border-current text-gray-950 dark:text-white' : 'border-transparent text-gray-600 hover:text-gray-950 dark:text-zinc-400 dark:hover:text-white')}
                        >
                            <item.icon size={17} variant={on ? 'solid' : 'line'} className={cn('shrink-0', on && 'text-emerald-600 dark:text-neon-green')} />
                            {item.short || item.name}
                            {count > 0 && <span className="text-[13px] font-medium tabular-nums opacity-70">{count}</span>}
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
};

const AdminShell = () => {
    const location = useLocation();
    const user = useStore(s => s.user);
    const maintenanceState = useStore(s => s.maintenanceState);
    const messages = useStore(s => s.messages);
    const { isDark, toggleTheme } = useTheme();
    // The admin's own tours go by the same switch as the app's (Site > App).
    const tutorial = useStore(s => s.siteSettings?.showTutorial === true) || import.meta.env.DEV;
    const features = maintenanceState?.features;
    const cards = useMemo(() => ({ ...features, tutorial: !tutorial }), [features, tutorial]);
    const role = user?.role;
    const isAdmin = isAdminRole(role);
    const immersive = isImmersiveAdminPath(location.pathname);

    const nav = useMemo(() => getAdminNav(role, cards), [role, cards]);
    const quickActions = useMemo(() => getQuickActions(nav), [nav]);
    const canReadInbox = useMemo(() => getNavPages(nav).some(p => p.id === 'inbox'), [nav]);
    const area = findActiveArea(nav, location.pathname);
    const page = findActiveNavItem(nav, location.pathname);

    useStoreSubscription(isAdmin && canReadInbox ? ['messages'] : []);
    const unread = useMemo(() => (messages || []).filter(m => m.status === 'new').length, [messages]);
    const [pageBadges, setPageBadges] = useState({});
    const badges = { ...pageBadges, inbox: unread };

    const [moreOpen, setMoreOpen] = useState(false);
    const touring = Boolean(useTour()) && tutorial;
    const [paletteOpen, setPaletteOpen] = useState(false);

    // Close overlays whenever the route changes.
    useEffect(() => { setMoreOpen(false); setPaletteOpen(false); }, [location.pathname]);

    const openPalette = useCallback(() => { setMoreOpen(false); setPaletteOpen(true); }, []);

    useEffect(() => {
        if (!isAdmin || immersive) return undefined;
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setPaletteOpen(open => !open);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isAdmin, immersive]);

    // Signed-out visitors get the guard's sign-in screen; editors and the scanner run full screen.
    if (!isAdmin || immersive) return <AccentContext.Provider value="ink"><Outlet /></AccentContext.Provider>;

    const barAreas = nav.filter(group => !group.menu);
    const menuAreas = nav.filter(group => group.menu);
    const phoneTabs = PHONE_TABS.map(id => nav.find(group => group.id === id)).filter(Boolean).slice(0, 4);
    const inMore = !phoneTabs.includes(area);
    const areaHas = (group) => group.items.some(item => badges[item.badgeKey] > 0);

    return (
        <div className="relative isolate min-h-dvh bg-[#f4f4f1] text-gray-900 dark:bg-[#050608] dark:text-white">
            {/* The app's soft colour wash (gradients only, no blur filter). */}
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 dark:hidden" style={{ background: 'radial-gradient(60% 40% at 100% 0%, rgba(57,255,20,0.16), transparent 70%), radial-gradient(50% 40% at 0% 100%, rgba(56,189,248,0.1), transparent 70%)' }} />
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 hidden dark:block" style={{ background: 'radial-gradient(60% 40% at 100% 0%, rgba(57,255,20,0.09), transparent 70%), radial-gradient(50% 40% at 0% 100%, rgba(56,189,248,0.06), transparent 70%)' }} />

            {/* ── Top bar ── */}
            <header className="fixed inset-x-0 top-0 z-40 border-b border-black/[0.05] bg-[#f4f4f1]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-white/[0.05] dark:bg-[#050608]/85">
                <div className={cn(FRAME, 'flex h-14 items-center justify-between gap-2 max-sm:pr-1.5 lg:h-[4.5rem] lg:gap-4')}>
                    <Link to="/admin" aria-label="Admin home" className="flex h-11 shrink-0 items-center gap-2">
                        <NewbiLogo className="h-7 w-auto lg:h-8" />
                        <span className="text-[14px] font-bold text-gray-600 dark:text-zinc-400 lg:hidden min-[1400px]:inline">Admin</span>
                    </Link>

                    <nav aria-label="Admin areas" className="hidden min-w-0 items-center gap-0.5 overflow-x-auto rounded-full bg-black/[0.04] p-1 ring-1 ring-inset ring-black/[0.04] [scrollbar-width:none] dark:bg-white/[0.05] dark:ring-white/[0.06] lg:flex [&::-webkit-scrollbar]:hidden">
                        {barAreas.map(group => {
                            const on = group === area;
                            const Icon = group.icon;
                            return (
                                <Link
                                    key={group.id}
                                    to={group.path}
                                    aria-current={on ? 'true' : undefined}
                                    className={cn('relative flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[14px] font-bold transition-colors xl:px-3.5',
                                        on ? 'text-gray-900 dark:text-white' : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white')}
                                >
                                    {on && (
                                        <motion.span
                                            layoutId="admin-top-tab"
                                            transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                                            className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.1)] dark:bg-white/[0.14] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                                        />
                                    )}
                                    <Icon size={17} variant={on ? 'solid' : 'line'} className={cn('relative hidden min-[1400px]:block', on && 'text-emerald-600 dark:text-neon-green')} />
                                    <span className="relative">{group.name}</span>
                                    {areaHas(group) && <Dot className="right-1.5 top-1.5" />}
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="flex shrink-0 items-center">
                        <button type="button" onClick={openPalette} aria-label="Search" title="Search (⌘K)" className={BAR_ICON}><Search size={19} /></button>
                        {quickActions.length > 0 && (
                            <Menu
                                title="New"
                                trigger={({ toggle, open }) => (
                                    <button type="button" onClick={toggle} aria-expanded={open} aria-label="New" title="New" className={BAR_ICON}><Plus size={21} /></button>
                                )}
                            >
                                {quickActions.map(action => <MenuItem key={action.id} as={Link} to={action.path} icon={action.icon}>{action.name}</MenuItem>)}
                            </Menu>
                        )}
                        <Menu
                            title={user?.displayName || user?.email || 'You'}
                            trigger={({ toggle, open }) => (
                                <button type="button" onClick={toggle} aria-expanded={open} aria-label="Your account, team and system" title="You, team and system" className={BAR_ICON}>
                                    <span className={cn('rounded-full', area?.menu && 'ring-2 ring-gray-950 ring-offset-2 ring-offset-[#f4f4f1] dark:ring-white dark:ring-offset-[#050608]')}><Face user={user} /></span>
                                </button>
                            )}
                        >
                            <div className="px-3 pb-2 pt-1.5 max-md:hidden">
                                <p className="max-w-[240px] truncate text-[14px] font-bold">{user?.displayName || user?.email}</p>
                                <p className="text-[13px] capitalize text-gray-600 dark:text-zinc-400">{roleLabel(role)}</p>
                            </div>
                            {menuAreas.flatMap(group => group.items).map(item => <MenuItem key={item.id} as={Link} to={item.path} icon={item.icon}>{item.name}</MenuItem>)}
                            <MenuItem icon={isDark ? Sun : Moon} onClick={() => toggleTheme()}>{isDark ? 'Light mode' : 'Dark mode'}</MenuItem>
                            <MenuItem as="a" href={appUrl('/')} target="_blank" rel="noopener noreferrer" icon={Smartphone}>Open the app</MenuItem>
                            <MenuItem as="a" href={landingUrl('/')} target="_blank" rel="noopener noreferrer" icon={ExternalLink}>Open newbi.live</MenuItem>
                        </Menu>
                    </div>
                </div>
            </header>

            {/* ── Page ── */}
            <main className="min-w-0 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(3.5rem+env(safe-area-inset-top))] lg:pb-10 lg:pt-[4.5rem]">
                {area && area.items.length > 1 && <PageRow area={area} page={page} badges={badges} />}
                <PageBadgesContext.Provider value={setPageBadges}>
                    <AccentContext.Provider value="ink">
                        <Outlet />
                    </AccentContext.Provider>
                </PageBadgesContext.Provider>
            </main>

            {/* ── Phones and tablets: the app's floating glass pill ── */}
            <nav aria-label="Admin areas" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-5 lg:hidden">
                <div
                    className={cn(
                        'pointer-events-auto relative flex items-center gap-1 rounded-full p-1.5',
                        'border border-white/60 bg-white/80 shadow-[0_10px_40px_-8px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.9)]',
                        'supports-[backdrop-filter]:bg-white/55 supports-[backdrop-filter]:backdrop-blur-2xl supports-[backdrop-filter]:backdrop-saturate-[1.8]',
                        'dark:border-white/[0.12] dark:bg-[#15171d]/90 dark:shadow-[0_10px_40px_-8px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)]',
                        'dark:supports-[backdrop-filter]:bg-[#15171d]/55'
                    )}
                >
                    {[...phoneTabs, { id: 'more', name: inMore && area ? area.name : 'More', icon: MenuIcon }].map(group => {
                        const more = group.id === 'more';
                        const on = more ? inMore : group === area;
                        const Icon = group.icon;
                        const Tag = more ? 'button' : Link;
                        const dot = more ? nav.some(g => !phoneTabs.includes(g) && areaHas(g)) : areaHas(group);
                        return (
                            <Tag
                                key={group.id}
                                {...(more ? { type: 'button', onClick: () => setMoreOpen(true), 'aria-expanded': moreOpen } : { to: group.path })}
                                aria-current={on && !more ? 'true' : undefined}
                                aria-label={more ? 'More areas' : on ? undefined : group.name}
                                style={NO_TAP}
                                className={cn('relative flex h-12 items-center justify-center rounded-full transition-[padding,color] duration-300',
                                    on ? 'gap-2 pl-4 pr-5 text-gray-900 max-[359px]:w-12 max-[359px]:px-0 dark:text-white' : 'w-12 text-gray-600 active:scale-95 dark:text-zinc-400')}
                            >
                                {on && (
                                    <motion.span
                                        layoutId="admin-tab-pill"
                                        transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                                        className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.12)] dark:bg-white/[0.14] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                                    />
                                )}
                                <span className="relative">
                                    <Icon size={21} variant={on ? 'solid' : 'line'} className={on ? 'text-emerald-600 dark:text-neon-green' : undefined} />
                                    {dot && <Dot className="-right-1 -top-0.5" />}
                                </span>
                                {on && <span className="relative whitespace-nowrap text-[14px] font-bold max-[359px]:sr-only">{group.name}</span>}
                            </Tag>
                        );
                    })}
                </div>
            </nav>

            {/* ── Phones: every area and page, as words ── */}
            <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="All of admin" bodyClassName="space-y-7">
                {nav.map(group => (
                    <section key={group.id} aria-label={group.title}>
                        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-gray-600 dark:text-zinc-400"><group.icon size={15} /> {group.title}</h3>
                        <ul className="mt-1 divide-y divide-black/[0.07] dark:divide-white/[0.08]">
                            {group.items.map(item => (
                                <li key={item.id}>
                                    <Link to={item.path} onClick={() => setMoreOpen(false)} style={NO_TAP} aria-current={item === page ? 'page' : undefined} className="flex min-h-12 items-center justify-between gap-3 text-[17px] font-bold tracking-[-0.01em] active:opacity-60">
                                        {item.name}
                                        {item === page ? <span className="text-[13px] font-medium text-gray-600 dark:text-zinc-400">You’re here</span> : badges[item.id] > 0 && <span className="text-[13px] font-medium tabular-nums text-gray-600 dark:text-zinc-400">{badges[item.id]} new</span>}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </Sheet>

            <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} nav={nav} actions={quickActions} />
            {touring && <Suspense fallback={null}><AdminTour /></Suspense>}
        </div>
    );
};

export default AdminShell;
