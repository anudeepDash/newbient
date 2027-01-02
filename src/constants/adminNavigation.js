/**
 * Admin navigation — the single source of truth for the admin shell
 * (the top bar and its page row, the phone tabs, the "More" sheet and the quick-jump palette).
 *
 * Each item declares who can see it (`roles`, or `deny`) and which maintenance
 * card hides it (`card`). Keep paths in sync with the routes in App.jsx.
 */
import House from '../icons/house';
import LayoutDashboard from '../icons/layout-dashboard';
import TrendingUp from '../icons/trending-up';
import FileText from '../icons/file-text';
import FileSpreadsheet from '../icons/file-spreadsheet';
import Scale from '../icons/scale';
import Radio from '../icons/radio';
import Music from '../icons/music';
import Ticket from '../icons/ticket';
import Link2 from '../icons/link-2';
import ScanLine from '../icons/scan-line';
import Users from '../icons/users';
import ClipboardList from '../icons/clipboard-list';
import Gift from '../icons/gift';
import Megaphone from '../icons/megaphone';
import Shield from '../icons/shield';
import Mail from '../icons/mail';
import Settings from '../icons/settings';
import Plus from '../icons/plus';
import Bell from '../icons/bell';
import Globe from '../icons/globe';
import Quote from '../icons/quote';
import Target from '../icons/target';
import CirclePlay from '../icons/circle-play';
import Zap from '../icons/zap';
import MessageCircle from '../icons/message-circle';
import SlidersHorizontal from '../icons/sliders-horizontal';
import ListChecks from '../icons/list-checks';
import UserRound from '../icons/user-round';
import Smartphone from '../icons/smartphone';
import Receipt from '../icons/receipt';
import Wallet from '../icons/wallet';
import WhatsAppLogo from '../components/app/WhatsAppLogo';
import Trophy from '../icons/trophy';
import Coins from '../icons/coins';
import Handshake from '../icons/handshake';
import Plane from '../icons/plane';
import GraduationCap from '../icons/graduation-cap';
import ClipboardCheck from '../icons/clipboard-check';
import HeartHandshake from '../icons/heart-handshake';
import { CLIENT_WORK_ROLES, FINANCE_ROLES, FULL_ACCESS_ROLES, SCANNER_ROLES, CONTENT_ROLES } from './roles';
import { GHUMI_ROLES, GHUMI_ONLY_ROLE } from '../lib/trips';

const NOT_SCANNER = { deny: [...SCANNER_ROLES] };
const CAMPUS_ROLES = ['founder', 'super_admin', 'developer', 'admin'];
// Everyone's NB points, with their names and numbers (pages/Admin/PointsLeaderboard.jsx).
export const POINTS_ROLES = CAMPUS_ROLES;
const OPERATIONS = { deny: [...SCANNER_ROLES, 'blog_writer'] };

/*
 * Areas and their pages, two levels only. An area is a tab in the admin's top bar
 * (`name` is its short label); its pages are the row of words under the bar.
 * The order follows the product: what comes in, then the app's parts (creators,
 * shows, trips, campus, community), then money and the site itself.
 * Ids are used by quick actions and the dashboard; keep them stable.
 * `short` is a page's name in that row when the area already says the rest.
 * `view: true` marks a second view of a page rather than a module of its own.
 * `menu: true` keeps an area out of the bar: it's in the account menu.
 */
export const ADMIN_NAV_GROUPS = [
    {
        id: 'overview',
        name: 'Home',
        title: 'Home',
        icon: House,
        items: [
            { id: 'dashboard', name: 'Dashboard', path: '/admin', icon: LayoutDashboard, exact: true },
            // What people ask the app's chat. The same roles the server allows (api/ai.js ask-report).
            { id: 'ask-newbi', name: 'Ask Newbi', path: '/admin/ask-newbi', icon: MessageCircle, roles: CAMPUS_ROLES },
        ],
    },
    {
        // Everything people send us, and everything we send them.
        id: 'messages',
        name: 'Messages',
        title: 'Messages',
        icon: Mail,
        items: [
            { id: 'inbox', name: 'Inbox', path: '/admin/messages', icon: Mail, card: 'messages', ...OPERATIONS, badgeKey: 'inbox' },
            // Same roles the server allows (api/_lib/outreach.js OUTREACH_ROLES).
            { id: 'whatsapp', name: 'WhatsApp', path: '/admin/whatsapp', icon: WhatsAppLogo, roles: ['founder', 'super_admin', 'developer', 'admin'] },
            { id: 'announcements', name: 'Announcements', path: '/admin/announcements', icon: Radio, card: 'blog_announcements', ...NOT_SCANNER },
            { id: 'mailing', name: 'Mailing', path: '/admin/mailing', icon: Megaphone, card: 'mailing', ...OPERATIONS },
        ],
    },
    {
        id: 'app-creators',
        name: 'Creators',
        title: 'Creators',
        icon: Zap,
        items: [
            { id: 'campaigns', name: 'Campaigns', path: '/admin/campaigns', icon: Target, card: 'influencer', ...OPERATIONS },
            { id: 'creators', name: 'Creators', short: 'All creators', path: '/admin/creators', icon: Zap, card: 'influencer', ...OPERATIONS },
            { id: 'creator-leaderboard', name: 'Leaderboard', path: '/admin/creators/leaderboard', icon: Trophy, card: 'influencer', ...OPERATIONS, view: true },
            { id: 'creator-groups', name: 'Groups', path: '/admin/creators/groups', icon: MessageCircle, card: 'influencer', ...OPERATIONS, match: ['/admin/city-groups'] },
            { id: 'creator-settings', name: 'Creator settings', short: 'Settings', path: '/admin/creators/settings', icon: SlidersHorizontal, card: 'influencer', ...OPERATIONS },
        ],
    },
    {
        id: 'events',
        name: 'Shows',
        title: 'Shows & tickets',
        icon: Ticket,
        items: [
            { id: 'ticketing', name: 'Ticket sales', path: '/admin/ticketing', icon: Ticket, card: 'ticketing' },
            { id: 'guestlists', name: 'Guestlists', path: '/admin/guestlists', icon: ListChecks, card: 'guestlists', ...OPERATIONS },
            // Shows sold on other apps, listed on Explore.
            { id: 'listed-shows', name: 'Listed shows', path: '/admin/shows', icon: Megaphone, card: 'ticketing', ...OPERATIONS },
            { id: 'resale', name: 'Resale links', path: '/admin/ticket-resale', icon: Link2, card: 'ticketing', ...OPERATIONS },
            { id: 'scanner', name: 'Gate scanner', path: '/admin/scanner', icon: ScanLine, card: 'ticketing' },
        ],
    },
    {
        // Ghumi Ghumi India group trips: their own trips, bookings, balances and traveller details.
        id: 'ghumi',
        name: 'Trips',
        title: 'Ghumi Ghumi India',
        icon: Plane,
        items: [
            { id: 'ghumi', name: 'Trips & bookings', path: '/admin/ghumi', icon: Plane, roles: GHUMI_ROLES },
        ],
    },
    {
        // Students at colleges. Their IDs are opened here, so: the same roles the server allows (api/_lib/campus.js CAMPUS_ROLES).
        id: 'campus',
        name: 'Campus',
        title: 'Campus',
        icon: GraduationCap,
        items: [
            { id: 'campus', name: 'To check', path: '/admin/campus', icon: ClipboardCheck, exact: true, roles: CAMPUS_ROLES },
            { id: 'campus-programmes', name: 'Programmes', path: '/admin/campus/programmes', icon: HeartHandshake, roles: CAMPUS_ROLES },
            { id: 'campus-tasks', name: 'Tasks', path: '/admin/campus/tasks', icon: ListChecks, roles: CAMPUS_ROLES },
            { id: 'campus-students', name: 'Students', path: '/admin/campus/students', icon: GraduationCap, roles: CAMPUS_ROLES },
        ],
    },
    {
        id: 'community',
        name: 'Community',
        title: 'Community',
        icon: Users,
        items: [
            { id: 'gigs', name: 'Volunteer gigs', path: '/admin/volunteer-gigs', icon: Users, card: 'community', ...OPERATIONS },
            { id: 'giveaways', name: 'Giveaways', path: '/admin/giveaways', icon: Gift, card: 'giveaways', ...OPERATIONS },
            { id: 'forms', name: 'Forms', path: '/admin/forms', icon: ClipboardList, card: 'forms_public', ...OPERATIONS },
            { id: 'users', name: 'App users', path: '/admin/users', icon: UserRound, card: 'admins', deny: [...SCANNER_ROLES, ...CONTENT_ROLES], match: ['/admin/active-users'] },
            { id: 'points', name: 'NB points', path: '/admin/points', icon: Trophy, roles: POINTS_ROLES },
        ],
    },
    {
        id: 'finance',
        name: 'Money',
        title: 'Money & documents',
        icon: Wallet,
        items: [
            { id: 'finance', name: 'Finance board', path: '/admin/finance', icon: TrendingUp, roles: FINANCE_ROLES, card: 'invoices' },
            // What each client sees at newbi.live/client. Same roles the server allows (api/_lib/clientDashboard.js).
            { id: 'clients', name: 'Clients', path: '/admin/clients', icon: Handshake, roles: CLIENT_WORK_ROLES },
            { id: 'invoices', name: 'Invoices', path: '/admin/invoices', icon: FileText, roles: FINANCE_ROLES, card: 'invoices', match: ['/admin/create-invoice', '/admin/edit-invoice'] },
            { id: 'proposals', name: 'Proposals', path: '/admin/proposals', icon: FileSpreadsheet, card: 'docs', ...OPERATIONS, match: ['/admin/create-proposal', '/admin/edit-proposal', '/admin/ai-studio'] },
            { id: 'contracts', name: 'Contracts', path: '/admin/agreements', icon: Scale, card: 'docs', ...OPERATIONS },
            { id: 'spends', name: 'Spends', path: '/admin/spends', icon: Receipt, roles: FINANCE_ROLES, card: 'invoices' },
            { id: 'other-income', name: 'Other income', path: '/admin/other-income', icon: Coins, roles: FINANCE_ROLES, card: 'invoices', view: true },
            { id: 'payees', name: 'Payees', path: '/admin/payees', icon: Wallet, roles: FINANCE_ROLES, card: 'invoices' },
        ],
    },
    {
        id: 'site',
        name: 'Site',
        title: 'Website & app',
        icon: Globe,
        items: [
            { id: 'site', name: 'Site settings', short: 'Website', path: '/admin/site', icon: Globe, ...NOT_SCANNER, match: ['/admin/content'] },
            { id: 'app-settings', name: 'App settings', short: 'App', path: '/admin/app-settings', icon: Smartphone, ...NOT_SCANNER },
            { id: 'portfolio', name: 'Work', path: '/admin/concertzone', icon: Music, card: 'concerts', ...NOT_SCANNER },
            { id: 'brands', name: 'Brands & quotes', path: '/admin/brands', icon: Quote, ...NOT_SCANNER },
        ],
    },
    {
        id: 'team',
        name: 'Settings',
        title: 'Team & system',
        icon: Settings,
        menu: true,
        items: [
            { id: 'members', name: 'Team', path: '/admin/manage-admins', icon: Shield, card: 'admins', deny: [...SCANNER_ROLES, ...CONTENT_ROLES] },
            { id: 'system', name: 'System', path: '/admin/system-command', icon: Settings, roles: FULL_ACCESS_ROLES },
            // Live tours of every area of the admin (src/tour), for everyone on the team, while the tutorial is switched on.
            { id: 'guide', name: 'Take a tour', path: '/admin/guide', icon: CirclePlay, card: 'tutorial' },
        ],
    },
];

// Shortcuts shown in the quick-jump palette and on the dashboard.
export const ADMIN_QUICK_ACTIONS = [
    { id: 'new-invoice', name: 'New invoice', path: '/admin/create-invoice', icon: Plus, requires: 'invoices' },
    { id: 'new-proposal', name: 'New proposal', path: '/admin/create-proposal', icon: Plus, requires: 'proposals' },
    { id: 'new-contract', name: 'New contract', path: '/admin/agreements/new', icon: Plus, requires: 'contracts' },
    { id: 'new-trip', name: 'New Ghumi Ghumi trip', path: '/admin/ghumi?new=1', icon: Plus, requires: 'ghumi' },
    // The gate can open Ticket sales too, so these go by Resale links, which only the team that edits events sees.
    { id: 'new-sale', name: 'New ticket sale', path: '/admin/ticketing?new=sale', icon: Plus, requires: 'resale' },
    { id: 'new-event', name: 'New event without tickets', path: '/admin/ticketing?new=event', icon: Plus, requires: 'resale' },
    { id: 'new-campaign', name: 'New campaign', path: '/admin/campaigns/create', icon: Plus, requires: 'campaigns' },
    { id: 'scan', name: 'Scan tickets', path: '/admin/scanner', icon: ScanLine, requires: 'scanner' },
    { id: 'send-notification', name: 'Send notification', path: '/admin/announcements?compose=notification', icon: Bell, requires: 'announcements' },
];

const canSee = (item, role, cards) => {
    // Ghumi Ghumi's own team sees its section and nothing of Newbi's.
    if (role === GHUMI_ONLY_ROLE) return item.id === 'ghumi';
    if (item.card && cards?.[item.card]) return false;
    if (item.roles && !item.roles.includes(role)) return false;
    if (item.deny && item.deny.includes(role)) return false;
    return true;
};

/** Areas with only the pages this role can open, each linking to the first of them; empty areas are dropped. */
export const getAdminNav = (role, cards = {}) =>
    ADMIN_NAV_GROUPS
        .map(group => ({ ...group, items: group.items.filter(item => canSee(item, role, cards)) }))
        .filter(group => group.items.length > 0)
        .map(group => ({ ...group, path: group.items[0].path }));

/** Every page in the nav as a flat list, with the area it's in. */
export const getNavPages = (nav, { views = false } = {}) =>
    nav.flatMap(group => group.items
        .filter(page => views || !page.view)
        .map(page => ({ ...page, section: group.title })));

export const getQuickActions = (nav) => {
    const visible = new Set(getNavPages(nav).map(p => p.id));
    return ADMIN_QUICK_ACTIONS.filter(a => visible.has(a.requires));
};

/** Length of the longest prefix of `page` that `pathname` sits under, or -1. */
const matchLength = (page, pathname) => {
    const path = pathname.replace(/\/$/, '') || '/';
    if (page.exact) return path === page.path ? path.length : -1;
    return [page.path, ...(page.match || [])]
        .filter(p => path === p || path.startsWith(p + '/'))
        .reduce((best, p) => Math.max(best, p.length), -1);
};

/** The page the current path belongs to (longest matching prefix wins). */
export const findActiveNavItem = (nav, pathname) => {
    let best = null;
    let bestLen = -1;
    nav.flatMap(group => group.items).forEach(page => {
        const len = matchLength(page, pathname);
        if (len > bestLen) { best = page; bestLen = len; }
    });
    return best;
};

/** The area that page is in. */
export const findActiveArea = (nav, pathname) => {
    const page = findActiveNavItem(nav, pathname);
    return nav.find(group => group.items.includes(page)) || null;
};

// Full-screen tools (editors, the gate scanner) render without the shell.
const IMMERSIVE_PATTERNS = [
    /^\/admin\/create-/,
    /^\/admin\/edit-/,
    /^\/admin\/agreements\/(new|edit)/,
    /^\/admin\/ai-studio/,
    /^\/admin\/blog\/(create|edit)/,
    /^\/admin\/scanner/,
];

export const isImmersiveAdminPath = (pathname) => IMMERSIVE_PATTERNS.some(re => re.test(pathname));

export const isAdminPath = (pathname) => pathname === '/admin' || pathname.startsWith('/admin/');
