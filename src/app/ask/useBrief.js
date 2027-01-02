import { useMemo } from 'react';
import { useAppStore, hasCapability } from '../../lib/store/appStore';
import { useMyCampaigns } from '../creator/useCreatorData';
import { useOutreachMine } from '../creator/home/useOutreachMine';
import { useCampusHome, useCampusBrands } from '../campus/useCampus';
import { campusOnHome, todayIST } from '../campus/campusRows';
import { useTripBookings } from '../home/useTripBookings';
import { campaignRows, movesFor } from '../home/homeRows';

/*
 * What is waiting on the signed-in person, the same list as Home's "Your move":
 * money left on a trip, a task sent back, a task to send, where to pay them,
 * travellers' details, and a student's Campus tasks. Read from their own account
 * and never sent to the AI. Ask Newbi's button counts it and the sheet opens on it.
 */
export const useBrief = (enabled = true) => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const creator = useAppStore(s => s.creatorProfile);
    const passes = useAppStore(s => s.passes);
    const isCreator = useAppStore(s => hasCapability(s, 'creator'));
    const isStudent = useAppStore(s => hasCapability(s, 'campus'));
    const on = Boolean(uid && enabled);
    const mineAll = useMyCampaigns(on ? creator : null);
    const outreach = useOutreachMine(on && isCreator);
    const myCampaigns = useMemo(() => campaignRows({ mine: mineAll, outreach }), [mineAll, outreach]);
    const { home: campusHome } = useCampusHome(on);
    const brands = useCampusBrands();
    const campus = useMemo(() => (campusHome ? campusOnHome({ ...campusHome, brands, today: todayIST() }) : null), [campusHome, brands]);
    const trips = useTripBookings(on ? passes : NONE);
    // A lead on Home is just the first of these here: nothing is left out.
    const moves = useMemo(() => {
        if (!on) return NONE;
        const lead = campus?.lead?.kind === 'task'
            ? [{ key: `campus:${campus.lead.task.id}`, kind: 'campusTask', rank: 2.5, title: campus.lead.task.title, points: campus.lead.task.points, extra: campus.lead.task.extra, day: campus.lead.task.ends, again: campus.lead.task.mine?.status === 'again', path: `/campus?task=${encodeURIComponent(campus.lead.task.id)}`, due: null }]
            : campus?.lead?.kind === 'program'
                ? [{ key: `campus:${campus.lead.program.id}`, kind: 'campusBrand', rank: 4.5, title: campus.lead.program.brand, gets: campus.lead.program.gets, day: campus.lead.program.closes, path: `/campus?brand=${encodeURIComponent(campus.lead.program.id)}`, due: null }]
                : [];
        const all = movesFor({ trips, campaigns: myCampaigns, campus: [...lead, ...(campus?.moves || [])], lead: null });
        const seen = new Set();
        return all.filter(m => !seen.has(m.key) && seen.add(m.key));
    }, [on, trips, myCampaigns, campus]);
    return { moves, myCampaigns, mineAll, outreach, campusHome, isCreator, isStudent, signedIn: Boolean(uid) };
};

const NONE = [];

/* Which of the waiting things they've already been shown in the chat, so the button only counts new ones. */
const KEY = 'nb-ask-seen';
export const seenMoves = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return new Set(); } };
export const markSeen = (moves) => { try { localStorage.setItem(KEY, JSON.stringify(moves.map(m => m.key).slice(0, 60))); } catch { /* private mode */ } };
