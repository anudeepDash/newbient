import React, { useEffect, useMemo } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import BadgeCheck from '../../../icons/badge-check';
import Clock from '../../../icons/clock';
import Instagram from '../../../icons/instagram';
import TriangleAlert from '../../../icons/triangle-alert';
import { useAppStore } from '../../../lib/store/appStore';
import { Card, Button } from '../../../components/app';
import { appPath, stripAppBase } from '../../host';
import { useAppContent } from '../../useAppContent';
import useDynamicMeta from '../../../hooks/useDynamicMeta';
import { campaignCard } from '../../cards';
import { useT } from '../../../i18n';
import PageHeader, { PageBody } from '../../pages/PageHeader';
import Headline from '../../pages/Headline';
import { CardGrid, CardSkeleton } from '../../pages/parts';
import { compactCount, creatorPhoto, handleOf } from '../format';
import { SubTabs } from '../ui';
import { HAIR, Heading, MUTED, Nothing, Row } from './plain';
import { useMyCampaigns, useReferrals, showsInCity } from '../useCreatorData';
import OpeningsTab from './OpeningsTab';
import DeliverablesTab from './DeliverablesTab';
import ReferralsTab from './ReferralsTab';
import ReferRow from './ReferRow';
import CityGroupRow from './CityGroupRow';
import GenderPrompt from './GenderPrompt';
import ProfileTab from './ProfileTab';
import MyOutreachCampaigns from './MyOutreachCampaigns';
import BadgesTab from '../badges/BadgesTab';
import BadgeMedal from '../badges/BadgeMedal';
import BadgeUnlock from '../badges/BadgeUnlock';
import { byRarity } from '../../../lib/creator/achievements';
import { useBadges } from '../badges/useBadges';
import { useConnectReady } from '../useInstagramConnect';

/*
 * /creator: creator home. Openings, Deliverables, Referrals, Badges and
 * Profile are sub-pages (/creator, /creator/deliverables, …); the shell's own tab bar is
 * the only bottom bar. Reads only creators/{uid}; referrals come from the
 * server. Points are in the app's top bar (rewards/PointsChip).
 *
 * The cards (campaigns, posters, badges) are the only things with a shape; the rest is
 * text with hairlines (home/plain.jsx). The tabs sit right under the headline, in the same
 * place on every section. Openings holds what's yours, then what's open, then two rows of extras.
 */

const SECTIONS = ['', 'deliverables', 'referrals', 'badges', 'profile'];

/*
 * The top: your handle, then what's waiting on you. Under it, who you are on Instagram and your
 * rarest badges. Points are in the top bar and everything else is counted on the tabs.
 */
const CreatorHeader = ({ creator, profile, badges, todo }) => {
    const t = useT();
    const handle = handleOf(creator.instagram);
    const followers = compactCount(creator.instagramFollowers);
    const name = (creator.name || creator.displayName || profile?.name || '').trim();
    const approved = creator.profileStatus === 'approved';
    const earned = badges.filter(b => b.earned).sort(byRarity);
    return (
        <Headline
            before={`${name.split(/\s+/)[0] || t('Creator')},`}
            face={{ photo: creatorPhoto(creator, profile), name: name || handle }}
            title={todo === 1 ? t('1 task to') : todo > 1 ? t('{n} tasks to', { n: todo }) : t('pick your')}
            word={todo ? t('send.') : t('next one.')}
            to={todo ? appPath('/creator/deliverables') : undefined}
            airy
            className="gap-8 pb-2 pt-2 lg:pb-0 lg:pt-0"
        >
            {/* Phones: your handle on the left, badges out at the right edge. */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:justify-end lg:gap-x-8">
                {handle && (
                    <a href={`https://instagram.com/${handle}`} target="_blank" rel="noopener noreferrer" className="flex min-h-11 min-w-0 items-center gap-1.5 text-[15px] font-bold underline-offset-4 hover:underline">
                        <span className="truncate">@{handle}{followers ? ` · ${followers}` : ''}</span>
                        {approved && <BadgeCheck size={16} className="shrink-0 text-emerald-600 dark:text-neon-green" aria-label={t('Approved')} />}
                    </a>
                )}
                {earned.length > 0 && (
                    <Link to={appPath('/creator/badges')} aria-label={earned.length === 1 ? t('1 badge') : t('{n} badges', { n: earned.length })} className="flex min-h-11 items-center gap-2 rounded-2xl">
                        <span className="flex shrink-0 -space-x-1" aria-hidden="true">
                            {earned.slice(0, 3).map((b, i) => <span key={b.id} className="relative" style={{ zIndex: 3 - i }}><BadgeMedal badge={b} size={36} compact animate={false} className="drop-shadow-[0_2px_3px_rgba(0,0,0,0.3)]" /></span>)}
                        </span>
                        {earned.length > 3 && <span className="text-[15px] font-bold" aria-hidden="true">+{earned.length - 3}</span>}
                    </Link>
                )}
            </div>
        </Headline>
    );
};

/* Where your profile stands, when there's something to know: one line, tappable when there's a step to take. */
const StatusRow = ({ creator, settings }) => {
    const t = useT();
    const canConnect = useConnectReady();
    const status = creator.profileStatus;
    const connect = appPath('/creator/profile');
    if (status === 'pending_verification') {
        return <Row icon={Clock} title={t('Checking your Instagram')}>{t('We’ll confirm your followers with Instagram shortly. You can browse campaigns meanwhile.')}</Row>;
    }
    if (status === 'pending' && canConnect && creator.instagramVerifiedVia !== 'oauth') {
        return <Row icon={Instagram} title={t('Connect Instagram to get verified now')} to={connect}>{t('With a Creator or Business account you’re verified straight away, with no waiting for review.')}</Row>;
    }
    if (status === 'pending') {
        return <Row icon={Clock} title={t('Your profile is in review')}>{t('We check every profile by hand and will email you. You can browse and apply to campaigns meanwhile.')}</Row>;
    }
    if (status === 'rejected' || status === 'suspended') {
        return <div role="alert"><Row icon={TriangleAlert} iconClass="text-red-600 dark:text-red-400" title={t('Your creator profile isn’t active')}>{t('Write to creators@newbi.live if you think this is a mistake.')}</Row></div>;
    }
    if (settings?.metaVerification && creator.instagramVerifiedVia !== 'oauth') {
        return <Row icon={Instagram} iconClass="text-amber-600 dark:text-amber-300" title={t('Reconnect your Instagram')} to={connect}>{t('Connect with a Professional account to keep receiving campaign invites.')}</Row>;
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
            <PageHeader title={t('Become a Newbi')} highlight={t('creator.')} />
            <div className="max-w-xl space-y-4">
                <p className="text-[17px] leading-relaxed lg:text-[19px]">{t('Get passes, products and paid work for posting about the shows you love.')}</p>
                <p className={`text-[15px] leading-relaxed ${MUTED}`}>{t('Add your Instagram, niche and rates. Approved creators get invited to campaigns from brands and events.')}</p>
                <Button to={appPath('/creator/apply')} state={{ backgroundLocation: location }}>{t('Apply as a creator')}</Button>
            </div>
            <section className="space-y-4">
                <Heading title={t('Open campaigns')} />
                {!loaded ? (
                    <CardGrid><CardSkeleton /><CardSkeleton /></CardGrid>
                ) : campaigns.length ? (
                    <CardGrid>{campaigns.map(c => <Card key={c.id} {...campaignCard(c, { from: location })} />)}</CardGrid>
                ) : (
                    <Nothing title={t('No open campaigns right now')}>{t('New brand and event campaigns show up here first.')}</Nothing>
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
                    <CreatorHeader creator={creator} profile={profile} badges={badges} todo={todo} />
                    <SubTabs tabs={tabs} />
                    {section === '' && (
                        <div className="flex flex-col gap-11 lg:gap-14 [&>*]:min-w-0">
                            <div className={`-mb-4 -mt-4 empty:hidden ${HAIR}`}><StatusRow creator={creator} settings={settings} /></div>
                            <GenderPrompt creator={creator} />
                            <MyOutreachCampaigns />
                            <OpeningsTab creator={creator} />
                            <div className={`border-t border-black/[0.08] empty:hidden dark:border-white/[0.1] lg:grid lg:grid-cols-2 lg:gap-x-10 lg:divide-y-0 ${HAIR}`}>
                                <CityGroupRow creator={creator} profile={profile} />
                                <ReferRow creator={creator} referrals={referrals} />
                            </div>
                        </div>
                    )}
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

