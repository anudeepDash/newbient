import React, { useMemo, useState } from 'react';
import { onePerTrip } from '../../lib/ticketing';
import { useLocation } from 'react-router-dom';
import { format } from 'date-fns';
import UserRoundPen from 'lucide-react/dist/esm/icons/user-round-pen';
import Megaphone from 'lucide-react/dist/esm/icons/megaphone';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Sticker from '../../components/brand/Sticker';
import { usePublicFeed } from '../usePublicFeed';
import { fromPrice, isListed, useTicketedEvents } from '../tickets/useTicketedEvents';
import { greetingFor } from './greeting';
import { useAppStore } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { Card, Button, WhatsAppBadge } from '../../components/app';
import { appPath } from '../host';
import { useAuthGate } from '../auth/AuthGate';
import { missingFields, fieldLabel } from '../profile/requirements';
import CompleteProfileSheet from '../profile/CompleteProfileSheet';
import AccountBanner from '../auth/AccountBanner';
import JoinPaths from './JoinPaths';
import StreakStrip from '../rewards/StreakCard';
import { useAppContent } from '../useAppContent';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { campaignCard, campaignStage, campaignStageLabel, feedCard, isNewCampaign, showCard } from '../cards';
import { bySoonest, isUpcomingPass } from '../passes/passCards';
import PassTicket from '../passes/PassTicket';
import { PageBody } from './PageHeader';
import { SectionHeader, Rail, CardSkeleton, EmptyState, HeroPanel, GLASS } from './parts';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { useT } from '../../i18n';
import { useLocalizedCampaigns, useLocalizedFeed } from '../../i18n/useHinglish';
import { creatorCity, showsInCity, useMyCampaigns } from '../creator/useCreatorData';

/*
 * Home, top to bottom:
 *   a greeting (time of day, your name, one warm line; your next pass when it's close)
 *   (the daily streak and points beside it) · the ways in (until you've done them) · finish your profile
 *   your passes · upcoming shows (tickets or the guestlist) and creator campaigns:
 *   the ones you're in, then the ones open to you, new ones marked (creators see
 *   campaigns first, everyone else upcoming first) · giveaways (guestlists are
 *   in Upcoming; gigs and forms are link-only) · the WhatsApp community.
 * Home only points into the tabs; each thing lives in one tab (Explore, Creator, You).
 */

// Phone, email and name are asked by the account banner (auth/AccountBanner) above.
const ONBOARDING_FIELDS = ['city'];


/*
 * Upcoming shows for Home, soonest first: ticket sales (Tickets), the site's upcoming
 * events and guestlists, each only when "Where it shows → App home" is on in the admin.
 */
const useUpcomingShows = () => {
    const { events: ticketed, loaded } = useTicketedEvents();
    const feed = usePublicFeed();
    const community = useAppStore(s => s.communityFeed);
    return useMemo(() => {
        const byId = new Map();
        // An event card made from a guestlist is keyed by that list, so the two show once.
        // A website card that only points at a volunteer gig stays off: gigs are link-only in the app.
        (feed?.events || []).filter(e => e.showInApp !== false && !(e.gigId && !e.isTicketed && !e.hasGuestlist)).forEach(e => byId.set(e.guestlistId || e.id, {
            id: e.guestlistId || e.id, title: e.title, image: e.image, ambientColor: e.ambientColor, day: e.date, time: e.time, venue: e.location, city: e.city,
            category: e.category, ticketed: e.isTicketed, guestlist: e.hasGuestlist, giveawaySlug: e.giveawaySlug,
        }));
        (community || []).filter(i => i.type === 'guestlist' && i.showInApp && i.date).forEach(i => {
            const day = i.date instanceof Date ? format(i.date, 'yyyy-MM-dd') : String(i.date).slice(0, 10);
            // The list's own details win over a copied event card (it has the time).
            byId.set(i.id, { ...(byId.get(i.id) || {}), id: i.id, title: i.title, image: i.image || byId.get(i.id)?.image, ambientColor: i.ambientColor || byId.get(i.id)?.ambientColor, day, time: i.time || byId.get(i.id)?.time, venue: i.venue, city: i.city, guestlist: true });
        });
        // A link-only sale (listed: false) stays off Home, whatever its App home switch says.
        onePerTrip((ticketed || []).filter(e => e.showInApp !== false && isListed(e))).forEach(e => byId.set(e.id, {
            ...(byId.get(e.id) || {}),
            id: e.id, title: e.title, image: e.image || e.poster || null, ambientColor: e.ambientColor, day: e.day, time: e.time, venue: e.venue || e.location,
            city: e.city, category: e.category || e.performanceType, ticketed: true, price: fromPrice(e),
        }));
        const today = format(new Date(), 'yyyy-MM-dd');
        const list = [...byId.values()].filter(e => e.day && e.day >= today).sort((a, b) => String(a.day).localeCompare(String(b.day))).slice(0, 8);
        return { shows: list, loaded: loaded || Boolean(feed) };
    }, [ticketed, loaded, feed, community]);
};


const HomePage = () => {
    const t = useT();
    useDynamicMeta({ page: 'app-home' });
    useAppContent();
    const location = useLocation();
    const authUser = useAppStore(s => s.authUser);
    const profile = useAppStore(s => s.profile);
    const profileLoaded = useAppStore(s => s.profileLoaded);
    const openCampaigns = useAppStore(s => s.openCampaigns);
    const allCampaigns = useLocalizedCampaigns(openCampaigns, { fields: ['title', 'reward', 'description'] });
    const campaignsLoaded = useAppStore(s => s.campaignsLoaded);
    const feed = useLocalizedFeed(useAppStore(s => s.communityFeed));
    const feedLoaded = useAppStore(s => s.communityFeedLoaded);
    const creator = useAppStore(s => s.creatorProfile);
    const { requestSignIn } = useAuthGate();
    const [completeOpen, setCompleteOpen] = useState(false);
    const passes = useAppStore(s => s.passes);
    const upcoming = useMemo(() => passes.filter(isUpcomingPass).sort(bySoonest).slice(0, 6), [passes]);

    const firstName = (profile?.name || authUser?.displayName || '').trim().split(/\s+/)[0];
    // Not while the account sheet is open: what's missing is asked after sign-in, not during it.
    const signingIn = useLegacyStore(s => s.isAuthOpen);
    const missing = authUser && profileLoaded && !signingIn ? missingFields(profile, ONBOARDING_FIELDS) : [];
    // Your city's campaigns and the ones open everywhere (same rule as the Openings tab).
    const city = creatorCity(creator, profile);
    const campaigns = useMemo(() => allCampaigns.filter(c => showsInCity(c, city)), [allCampaigns, city]);
    // Campaigns you're in, wherever they are and open or not, until every required task is approved.
    const mineAll = useMyCampaigns(creator);
    const mineCampaigns = useLocalizedCampaigns(mineAll.map(m => m.campaign), { fields: ['title', 'reward', 'description'] });
    const creatorCampaigns = useMemo(() => {
        const order = { active: 0, applied: 1 };
        const mine = mineAll
            .map((m, i) => ({ ...m, campaign: mineCampaigns[i] || m.campaign }))
            .filter(m => campaignStage(m) !== 'done')
            .sort((a, b) => (order[campaignStage(a)] - order[campaignStage(b)]) || (b.progress.todo - a.progress.todo))
            .map(m => ({ campaign: m.campaign, status: campaignStageLabel(m), progress: m.shortlisted ? m.progress : null }));
        const inIt = new Set(mineAll.map(m => m.campaign.id));
        // Open to you and not applied yet: new ones first, otherwise the feed's order (pinned, then newest).
        const open = campaigns
            .filter(c => !inIt.has(c.id))
            .map(c => ({ campaign: c, isNew: isNewCampaign(c) }))
            .sort((a, b) => Number(b.isNew) - Number(a.isNew));
        return [...mine, ...open].slice(0, 8);
    }, [mineAll, mineCampaigns, campaigns]);
    const { shows, loaded: showsLoaded } = useUpcomingShows();
    // Guestlists live in Upcoming; the community rail is for gigs, giveaways and forms.
    // Giveaways only: guestlists are in Upcoming; gigs and forms are shared as links, never listed.
    const communityItems = useMemo(() => feed.filter(item => item.type === 'giveaway'), [feed]);
    // Creators see campaigns first; everyone else sees what's on first.
    const isCreator = Boolean(creator) || Boolean(profile?.capabilities?.creator);
    const whatsapp = usePublicFeed()?.contact?.whatsappCommunity;

    const next = upcoming[0];
    const nextWhen = next?.event?.date ? new Date(next.event.date) : null;
    const greet = greetingFor({
        name: firstName,
        city: profile?.city || '',
        signedIn: Boolean(authUser),
        nextPass: next ? { title: next.event?.title || next.campaignTitle, when: nextWhen } : null,
    });

    const campaignsSection = (
        <section className="space-y-3">
            <SectionHeader title={t('Creator campaigns')} to={appPath('/creator')} />
            {!campaignsLoaded ? (
                <Rail><CardSkeleton /><CardSkeleton /></Rail>
            ) : creatorCampaigns.length ? (
                <Rail>
                    {creatorCampaigns.map(({ campaign: c, status, progress, isNew }) => (
                        <Card key={c.id} {...campaignCard(c, { applied: Boolean(status), status, progress, isNew, from: location })} />
                    ))}
                </Rail>
            ) : (
                <EmptyState icon={Megaphone} title={t('No open campaigns right now')} message={t('New brand and event campaigns show up here first.')} />
            )}
        </section>
    );

    const upcomingSection = (!showsLoaded || shows.length > 0) && (
        <section className="space-y-3">
            <SectionHeader title={t('Upcoming')} to={appPath('/explore')} />
            {!showsLoaded ? (
                <Rail><CardSkeleton /><CardSkeleton /></Rail>
            ) : (
                <Rail>{shows.map(e => <Card key={e.id} {...showCard(e, { from: location })} />)}</Rail>
            )}
        </section>
    );

    return (
        <PageBody>
            {/* Signed in but missing a verified phone, an email or a name: one banner, after sign-in. */}
            <AccountBanner />

            {/* The greeting: today's date, hello and your name, and one line for right now. */}
            <HeroPanel
                // The daily streak and NB points: beside the greeting, not under its line about the shows (rewards/StreakCard).
                aside={authUser ? <StreakStrip /> : null}
                eyebrow={format(new Date(), 'EEEE, d MMMM')}
                title={greet.name ? <>{greet.hello}, <Sticker subtle>{`${greet.name}.`}</Sticker></> : <>{greet.hello}<span className="text-emerald-600 dark:text-neon-green">.</span></>}
            >
                <p className="text-[16px] text-gray-700 dark:text-zinc-300 lg:text-[18px]">{greet.line}</p>
                {!authUser && (
                    <div className="flex flex-wrap gap-3 pt-1">
                        <Button onClick={() => requestSignIn()}>{t('Sign in')}</Button>
                        <Button variant="secondary" to={appPath('/explore')}>{t('Explore')}</Button>
                    </div>
                )}
            </HeroPanel>

            <JoinPaths />

            {missing.length > 0 && (
                <button
                    type="button"
                    onClick={() => setCompleteOpen(true)}
                    className="flex w-full items-center gap-4 rounded-3xl border border-emerald-500/20 bg-emerald-500/[0.07] p-4 text-left transition-colors active:bg-emerald-500/[0.12] dark:border-neon-green/20 dark:bg-neon-green/[0.06]"
                >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-700 dark:bg-neon-green/15 dark:text-neon-green">
                        <UserRoundPen size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold">{t('Finish your profile')}</span>
                        <span className="block text-[13px] text-gray-600 dark:text-zinc-400">
                            {t('Add your {fields} once for every pass and application.', { fields: missing.map(f => fieldLabel(f).toLowerCase().replace(/^your /, '')).reduce((a, b) => t('{a} and {b}', { a, b })) })}
                        </span>
                    </span>
                </button>
            )}

            {upcoming.length > 0 && (
                <section className="space-y-3">
                    <SectionHeader title={upcoming.length === 1 ? t('Your pass') : t('Your passes')} />
                    <Rail>{upcoming.map(pass => <PassTicket key={pass.ref} pass={pass} from={location} />)}</Rail>
                </section>
            )}

            {isCreator ? <>{campaignsSection}{upcomingSection}</> : <>{upcomingSection}{campaignsSection}</>}

            {(!feedLoaded || communityItems.length > 0) && (
                <section className="space-y-3">
                    <SectionHeader title={t('Giveaways')} to={`${appPath('/explore')}?type=giveaway`} />
                    {!feedLoaded ? (
                        <Rail><CardSkeleton /><CardSkeleton /></Rail>
                    ) : (
                        <Rail>{communityItems.slice(0, 6).map(item => <Card key={item.key} {...feedCard(item, { from: location })} />)}</Rail>
                    )}
                </section>
            )}

            {isPresent(whatsapp) && (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={cn('flex items-center gap-4 rounded-[1.75rem] p-4', GLASS)}>
                    <WhatsAppBadge size={44} />
                    <span className="min-w-0 flex-1">
                        <span className="block font-heading text-[16px] font-extrabold tracking-[-0.02em]">{t('The Newbi WhatsApp community')}</span>
                        <span className="block text-[13px] text-gray-600 dark:text-zinc-400">{t('First word on drops, guestlists and giveaways.')}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-gray-400" />
                </a>
            )}

            <CompleteProfileSheet
                open={completeOpen}
                onClose={() => setCompleteOpen(false)}
                required={ONBOARDING_FIELDS}
                title={t('Finish your profile')}
            />
        </PageBody>
    );
};

export default HomePage;
