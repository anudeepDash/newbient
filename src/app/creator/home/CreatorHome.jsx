import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { isScrollLocked } from '../../../hooks/useBodyScrollLock';
import BadgeCheck from '../../../icons/badge-check';
import Coins from '../../../icons/coins';
import Megaphone from '../../../icons/megaphone';
import { useAppStore } from '../../../lib/store/appStore';
import { Card, Button } from '../../../components/app';
import { appPath, stripAppBase } from '../../host';
import { useAppContent } from '../../useAppContent';
import useDynamicMeta from '../../../hooks/useDynamicMeta';
import { campaignCard } from '../../cards';
import { useT } from '../../../i18n';
import PageHeader, { PageBody } from '../../pages/PageHeader';
import { greetingFor } from '../../pages/greeting';
import { CardGrid, CardSkeleton, EmptyState, HeroPanel, SectionHeader } from '../../pages/parts';
import Sticker from '../../../components/brand/Sticker';
import { cn } from '../../../lib/utils';
import { compactCount, creatorPhoto, handleOf } from '../format';
import { Notice, StatusChip, SubTabs } from '../ui';
import { useMyCampaigns, useReferrals, showsInCity } from '../useCreatorData';
import OpeningsTab from './OpeningsTab';
import DeliverablesTab from './DeliverablesTab';
import ReferralsTab from './ReferralsTab';
import ReferBanner from './ReferBanner';
import CityGroupBanner from './CityGroupBanner';
import GenderPrompt from './GenderPrompt';
import ProfileTab from './ProfileTab';
import MyOutreachCampaigns from './MyOutreachCampaigns';
import BadgesTab from '../badges/BadgesTab';
import BadgeMedal from '../badges/BadgeMedal';
import BadgeUnlock from '../badges/BadgeUnlock';
import { byRarity } from '../../../lib/creator/achievements';
import PointsSheet from '../../rewards/PointsSheet';
import { useBadges } from '../badges/useBadges';
import { useConnectReady } from '../useInstagramConnect';
import { sizedImage } from '../../../lib/image';
import { useNbPoints } from '../../rewards/useNbPoints';

/*
 * /creator: creator home. Openings, Deliverables, Referrals, Badges and
 * Profile are sub-pages (/creator, /creator/deliverables, …); the shell's own tab bar is
 * the only bottom bar. Reads only creators/{uid}; referrals come from the
 * server. Points are the NB balance (nb_balances, rewards/useNbPoints) plus
 * welcome points not yet moved into it (site_settings creatorWelcomePoints).
 */

const SECTIONS = ['', 'deliverables', 'referrals', 'badges', 'profile'];

const TILE = 'flex h-[60px] min-w-0 flex-1 items-center gap-3 rounded-2xl px-2.5 text-left transition-colors lg:flex-none lg:pr-4';
const PLAIN = 'bg-white/75 ring-1 ring-inset ring-black/[0.05] hover:bg-white dark:bg-white/[0.05] dark:ring-white/[0.08] dark:hover:bg-white/[0.08]';

const TileText = ({ value, label }) => (
    <span className="min-w-0">
        <span className="block font-heading text-[20px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{value}</span>
        <span className="mt-1 block truncate text-[13px] font-medium text-gray-600 dark:text-zinc-400">{label}</span>
    </span>
);

/*
 * The hello, set like Home's: no box, big type, then your points (opens how they work) and your
 * rarest badges. Everything else is counted on the tabs, so it isn't repeated here.
 */
const CreatorHeader = ({ creator, profile, points, pointsTotal, badges, todo }) => {
    const handle = handleOf(creator.instagram);
    const followers = compactCount(creator.instagramFollowers);
    const photo = creatorPhoto(creator, profile);
    const name = creator.name || creator.displayName || profile?.name;
    const t = useT();
    const [pointsOpen, setPointsOpen] = useState(false);
    const { hello } = greetingFor({ signedIn: true });
    const firstName = (name || '').trim().split(/\s+/)[0];
    const approved = creator.profileStatus === 'approved';
    const earned = badges.filter(b => b.earned).sort(byRarity);
    const line = todo === 1 ? t('1 task waiting on you.') : todo > 1 ? t('{n} tasks waiting on you.', { n: todo }) : t('Pick an opening below.');
    return (
        <header className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4 lg:gap-5">
                {photo ? (
                    <img src={sizedImage(photo, 200)} alt="" referrerPolicy="no-referrer" className="h-[68px] w-[68px] shrink-0 -rotate-3 rounded-[1.4rem] border-2 border-black object-cover shadow-[3px_3px_0_#39FF14] dark:border-white lg:h-24 lg:w-24" />
                ) : (
                    <span className="flex h-[68px] w-[68px] shrink-0 -rotate-3 items-center justify-center rounded-[1.4rem] border-2 border-black bg-neon-green font-heading text-[30px] font-extrabold text-black shadow-[3px_3px_0_#000] dark:shadow-[3px_3px_0_#fff] lg:h-24 lg:w-24 lg:text-[42px]" aria-hidden="true">
                        {(name || '?').trim().charAt(0).toUpperCase()}
                    </span>
                )}
                <div className="min-w-0">
                    <h1 className="font-heading text-[28px] font-extrabold leading-[1.04] tracking-[-0.035em] sm:text-[36px] lg:text-[46px]">
                        {hello}{firstName ? <>, <Sticker subtle>{`${firstName}.`}</Sticker></> : '.'}
                    </h1>
                    <p className="mt-1.5 text-[15px] text-gray-600 dark:text-zinc-400 lg:text-[17px]">{line}</p>
                    {(handle || !approved) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                            {!approved && <StatusChip status={creator.profileStatus} />}
                            {handle && (
                                <a href={`https://instagram.com/${handle}`} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-1.5 text-[14px] font-semibold text-gray-700 underline-offset-4 hover:underline dark:text-zinc-300">
                                    <span className="truncate">@{handle}{followers ? ` · ${followers}` : ''}</span>
                                    {approved && <BadgeCheck size={16} className="shrink-0 text-emerald-600 dark:text-neon-green" aria-label={t('Approved')} />}
                                </a>
                            )}
                        </div>
                    )}
                </div>
            </div>
            <div className="flex gap-2.5">
                <button type="button" onClick={() => setPointsOpen(true)} className={cn(TILE, PLAIN)}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neon-green text-black" aria-hidden="true"><Coins size={18} /></span>
                    <TileText value={pointsTotal.toLocaleString('en-IN')} label={t('Points')} />
                </button>
                {earned.length > 0 && (
                    <Link to={appPath('/creator/badges')} className={cn(TILE, PLAIN)}>
                        <span className="flex shrink-0 -space-x-3" aria-hidden="true">
                            {earned.slice(0, 3).map((b, i) => <span key={b.id} className={cn('relative', i === 2 && 'max-[359px]:hidden')} style={{ zIndex: 3 - i }}><BadgeMedal badge={b} size={36} compact animate={false} className="drop-shadow-[0_2px_3px_rgba(0,0,0,0.3)]" /></span>)}
                        </span>
                        <TileText value={earned.length} label={earned.length === 1 ? t('Badge') : t('Badges')} />
                    </Link>
                )}
            </div>
            <PointsSheet open={pointsOpen} onClose={() => setPointsOpen(false)} points={points} />
        </header>
    );
};

const StatusNotice = ({ creator, settings }) => {
    const t = useT();
    const canConnect = useConnectReady();
    const status = creator.profileStatus;
    if (status === 'pending_verification') {
        return <Notice tone="info" title={t('Checking your Instagram')}>{t('We’ll confirm your followers with Instagram shortly. You can browse campaigns meanwhile.')}</Notice>;
    }
    if (status === 'pending' && canConnect && creator.instagramVerifiedVia !== 'oauth') {
        return (
            <Notice
                tone="info"
                title={t('Get verified now')}
                action={<Button size="sm" variant="secondary" to={appPath('/creator/profile')}>{t('Connect Instagram')}</Button>}
            >
                {t('Connect your Instagram (a Creator or Business account) and you’re verified straight away, with no waiting for review.')}
            </Notice>
        );
    }
    if (status === 'pending') {
        return <Notice tone="info" title={t('Your profile is in review')}>{t('We check every profile by hand and will email you. You can browse and apply to campaigns meanwhile.')}</Notice>;
    }
    if (status === 'rejected' || status === 'suspended') {
        return <Notice tone="error" title={t('Your creator profile isn’t active')}>{t('Write to creators@newbi.live if you think this is a mistake.')}</Notice>;
    }
    if (settings?.metaVerification && creator.instagramVerifiedVia !== 'oauth') {
        return (
            <Notice
                tone="warn"
                title={t('Reconnect your Instagram')}
                action={<Button size="sm" variant="secondary" to={appPath('/creator/profile')}>{t('Connect Instagram')}</Button>}
            >
                {t('Connect with a Professional account to keep receiving campaign invites.')}
            </Notice>
        );
    }
    return null;
};

/* Not a creator yet: the pitch and the open campaigns. */
const BecomeCreator = () => {
    const t = useT();
    const location = useLocation();
    const openCampaigns = useAppStore(s => s.openCampaigns);
    const city = useAppStore(s => s.profile?.city) || null;
    const campaigns = useMemo(() => openCampaigns.filter(c => showsInCity(c, city)), [openCampaigns, city]);
    const loaded = useAppStore(s => s.campaignsLoaded);
    return (
        <>
            <PageHeader eyebrow={t('Creators')} title={t('Become a Newbi')} highlight={t('creator.')} />
            <HeroPanel title={t('Get passes, products and paid work for posting about the shows you love.')}>
                <p className="text-[15px] text-gray-600 dark:text-zinc-300">{t('Add your Instagram, niche and rates. Approved creators get invited to campaigns from brands and events.')}</p>
                <div className="pt-1"><Button to={appPath('/creator/apply')} state={{ backgroundLocation: location }}>{t('Apply as a creator')}</Button></div>
            </HeroPanel>
            <section className="space-y-3">
                <SectionHeader title={t('Open campaigns')} />
                {!loaded ? (
                    <CardGrid><CardSkeleton /><CardSkeleton /></CardGrid>
                ) : campaigns.length ? (
                    <CardGrid>{campaigns.map(c => <Card key={c.id} {...campaignCard(c, { from: location })} />)}</CardGrid>
                ) : (
                    <EmptyState icon={Megaphone} title={t('No open campaigns right now')} message={t('New brand and event campaigns show up here first.')} />
                )}
            </section>
        </>
    );
};

const CreatorHome = () => {
    const t = useT();
    useDynamicMeta({ page: 'app-creator' });
    useAppContent({ feed: false });
    const location = useLocation();
    const section = stripAppBase(location.pathname).split('/')[2] || '';
    const authUser = useAppStore(s => s.authUser);
    const authReady = useAppStore(s => s.authReady);
    const profile = useAppStore(s => s.profile);
    const creator = useAppStore(s => s.creatorProfile);
    const creatorLoaded = useAppStore(s => s.creatorLoaded);
    const settings = useAppStore(s => s.creatorSettings);
    const loadCreatorSettings = useAppStore(s => s.loadCreatorSettings);
    const mine = useMyCampaigns(creator);
    const referrals = useReferrals(Boolean(creator));
    const badges = useBadges({ creator, profile, mine, referrals });

    useEffect(() => { loadCreatorSettings(); }, [loadCreatorSettings]);

    // Arriving on a section (a link to /creator/badges, or a tab tap) scrolls its
    // content up under the header instead of leaving it below the hero. Plain
    // /creator on first load stays at the top.
    const tabsRef = useRef(null);
    const shownSection = useRef(null);
    const ready = authReady && !(authUser && !creatorLoaded) && Boolean(creator);
    useEffect(() => {
        if (!ready || shownSection.current === section) return;
        const first = shownSection.current === null;
        if (first && section === '') { shownSection.current = section; return; }
        // Marked only once it has scrolled: sign-in can flip `ready` off and on,
        // and that cancels this run.
        // Instant: the shell has just jumped to the top, so the tab bar lands back
        // where it was rather than gliding down from there.
        const scroll = () => {
            shownSection.current = section;
            tabsRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
        };
        // A sheet (e.g. the badge unlock) holds the page still until it closes, so wait for it to close before scrolling.
        let observer = null;
        // After the shell's scroll-to-top for the new path.
        const timer = setTimeout(() => {
            if (!isScrollLocked()) { scroll(); return; }
            observer = new MutationObserver(() => {
                if (isScrollLocked()) return;
                observer.disconnect();
                observer = null;
                setTimeout(scroll);
            });
            observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
        });
        return () => { clearTimeout(timer); observer?.disconnect(); };
    }, [ready, section]);

    // One points number everywhere: the NB balance, plus welcome points the next check-in moves in.
    const nb = useNbPoints();
    const welcomeWaiting = creator?.profileStatus === 'approved' && !nb.welcomeGranted ? (settings?.welcomePoints || 0) : 0;
    const pointsTotal = nb.balance + welcomeWaiting;
    const todo = useMemo(() => mine.filter(m => m.shortlisted).reduce((n, m) => n + m.progress.todo, 0), [mine]);

    // Old dashboard links: ?campaignId=… opens that campaign.
    const params = new URLSearchParams(location.search);
    const legacyCampaign = params.get('campaignId') || params.get('campaign');
    if (legacyCampaign) {
        params.delete('campaignId');
        params.delete('campaign');
        const q = params.toString();
        return <Navigate to={`${appPath(`/c/${encodeURIComponent(legacyCampaign)}`)}${q ? `?${q}` : ''}`} replace />;
    }
    if (!SECTIONS.includes(section)) return <Navigate to={appPath('/creator')} replace />;

    const loading = !authReady || (authUser && !creatorLoaded);
    const tabs = [
        { to: appPath('/creator'), label: t('Openings'), end: true },
        { to: appPath('/creator/deliverables'), label: t('Deliverables'), count: mine.length || null },
        { to: appPath('/creator/referrals'), label: t('Referrals'), count: referrals?.list?.length || null },
        { to: appPath('/creator/badges'), label: t('Badges'), count: badges.filter(b => b.earned).length || null },
        { to: appPath('/creator/profile'), label: t('Profile') },
    ];

    return (
        <PageBody>
            {(loading || !creator) && <MyOutreachCampaigns />}
            {loading ? (
                <div className="h-48 animate-pulse rounded-[2rem] bg-black/[0.04] dark:bg-white/[0.04]" />
            ) : !creator ? (
                <BecomeCreator />
            ) : (
                <>
                    <CreatorHeader creator={creator} profile={profile} points={nb} pointsTotal={pointsTotal} badges={badges} todo={todo} />
                    <StatusNotice creator={creator} settings={settings} />
                    <GenderPrompt creator={creator} />
                    <MyOutreachCampaigns />
                    <div ref={tabsRef} className="scroll-mt-[calc(4.25rem+env(safe-area-inset-top))] lg:scroll-mt-[5.5rem]">
                        <SubTabs tabs={tabs} />
                    </div>
                    {/* Openings first; the community and referral prompts sit under them. */}
                    {section === '' && <OpeningsTab creator={creator} />}
                    {section === '' && <CityGroupBanner creator={creator} profile={profile} />}
                    {section === '' && <ReferBanner creator={creator} referrals={referrals} />}
                    {section === 'deliverables' && <DeliverablesTab mine={mine} />}
                    {section === 'referrals' && <ReferralsTab creator={creator} referrals={referrals} />}
                    {section === 'badges' && <BadgesTab badges={badges} creator={creator} />}
                    {section === 'profile' && <ProfileTab creator={creator} profile={profile} />}
                    <BadgeUnlock uid={authUser?.uid || creator.uid} badges={badges} ready={Boolean(referrals)} />
                </>
            )}
        </PageBody>
    );
};

export default CreatorHome;

