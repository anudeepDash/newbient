/**
 * Admin navigation — the single source of truth for the admin shell
 * (desktop sidebar, mobile bottom tabs, "More" sheet and the quick-jump palette).
 *
 * Each item declares who can see it (`roles`, or `deny`) and which maintenance
 * card hides it (`card`). Keep paths in sync with the routes in App.jsx.
 */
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
const OPERATIONS = { deny: [...SCANNER_ROLES, 'blog_writer'] };

/*
 * One colour for each section. A sidebar entry with `tabs` is a small group
 * of related pages: the sidebar shows one entry, and AdminCommunityHubLayout shows
 * the tabs at the top of each of those pages. Roles and maintenance cards sit on
 * the tabs, so an entry shows when at least one of its tabs does.
 * Ids (entries and tabs) are used by quick actions and the dashboard; keep them stable.
 * `view: true` marks a second view of a page rather than a module of its own.
 */
export const ADMIN_NAV_GROUPS = [
    {
        id: 'overview',
        title: 'Home',
        items: [
            { id: 'dashboard', accent: 'green', name: 'Dashboard', path: '/admin', icon: LayoutDashboard, exact: true },
            { id: 'inbox', accent: 'green', name: 'Inbox', path: '/admin/messages', icon: Mail, card: 'messages', ...OPERATIONS, badgeKey: 'inbox' },
            // Same roles the server allows (api/_lib/outreach.js OUTREACH_ROLES).
            { id: 'whatsapp', accent: 'green', name: 'WhatsApp', path: '/admin/whatsapp', icon: WhatsAppLogo, roles: ['founder', 'super_admin', 'developer', 'admin'] },
        ],
    },
    {
        id: 'app-creators',
        title: 'Creators',
        items: [
            { id: 'campaigns', accent: 'pink', name: 'Campaigns', path: '/admin/campaigns', icon: Target, card: 'influencer', ...OPERATIONS },
            {
                id: 'creators-hub', accent: 'pink', name: 'Creators', icon: Zap,
                tabs: [
                    { id: 'creators', name: 'Creators', path: '/admin/creators', icon: Zap, card: 'influencer', ...OPERATIONS },
                    { id: 'creator-leaderboard', name: 'Leaderboard', path: '/admin/creators/leaderboard', icon: Trophy, card: 'influencer', ...OPERATIONS, view: true },
                    { id: 'creator-groups', name: 'Groups', path: '/admin/creators/groups', icon: MessageCircle, card: 'influencer', ...OPERATIONS, match: ['/admin/city-groups'] },
                    { id: 'creator-settings', name: 'Creator settings', path: '/admin/creators/settings', icon: SlidersHorizontal, card: 'influencer', ...OPERATIONS },
                ],
            },
        ],
    },
    {
        id: 'events',
        title: 'Events',
        items: [
            {
                id: 'tickets-hub', accent: 'orange', name: 'Ticket sales', icon: Ticket,
                tabs: [
                    { id: 'ticketing', name: 'Ticket sales', path: '/admin/ticketing', icon: Ticket, card: 'ticketing' },
                    // Shows sold on other apps, listed on Explore.
                    { id: 'listed-shows', name: 'Listed shows', path: '/admin/shows', icon: Megaphone, card: 'ticketing', ...OPERATIONS },
                    { id: 'resale', name: 'Resale links', path: '/admin/ticket-resale', icon: Link2, card: 'ticketing', ...OPERATIONS },
                ],
            },
            { id: 'guestlists', accent: 'orange', name: 'Guestlists', path: '/admin/guestlists', icon: ListChecks, card: 'guestlists', ...OPERATIONS },
            { id: 'scanner', accent: 'orange', name: 'Gate scanner', path: '/admin/scanner', icon: ScanLine, card: 'ticketing' },
        ],
    },
    {
        // Ghumi Ghumi India group trips: their own trips, bookings, balances and traveller details.
        id: 'ghumi',
        title: 'Ghumi Ghumi India',
        items: [
            { id: 'ghumi', accent: 'indigo', name: 'Trips & bookings', path: '/admin/ghumi', icon: Plane, roles: GHUMI_ROLES },
        ],
    },
    {
        // Students at colleges. Their IDs are opened here, so: the same roles the server allows (api/_lib/campus.js CAMPUS_ROLES).
        id: 'campus',
        title: 'Campus',
        items: [
            { id: 'campus', accent: 'teal', name: 'To check', path: '/admin/campus', icon: ClipboardCheck, exact: true, roles: CAMPUS_ROLES },
            { id: 'campus-programmes', accent: 'teal', name: 'Programmes', path: '/admin/campus/programmes', icon: HeartHandshake, roles: CAMPUS_ROLES },
            { id: 'campus-tasks', accent: 'teal', name: 'Tasks', path: '/admin/campus/tasks', icon: ListChecks, roles: CAMPUS_ROLES },
            { id: 'campus-students', accent: 'teal', name: 'Students', path: '/admin/campus/students', icon: GraduationCap, roles: CAMPUS_ROLES },
        ],
    },
    {
        id: 'community',
        title: 'Community',
        items: [
            {
                id: 'community-hub', accent: 'violet', name: 'Gigs, giveaways & forms', icon: Users,
                tabs: [
                    { id: 'gigs', name: 'Volunteer gigs', path: '/admin/volunteer-gigs', icon: Users, card: 'community', ...OPERATIONS },
                    { id: 'giveaways', name: 'Giveaways', path: '/admin/giveaways', icon: Gift, card: 'giveaways', ...OPERATIONS },
                    { id: 'forms', name: 'Forms', path: '/admin/forms', icon: ClipboardList, card: 'forms_public', ...OPERATIONS },
                ],
            },
            {
                id: 'broadcasts-hub', accent: 'violet', name: 'Announcements & mail', icon: Megaphone,
                tabs: [
                    { id: 'announcements', name: 'Announcements', path: '/admin/announcements', icon: Radio, card: 'blog_announcements', ...NOT_SCANNER },
                    { id: 'mailing', name: 'Mailing', path: '/admin/mailing', icon: Megaphone, card: 'mailing', ...OPERATIONS },
                ],
            },
            { id: 'users', accent: 'violet', name: 'App users', path: '/admin/users', icon: UserRound, card: 'admins', deny: [...SCANNER_ROLES, ...CONTENT_ROLES], match: ['/admin/active-users'] },
        ],
    },
    {
        id: 'finance',
        title: 'Money & documents',
        items: [
            // What each client sees at newbi.live/client. Same roles the server allows (api/_lib/clientDashboard.js).
            { id: 'clients', accent: 'blue', name: 'Clients', path: '/admin/clients', icon: Handshake, roles: CLIENT_WORK_ROLES },
            {
                id: 'finance-hub', accent: 'blue', name: 'Finance', icon: TrendingUp,
                tabs: [
                    { id: 'finance', name: 'Finance board', path: '/admin/finance', icon: TrendingUp, roles: FINANCE_ROLES, card: 'invoices' },
                    { id: 'spends', name: 'Spends', path: '/admin/spends', icon: Receipt, roles: FINANCE_ROLES, card: 'invoices' },
                    { id: 'other-income', name: 'Other income', path: '/admin/other-income', icon: Coins, roles: FINANCE_ROLES, card: 'invoices', view: true },
                    { id: 'payees', name: 'Payees', path: '/admin/payees', icon: Wallet, roles: FINANCE_ROLES, card: 'invoices' },
                ],
            },
            { id: 'invoices', accent: 'blue', name: 'Invoices', path: '/admin/invoices', icon: FileText, roles: FINANCE_ROLES, card: 'invoices', match: ['/admin/create-invoice', '/admin/edit-invoice'] },
            { id: 'proposals', accent: 'blue', name: 'Proposals', path: '/admin/proposals', icon: FileSpreadsheet, card: 'docs', ...OPERATIONS, match: ['/admin/create-proposal', '/admin/edit-proposal', '/admin/ai-studio'] },
            { id: 'contracts', accent: 'blue', name: 'Contracts', path: '/admin/agreements', icon: Scale, card: 'docs', ...OPERATIONS },
        ],
    },
    {
        id: 'site',
        title: 'Website',
        items: [
            {
                id: 'site-hub', accent: 'cyan', name: 'Website', icon: Globe,
                tabs: [
                    { id: 'site', name: 'Site settings', path: '/admin/site', icon: Globe, ...NOT_SCANNER, match: ['/admin/content'] },
                    { id: 'portfolio', name: 'Work', path: '/admin/concertzone', icon: Music, card: 'concerts', ...NOT_SCANNER },
                    { id: 'brands', name: 'Brands & quotes', path: '/admin/brands', icon: Quote, ...NOT_SCANNER },
                ],
            },
        ],
    },
    {
        id: 'team',
        title: 'Settings',
        items: [
            { id: 'members', accent: 'gray', name: 'Team', path: '/admin/manage-admins', icon: Shield, card: 'admins', deny: [...SCANNER_ROLES, ...CONTENT_ROLES] },
            {
                id: 'settings-hub', accent: 'gray', name: 'App & system', icon: Settings,
                tabs: [
                    { id: 'app-settings', name: 'App settings', path: '/admin/app-settings', icon: Smartphone, ...NOT_SCANNER },
                    { id: 'system', name: 'System', path: '/admin/system-command', icon: Settings, roles: FULL_ACCESS_ROLES },
                ],
            },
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

// An entry with tabs keeps the ones this role can open and links to the first of them.
const forRole = (item, role, cards) => {
    if (!item.tabs) return canSee(item, role, cards) ? item : null;
    const tabs = item.tabs.filter(tab => canSee(tab, role, cards));
    return tabs.length ? { ...item, tabs, path: tabs[0].path } : null;
};

/** Groups with only the items (and tabs) this role can see; empty groups are dropped. */
export const getAdminNav = (role, cards = {}) =>
    ADMIN_NAV_GROUPS
        .map(group => ({ ...group, items: group.items.map(item => forRole(item, role, cards)).filter(Boolean) }))
        .filter(group => group.items.length > 0);

/** Every page in the nav as a flat list: tabs in place of the entry that holds them, in its colour. */
export const getNavPages = (nav, { views = false } = {}) =>
    nav.flatMap(group => group.items.flatMap(item => (item.tabs || [item])
        .filter(page => views || !page.view)
        .map(page => ({ ...page, accent: item.accent, section: group.title }))));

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

const closest = (list, pathname, lengthOf) => {
    let best = null;
    let bestLen = -1;
    list.forEach(entry => {
        const len = lengthOf(entry, pathname);
        if (len > bestLen) { best = entry; bestLen = len; }
    });
    return best;
};

/** The sidebar entry the current path belongs to (longest matching prefix wins). */
export const findActiveNavItem = (nav, pathname) => closest(
    nav.flatMap(group => group.items), pathname,
    (item, path) => Math.max(...(item.tabs || [item]).map(page => matchLength(page, path)))
);

/** The tab of `item` the current path belongs to. */
export const findActiveTab = (item, pathname) => closest(item?.tabs || [], pathname, matchLength);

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
