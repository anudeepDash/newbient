import React, { useEffect, useMemo, useRef } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import BadgeCheck from '../../../icons/badge-check';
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
import BrandLayers, { BRAND_GLASS } from '../../../components/app/BrandLayers';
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
import BadgeUnlock from '../badges/BadgeUnlock';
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

/*
 * Up to three numbers in one even row, as plain text. Campaign and referral counts are on the
 * tabs right below, and what's left to do is in the greeting, so none of them repeat here.
 */
const HeroStats = ({ stats }) => {
    const t = useT();
    const shown = stats.filter(s => s.value);
    if (!shown.length) return null;
    return (
        <div className="flex border-t border-black/[0.07] pt-4 dark:border-white/[0.09] lg:border-0 lg:pt-0">
            {shown.map(s => {
                const Box = s.to ? Link : 'div';
                return (
                    <Box key={s.label} {...(s.to ? { to: s.to } : {})} className="group min-w-0 flex-1 border-l border-black/[0.07] pl-4 first:border-0 first:pl-0 dark:border-white/[0.09] lg:flex-none lg:px-8 lg:first:pl-0 lg:last:pr-2">
                        <span className="block font-heading text-[24px] font-extrabold leading-none tracking-[-0.035em] tabular-nums text-gray-900 dark:text-white lg:text-[28px]">{s.value}</span>
                        <span className={cn('mt-1.5 block text-[13px] font-medium text-gray-600 dark:text-zinc-400', s.to && 'underline-offset-4 group-hover:underline')}>{t(s.label)}</span>
                    </Box>
                );
            })}
        </div>
    );
};

const CreatorHeader = ({ creator, profile, stats, todo }) => {
    const handle = handleOf(creator.instagram);
    const followers = compactCount(creator.instagramFollowers);
    const photo = creatorPhoto(creator, profile);
    const name = creator.name || creator.displayName || profile?.name;
    const t = useT();
    // Home's time-of-day hello, with a line about their own work instead of the shows.
    const { hello } = greetingFor({ signedIn: true });
    const firstName = (name || '').trim().split(/\s+/)[0];
    const approved = creator.profileStatus === 'approved';
    const line = todo === 1
        ? t('1 task waiting on you.')
        : todo > 1
            ? t('{n} tasks waiting on you.', { n: todo })
            : t('Pick an opening below.');
    return (
        <section className={cn('rounded-[1.75rem] p-4 sm:p-5 lg:p-6', BRAND_GLASS)}>
            <BrandLayers mark={false} />
            <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                    {photo ? (
                        <img src={sizedImage(photo, 160)} alt="" referrerPolicy="no-referrer" className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-neon-green/60 ring-offset-2 ring-offset-white dark:ring-offset-black sm:h-16 sm:w-16" />
                    ) : (
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-neon-green font-heading text-[20px] font-extrabold text-black sm:h-16 sm:w-16 sm:text-[22px]" aria-hidden="true">
                            {(name || '?').trim().charAt(0).toUpperCase()}
                        </span>
                    )}
                    <div className="min-w-0 space-y-1.5">
                        <h2 className="font-heading text-[21px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[26px]">
                            {hello}{firstName ? `, ${firstName}` : ''}<span className="text-emerald-600 dark:text-neon-green">.</span>
                        </h2>
                        <p className="text-[13.5px] leading-snug text-gray-600 dark:text-zinc-400">{line}</p>
                        {(handle || !approved) && (
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                                {!approved && <StatusChip status={creator.profileStatus} />}
                                {handle && (
                                    <a href={`https://instagram.com/${handle}`} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-1.5 text-[13.5px] font-semibold text-gray-700 underline-offset-4 hover:underline dark:text-zinc-300">
                                        <span className="truncate">@{handle}{followers ? ` · ${followers}` : ''}</span>
                                        {approved && <BadgeCheck size={16} className="shrink-0 text-emerald-600 dark:text-neon-green" aria-label={t('Approved')} />}
                                    </a>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                <HeroStats stats={stats} />
            </div>
        </section>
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
        // A sheet (e.g. the badge unlock) pins the page and puts it back where it
        // was on close, so wait for it to close before scrolling.
        let observer = null;
        // After the shell's scroll-to-top for the new path.
        const timer = setTimeout(() => {
            if (document.body.style.position !== 'fixed') { scroll(); return; }
            observer = new MutationObserver(() => {
                if (document.body.style.position === 'fixed') return;
                observer.disconnect();
                observer = null;
                setTimeout(scroll);
            });
            observer.observe(document.body, { attributes: true, attributeFilter: ['style'] });
        });
        return () => { clearTimeout(timer); observer?.disconnect(); };
    }, [ready, section]);

    // One points number everywhere: the NB balance, plus welcome points the next check-in moves in.
    const nb = useNbPoints();
    const welcomeWaiting = creator?.profileStatus === 'approved' && !nb.welcomeGranted ? (settings?.welcomePoints || 0) : 0;
    const pointsTotal = nb.balance + welcomeWaiting;
    const todo = useMemo(() => mine.filter(m => m.shortlisted).reduce((n, m) => n + m.progress.todo, 0), [mine]);
    const stats = useMemo(() => [
        { label: 'Points', value: pointsTotal ? pointsTotal.toLocaleString('en-IN') : null },
        { label: 'Posts done', value: mine.reduce((n, m) => n + m.progress.approved, 0), to: appPath('/creator/deliverables') },
        { label: 'Badges', value: badges.filter(b => b.earned).length, to: appPath('/creator/badges') },
    ], [mine, badges, pointsTotal]);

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
            <MyOutreachCampaigns />
            {loading ? (
                <div className="h-48 animate-pulse rounded-[2rem] bg-black/[0.04] dark:bg-white/[0.04]" />
            ) : !creator ? (
                <BecomeCreator />
            ) : (
                <>
                    <CreatorHeader creator={creator} profile={profile} stats={stats} todo={todo} />
                    <StatusNotice creator={creator} settings={settings} />
                    <GenderPrompt creator={creator} />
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

