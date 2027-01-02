import { CAMPUS_LIVE } from '../lib/campus';
import { lazy } from 'react';
import House from '../icons/house';
import Compass from '../icons/compass';
import Zap from '../icons/zap';
import GraduationCap from '../icons/graduation-cap';
import CircleUserRound from '../icons/circle-user-round';

/*
 * The app's modules. The shell builds its tabs and routes from this list, so a
 * new module (Campus) is added here without touching the shell.
 *
 *   id          stable key
 *   path        mount path inside the app ('/' for Home)
 *   tab         { label, icon, lockedLabel? } for the bottom bar / left rail
 *   capability  users/{uid}.capabilities key needed to use it. Without it the
 *               tab still shows (with lockedLabel) when `showLocked` is set,
 *               so people can discover it; otherwise it's hidden.
 *   launched    false keeps the module out of the shell entirely
 *   routes      [{ path, Component }] relative to `path`; a path starting with
 *               '/' is from the app root (the campaign page is /c/:id)
 *   aliases     other root paths that belong to the module (tab highlight)
 *   onboarding  profile fields this module's main flow needs (requirements.js)
 *
 * Four tabs, by what people come to do: Home (today), Explore (what's on:
 * shows with tickets, guestlists, giveaways, forms), Creator (campaigns) and
 * You (your passes, points and profile). Explore took over the Tickets and
 * Community tabs; their detail pages keep their paths (/tickets/:id,
 * /community/g/:id, /community/giveaways/:slug) so shared links still work,
 * and /tickets and /community redirect to Explore (redirects.jsx).
 * Volunteer gigs aren't listed: each opens from its own link, /gig/:id.
 */

const HomePage = lazy(() => import('./pages/HomePage'));
const ExplorePage = lazy(() => import('./pages/ExplorePage'));
const CreatorHome = lazy(() => import('./creator/home/CreatorHome'));
const CreatorApplyPage = lazy(() => import('./creator/apply/CreatorApplyPage'));
const CampaignPage = lazy(() => import('./creator/campaign/CampaignPage'));
const EventPage = lazy(() => import('./tickets/EventPage'));
const ShowPage = lazy(() => import('./shows/ShowPage'));
const ArtistsPage = lazy(() => import('./artists/ArtistsPage'));
const ArtistPage = lazy(() => import('./artists/ArtistPage'));
const PlanPage = lazy(() => import('./plan/PlanPage'));
const SavedPlanPage = lazy(() => import('./plan/SavedPlanPage'));
const SquadPage = lazy(() => import('./squads/SquadPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const GuestlistPage = lazy(() => import('./community/GuestlistPage'));
const GiveawayPage = lazy(() => import('./community/GiveawayPage'));
const FormPage = lazy(() => import('./community/FormPage'));
const PassPage = lazy(() => import('./passes/PassPage'));
const TicketLinkPage = lazy(() => import('./passes/TicketLinkPage'));
const CampaignApplyPage = lazy(() => import('./creator/campaign/apply/CampaignApplyPage'));
const BriefPage = lazy(() => import('./creator/campaign/BriefPage'));
const DeliverablesPage = lazy(() => import('./creator/campaign/apply/DeliverablesPage'));
const FeedbackPage = lazy(() => import('./creator/campaign/feedback/FeedbackPage'));
const PayoutDetailsPage = lazy(() => import('./creator/campaign/payout/PayoutDetailsPage'));
const PayoutFormPage = lazy(() => import('./creator/campaign/payout/PayoutFormPage'));
const PayPage = lazy(() => import('./tickets/PayPage'));
const CampusPage = lazy(() => import('./campus/CampusPage'));
const CampusApplyPage = lazy(() => import('./campus/ApplyPage'));
const CampusVerifyPage = lazy(() => import('./campus/VerifyPage'));
const CampusReachPage = lazy(() => import('./campus/ReachPage'));
const CampusBadgesPage = lazy(() => import('./campus/BadgesPage'));
const CampusCertificatePage = lazy(() => import('./campus/CertificatePage'));
const GigLinkPage = lazy(() => import('./community/GigLinkPage'));
const GuidePage = lazy(() => import('./guide/GuidePage'));

/*
 * Downloads the pages people go to next, once this one has settled, so a tap opens them
 * straight away. Not on a slow connection or with data saving on.
 */
let warmed = false;
export const warmPages = () => {
    const net = typeof navigator !== 'undefined' ? navigator.connection : null;
    if (warmed || net?.saveData || /2g/.test(net?.effectiveType || '')) return;
    warmed = true;
    const pages = [() => import('./pages/ExplorePage'), () => import('./pages/HomePage'), () => import('./shows/ShowPage'), () => import('./tickets/EventPage'), () => import('./pages/ProfilePage'), () => import('./creator/home/CreatorHome'), () => import('./passes/PassPage')];
    // One after another, so they never crowd out pictures.
    pages.reduce((p, load) => p.then(() => load().catch(() => {})), Promise.resolve());
};

export const APP_MODULES = [
    {
        id: 'home',
        path: '/',
        tab: { label: 'Home', icon: House },
        capability: null,
        launched: true,
        routes: [{ path: '', Component: HomePage }],
        onboarding: [],
    },
    {
        id: 'explore',
        path: '/explore',
        tab: { label: 'Explore', icon: Compass },
        capability: null,
        launched: true,
        routes: [
            { path: '', Component: ExplorePage },
            // Detail pages keep their old paths (shared links, og previews in vercel.json).
            { path: '/tickets/:id', Component: EventPage },
            // A show whose tickets are sold on another app.
            { path: '/shows/:id', Component: ShowPage },
            // The artists who play here, and one artist's own page.
            { path: '/artists', Component: ArtistsPage },
            { path: '/artists/:key', Component: ArtistPage },
            // A squad's link, for a group chat.
            { path: '/s/:code', Component: SquadPage },
            // A plan from Ask Newbi, shared as a link.
            { path: '/plan/:code', Component: PlanPage },
            // A plan people made and share: its stops can change, and friends say they're in.
            { path: '/plans/:code', Component: SavedPlanPage },
            { path: '/community/g/:id', Component: GuestlistPage },
            { path: '/community/giveaways/:slug', Component: GiveawayPage },
        ],
        aliases: ['/tickets', '/community', '/shows', '/s', '/plan', '/plans', '/artists'],
        onboarding: ['name'],
    },
    {
        id: 'creator',
        path: '/creator',
        tab: { label: 'Creator', icon: Zap },
        capability: 'creator',
        showLocked: true,
        launched: true,
        routes: [
            { path: '', Component: CreatorHome },
            { path: 'deliverables', Component: CreatorHome },
            { path: 'referrals', Component: CreatorHome },
            { path: 'badges', Component: CreatorHome },
            { path: 'profile', Component: CreatorHome },
            { path: 'apply', Component: CreatorApplyPage },
            { path: '/c/:id', Component: CampaignPage },
        ],
        aliases: ['/c'],
        onboarding: ['name', 'email', 'phoneVerified', 'city'],
    },
    {
        id: 'campus',
        path: '/campus',
        tab: { label: 'Campus', icon: GraduationCap },
        capability: 'campus',
        // Everyone sees the tab; until they verify, it opens on what Campus is and how to join.
        showLocked: CAMPUS_LIVE,
        launched: true,
        routes: [
            { path: '', Component: CampusPage },
            { path: 'verify', Component: CampusVerifyPage },
            { path: 'apply/:id', Component: CampusApplyPage },
            { path: 'reach', Component: CampusReachPage },
            { path: 'certificate/:id', Component: CampusCertificatePage },
            { path: 'badges', Component: CampusBadgesPage },
        ],
        onboarding: [],
    },
    {
        id: 'profile',
        path: '/profile',
        tab: { label: 'You', icon: CircleUserRound },
        capability: null,
        launched: true,
        routes: [{ path: '', Component: ProfilePage }],
        onboarding: [],
    },
];

export const launchedModules = () => APP_MODULES.filter(m => m.launched);

/*
 * The tabs a user sees. `has(capability)` answers whether they hold it.
 * Each tab is { module, locked, label }.
 */
export function visibleTabs(has) {
    return launchedModules()
        .map((module) => {
            const allowed = !module.capability || has(module.capability);
            if (!allowed && !module.showLocked) return null;
            return { module, locked: !allowed, label: allowed ? module.tab.label : (module.tab.lockedLabel || module.tab.label) };
        })
        .filter(Boolean);
}

/* The module a path belongs to ('/community/g/x' → community). Home matches only '/'. */
export function moduleForPath(pathname = '/') {
    const path = pathname.replace(/\/+$/, '') || '/';
    const under = (base) => path === base || path.startsWith(`${base}/`);
    return launchedModules().find(m => (m.path === '/' ? path === '/' : under(m.path) || (m.aliases || []).some(under))) || null;
}

/*
 * Pages that belong to no tab: a pass (opened from Community or a campaign),
 * the signed ticket link from WhatsApp/email, a single form, and the open
 * campaign application.
 */
export const STANDALONE_ROUTES = [
    { path: 'p/:ref', Component: PassPage },
    { path: 't/:token', Component: TicketLinkPage },
    { path: 'forms/:id', Component: FormPage },
    // The open campaign application (no sign-in), shared instead of a Google Form.
    { path: 'c/:slug/apply', Component: CampaignApplyPage },
    // A campaign's brief files, read in the app like an invoice (PDF, pictures, Office files).
    { path: 'c/:id/brief', Component: BriefPage },
    // A creator's own deliverables page, from their personal WhatsApp link (no sign-in).
    { path: 'd/:token', Component: DeliverablesPage },
    // After a campaign: their feedback and testimonial form, from WhatsApp or email (no sign-in).
    { path: 'f/:token', Component: FeedbackPage },
    // Where to pay them for a campaign, from the link the team sends or shares (no sign-in).
    { path: 'pay/:token', Component: PayoutDetailsPage },
    // A campaign's open payout form: one link for every creator on it, shared by the team (no sign-in).
    { path: 'pay/c/:token', Component: PayoutFormPage },
    // A payment page the team shares for an event: type the amount and pay with Razorpay (no sign-in).
    { path: 'pay/t/:id', Component: PayPage },
    // A volunteer gig, from the link the team shares (gigs aren't listed in the app).
    { path: 'gig/:id', Component: GigLinkPage },
    // The guide: the live tours of the app (src/tour). A tour's own link starts it at once.
    { path: 'guide', Component: GuidePage },
    { path: 'guide/:tour', Component: GuidePage },
];

/* Route definitions for the router, relative to the app root. */
export function appRoutes() {
    return [
        ...launchedModules().flatMap(module => module.routes.map(route => {
            const base = module.path === '/' ? '' : module.path.slice(1);
            const path = route.path.startsWith('/') ? route.path.slice(1) : [base, route.path].filter(Boolean).join('/');
            return { key: `${module.id}:${route.path || 'index'}`, path, index: !path, Component: route.Component };
        })),
        ...STANDALONE_ROUTES.map(route => ({ key: `page:${route.path}`, path: route.path, index: false, Component: route.Component })),
    ];
}
