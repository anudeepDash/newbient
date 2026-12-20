import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import LogIn from 'lucide-react/dist/esm/icons/log-in';
import LogOut from 'lucide-react/dist/esm/icons/log-out';
import Lock from 'lucide-react/dist/esm/icons/lock';
import MailCheck from 'lucide-react/dist/esm/icons/mail-check';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Layers from 'lucide-react/dist/esm/icons/layers';
import AlertCircle from 'lucide-react/dist/esm/icons/alert-circle';
import { useStore } from '../../lib/store';
import { callPoc, reviewPath } from '../../lib/pocApi';
import { AccentContext } from '../../components/admin/theme';
import { Badge, Button, Card, EmptyState } from '../../components/admin/ui';
import AccessNotice from '../../components/admin/workspace/AccessNotice';
import { CampaignThumb, Spinner } from '../../components/admin/campaigns/parts';
import NewbiLogo from '../../components/brand/NewbiLogo';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import ReviewCampaign from './ReviewCampaign';

/*
 * The review page for a campaign's POCs (the brand's people), on the website
 * admin: /admin/review lists the campaigns they were given, /admin/review/:id
 * opens one to shortlist applicants and approve deliverables. Nothing else is
 * reachable from here, and the server checks every call (api/_lib/campaignPocs.js).
 */
const STATUS = { open: ['Open', 'green'], draft: ['Draft', 'gray'], live: ['Live', 'amber'], closed: ['Closed', 'rose'] };

const Frame = ({ email, onSignOut, children }) => (
    <AccentContext.Provider value="pink">
        <div className="min-h-dvh bg-[#f6f7f9] font-heading text-gray-900 dark:bg-[#07080b] dark:text-white">
            <header className="sticky top-0 z-30 border-b border-black/[0.05] bg-[#f6f7f9]/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-white/[0.05] dark:bg-[#07080b]/90">
                <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
                    <Link to={reviewPath()} className="flex items-center gap-2" aria-label="Your campaigns">
                        <NewbiLogo className="h-6 w-auto" />
                        <span className="hidden text-[13px] font-semibold text-gray-500 dark:text-zinc-400 sm:inline">Campaign review</span>
                    </Link>
                    {email && (
                        <div className="ml-auto flex min-w-0 items-center gap-2">
                            <span className="hidden truncate text-[12px] text-gray-500 dark:text-zinc-400 sm:inline">{email}</span>
                            <Button size="sm" variant="ghost" onClick={onSignOut} className="h-10"><LogOut size={14} /> Sign out</Button>
                        </div>
                    )}
                </div>
            </header>
            <main className="mx-auto max-w-5xl px-4 pb-[calc(env(safe-area-inset-bottom)+2rem)] pt-5">{children}</main>
        </div>
    </AccentContext.Provider>
);

const CampaignReview = () => {
    const { campaignId } = useParams();
    const navigate = useNavigate();
    const user = useStore(s => s.user);
    const authInitialized = useStore(s => s.authInitialized);
    const setAuthModal = useStore(s => s.setAuthModal);
    // view.id is the campaign it holds: a different one (or none yet) shows as loading.
    const [list, setList] = useState({ loaded: false, campaigns: [], error: null });
    const [view, setView] = useState({ id: null, data: null, error: null });
    useDynamicMeta({ page: 'admin', title: view.data?.campaign?.title ? `Review · ${view.data.campaign.title}` : 'Campaign review', url: typeof window !== 'undefined' ? window.location.href : '' });

    const signOut = async () => {
        await useStore.getState().logout?.();
        navigate(reviewPath(campaignId), { replace: true });
    };

    const showList = (res) => setList(res.ok ? { loaded: true, campaigns: res.data.campaigns || [], error: null } : { loaded: true, campaigns: [], error: res });
    const showCampaign = useCallback((res, quiet) => setView(v => (res.ok
        ? { id: campaignId, data: res.data, error: null }
        // A quiet refresh that couldn't connect keeps what's on screen.
        : { id: campaignId, data: quiet && res.code === 'offline' ? v.data : null, error: quiet && res.code === 'offline' ? null : res })), [campaignId]);

    const loadList = async () => {
        setList(l => ({ ...l, loaded: false, error: null }));
        showList(await callPoc('poc-campaigns'));
    };
    // quiet: refresh after an action, without the loading screen.
    const loadCampaign = useCallback(async (quiet = false) => {
        if (!quiet) setView({ id: null, data: null, error: null });
        const res = await callPoc('poc-campaign', { campaignId });
        showCampaign(res, quiet);
        return res;
    }, [campaignId, showCampaign]);

    const signedIn = Boolean(user?.uid);
    useEffect(() => {
        if (!authInitialized || !signedIn) return undefined;
        let live = true;
        if (campaignId) callPoc('poc-campaign', { campaignId }).then(res => { if (live) showCampaign(res, false); });
        else callPoc('poc-campaigns').then(res => { if (live) showList(res); });
        return () => { live = false; };
    }, [authInitialized, signedIn, campaignId, showCampaign]);
    const viewLoading = view.id !== campaignId;

    if (!authInitialized) {
        return <Frame><div className="flex justify-center py-24 text-gray-400"><Spinner className="h-6 w-6" /></div></Frame>;
    }

    if (!signedIn) {
        return (
            <Frame>
                <AccessNotice
                    icon={LogIn}
                    tone="blue"
                    title="Sign in to review the campaign"
                    actions={<Button variant="primary" onClick={() => setAuthModal(true)} className="h-12 w-full"><LogIn size={16} /> Sign in</Button>}
                >
                    Use the email the Newbi team gave access to. Google sign-in works.
                </AccessNotice>
            </Frame>
        );
    }

    const problem = campaignId ? (viewLoading ? null : view.error) : list.error;
    if (problem && problem.code !== 'offline') {
        const closed = problem.code === 'closed';
        const unverified = problem.code === 'unverified';
        return (
            <Frame email={user.email} onSignOut={signOut}>
                <AccessNotice
                    icon={unverified ? MailCheck : Lock}
                    tone={closed ? 'rose' : unverified ? 'amber' : 'gray'}
                    title={closed ? 'This campaign is closed' : unverified ? 'Verify your email first' : 'You don’t have access to this campaign'}
                    note={user.email ? `Signed in as ${user.email}` : undefined}
                    actions={(
                        <>
                            {campaignId && <Button variant="secondary" onClick={() => navigate(reviewPath())} className="h-12 w-full">Your campaigns</Button>}
                            <Button variant="ghost" onClick={signOut} className="h-12 w-full"><LogOut size={15} /> Use another account</Button>
                        </>
                    )}
                >
                    {problem.error}
                </AccessNotice>
            </Frame>
        );
    }

    if (campaignId) {
        return (
            <Frame email={user.email} onSignOut={signOut}>
                <Link to={reviewPath()} className="-ml-2 mb-3 inline-flex h-10 items-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white">
                    <ChevronLeft size={16} /> Your campaigns
                </Link>
                {viewLoading ? (
                    <div className="flex justify-center py-24 text-gray-400"><Spinner className="h-6 w-6" /></div>
                ) : view.data ? (
                    <ReviewCampaign data={view.data} campaignId={campaignId} reload={loadCampaign} />
                ) : (
                    <Card className="rounded-2xl">
                        <EmptyState icon={AlertCircle} tone="rose" title="Couldn’t load the campaign" description={view.error?.error} action={<Button onClick={() => loadCampaign()}>Try again</Button>} />
                    </Card>
                )}
            </Frame>
        );
    }

    return (
        <Frame email={user.email} onSignOut={signOut}>
            <h1 className="text-2xl font-extrabold tracking-tight">Your campaigns</h1>
            <p className="mt-1 text-[14px] text-gray-500 dark:text-zinc-400">Shortlist creators and review their posts for the campaigns the Newbi team shared with you.</p>
            <div className="mt-5">
                {!list.loaded ? (
                    <div className="flex justify-center py-16 text-gray-400"><Spinner className="h-6 w-6" /></div>
                ) : list.error ? (
                    <Card className="rounded-2xl">
                        <EmptyState icon={AlertCircle} tone="rose" title="Couldn’t load your campaigns" description={list.error.error} action={<Button onClick={loadList}>Try again</Button>} />
                    </Card>
                ) : list.campaigns.length === 0 ? (
                    <Card className="rounded-2xl">
                        <EmptyState icon={Layers} title="No campaigns yet" description={`Nothing is shared with ${user.email || 'this account'}. If the Newbi team added another email, sign in with that one.`} />
                    </Card>
                ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                        {list.campaigns.map(c => {
                            const [label, tone] = STATUS[c.status] || STATUS.closed;
                            const body = (
                                <Card className="flex items-center gap-3 rounded-2xl p-3 transition-colors hover:border-black/15 dark:hover:border-white/15">
                                    <CampaignThumb campaign={c} className="h-16 w-24 shrink-0 rounded-xl" iconSize={18} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-[15px] font-bold">{c.title}</p>
                                        {c.brand && <p className="truncate text-[13px] text-gray-500 dark:text-zinc-400">{c.brand}</p>}
                                        <div className="mt-1.5">{c.active ? <Badge tone={tone}>{label}</Badge> : <Badge tone="rose"><Lock size={10} /> Closed · access ended</Badge>}</div>
                                    </div>
                                    {c.active && <ChevronRight size={18} className="shrink-0 text-gray-400" />}
                                </Card>
                            );
                            return c.active
                                ? <Link key={c.id} to={reviewPath(c.id)} className="block">{body}</Link>
                                : <div key={c.id} className="opacity-60" aria-disabled="true">{body}</div>;
                        })}
                    </div>
                )}
            </div>
        </Frame>
    );
};

export default CampaignReview;
