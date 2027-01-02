import React, { useMemo, useState } from 'react';
import Zap from '../../icons/zap';
import Globe from '../../icons/globe';
import { openConsentSettings } from '../../lib/consent';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import PointsRow from '../rewards/PointsRow';
import PassTicket from '../passes/PassTicket';
import { bySoonest, isUpcomingPass } from '../passes/passCards';
import { Rail } from './parts';
import { useAppStore, hasCapability } from '../../lib/store/appStore';
import { useTheme } from '../../hooks/useTheme';
import { WhatsAppLogo } from '../../components/app';
import { appPath, landingUrl } from '../host';
import { creatorPassId } from '../creator/format';
import { Details, HAIR, Heading, MUTED, Nothing, Row, TEXT_LINK, Words } from '../creator/home/plain';
import PicksRow from '../picks/PicksRow';
import AuthGate from '../auth/AuthGate';
import CompleteProfileSheet from '../profile/CompleteProfileSheet';
import JoinCommunitySheet from '../community/JoinCommunitySheet';
import { interestLabel } from '../community/welcomeForm';
import { PageBody } from './PageHeader';
import Headline from './Headline';
import YourPlans from '../plan/YourPlans';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useT } from '../../i18n';
import LayoutDashboard from '../../icons/layout-dashboard';
import PartyPopper from '../../icons/party-popper';
import CirclePlay from '../../icons/circle-play';
import { useTutorialOn } from '../guide/tutorialOn';
import GraduationCap from '../../icons/graduation-cap';
import Sparkles from '../../icons/sparkles';
import { useCampusOn } from '../campus/launch';
import { pickPath, resetPaths } from '../paths/paths';
import { isAdminRole } from '../../constants/roles';
import { newYearFor, replayNewYear } from '../newyear/season';
import { isPresent } from '../../lib/present';
import { usePublicFeed } from '../usePublicFeed';
import { sizedImage } from '../../lib/image';
import { cn } from '../../lib/utils';

/*
 * You: every pass and ticket first, as the only cards on the page; then your details, ways on and
 * settings as plain text with hairlines (the same pieces as the Creator page). "Edit" opens the
 * same questions as the community welcome form, plus your name; the phone number is changed (and
 * verified) on its own. Creator details live on the creator profile, where it can be deleted too.
 */

// Wider screens lay tickets out in a grid: one row of them until "See all". Phones swipe through every one.
const ONE_ROW = 'sm:max-lg:[&>*:nth-child(n+3)]:hidden lg:[&>*:nth-child(n+4)]:hidden';

/* Who's signed in: photo, name, and points. Beside the headline on desktop, under it on phones. */
const Me = () => {
    const t = useT();
    const authUser = useAppStore(s => s.authUser);
    const profile = useAppStore(s => s.profile);
    const newbiId = creatorPassId(useAppStore(s => s.creatorProfile));
    const photo = profile?.photoURL || authUser?.photoURL;
    const name = profile?.name || authUser?.displayName;
    return (
        <div className="flex min-w-0 items-center gap-4 lg:max-w-[26rem]">
            <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[1.1rem] bg-neon-pink font-heading text-[26px] font-extrabold text-black">
                {photo ? <img src={sizedImage(photo, 320)} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : (name || '?').trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
                {name && <p className="line-clamp-2 break-words text-[18px] font-bold leading-snug tracking-[-0.01em]">{name}</p>}
                {newbiId && <p className={cn('text-[14px]', MUTED)}>{t('Newbi ID')} {newbiId}</p>}
                <PointsRow />
            </div>
        </div>
    );
};

/* A row of tickets: a swipe on phones, one row and "See all" on wider screens. */
const Tickets = ({ passes, from }) => {
    const t = useT();
    const [all, setAll] = useState(false);
    return (
        <>
            <Rail className={all ? undefined : ONE_ROW}>{passes.map(p => <PassTicket key={p.ref} pass={p} from={from} />)}</Rail>
            {passes.length > 2 && (
                <button type="button" aria-expanded={all} onClick={() => setAll(v => !v)} className={cn(TEXT_LINK, 'max-sm:hidden', passes.length <= 3 && 'lg:hidden')}>
                    {all ? t('Show fewer') : t('See all {n} passes', { n: passes.length })}
                </button>
            )}
        </>
    );
};

const Passes = () => {
    const t = useT();
    const location = useLocation();
    // Every pass you hold: bought tickets, guestlist passes and RSVPs, creator tickets.
    const passes = useAppStore(s => s.passes);
    const loaded = useAppStore(s => s.passesLoaded);
    const upcoming = useMemo(() => (passes || []).filter(isUpcomingPass).sort(bySoonest), [passes]);
    const past = useMemo(() => (passes || []).filter(p => p.status !== 'revoked' && !isUpcomingPass(p)).sort((a, b) => bySoonest(b, a)), [passes]);

    return (
        <div className="space-y-10 lg:space-y-14">
            <section aria-label={t('Your passes')} className="space-y-3">
                {upcoming.length > 0 ? <Tickets passes={upcoming} from={location} /> : loaded ? (
                    <Nothing title={past.length ? t('Nothing coming up.') : t('No passes yet.')}>
                        <p>{t('Tickets, guestlist passes and campaign passes you get show up here.')}</p>
                        <Link to={appPath('/explore')} className={TEXT_LINK}>{t('Find a show')}</Link>
                    </Nothing>
                ) : (
                    <div aria-hidden="true" className="h-[21rem] animate-pulse rounded-[1.75rem] bg-black/[0.05] dark:bg-white/[0.05] sm:w-1/2 lg:w-1/3" />
                )}
            </section>

            {/* Shows that are over: the same tickets, which PassTicket greys out. */}
            {past.length > 0 && (
                <section className="space-y-4">
                    <Heading title={t('Been there')} count={past.length} />
                    <Tickets passes={past} from={location} />
                </section>
            )}
        </div>
    );
};

const YourDetails = () => {
    const t = useT();
    const authUser = useAppStore(s => s.authUser);
    const profile = useAppStore(s => s.profile);
    const [editOpen, setEditOpen] = useState(false);
    const [phoneOpen, setPhoneOpen] = useState(false);
    const edit = () => setEditOpen(true);
    const handle = profile?.instagram?.handle;
    const phoneAction = { label: !profile?.phone ? t('Add your number') : profile.phoneVerified ? t('Change') : t('Verify'), onClick: () => setPhoneOpen(true) };

    return (
        <>
            <Details
                title={t('Your details')}
                always
                action={<button type="button" onClick={edit} aria-label={t('Edit your details')} className={TEXT_LINK}>{t('Edit')}</button>}
                rows={[
                    { label: t('Name'), value: profile?.name || authUser?.displayName, action: profile?.name || authUser?.displayName ? null : { label: t('Add your name'), onClick: edit } },
                    { label: t('Phone'), value: profile?.phone, action: phoneAction },
                    { label: t('Email'), value: profile?.email || authUser?.email },
                    { label: t('City'), value: profile?.city, action: profile?.city ? null : { label: t('Add your city'), onClick: edit } },
                    { label: t('College'), value: profile?.college },
                    { label: t('What you do'), value: profile?.isStudent === false ? profile?.occupation : null },
                    { label: t('Gender'), value: profile?.gender ? t(profile.gender) : null },
                    { label: t('Into'), value: profile?.interests?.length ? profile.interests.map(id => t(interestLabel(id))).join(', ') : null },
                    { label: 'Instagram', value: handle ? `@${handle}` : null },
                ]}
            />
            <JoinCommunitySheet mode="edit" open={editOpen} onClose={() => setEditOpen(false)} />
            <CompleteProfileSheet
                open={phoneOpen}
                onClose={() => setPhoneOpen(false)}
                required={['phoneVerified']}
                editAll
                title={profile?.phoneVerified ? t('Change phone number') : t('Verify phone number')}
            />
        </>
    );
};

/*
 * The ways into Creator and Campus for someone who is neither yet: the same two as the
 * cards on Home, and still here after those are closed. Picking one puts its tab in the bar.
 */
const PathRows = () => {
    const t = useT();
    const navigate = useNavigate();
    const role = useAppStore(s => s.authUser?.role);
    const isCreator = useAppStore(s => hasCapability(s, 'creator'));
    const isStudent = useAppStore(s => hasCapability(s, 'campus'));
    const campusOn = useCampusOn();
    const go = (id, to) => () => { pickPath(id); navigate(appPath(to)); };
    return (
        <>
            {!isCreator && <Row icon={Zap} title={t('Join as creator')} onClick={go('creator', '/creator')}>{t('Passes and paid work for posting about shows')}</Row>}
            {campusOn && !isStudent && <Row icon={GraduationCap} title={t('I’m a student')} onClick={go('campus', '/campus')}>{t('Student prices, and tasks that earn points')}</Row>}
            {/* The team, and anyone developing: play the welcome film again, as a first visit would see it. */}
            {(import.meta.env.DEV || isAdminRole(role)) && <Row icon={Sparkles} title="Play the welcome film again" onClick={() => { resetPaths(); navigate(appPath('/')); }}>Team only. It needs the film switched on in Admin</Row>}
        </>
    );
};

/* The tours, kept here for whoever wants one again: every tour ends by pointing at this tab (guide/AppTour.jsx). */
const TourRow = () => {
    const t = useT();
    const on = useTutorialOn();
    if (!on) return null;
    return <Row icon={CirclePlay} title={t('Take a tour')} to={appPath('/guide')}>{t('Newbi shows you around again, any time')}</Row>;
};

const More = () => {
    const t = useT();
    const { search } = useLocation();
    const role = useAppStore(s => s.authUser?.role);
    const isCreator = useAppStore(s => hasCapability(s, 'creator'));
    const whatsapp = usePublicFeed()?.contact?.whatsappCommunity;
    return (
        <section className="space-y-1">
            <Heading title={t('More')} />
            <div className={HAIR}>
                {/* Staff: the way into the admin on phones, where the top bar doesn't carry it. */}
                {isAdminRole(role) && <Row icon={LayoutDashboard} title={t('Admin')} to="/admin">{t('Run Newbi: sales, campaigns and people')}</Row>}
                {isCreator && <Row icon={Zap} title={t('Creator profile')} to={appPath('/creator/profile')}>{t('Rates, bio and Instagram')}</Row>}
                <PathRows />
                {/* ?picks=1: "Change what I get" on the weekend note opens it straight away. */}
                <PicksRow plain startOpen={new URLSearchParams(search).get('picks') === '1'} />
                <TourRow />
                {isPresent(whatsapp) && <Row icon={WhatsAppLogo} title={t('WhatsApp community')} href={whatsapp}>{t('First word on drops, guestlists and giveaways')}</Row>}
                {/* 1 to 7 January. */}
                {newYearFor() && <Row icon={PartyPopper} title={t('New Year fireworks')} onClick={replayNewYear}>{t('Play them again')}</Row>}
                {/* The landing site is another page load (and another host in production), so a plain link. */}
                <Row icon={Globe} title="newbi.live" href={landingUrl('/')} sameTab>{t('What we do, our work and contact')}</Row>
            </div>
        </section>
    );
};

const Settings = () => {
    const t = useT();
    const signedIn = useAppStore(s => Boolean(s.authUser));
    const signOut = useAppStore(s => s.signOut);
    const { theme, toggleTheme } = useTheme();
    return (
        <section className="space-y-1">
            <Heading title={t('Settings')} />
            <div className={HAIR}>
                <div className="flex items-center justify-between gap-4 py-2">
                    <p className="text-[16px] font-bold tracking-[-0.01em]">{t('Appearance')}</p>
                    <Words label={t('Appearance')} value={theme} onPick={toggleTheme} items={[{ id: 'light', label: t('Light') }, { id: 'dark', label: t('Dark') }]} />
                </div>
                <Row title={t('Cookie settings')} onClick={openConsentSettings}>{t('Choose what this browser allows')}</Row>
                <Row title={t('Get a copy or delete your data')} href="mailto:privacy@newbi.live?subject=My%20Newbi%20data" sameTab>{t('Write to privacy@newbi.live; we reply within 7 days')}</Row>
                <div className="flex flex-wrap items-center gap-x-6 py-2">
                    <a href={landingUrl('/privacy')} className={TEXT_LINK}>{t('Privacy Policy')}</a>
                    <a href={landingUrl('/terms')} className={TEXT_LINK}>{t('Terms of Service')}</a>
                </div>
                {signedIn && (
                    <div className="py-2">
                        <button type="button" onClick={() => signOut()} className={cn(TEXT_LINK, 'text-red-700 dark:text-red-400')}>{t('Sign out')}</button>
                    </div>
                )}
            </div>
        </section>
    );
};

const ProfilePage = () => {
    const t = useT();
    const signedIn = useAppStore(s => Boolean(s.authUser));
    const ready = useAppStore(s => s.authReady);
    const passes = useAppStore(s => (s.authUser ? s.passes : null));
    const held = useMemo(() => (passes || []).filter(isUpcomingPass).length, [passes]);
    useDynamicMeta({ page: 'profile' });
    return (
        <PageBody>
            <Headline before={held === 1 ? t('1 pass,') : held > 1 ? t('{n} passes,', { n: held }) : t('Passes, points,')} title={t('all')} word={t('yours.')}>
                {signedIn && <Me />}
            </Headline>
            <AuthGate title={null} message={null}>
                <div className="space-y-12 lg:space-y-16">
                    <Passes />
                    <YourPlans />
                    <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
                        {/* Desktop: settings sit under your details, with the longer list beside both. */}
                        <div data-tour="you-details"><YourDetails /></div>
                        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1"><More /></div>
                        <div data-tour="you-settings"><Settings /></div>
                    </div>
                </div>
            </AuthGate>
            {/* Signed out: light or dark, cookies and the policies don't need an account. */}
            {ready && !signedIn && (
                <div className="space-y-12 pt-6 lg:max-w-[50%] lg:pr-8">
                    <section className="space-y-1">
                        <Heading title={t('More than shows')} />
                        <div className={HAIR}><PathRows /><TourRow /></div>
                    </section>
                    <div data-tour="you-settings"><Settings /></div>
                </div>
            )}
        </PageBody>
    );
};

export default ProfilePage;
