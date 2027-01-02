import { useMemo } from 'react';
import { useAppStore } from '../../lib/store/appStore';
import { useStableLocation } from '../../hooks/useStableLocation';
import { useAppContent } from '../useAppContent';
import { useHomeItems } from '../home/useHomeItems';
import { ticketRows } from '../home/homeRows';
import { useMyShows } from '../shows/useShowListings';
import { usePicks } from '../picks/usePicks';
import { useNearCity } from '../explore/useNearCity';
import { fromFeed } from '../explore/exploreItems';
import { creatorCity, matchesCollege, showsInCity } from '../creator/useCreatorData';
import { tasteFrom } from '../../lib/taste';
import { ALL_CITIES } from '../../lib/cityGeo';
import { campaignThings, campusThings } from './askThings';
import { useBrief } from './useBrief';

/*
 * Everything Ask Newbi can answer from, read while the sheet is open:
 *   things   what it can show: Home's shows, trips and guestlists, giveaways, and the open
 *            campaigns and Campus things this person can see
 *   taste    what they like (their picks, tickets, shows they're going to, what they've opened)
 *   brief    what is waiting on them (./useBrief)
 * All of it is already in the app for Home and Explore; nothing new is loaded for the chat.
 */
export const useAskData = () => {
    const location = useStableLocation();
    useAppContent();
    const authUser = useAppStore(s => s.authUser);
    const profile = useAppStore(s => s.profile);
    const creator = useAppStore(s => s.creatorProfile);
    const passes = useAppStore(s => s.passes);
    const allCampaigns = useAppStore(s => s.openCampaigns);
    const feed = useAppStore(s => s.communityFeed);
    const { items, loaded } = useHomeItems(location);
    const goingIds = useMyShows();
    const { picks, taste: learned } = usePicks();
    const near = useNearCity(picks?.city || profile?.city || '');
    const brief = useBrief(true);
    const { mineAll, outreach, campusHome, isCreator, isStudent } = brief;

    const going = useMemo(() => items.filter(i => goingIds.some(id => i.key === `listing:${id}`)), [items, goingIds]);
    const taste = useMemo(() => tasteFrom({ picks, passes, going, learned }), [picks, passes, going, learned]);
    const tickets = useMemo(() => ticketRows({ passes, going }), [passes, going]);

    const city = near.city || profile?.city || '';
    const campaigns = useMemo(() => {
        const mine = creatorCity(creator, profile) || city;
        const inIt = new Set([...mineAll.map(m => m.campaign.id), ...outreach.map(o => o.campaignId)]);
        return campaignThings((allCampaigns || []).filter(c => showsInCity(c, mine) && matchesCollege(c, creator, profile)), { creator, profile, city: mine, inIt, from: location });
    }, [allCampaigns, mineAll, outreach, creator, profile, city, location]);
    const campus = useMemo(() => campusThings(campusHome), [campusHome]);

    const things = useMemo(() => {
        const have = new Set(items.map(i => i.key));
        // Giveaways aren't on Home's list; they are ours, like guestlists.
        const giveaways = (feed || []).filter(i => i.type === 'giveaway' && i.key && !have.has(i.key)).map(i => ({ ...fromFeed(i, location), ours: true }));
        // What they already hold a ticket for isn't suggested again.
        const held = new Set(tickets.filter(r => r.pass).map(r => String(r.title || '').toLowerCase()));
        return [...items.filter(i => i.to && !held.has(String(i.title || '').toLowerCase())), ...giveaways, ...campaigns, ...campus];
    }, [items, feed, campaigns, campus, tickets, location]);

    const cities = useMemo(() => [...new Set([...ALL_CITIES, ...things.map(x => x.heldIn || x.city).filter(Boolean)])], [things]);
    const roles = useMemo(() => [isCreator && 'creator', isStudent && 'student'].filter(Boolean), [isCreator, isStudent]);
    const name = (profile?.name || authUser?.displayName || '').trim().split(/\s+/)[0] || '';
    const photo = profile?.photoURL || authUser?.photoURL || null;

    return { things, loaded, taste, city, near, cities, roles, picks, learned, tickets, going, brief, name, photo, signedIn: Boolean(authUser), location };
};
