import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import LogOut from '../../icons/log-out';
import CirclePlay from '../../icons/circle-play';
import Lock from '../../icons/lock';
import ChevronLeft from '../../icons/chevron-left';
import ChevronRight from '../../icons/chevron-right';
import AlertCircle from '../../icons/alert-circle';
import { cn } from '../../lib/utils';
import { useStore } from '../../lib/store';
import { callPoc } from '../../lib/pocApi';
import { sizedImage } from '../../lib/image';
import { startTour, useTour } from '../../tour/store';
import { useTutorialOn } from '../../app/guide/tutorialOn';
import { CLIENT_SECTIONS, CLIENT_TYPES, clientMenu, clientTodos } from '../../lib/clientDashboard';
import { AccentContext, accent } from '../../components/admin/theme';
import { Button, Card, EmptyState } from '../../components/admin/ui';
import { Spinner } from '../../components/admin/campaigns/parts';
import AccessNotice from '../../components/admin/workspace/AccessNotice';
import NewbiLogo from '../../components/brand/NewbiLogo';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { SectionTitle } from './parts';
import Home from './sections/Home';
import Tickets from './sections/Tickets';
import Ads from './sections/Ads';
import Creators from './sections/Creators';
import Creatives from './sections/Creatives';
import Files from './sections/Files';
import Billing from './sections/Billing';
import Chat from './sections/Chat';
import { BottomMenu, TopMenu } from './Menu';
import SignIn from './SignIn';
import ConfirmEmail from './ConfirmEmail';
import { useLogoColor } from './logoColor';

/*
 * The client's dashboard: /client lists theirs, /client/:id/:section shows one.
 * With `preview` the team sees the same page inside the admin, read-only. What each
 * person may see is decided by the server on every call (api/_lib/clientDashboard.js).
 */
const SECTIONS = {
    home: { tone: 'green', Body: Home },
    tickets: { tone: 'orange', Body: Tickets },
    ads: { tone: 'blue', Body: Ads },
    creators: { tone: 'pink', Body: Creators },
    creatives: { tone: 'violet', Body: Creatives },
    files: { tone: 'cyan', Body: Files },
    invoices: { tone: 'green', Body: Billing },
    documents: { tone: 'green', Body: Billing },
    messages: { tone: 'teal', Body: Chat },
};
const STALE_MS = 60000;
// The live tour: loaded only once someone starts it.
const ClientTour = lazy(() => import('./ClientTour'));

const Logo = ({ client, size = 'h-9 w-9' }) => (client?.logo
    ? <img src={sizedImage(client.logo, 160)} alt="" className={cn('shrink-0 rounded-xl border border-black/[0.06] bg-white object-contain dark:border-white/10', size)} />
    : <span className={cn('flex shrink-0 items-center justify-center rounded-xl text-[15px] font-extrabold', accent('green').chip, size)}>{(client?.name || 'N').charAt(0).toUpperCase()}</span>);

/* `color`: the client's own, in place of the green in the wash. `wide`: room for two columns. */
const Shell = ({ email, onSignOut, client, items, color, wide, children }) => {
    const tutorial = useTutorialOn();
    const touring = Boolean(useTour()) && tutorial;
    const wash = (alpha) => (color ? `hsl(${color.h} ${color.s}% 50% / ${alpha + 0.06})` : `rgba(57,255,20,${alpha})`);
    return (
    <div className="relative isolate min-h-dvh bg-[#f4f4f1] font-heading text-gray-900 dark:bg-[#050608] dark:text-white print:bg-white">
        {/* The app's soft colour wash (src/app/AppLayout.jsx). */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 dark:hidden print:hidden" style={{ background: `radial-gradient(60% 40% at 100% 0%, ${wash(0.22)}, transparent 70%), radial-gradient(50% 40% at 0% 100%, rgba(56,189,248,0.14), transparent 70%)` }} />
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 hidden dark:block" style={{ background: `radial-gradient(60% 40% at 100% 0%, ${wash(0.14)}, transparent 70%), radial-gradient(50% 40% at 0% 100%, rgba(56,189,248,0.08), transparent 70%)` }} />
        <header className="sticky top-0 z-30 border-b border-black/[0.05] bg-[#f4f4f1]/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-white/[0.05] dark:bg-[#050608]/80">
            <div className="relative mx-auto flex h-14 max-w-[84rem] items-center gap-3 px-4 lg:h-[4.5rem] lg:px-8">
                <Link to="/client" aria-label="Your dashboards"><NewbiLogo className="h-6 w-auto" /></Link>
                {client && <><span className="h-5 w-px bg-black/10 dark:bg-white/15" /><span className="flex min-w-0 items-center gap-2"><Logo client={client} size="h-7 w-7 !text-[13px]" /><span className="truncate text-[14px] font-bold lg:max-w-44">{client.name}</span></span></>}
                {items && <TopMenu items={items} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />}
                {email && (
                    <span className="ml-auto flex shrink-0 items-center">
                        {/* A live tour of the dashboard (src/tour); only once there is a dashboard to walk. */}
                        {items && tutorial && <Button variant="ghost" onClick={() => startTour('client')} className="h-11 w-11 shrink-0 !px-0 text-gray-500 print:hidden" aria-label="Take a tour of your dashboard" title="Take a tour of your dashboard"><CirclePlay size={17} /></Button>}
                        <Button variant="ghost" onClick={onSignOut} className="h-11 w-11 shrink-0 !px-0 text-gray-500" aria-label={`Sign out ${email}`} title={`Sign out ${email}`}><LogOut size={17} /></Button>
                    </span>
                )}
            </div>
        </header>
        <main className={cn('mx-auto px-4 pt-4 sm:pt-6 lg:pb-16 lg:pt-10 print:max-w-none print:p-0', wide || items ? 'max-w-[84rem] lg:px-8' : 'max-w-3xl', items ? 'pb-[calc(env(safe-area-inset-bottom)+6.5rem)]' : 'pb-10')}>{children}</main>
        {items && <BottomMenu items={items} />}
        {touring && items && <Suspense fallback={null}><ClientTour /></Suspense>}
    </div>
    );
};

/** The menu for a page of this dashboard. A place opens on whatever is waiting there. */
const menuItems = (view, base, section) => {
    const todo = new Set(clientTodos(view).map(t => t.section));
    return [
        { id: 'home', label: 'Home', to: base, active: section === 'home' },
        ...clientMenu(view.sections).map(m => ({ id: m.id, label: m.label, to: `${base}/${m.sections.find(s => todo.has(s)) || m.sections[0]}`, active: m.sections.includes(section), todo: m.sections.some(s => todo.has(s)) })),
    ];
};

const Dashboard = ({ view, base, section, act, reload, setCreative }) => {
    if (section !== 'home' && !view.sections.includes(section)) return <Navigate to={base} replace />;
    const todo = new Set(clientTodos(view).map(t => t.section));
    const place = clientMenu(view.sections).find(m => m.sections.includes(section));
    const { Body, tone } = SECTIONS[section];
    const tabs = place && place.id !== 'billing' && place.sections.length > 1 ? place.sections : [];
    return (
            <AccentContext.Provider value={tone}>
                <div>
                    {tabs.length > 0 && (
                        <div className="print-hidden mb-5 flex gap-6 sm:mb-7 border-b border-black/[0.08] dark:border-white/[0.09]">
                            {tabs.map(s => (
                                <Link key={s} to={`${base}/${s}`} replace aria-current={s === section ? 'page' : undefined} className={cn('-mb-px flex h-11 items-center gap-1.5 border-b-2 text-[15px] font-bold transition-colors', s === section ? 'border-gray-900 dark:border-white' : 'border-transparent text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white')}>
                                    {CLIENT_SECTIONS[s].label}
                                    {todo.has(s) && s !== section && <span className="h-2 w-2 rounded-full bg-red-500"><span className="sr-only">Needs you</span></span>}
                                </Link>
                            ))}
                        </div>
                    )}
                    <Body key={section} view={view} base={base} act={act} reload={reload} setCreative={setCreative} />
                </div>
            </AccentContext.Provider>
    );
};

const ClientDashboard = ({ preview = false }) => {
    const { id, section = 'home' } = useParams();
    const navigate = useNavigate();
    const user = useStore(s => s.user);
    const authInitialized = useStore(s => s.authInitialized);
    // Holds the answer for one key ('' is the list); another key shows as loading.
    const [state, setState] = useState({ key: null, data: null, error: null });
    const key = id || '';
    const uid = user?.uid;
    const loadedAt = useRef(0);
    // Signed out: whose dashboard this is ({ name, logo }, or null), for the sign-in page.
    const [door, setDoor] = useState({ key: null, client: null });
    const signedOut = authInitialized && !uid && !preview;
    const doorClient = signedOut && door.key === key ? door.client : null;
    const doorColor = useLogoColor(doorClient?.logo);
    useEffect(() => {
        if (!signedOut || !key) return undefined;
        let live = true;
        callPoc('client-door', { id: key }).then(res => { if (live) setDoor({ key, client: (res.ok && res.data.client) || null }); });
        return () => { live = false; };
    }, [signedOut, key]);
    const data = state.key === key ? state.data : null;
    const name = id ? data?.view?.name : '';
    useDynamicMeta({ title: name || 'Client dashboard', noindex: true, url: typeof window !== 'undefined' ? window.location.href : '' });

    const load = useCallback(async (quiet = false) => {
        const res = await callPoc(key ? 'client-view' : 'client-list', key ? { id: key } : {});
        loadedAt.current = Date.now();
        // A quiet refresh that couldn't connect keeps what's on screen.
        setState(s => (res.ok ? { key, data: res.data, error: null } : (quiet && s.key === key && s.data && !['no_access', 'paused', 'signed_out'].includes(res.code) ? s : { key, data: null, error: res })));
    }, [key]);
    useEffect(() => { if (authInitialized && uid) load(); }, [authInitialized, uid, load]);
    useEffect(() => {
        if (!uid || !key) return undefined;
        const back = () => { if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > STALE_MS) load(true); };
        document.addEventListener('visibilitychange', back);
        return () => document.removeEventListener('visibilitychange', back);
    }, [uid, key, load]);

    const reload = useCallback(() => load(true), [load]);
    const setCreative = (c) => setState(s => (s.data?.view ? { ...s, data: { ...s.data, view: { ...s.data.view, creatives: s.data.view.creatives.map(x => (x.id === c.id ? c : x)) } } } : s));
    /** Runs an action on this dashboard. → the answer, or null after saying what went wrong. */
    const act = async (action, body) => {
        const res = await callPoc(action, { id: key, ...body });
        if (res.ok) return res.data;
        useStore.getState().addToast(res.error, 'error', { title: 'Not saved' });
        if (['new_version', 'gone', 'no_access', 'paused', 'closed'].includes(res.code)) await load(true);
        return null;
    };
    const signOut = async () => { await useStore.getState().logout?.(); navigate(key ? `/client/${key}` : '/client', { replace: true }); };

    const loading = <div className="flex justify-center py-24 text-gray-400"><Spinner className="h-6 w-6" /></div>;
    const retry = <Card><EmptyState icon={AlertCircle} tone="rose" title="Couldn’t load the dashboard" description={state.error?.error} action={<Button onClick={() => { setState({ key: null, data: null, error: null }); load(); }}>Try again</Button>} /></Card>;

    if (preview) {
        const base = `/admin/clients/${id}/view`;
        return (
            <div className="mx-auto max-w-[84rem] px-4 pb-10 pt-5 font-heading text-gray-900 dark:text-white sm:px-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                    <Link to={`/admin/clients/${id}`} className="-ml-2 inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-[14px] font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white"><ChevronLeft size={16} /> Back to {name || 'the client'}</Link>
                    <p className="text-[13px] text-gray-500 dark:text-zinc-400">What the client sees. Nothing can be approved or paid here.</p>
                </div>
                {state.key !== key ? loading : data?.view && SECTIONS[section] ? <><TopMenu items={menuItems(data.view, base, section)} className="mx-auto mb-8" /><BottomMenu inline items={menuItems(data.view, base, section)} /><Dashboard view={data.view} base={base} section={section} act={act} reload={reload} setCreative={setCreative} /></> : data?.view ? <Navigate to={base} replace /> : retry}
            </div>
        );
    }

    if (!authInitialized) return <Shell>{loading}</Shell>;
    if (!uid) {
        if (key && door.key !== key) return <Shell>{loading}</Shell>;
        return <Shell wide color={doorColor}><SignIn client={doorClient} color={doorColor} /></Shell>;
    }
    const shell = { email: user.email, onSignOut: signOut };
    if (state.key !== key) return <Shell {...shell}>{loading}</Shell>;
    const code = state.error?.code;
    if (code === 'unverified') return <Shell {...shell}><ConfirmEmail email={user.email} onConfirmed={reload} onSignOut={signOut} /></Shell>;
    if (['no_access', 'paused'].includes(code)) {
        return (
            <Shell {...shell}>
                <AccessNotice
                    icon={Lock}
                    tone="gray"
                    title={code === 'paused' ? 'This dashboard is closed' : 'You don’t have access to this dashboard'}
                    note={user.email ? `Signed in as ${user.email}` : undefined}
                    actions={<>{key && <Button as={Link} to="/client" className="h-12 w-full">Your dashboards</Button>}<Button variant="ghost" onClick={signOut} className="h-12 w-full"><LogOut size={15} /> Use another account</Button></>}
                >
                    {state.error.error}
                </AccessNotice>
            </Shell>
        );
    }
    if (state.error) return <Shell {...shell}>{retry}</Shell>;

    if (!key) {
        const { clients, team } = data;
        if (clients.length === 1) return <Navigate to={`/client/${clients[0].id}`} replace />;
        return (
            <Shell {...shell}>
                <SectionTitle title="Your dashboards" />
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {clients.map(c => (
                        <Link key={c.id} to={`/client/${c.id}`}>
                            <Card className="flex items-center gap-3 p-4 transition-colors hover:border-black/15 dark:hover:border-white/20">
                                <Logo client={c} size="h-12 w-12" />
                                <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-bold">{c.name}</span><span className="block text-[13px] text-gray-500 dark:text-zinc-400">{CLIENT_TYPES[c.type].label}</span></span>
                                <ChevronRight size={18} className="text-gray-400" />
                            </Card>
                        </Link>
                    ))}
                </div>
                {clients.length === 0 && <Card><EmptyState icon={Lock} title="No dashboard yet" description={team ? 'You’re on the Newbi team. Open Clients in the admin to see client dashboards.' : `Nothing is shared with ${user.email || 'this account'}. If the Newbi team added another email, sign in with that one.`} /></Card>}
            </Shell>
        );
    }
    const base = `/client/${key}`;
    if (!SECTIONS[section]) return <Navigate to={base} replace />;
    return <Shell {...shell} client={data.view} items={menuItems(data.view, base, section)}><Dashboard view={data.view} base={base} section={section} act={act} reload={reload} setCreative={setCreative} /></Shell>;
};

export default ClientDashboard;
