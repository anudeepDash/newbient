import React, { useMemo, useState } from 'react';
import Phone from '../../icons/phone';
import Mail from '../../icons/mail';
import MapPin from '../../icons/map-pin';
import GraduationCap from '../../icons/graduation-cap';
import Instagram from '../../icons/instagram';
import ShieldCheck from '../../icons/shield-check';
import LogOut from '../../icons/log-out';
import Sun from '../../icons/sun';
import Moon from '../../icons/moon';
import Ticket from '../../icons/ticket';
import Compass from '../../icons/compass';
import Zap from '../../icons/zap';
import ChevronRight from '../../icons/chevron-right';
import IdCard from '../../icons/id-card';
import Briefcase from '../../icons/briefcase';
import Heart from '../../icons/heart';
import UserRound from '../../icons/user-round';
import Smartphone from '../../icons/smartphone';
import Globe from '../../icons/globe';
import Lock from '../../icons/lock';
import FileText from '../../icons/file-text';
import Cookie from '../../icons/cookie';
import Trash2 from '../../icons/trash-2';
import { openConsentSettings } from '../../lib/consent';
import { Link, useLocation } from 'react-router-dom';
import PointsRow from '../rewards/PointsRow';
import PassTicket from '../passes/PassTicket';
import { bySoonest, isUpcomingPass } from '../passes/passCards';
import { Rail } from './parts';
import { useAppStore, hasCapability } from '../../lib/store/appStore';
import { useTheme } from '../../hooks/useTheme';
import { Field, Button, AmbientBackdrop, WhatsAppLogo } from '../../components/app';
import { appPath, landingUrl } from '../host';
import { creatorPassId } from '../creator/format';
import { Panel, ROW } from './DetailLayout';
import PicksRow from '../picks/PicksRow';
import AuthGate from '../auth/AuthGate';
import CompleteProfileSheet from '../profile/CompleteProfileSheet';
import JoinCommunitySheet from '../community/JoinCommunitySheet';
import { interestLabel } from '../community/welcomeForm';
import { PageBody } from './PageHeader';
import Headline from './Headline';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useT } from '../../i18n';
import LayoutDashboard from '../../icons/layout-dashboard';
import PartyPopper from '../../icons/party-popper';
import { isAdminRole } from '../../constants/roles';
import { newYearFor, replayNewYear } from '../newyear/season';
import { isPresent } from '../../lib/present';
import { usePublicFeed } from '../usePublicFeed';
import { sizedImage } from '../../lib/image';

/*
 * You: your passes (every pass and ticket, whatever it came from), your NB
 * points, and your details. Profile: the one place for your details. "Edit profile" opens the same
 * questions as the community welcome form, plus your name; the phone number
 * is changed (and verified) on its own. Creator details live on the creator
 * profile, which is also where it can be deleted.
 */

/*
 * The passes sit in a panel, in the narrower of this page's two columns: on phones the row runs to
 * the panel's own edge (its padding is wider than the page's), and the grid goes to three columns
 * only on the widest screens, so a ticket is never too narrow for its date and pass code.
 */
const PANEL_RAIL = '-mx-5 px-5 scroll-px-5 sm:mx-0 sm:px-0 lg:grid-cols-2 xl:grid-cols-3';

const ProfileDetails = () => {
    const t = useT();
    const authUser = useAppStore(s => s.authUser);
    const profile = useAppStore(s => s.profile);
    const signOut = useAppStore(s => s.signOut);
    const { isDark, toggleTheme } = useTheme();
    const [editOpen, setEditOpen] = useState(false);
    const [phoneOpen, setPhoneOpen] = useState(false);
    const location = useLocation();
    // Every pass you hold: bought tickets, guestlist passes and RSVPs, creator tickets.
    const passes = useAppStore(s => s.passes);
    const passesLoaded = useAppStore(s => s.passesLoaded);
    const upcoming = useMemo(() => (passes || []).filter(isUpcomingPass).sort(bySoonest), [passes]);
    const past = useMemo(() => (passes || []).filter(p => p.status !== 'revoked' && !isUpcomingPass(p)).sort((a, b) => bySoonest(b, a)).slice(0, 12), [passes]);

    const photo = profile?.photoURL || authUser?.photoURL;
    const name = profile?.name || authUser?.displayName;
    const handle = profile?.instagram?.handle ? `@${profile.instagram.handle}` : null;
    const isCreator = useAppStore(st => hasCapability(st, 'creator'));
    const creator = useAppStore(st => st.creatorProfile);
    const newbiId = creatorPassId(creator);

    const whatsapp = usePublicFeed()?.contact?.whatsappCommunity;
    const shortcuts = [
        // Staff: the way into the admin on phones, where the top bar doesn't carry it.
        ...(isAdminRole(authUser?.role) ? [{ to: '/admin', icon: LayoutDashboard, label: 'Admin', hint: 'Run Newbi: sales, campaigns and people' }] : []),
        // Creator things first, community after.
        isCreator
            ? { to: appPath('/creator/profile'), icon: Zap, label: 'Creator profile', hint: 'Rates, bio and your Newbi ID' }
            : { to: appPath('/creator/apply'), icon: Zap, label: 'Become a Newbi creator', hint: 'Get your creator ID in 30 seconds' },
        { to: appPath('/explore'), icon: Compass, label: 'Explore', hint: 'Shows, guestlists and giveaways' },
        ...(isPresent(whatsapp) ? [{ href: whatsapp, external: true, icon: WhatsAppLogo, label: 'WhatsApp community', hint: 'First word on drops, guestlists and giveaways' }] : []),
        // 1 to 7 January.
        ...(newYearFor() ? [{ onClick: replayNewYear, icon: PartyPopper, label: 'New Year fireworks', hint: 'Play them again' }] : []),
        // The landing site is another page load (and another host in production), so a plain link.
        { href: landingUrl('/'), icon: Globe, label: 'newbi.live', hint: 'What we do, our work and contact' },
    ];

    // Your data: the policies, the cookie choice, and how to get a copy or delete it.
    const privacyLinks = [
        { href: landingUrl('/privacy'), icon: Lock, label: 'Privacy Policy', hint: 'What we collect and why. We never sell it.' },
        { href: landingUrl('/terms'), icon: FileText, label: 'Terms of Service', hint: 'The rules for using Newbi' },
        { onClick: openConsentSettings, icon: Cookie, label: 'Cookie settings', hint: 'Choose what this browser allows' },
        { href: 'mailto:privacy@newbi.live?subject=My%20Newbi%20data', icon: Trash2, label: 'Get a copy or delete your data', hint: 'Write to privacy@newbi.live; we reply within 7 days' },
    ];

    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-10">
            {/* You, and what you can do */}
            <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
                <section className="relative overflow-hidden rounded-[1.75rem] bg-[#0b0d12] p-6 text-white ring-1 ring-inset ring-white/10 lg:p-7">
                    <AmbientBackdrop image={photo} intensity={0.35} />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(90% 120% at 100% 0%, rgba(57,255,20,0.22), transparent 60%)' }} />
                    <div className="relative flex items-center gap-4 lg:flex-col lg:items-start">
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-neon-green/15 text-2xl font-black text-neon-green ring-2 ring-neon-green/60 lg:h-20 lg:w-20">
                            {photo ? <img src={sizedImage(photo, 320)} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : (name || '?').charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                            {name && <p className="line-clamp-2 break-words font-heading text-[22px] font-extrabold tracking-[-0.02em] lg:text-[26px]">{name}</p>}
                            {(profile?.email || authUser?.email) && <p className="truncate text-[14px] text-zinc-400">{profile?.email || authUser?.email}</p>}
                        </div>
                    </div>
                    {newbiId && (
                        <p className="relative mt-4 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-neon-green">
                            <IdCard size={13} /> {t('Newbi ID')} · {newbiId}
                        </p>
                    )}
                    <PointsRow />
                </section>

                <div className="grid grid-cols-1 gap-2">
                    <Button className="w-full" icon={UserRound} onClick={() => setEditOpen(true)}>{t('Edit profile')}</Button>
                    <Button className="w-full" variant="secondary" icon={Smartphone} onClick={() => setPhoneOpen(true)}>
                        {profile?.phoneVerified ? t('Change phone number') : t('Verify phone number')}
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="secondary" icon={isDark ? Sun : Moon} onClick={() => toggleTheme()}>
                            {isDark ? t('Light') : t('Dark')}
                        </Button>
                        <Button variant="danger" icon={LogOut} onClick={() => signOut()}>{t('Sign out')}</Button>
                    </div>
                </div>
            </div>

            {/* Your passes, your details, and shortcuts */}
            <div className="min-w-0 space-y-6">
                <Panel label={t('Your passes')}>
                    {upcoming.length > 0 ? (
                        <Rail className={PANEL_RAIL}>{upcoming.map(p => <PassTicket key={p.ref} pass={p} from={location} compact />)}</Rail>
                    ) : passesLoaded ? (
                        <p className="flex items-center gap-2 px-1 py-2 text-[14px] text-gray-600 dark:text-zinc-400">
                            <Ticket size={15} className="icon-first-line" /> {t('Tickets, guestlist passes and campaign passes you get show up here.')}
                        </p>
                    ) : null}
                    {past.length > 0 && (
                        <div className="mt-4 space-y-2">
                            <p className="px-1 text-[12px] font-bold uppercase tracking-[0.14em] text-gray-600 dark:text-zinc-400">{t('Past')}</p>
                            <Rail className={PANEL_RAIL}>{past.map(p => <PassTicket key={p.ref} pass={p} from={location} compact />)}</Rail>
                        </div>
                    )}
                </Panel>

                <Panel label={t('Details')}>
                    <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        <Field label={t('Phone')} icon={Phone} value={profile?.phone}>
                            {profile?.phone && (
                                <span className="flex items-center gap-2">
                                    {profile.phone}
                                    {profile.phoneVerified && <ShieldCheck size={15} className="text-emerald-600 dark:text-neon-green" aria-label={t('Verified')} />}
                                </span>
                            )}
                        </Field>
                        <Field label={t('Email')} icon={Mail} value={profile?.email} />
                        <Field label={t('City')} icon={MapPin} value={profile?.city} />
                        <Field label={t('College')} icon={GraduationCap} value={profile?.college} />
                        <Field label={t('What you do')} icon={Briefcase} value={profile?.isStudent === false ? profile?.occupation : null} />
                        <Field label={t('Gender')} icon={UserRound} value={profile?.gender ? t(profile.gender) : null} />
                        <Field label={t('Into')} icon={Heart} value={profile?.interests?.length ? profile.interests.map(id => t(interestLabel(id))).join(', ') : null} />
                        <Field label={t('Instagram')} icon={Instagram} value={handle} />
                    </div>
                </Panel>

                {/* ?picks=1: "Change what I get" on the weekend note opens it straight away. */}
                <PicksRow startOpen={new URLSearchParams(location.search).get('picks') === '1'} />

                <Panel label={t('Shortcuts')}>
                    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                        {shortcuts.map(({ to, href, onClick, external, icon: Icon, label, hint }) => {
                            const Row = href ? 'a' : onClick ? 'button' : Link;
                            return (
                            <li key={label}>
                                <Row {...(href ? { href, ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}) } : onClick ? { type: 'button', onClick } : { to })} className={`flex w-full items-start text-left gap-3 px-4 py-3.5 transition-colors hover:bg-white dark:hover:bg-white/[0.08] ${ROW}`}>
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] text-gray-700 dark:bg-white/[0.08] dark:text-zinc-300"><Icon size={18} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[15px] font-bold">{t(label)}</span>
                                        <span className="block text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{t(hint)}</span>
                                    </span>
                                    <ChevronRight size={17} className="shrink-0 self-center text-gray-400" />
                                </Row>
                            </li>
                            );
                        })}
                    </ul>
                </Panel>

                <Panel label={t('Privacy and your data')}>
                    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                        {privacyLinks.map(({ href, onClick, icon: Icon, label, hint }) => {
                            const Row = href ? 'a' : 'button';
                            return (
                            <li key={label}>
                                <Row {...(href ? { href } : { type: 'button', onClick })} className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white dark:hover:bg-white/[0.08] ${ROW}`}>
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] text-gray-700 dark:bg-white/[0.08] dark:text-zinc-300"><Icon size={18} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[15px] font-bold">{t(label)}</span>
                                        <span className="block text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{t(hint)}</span>
                                    </span>
                                    <ChevronRight size={17} className="shrink-0 self-center text-gray-400" />
                                </Row>
                            </li>
                            );
                        })}
                    </ul>
                </Panel>
            </div>

            <JoinCommunitySheet mode="edit" open={editOpen} onClose={() => setEditOpen(false)} />
            <CompleteProfileSheet
                open={phoneOpen}
                onClose={() => setPhoneOpen(false)}
                required={['phoneVerified']}
                editAll
                title={profile?.phoneVerified ? 'Change phone number' : 'Verify phone number'}
            />
        </div>
    );
};

const ProfilePage = () => {
    const t = useT();
    const passes = useAppStore(s => (s.authUser ? s.passes : null));
    const held = useMemo(() => (passes || []).filter(isUpcomingPass).length, [passes]);
    useDynamicMeta({ page: 'profile' });
    return (
        <PageBody>
            <Headline before={held === 1 ? t('1 pass,') : held > 1 ? t('{n} passes,', { n: held }) : t('Passes, points,')} title={t('all')} word={t('yours.')} />
            <AuthGate title={t('Sign in to see your passes and profile')} message={t('Your passes, points, campaigns and details live in one account.')}>
                <ProfileDetails />
            </AuthGate>
        </PageBody>
    );
};

export default ProfilePage;
