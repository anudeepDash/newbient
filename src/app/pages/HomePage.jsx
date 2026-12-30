import React, { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { format } from 'date-fns';
import UserRoundPen from '../../icons/user-round-pen';
import Megaphone from '../../icons/megaphone';
import ChevronRight from '../../icons/chevron-right';
import Sticker from '../../components/brand/Sticker';
import { usePublicFeed } from '../usePublicFeed';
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
import { campaignCard, feedCard, isNewCampaign } from '../cards';
import { useMyShows } from '../shows/useShowListings';
import { usePicks } from '../picks/usePicks';
import { useNearCity } from '../explore/useNearCity';
import { pickFeatured } from '../explore/exploreItems';
import { useHomeItems } from '../home/useHomeItems';
import { campaignRows, ticketRows } from '../home/homeRows';
import { YourCampaigns, YourTickets } from '../home/Yours';
import ForYou, { Why } from '../home/ForYou';
import LearnBanner from '../home/LearnBanner';
import WeekendCard from '../picks/WeekendCard';
import { hasTaste, rankCampaigns, rankForYou, tasteFrom } from '../../lib/taste';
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
 *   a greeting (your ticket when it's close, else your tasks, else a line for the day)
 *   with the daily streak and points beside it · finish your profile
 *   what's yours: your tickets and shows you're going to, and your campaigns with
 *   whose move it is (home/Yours)
 *   creators: open campaigns, best fit first (niche, city, new)
 *   For you: shows ranked by what you like, each with the reason (home/ForYou, lib/taste)
 *   the weekend note on WhatsApp in one tap, until it's on
 *   Featured: what the team pinned, and paid placements, which say so
 *   Coming up: the rest near you, and everything of ours · giveaways
 *   everyone else: creator campaigns · the ways in (first when signed out) · WhatsApp.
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
    const location = useLocation();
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
    const { picks, taste: log } = usePicks();
    const near = useNearCity(picks?.city || profile?.city || '');
    // As it was when Home opened: a show opened over Home doesn't shuffle the cards behind it.
    const learned = useMemo(() => log, [authUser?.uid, Boolean(log), Object.keys(log?.tags || {}).length === 0]); // eslint-disable-line
    const going = useMemo(() => items.filter(i => goingIds.some(id => i.key === `listing:${id}`)), [items, goingIds]);
    const taste = useMemo(() => tasteFrom({ picks, passes, going, learned }), [picks, passes, going, learned]);
    const tickets = useMemo(() => ticketRows({ passes, going }), [passes, going]);
    const { forYou, featured, comingUp } = useMemo(() => {
        // What you're already going to is under Your tickets.
        const have = new Set(tickets.map(r => String(r.title || '').toLowerCase()));
        const left = items.filter(i => !have.has(i.title.toLowerCase()));
        const isLead = i => i.featured || i.promoted;
        const best = rankForYou(left.filter(i => i.to && !isLead(i)), { taste, city: near.city, max: RAIL_MAX });
        const shown = new Set(best.map(r => r.item.key));
        const nearby = i => !near.city || !i.city || isNear(i.city, near.city);
        const rest = left.filter(i => !shown.has(i.key) && !isLead(i) && (i.ours || nearby(i)));
        return {
            forYou: best,
            featured: pickFeatured(left.filter(isLead), RAIL_MAX),
            comingUp: [...rest.filter(nearby), ...rest.filter(i => !nearby(i))].slice(0, RAIL_MAX),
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

    const next = tickets.find(r => r.pass?.status === 'issued')?.pass;
    const greet = greetingFor({
        name: firstName,
        city: profile?.city || '',
        signedIn: Boolean(authUser),
        nextPass: next?.event?.date ? { title: next.event.title || next.campaignTitle, when: new Date(next.event.date) } : null,
        tasks: tasksWaiting,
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
    const both = tickets.length > 0 && myCampaigns.length > 0;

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

            {!authUser && <JoinPaths />}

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

            {(tickets.length > 0 || myCampaigns.length > 0) && (
                <div className={cn('grid grid-cols-1 gap-8 lg:items-start lg:gap-6', both && 'lg:grid-cols-2')}>
                    <YourTickets rows={tickets} />
                    <YourCampaigns rows={myCampaigns} />
                </div>
            )}

            {isCreator && campaignsSection}

            <ForYou title={forYouTitle} ranked={forYou} loaded={itemsLoaded} invite={Boolean(authUser && picks && !picks.types?.length)} />
            {authUser && <WeekendCard city={near.city} />}
            {cards(t('Featured'), featured, appPath('/explore'))}
            {cards(t('Coming up'), comingUp, appPath('/explore'))}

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
