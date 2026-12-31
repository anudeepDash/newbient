import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStableLocation } from '../../hooks/useStableLocation';
import { format } from 'date-fns';
import Megaphone from '../../icons/megaphone';
import ChevronRight from '../../icons/chevron-right';
import Sticker from '../../components/brand/Sticker';
import { usePublicFeed } from '../usePublicFeed';
import { greetingFor } from './greeting';
import { useAppStore, useCapability } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { Card, Button, WhatsAppBadge } from '../../components/app';
import { appPath } from '../host';
import { useAuthGate } from '../auth/AuthGate';
import { missingFields } from '../profile/requirements';
import CompleteProfileSheet from '../profile/CompleteProfileSheet';
import AccountBanner from '../auth/AccountBanner';
import JoinPaths from './JoinPaths';
import StreakStrip from '../rewards/StreakCard';
import { useAppContent } from '../useAppContent';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { campaignCard, feedCard, isNewCampaign } from '../cards';
import { useMyShows } from '../shows/useShowListings';
import { usePicks } from '../picks/usePicks';
import { useNearCity } from '../explore/useNearCity';
import { genresOf, pickFeatured } from '../explore/exploreItems';
import { PosterGrid } from '../explore/Listing';
import { useHomeItems } from '../home/useHomeItems';
import { campaignRows, leadFor, movesFor, ticketRows, weekDays } from '../home/homeRows';
import Spotlight, { SpotlightSkeleton } from '../home/Spotlight';
import WeekStrip from '../home/WeekStrip';
import YourMove from '../home/YourMove';
import { useTripBookings } from '../home/useTripBookings';
import { hasCreatorGender } from '../../lib/creator/options';
import { YourCampaigns, YourTickets } from '../home/Yours';
import ForYou, { Why } from '../home/ForYou';
import LearnBanner from '../home/LearnBanner';
import CampusBanner from '../campus/CampusBanner';
import CampusLead from '../campus/CampusLead';
import HomeCampus from '../campus/HomeCampus';
import { campusOnHome, todayIST } from '../campus/campusRows';
import { useCampusHome, useCampusBrands } from '../campus/useCampus';
import WeekendCard from '../picks/WeekendCard';
import { hasTaste, rankCampaigns, rankOursFirst, tasteFrom } from '../../lib/taste';
import { isNear } from '../../lib/cityGeo';
import { PageBody } from './PageHeader';
import { SectionHeader, Rail, CardSkeleton, EmptyState, HeroPanel, GLASS } from './parts';
import { cn, getCampaignSpotsInfo } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { useT } from '../../i18n';
import { creatorCity, matchesCollege, showsInCity, useMyCampaigns } from '../creator/useCreatorData';
import { useOutreachMine } from '../creator/home/useOutreachMine';

/*
 * Home is about you. Top to bottom:
 *   a line of greeting with the daily streak and points beside it
 *   the lead: one big thing, whatever matters most now (home/Spotlight): a ticket for
 *   today or tomorrow, else a task that's due, else the show that fits you best
 *   Your move (home/YourMove): money left to pay, tasks, details still needed, each one tap
 *   this week, day by day (home/WeekStrip)
 *   the rest of what's yours: your tickets and shows you're going to, and the campaigns
 *   waiting on us (home/Yours)
 *   creators: open campaigns, best fit first (niche, city, new)
 *   For you: shows ranked by what you like, each with the reason (home/ForYou, lib/taste)
 *   the weekend note on WhatsApp in one tap, until it's on
 *   Featured: shows sold elsewhere that the team pinned, and paid placements, which say so
 *   Coming up: the rest near you, and everything of ours, as small posters · giveaways
 * A verified student gets Campus too, by how much it matters: the lead when it can't wait, up to
 *   three cards in Your move, and a row of student prices and shows (campus/HomeCampus).
 *   everyone else: creator campaigns · the ways in · kinds of show to browse · WhatsApp.
 * Our own (ticket sales, Ghumi Ghumi trips, guestlists) come first in every list and say
 * Featured; shows sold on other apps follow (owner, 2026-12-31).
 * A thing shows once: what's in one section is left out of the ones below it.
 * Home only points into the tabs; each thing lives in one tab (Explore, Creator, You).
 */

// Phone, email and name are asked by the account banner (auth/AccountBanner) above.
const ONBOARDING_FIELDS = ['city'];
const RAIL_MAX = 6;

const HomePage = () => {
    const t = useT();
    useDynamicMeta({ page: 'app-home' });
    useAppContent();
    const location = useStableLocation();
    const authUser = useAppStore(s => s.authUser);
    const profile = useAppStore(s => s.profile);
    const profileLoaded = useAppStore(s => s.profileLoaded);
    const allCampaigns = useAppStore(s => s.openCampaigns);
    const campaignsLoaded = useAppStore(s => s.campaignsLoaded);
    const feed = useAppStore(s => s.communityFeed);
    const feedLoaded = useAppStore(s => s.communityFeedLoaded);
    const creator = useAppStore(s => s.creatorProfile);
    const { requestSignIn } = useAuthGate();
    const [completeOpen, setCompleteOpen] = useState(false);
    const passes = useAppStore(s => s.passes);

    const firstName = (profile?.name || authUser?.displayName || '').trim().split(/\s+/)[0];
    // Not while the account sheet is open: what's missing is asked after sign-in, not during it.
    const signingIn = useLegacyStore(s => s.isAuthOpen);
    const missing = authUser && profileLoaded && !signingIn ? missingFields(profile, ONBOARDING_FIELDS) : [];
    const isCreator = Boolean(creator) || Boolean(profile?.capabilities?.creator);

    // ── Shows ──
    const { items, loaded: itemsLoaded } = useHomeItems(location);
    const goingIds = useMyShows();
    const { picks, taste: log, ready: picksReady } = usePicks();
    const near = useNearCity(picks?.city || profile?.city || '');
    // As it was when Home opened: a show opened over Home doesn't shuffle the cards behind it.
    const learned = useMemo(() => log, [authUser?.uid, Boolean(log), Object.keys(log?.tags || {}).length === 0]); // eslint-disable-line
    const going = useMemo(() => items.filter(i => goingIds.some(id => i.key === `listing:${id}`)), [items, goingIds]);
    const taste = useMemo(() => tasteFrom({ picks, passes, going, learned }), [picks, passes, going, learned]);
    const tickets = useMemo(() => ticketRows({ passes, going }), [passes, going]);
    const { ranked, featured, comingUp, week } = useMemo(() => {
        // What you're already going to is under Your tickets.
        const have = new Set(tickets.map(r => String(r.title || '').toLowerCase()));
        const left = items.filter(i => !have.has(i.title.toLowerCase()));
        // Ours lead every list here, so only shows sold elsewhere have a row of their own for pinned and paid ones.
        const isLead = i => !i.ours && (i.featured || i.promoted);
        const best = rankOursFirst(left.filter(i => i.to && !isLead(i)), { taste, city: near.city, max: RAIL_MAX + 3 });
        const shown = new Set(best.map(r => r.item.key));
        const nearby = i => !near.city || !i.city || isNear(i.city, near.city);
        const rest = left.filter(i => !shown.has(i.key) && !isLead(i) && (i.ours || nearby(i)));
        return {
            ranked: best,
            featured: pickFeatured(left.filter(isLead), RAIL_MAX),
            comingUp: [...rest.filter(i => i.ours), ...rest.filter(i => !i.ours)].slice(0, 4),
            week: items.filter(i => i.to && nearby(i)),
        };
    }, [items, tickets, taste, near.city]);
    const giveaways = useMemo(() => {
        const list = feed.filter(item => item.type === 'giveaway');
        const close = i => !near.city || !i.city || isNear(i.city, near.city);
        return [...list.filter(close), ...list.filter(i => !close(i))].slice(0, RAIL_MAX);
    }, [feed, near.city]);

    // ── Campaigns ──
    // Campaigns you're in, wherever they are and open or not, until every required task is approved.
    const mineAll = useMyCampaigns(creator);
    const outreach = useOutreachMine(isCreator);
    const myCampaigns = useMemo(() => campaignRows({ mine: mineAll, outreach }), [mineAll, outreach]);
    const tasksWaiting = myCampaigns.reduce((n, r) => n + r.tasks, 0);
    // Open to you (your city and college, same rule as the Openings tab) and not applied yet, best fit first.
    const city = creatorCity(creator, profile);
    const openings = useMemo(() => {
        const inIt = new Set([...mineAll.map(m => m.campaign.id), ...outreach.map(o => o.campaignId)]);
        return rankCampaigns(
            allCampaigns.filter(c => !inIt.has(c.id) && showsInCity(c, city) && matchesCollege(c, creator, profile)),
            { creator, city, isNew: isNewCampaign, isFull: c => getCampaignSpotsInfo(c, []).isFull },
        ).slice(0, RAIL_MAX);
    }, [allCampaigns, mineAll, outreach, creator, profile, city]);
    const whatsapp = usePublicFeed()?.contact?.whatsappCommunity;

    // ── What leads ──
    const isStudent = useCapability('campus');
    const { home: campusHome, error: campusError } = useCampusHome();
    const campusBrands = useCampusBrands();
    const campus = useMemo(() => (campusHome ? campusOnHome({ ...campusHome, brands: campusBrands, today: todayIST() }) : null), [campusHome, campusBrands]);
    // A student's own things can lead, so a show waits until Campus has answered.
    const settled = itemsLoaded && (picksReady || !authUser) && (!isStudent || Boolean(campusHome || campusError));
    const lead = useMemo(() => leadFor({ tickets, campaigns: myCampaigns, campus: campus?.lead, ranked }), [tickets, myCampaigns, campus, ranked]);
    const forYou = (lead?.kind === 'show' ? ranked.filter(r => !lead.pool.includes(r)) : ranked).slice(0, RAIL_MAX);
    const otherTickets = lead?.kind === 'ticket' ? tickets.filter(r => r.key !== lead.row.key) : tickets;
    // What's waiting on you is in Your move; the campaigns list keeps the ones waiting on us.
    const otherCampaigns = myCampaigns.filter(r => r.turn === 'wait' || r.turn === 'applied');
    const trips = useTripBookings(passes);
    const askGender = Boolean(creator) && !hasCreatorGender(creator) && !['rejected', 'suspended'].includes(creator.profileStatus);
    const moves = useMemo(() => movesFor({ trips, campaigns: myCampaigns, campus: campus?.moves, lead, needsCity: missing.length > 0, needsGender: askGender }), [trips, myCampaigns, campus, lead, missing.length, askGender]);
    const days = useMemo(() => weekDays({ tickets, campaigns: myCampaigns, items: week }), [tickets, myCampaigns, week]);
    // Kinds of show to browse: theirs first, then the busiest.
    const genres = useMemo(() => genresOf(items).filter(g => g !== 'Other').sort((a, b) => (taste[`type:${b}`]?.weight || 0) - (taste[`type:${a}`]?.weight || 0)).slice(0, 8), [items, taste]);

    const next = tickets.find(r => r.pass?.status === 'issued')?.pass;
    const greet = greetingFor({
        name: firstName,
        city: profile?.city || '',
        signedIn: Boolean(authUser),
        // The lead already says it, so the greeting doesn't say it again.
        nextPass: lead?.kind !== 'ticket' && next?.event?.date ? { title: next.event.title || next.campaignTitle, when: new Date(next.event.date) } : null,
        tasks: lead?.kind === 'task' ? 0 : tasksWaiting,
    });

    const whyCampaign = reason => (reason === 'niche' ? t('Fits your niche') : reason === 'city' ? t('In your city') : null);
    // Everyone else sees campaigns only when there are some.
    const campaignsSection = (isCreator || openings.length > 0) && (
        <section className="space-y-3">
            <SectionHeader title={isCreator ? t('Campaigns for you') : t('Creator campaigns')} to={appPath('/creator')} />
            {!campaignsLoaded ? (
                <Rail><CardSkeleton /><CardSkeleton /></Rail>
            ) : openings.length ? (
                <Rail>
                    {openings.map(({ campaign: c, isNew, reason }) => {
                        const why = isCreator ? whyCampaign(reason) : null;
                        return <Card key={c.id} {...campaignCard(c, { isNew, from: location })}>{why && <Why>{why}</Why>}</Card>;
                    })}
                </Rail>
            ) : (
                <EmptyState icon={Megaphone} title={t('No new campaigns right now')} message={t('New brand and event campaigns show up here first.')} />
            )}
        </section>
    );
    const cards = (title, list, to) => list.length > 0 && (
        <section className="space-y-3">
            <SectionHeader title={title} to={to} />
            <Rail>{list.map(i => <Card key={i.key} {...i.card} />)}</Rail>
        </section>
    );
    const forYouTitle = hasTaste(taste) ? t('For you') : near.city && forYou.some(r => r.item.city && isNear(r.item.city, near.city)) ? t('Near {city}', { city: near.city }) : t('Worth a look');
    const both = otherTickets.length > 0 && otherCampaigns.length > 0;

    return (
        <PageBody>
            {/* Signed in but missing a verified phone, an email or a name: one banner, after sign-in. */}
            <AccountBanner />

            {authUser ? (
                // One line of hello, with the streak and points beside it: what's below is the point of the page.
                <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div className="min-w-0">
                        <h1 className="font-heading text-[30px] font-extrabold leading-[1.04] tracking-[-0.035em] sm:text-[36px] lg:text-[46px]">
                            {greet.hello}{greet.name ? <>, <Sticker subtle>{`${greet.name}.`}</Sticker></> : '.'}
                        </h1>
                        <p className="mt-1.5 text-[15px] text-gray-600 dark:text-zinc-400 lg:text-[17px]">{greet.line}</p>
                    </div>
                    <StreakStrip compact />
                </header>
            ) : (
                <HeroPanel
                    eyebrow={format(new Date(), 'EEEE, d MMMM')}
                    title={<>{greet.hello}<span className="text-emerald-600 dark:text-neon-green">.</span></>}
                >
                    <p className="text-[16px] text-gray-700 dark:text-zinc-300 lg:text-[18px]">{greet.line}</p>
                    <div className="flex flex-wrap gap-3 pt-1">
                        <Button onClick={() => requestSignIn()}>{t('Sign in')}</Button>
                        <Button variant="secondary" to={appPath('/explore')}>{t('Explore')}</Button>
                    </div>
                </HeroPanel>
            )}

            {/* A show leads only once the lists and your picks are in, so it doesn't change under you. */}
            {lead?.kind === 'campus' ? <CampusLead lead={lead.lead} /> : lead && (settled || lead.kind !== 'show') ? <Spotlight lead={lead} near={near.city} /> : !settled && <SpotlightSkeleton />}
            <YourMove moves={moves} onCity={() => setCompleteOpen(true)} />
            <WeekStrip days={days} city={near.city} loading={!settled} />

            {!authUser && <JoinPaths />}

            {(otherTickets.length > 0 || otherCampaigns.length > 0) && (
                <div className={cn('grid grid-cols-1 gap-8 lg:items-start lg:gap-6', both && 'lg:grid-cols-2')}>
                    <YourTickets rows={otherTickets} more={lead?.kind === 'ticket'} />
                    <YourCampaigns rows={otherCampaigns} more={myCampaigns.length > otherCampaigns.length} />
                </div>
            )}

            <CampusBanner />
            {campusHome && <HomeCampus home={campusHome} items={items} city={near.city} />}

            {isCreator && campaignsSection}

            <ForYou title={forYouTitle} ranked={settled ? forYou : []} loaded={settled} invite={Boolean(authUser && picks && !picks.types?.length)} />
            {authUser && <WeekendCard city={near.city} />}
            {settled && cards(t('Featured'), featured, appPath('/explore'))}
            {settled && comingUp.length > 0 && (
                <section className="space-y-3">
                    <SectionHeader title={t('Coming up')} to={`${appPath('/explore')}?view=all`} />
                    <PosterGrid items={comingUp} />
                </section>
            )}

            {(!feedLoaded || giveaways.length > 0) && (
                <section className="space-y-3">
                    <SectionHeader title={t('Giveaways')} to={`${appPath('/explore')}?type=giveaway`} />
                    {!feedLoaded ? (
                        <Rail><CardSkeleton /><CardSkeleton /></Rail>
                    ) : (
                        <Rail>{giveaways.map(item => <Card key={item.key} {...feedCard(item, { from: location })} />)}</Rail>
                    )}
                </section>
            )}

            {!isCreator && campaignsSection}

            {authUser && <JoinPaths />}

            {genres.length > 0 && (
                <section className="space-y-3">
                    <SectionHeader title={t('Find something else')} />
                    <div className="flex flex-wrap gap-2">
                        {genres.map(g => (
                            <Link key={g} to={`${appPath('/explore')}?genre=${encodeURIComponent(g)}`} className="flex h-11 items-center rounded-full bg-black/[0.05] px-4 text-[15px] font-semibold transition-transform active:scale-[0.97] dark:bg-white/[0.08]">{t(g)}</Link>
                        ))}
                    </div>
                </section>
            )}

            {/* Not beside the weekend note's card: one WhatsApp thing at a time. */}
            {isPresent(whatsapp) && (!authUser || picks?.note) && (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={cn('flex items-center gap-4 rounded-[1.75rem] p-4', GLASS)}>
                    <WhatsAppBadge size={44} />
                    <span className="min-w-0 flex-1">
                        <span className="block font-heading text-[16px] font-extrabold tracking-[-0.02em]">{t('The Newbi WhatsApp community')}</span>
                        <span className="block text-[13px] text-gray-600 dark:text-zinc-400">{t('First word on drops, guestlists and giveaways.')}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-gray-400" />
                </a>
            )}

            <LearnBanner />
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
