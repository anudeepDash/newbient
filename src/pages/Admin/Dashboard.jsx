import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import IndianRupee from '../../icons/indian-rupee';
import Users from '../../icons/users';
import UserCheck from '../../icons/user-check';
import Shield from '../../icons/shield';
import ShieldAlert from '../../icons/shield-alert';
import Clock from '../../icons/clock';
import Star from '../../icons/star';
import CheckCircle2 from '../../icons/check-circle-2';
import Layers from '../../icons/layers';
import Target from '../../icons/target';
import Sparkles from '../../icons/sparkles';
import TrendingUp from '../../icons/trending-up';
import FileText from '../../icons/file-text';
import Briefcase from '../../icons/briefcase';
import Wallet from '../../icons/wallet';
import Globe from '../../icons/globe';
import Smartphone from '../../icons/smartphone';
import Ticket from '../../icons/ticket';
import Calendar from '../../icons/calendar';
import ClipboardList from '../../icons/clipboard-list';
import Tag from '../../icons/tag';
import Megaphone from '../../icons/megaphone';
import Gift from '../../icons/gift';
import ListChecks from '../../icons/list-checks';
import MessageSquare from '../../icons/message-square';
import Radio from '../../icons/radio';
import Music from '../../icons/music';
import FileSpreadsheet from '../../icons/file-spreadsheet';
import Scale from '../../icons/scale';
import Check from '../../icons/check';
import ChevronRight from '../../icons/chevron-right';

import { buildAttention, attentionNeeds } from '../../components/admin/dashboard/attention';
import { useStore } from '../../lib/store';
import { withoutTrips } from '../../lib/ticketing';
import { cn } from '../../lib/utils';
import { useStoreSnapshot } from '../../hooks/useStoreSubscription';
import { useMemberCounts } from '../../hooks/useConsolidatedMembers';
import { FINANCE_ROLES, SCANNER_ROLES, FULL_ACCESS_ROLES } from '../../constants/roles';
import { getAdminNav, getNavPages, getQuickActions } from '../../constants/adminNavigation';
import { Badge, Button, EmptyState, IconTile, StatTile, SURFACE } from '../../components/admin/ui';
import { PAGE } from '../../components/admin/AdminCommunityHubLayout';
import Headline from '../../app/pages/Headline';
import Sheet from '../../components/admin/Sheet';
import SalesCard from '../../components/admin/dashboard/SalesCard';
import { ticketsByDay, collectedByMonth } from '../../components/admin/dashboard/sales';
import { accent } from '../../components/admin/theme';
import { sizedImage } from '../../lib/image';
import { brandThumb } from '../../lib/brandThumbs';
import { invoiceTotal, invoiceBalance, isInvoiceOverdue, invoiceState, invoiceCollectedSince } from '../../lib/invoicing';
import { proposalState } from '../../lib/proposals';
import { campaignStatus } from '../../components/admin/campaigns/campaignModel';
import { giveawayState } from '../../components/admin/giveaways/giveawayUtils';

// ─── helpers ────────────────────────────────────────────────────────────────

const DEFAULT_WIDGETS = ['total_members', 'active_users', 'administrators', 'ticket_sales'];
const MEMBER_METRICS = new Set(['total_members', 'active_users', 'suspended_accounts']);

const inr = (n) => {
    const v = Math.round(Number(n) || 0);
    return `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN')}`;
};
const compact = (num) => {
    if (!num || isNaN(num)) return '0';
    if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M';
    if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
    return num.toLocaleString();
};

// Firestore timestamps, ISO strings and "YYYY-MM-DDTHH:mm" local strings all show up.
const toDate = (value) => {
    if (!value) return null;
    if (typeof value?.toDate === 'function') return value.toDate();
    if (typeof value === 'object' && typeof value.seconds === 'number') return new Date(value.seconds * 1000);
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
};

const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const relative = (date) => {
    if (!date) return '';
    const diff = Date.now() - date.getTime();
    const mins = Math.round(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const daysUntil = (date) => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const target = new Date(date); target.setHours(0, 0, 0, 0);
    return Math.round((target - start) / 86400000);
};

const greeting = () => {
    const h = new Date().getHours();
    if (h < 5) return 'Working late';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
};


// Status words on the "recently edited" list.
const statusTone = (status) => (['Paid', 'Accepted', 'Executed'].includes(status) ? 'green'
    : ['Rejected'].includes(status) ? 'red'
        : ['Sent', 'Final', 'Verification Pending'].includes(status) ? 'amber' : 'gray');

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const MUTED = 'text-gray-600 dark:text-zinc-400';
const HAIR = 'divide-y divide-black/[0.08] dark:divide-white/[0.1]';
const H2 = 'text-[24px] font-extrabold leading-tight tracking-[-0.03em] lg:text-[28px]';
const H3 = 'text-[21px] font-extrabold leading-tight tracking-[-0.03em] lg:text-[23px]';
const WORD_LINK = 'inline-flex min-h-11 items-center whitespace-nowrap text-[15px] font-bold underline decoration-black/25 underline-offset-4 transition-colors hover:decoration-current dark:decoration-white/30';

/* A section: its title in the app's heading type, one quiet link on the right, then text rows. */
const Section = ({ title, count, action, children, className, id }) => (
    <section id={id} className={cn('min-w-0 scroll-mt-24', className)}>
        <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className={cn(H2, 'flex items-center gap-2.5')}>
                {title}
                {count > 0 && <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-gray-950 px-2 text-[14px] font-bold tabular-nums tracking-normal text-white dark:bg-white dark:text-black">{count}</span>}
            </h2>
            {action}
        </div>
        {children}
    </section>
);

/* One line of a list: what it is, a quiet line under it, and a number or state on the right. */
const Line = ({ to, icon: Icon, iconClass, title, hint, end, endClass }) => (
    <li>
        <Link to={to} style={{ WebkitTapHighlightColor: 'transparent' }} className="group flex items-start gap-4 py-3.5 transition-opacity active:opacity-60">
            {Icon && <Icon size={21} aria-hidden="true" className={cn('mt-0.5 shrink-0', iconClass || 'text-gray-800 dark:text-zinc-200')} />}
            <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold leading-snug tracking-[-0.01em] underline-offset-4 [overflow-wrap:anywhere] group-hover:underline group-hover:decoration-1">{title}</span>
                {hint && <span className={cn('mt-0.5 line-clamp-2 block text-[14px] leading-[1.45]', MUTED)}>{hint}</span>}
            </span>
            {end !== undefined && end !== null ? <span className={cn('shrink-0 text-[16px] font-bold tabular-nums', endClass)}>{end}</span> : <ChevronRight size={18} className="mt-1 shrink-0 text-gray-400" />}
        </Link>
    </li>
);

const Lines = ({ rows }) => (
    <ul className={HAIR}>
        {rows.map(r => <Line key={r.label} to={r.to} title={r.label} hint={r.hint} end={r.value} endClass={r.tone && r.tone !== 'pink' ? accent(r.tone).text : undefined} />)}
    </ul>
);

/* One part of the business: a white card, its icon and its lines. */
const AreaCard = ({ title, icon, children }) => (
    <section className={cn(SURFACE, 'min-w-0 p-5 pb-2 sm:p-6 sm:pb-3')}>
        <div className="mb-2 flex items-center gap-3">
            <IconTile icon={icon} />
            <h2 className={H3}>{title}</h2>
        </div>
        {children}
    </section>
);

/* One thing waiting on you: its icon tinted by what it is, and where to go. */
const MoveRow = ({ item }) => {
    const { icon: Icon } = item;
    return (
        <li>
            <Link to={item.link} style={{ WebkitTapHighlightColor: 'transparent' }} className="group -mx-3 flex items-start gap-3.5 rounded-2xl px-3 py-3 transition-colors hover:bg-black/[0.03] active:bg-black/[0.05] dark:hover:bg-white/[0.05]">
                <span aria-hidden="true" className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.8rem]', accent(item.tone).chip)}><Icon size={20} /></span>
                <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold leading-snug tracking-[-0.01em]">{item.title}</span>
                    <span className={cn('mt-0.5 line-clamp-2 block text-[14px] leading-[1.4]', MUTED)}>{item.detail}</span>
                </span>
                {item.priority === 1 ? <Badge tone="red" className="mt-0.5 shrink-0">Urgent</Badge> : <ChevronRight size={18} className="mt-1 shrink-0 text-gray-400" />}
            </Link>
        </li>
    );
};

/* A show coming up, as its poster. */
const ShowCard = ({ event, sold }) => {
    const days = daysUntil(event.when);
    const places = (event.ticketCategories || []).reduce((n, c) => n + (Number(c.capacity) || 0), 0);
    return (
        <Link to={`/admin/ticketing?eventId=${encodeURIComponent(event.id)}`} style={{ WebkitTapHighlightColor: 'transparent' }} className={cn(SURFACE, 'group flex h-full w-full flex-col overflow-hidden transition-transform duration-200 active:scale-[0.98] lg:hover:-translate-y-0.5')}>
            <span className="relative block aspect-video overflow-hidden bg-black">
                <img src={event.image ? sizedImage(event.image, 640) : brandThumb(event.title)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className={cn('absolute left-3 top-3 rounded-full px-3 py-1 text-[13px] font-bold text-black', days <= 1 ? 'bg-neon-green' : 'bg-white shadow-sm')}>{days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}</span>
            </span>
            <span className="flex flex-1 flex-col p-4">
                <span className="line-clamp-2 text-[17px] font-extrabold leading-tight tracking-[-0.02em]">{event.title || 'Untitled event'}</span>
                <span className={cn('mt-1 truncate text-[14px]', MUTED)}>{[event.when.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }), event.location].filter(Boolean).join(' · ')}</span>
                {event.isTicketed && (
                    <span className="mt-auto block pt-3">
                        <span className="text-[14px] font-bold tabular-nums">{sold}{places > 0 ? ` of ${places}` : ''} sold</span>
                        {places > 0 && <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/10"><span className="block h-full rounded-full bg-emerald-500 dark:bg-neon-green" style={{ width: `${Math.min(100, (sold / places) * 100)}%` }} /></span>}
                    </span>
                )}
            </span>
        </Link>
    );
};

// Mounted only when a members metric is visible: server-side counts, no listeners.
const MemberCounts = ({ onChange }) => {
    const { totalCount, activeCount, suspendedCount } = useMemberCounts();
    useEffect(() => { onChange({ total: totalCount, active: activeCount, suspended: suspendedCount }); }, [totalCount, activeCount, suspendedCount, onChange]);
    return null;
};

// ─── metric registry ───────────────────────────────────────────────────────

// `needs` lists the store collections a metric reads, so the dashboard only
// subscribes to what is on screen. `finance` metrics are hidden from other roles.
const buildRegistry = (s, members) => {
    const paidRevenue = (s.invoices || []).filter(i => i.status === 'Paid').reduce((a, i) => a + invoiceTotal(i), 0)
        + (s.otherIncomes || []).filter(i => i.status === 'Paid').reduce((a, i) => a + Number(i.amount || 0), 0);
    const paidExpenses = (s.spends || []).filter(sp => sp.status === 'Paid' || sp.status === 'Cleared').reduce((a, sp) => a + Number(sp.amount || 0), 0);
    const net = paidRevenue - paidExpenses;
    const soldOrders = (s.ticketOrders || []).filter(o => o.saleKind !== 'trip' && ['approved', 'dispatched', 'confirmed', 'attended'].includes(o.status));
    const ticketCount = soldOrders.reduce((a, o) => a + ((o.items || []).reduce((n, it) => n + Number(it.count || 0), 0) || 1), 0);
    const ticketRevenue = soldOrders.reduce((a, o) => a + Number(o.totalAmount || 0), 0);
    const creators = s.creators || [];
    const approvedCreators = creators.filter(c => c.profileStatus === 'approved').length;
    const pendingCreators = creators.filter(c => !c.profileStatus || c.profileStatus === 'pending').length;
    const reach = creators.reduce((a, c) => a + Math.max(Number(c.instagramFollowers || 0), Number(c.youtubeSubscribers || 0), Number(c.linkedinFollowers || 0)), 0);
    const admins = s.admins || [];
    const activeAdmins = admins.filter(a => a.role !== 'pending').length;
    const pendingAdmins = admins.filter(a => a.role === 'pending').length;
    const unread = (s.messages || []).filter(m => m.status === 'new').length;
    const len = (k) => (s[k] || []).length.toLocaleString();

    return {
        total_members: { category: 'People', label: 'Total members', value: members ? members.total.toLocaleString() : '—', icon: Users, tone: 'blue', detail: 'All platform accounts', link: '/admin/manage-admins?tab=members', needs: [] },
        active_users: { category: 'People', label: 'Active users', value: members ? members.active.toLocaleString() : '—', icon: UserCheck, tone: 'green', detail: members?.total ? `${Math.round((members.active / members.total) * 100)}% of members` : 'Active accounts', link: '/admin/manage-admins?tab=active', needs: [] },
        administrators: { category: 'People', label: 'Administrators', value: activeAdmins, icon: Shield, tone: 'pink', detail: pendingAdmins ? `${pendingAdmins} awaiting approval` : 'No pending requests', link: '/admin/manage-admins?tab=admins', needs: ['admins'] },
        pending_clearances: { category: 'People', label: 'Access requests', value: pendingAdmins, icon: Clock, tone: 'amber', detail: 'Staff waiting for approval', link: '/admin/manage-admins?tab=requests', needs: ['admins'] },
        suspended_accounts: { category: 'People', label: 'Suspended', value: members ? members.suspended : '—', icon: ShieldAlert, tone: 'red', detail: 'Restricted accounts', link: '/admin/manage-admins?tab=members&filter=suspended', needs: [] },

        creators_total: { category: 'Creators', label: 'Creators', value: creators.length.toLocaleString(), icon: Star, tone: 'blue', detail: `${approvedCreators} verified`, link: '/admin/creators', needs: ['creators'] },
        creators_approved: { category: 'Creators', label: 'Verified creators', value: approvedCreators.toLocaleString(), icon: CheckCircle2, tone: 'green', detail: `${pendingCreators} awaiting review`, link: '/admin/creators', needs: ['creators'] },
        creators_pending: { category: 'Creators', label: 'Pending creators', value: pendingCreators.toLocaleString(), icon: Clock, tone: 'amber', detail: 'Applications to review', link: '/admin/creators?status=pending', needs: ['creators'] },
        creator_groups: { category: 'Creators', label: 'Creator hubs', value: len('creatorGroups'), icon: Layers, tone: 'purple', detail: 'City & college groups', link: '/admin/creators/settings?tab=groups', needs: ['creatorGroups'] },
        campaigns_count: { category: 'Creators', label: 'Campaigns', value: len('campaigns'), icon: Target, tone: 'pink', detail: 'Brand campaigns', link: '/admin/campaigns', needs: ['campaigns'] },
        creator_reach: { category: 'Creators', label: 'Creator reach', value: compact(reach), icon: Sparkles, tone: 'green', detail: 'Combined audience', link: '/admin/creators', needs: ['creators'] },

        total_revenue: { category: 'Finance', finance: true, label: 'Revenue received', value: inr(paidRevenue), icon: IndianRupee, tone: 'green', detail: `Net ${inr(net)}`, link: '/admin/finance', needs: ['invoices', 'otherIncomes', 'spends'] },
        total_expenses: { category: 'Finance', finance: true, label: 'Expenses paid', value: inr(paidExpenses), icon: IndianRupee, tone: 'pink', detail: `${len('spends')} entries`, link: '/admin/spends', needs: ['spends'] },
        net_cashflow: { category: 'Finance', finance: true, label: 'Net cash flow', value: inr(net), icon: TrendingUp, tone: net >= 0 ? 'green' : 'red', detail: 'Revenue minus expenses', link: '/admin/finance', needs: ['invoices', 'otherIncomes', 'spends'] },
        invoices_count: { category: 'Finance', finance: true, label: 'Invoices', value: len('invoices'), icon: FileText, tone: 'blue', detail: `${(s.invoices || []).filter(i => i.status === 'Paid').length} paid`, link: '/admin/invoices', needs: ['invoices'] },
        payees_count: { category: 'Finance', finance: true, label: 'Payees', value: len('financePayees'), icon: Briefcase, tone: 'amber', detail: 'Vendors & payees', link: '/admin/payees', needs: ['financePayees'] },

        ticket_sales: { category: 'Events', label: 'Tickets sold', value: ticketCount.toLocaleString(), icon: Ticket, tone: 'pink', detail: `${soldOrders.length} orders`, link: '/admin/ticketing', needs: ['ticketOrders'] },
        ticket_revenue: { category: 'Events', finance: true, label: 'Ticket revenue', value: inr(ticketRevenue), icon: Ticket, tone: 'green', detail: `${ticketCount} tickets`, link: '/admin/ticketing', needs: ['ticketOrders'] },
        upcoming_events: { category: 'Events', label: 'Events listed', value: withoutTrips(s.upcomingEvents).length.toLocaleString(), icon: Calendar, tone: 'green', detail: 'On the website', link: '/admin/ticketing', needs: ['upcomingEvents'] },
        guestlists_count: { category: 'Events', label: 'Guestlists', value: len('guestlists'), icon: ClipboardList, tone: 'blue', detail: 'Event RSVP lists', link: '/admin/ticketing?kind=guestlist', needs: ['guestlists'] },
        coupons_count: { category: 'Events', label: 'Coupons', value: len('coupons'), icon: Tag, tone: 'purple', detail: 'Discount codes', link: '/admin/ticketing', needs: ['coupons'] },

        subscribers_count: { category: 'Community', label: 'Subscribers', value: len('subscribers'), icon: Megaphone, tone: 'blue', detail: 'Newsletter list', link: '/admin/mailing', needs: ['subscribers'] },
        giveaways_count: { category: 'Community', label: 'Giveaways', value: len('giveaways'), icon: Gift, tone: 'purple', detail: 'Fan rewards', link: '/admin/giveaways', needs: ['giveaways'] },
        volunteer_gigs: { category: 'Community', label: 'Volunteer gigs', value: len('volunteerGigs'), icon: Users, tone: 'green', detail: 'Volunteer roles', link: '/admin/volunteer-gigs', needs: ['volunteerGigs'] },
        forms_count: { category: 'Community', label: 'Forms', value: len('forms'), icon: ListChecks, tone: 'amber', detail: 'Intake forms', link: '/admin/forms', needs: ['forms'] },
        inbox_messages: { category: 'Community', label: 'Inbox', value: len('messages'), icon: MessageSquare, tone: 'pink', detail: unread ? `${unread} unread` : 'All caught up', link: '/admin/messages', needs: ['messages'] },

        announcements_count: { category: 'Content', label: 'Announcements', value: len('announcements'), icon: Radio, tone: 'pink', detail: 'Site broadcasts', link: '/admin/announcements', needs: ['announcements'] },
        portfolio_count: { category: 'Content', label: 'Portfolio', value: len('portfolio'), icon: Music, tone: 'purple', detail: 'Past events', link: '/admin/concertzone', needs: ['portfolio'] },

        proposals_count: { category: 'Documents', label: 'Proposals', value: len('proposals'), icon: FileSpreadsheet, tone: 'blue', detail: `${(s.proposals || []).filter(p => p.status === 'Accepted').length} accepted`, link: '/admin/proposals', needs: ['proposals'] },
        contracts_count: { category: 'Documents', label: 'Contracts', value: len('agreements'), icon: Scale, tone: 'purple', detail: `${(s.agreements || []).filter(a => a.status === 'Executed').length} signed`, link: '/admin/agreements', needs: ['agreements'] },
    };
};

// ─── widget picker ─────────────────────────────────────────────────────────

const WidgetPicker = ({ open, onClose, registry, current, onSave }) => {
    const [selected, setSelected] = useState(current);
    const [saving, setSaving] = useState(false);

    useEffect(() => { if (open) setSelected(current); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    const toggle = (key) => setSelected(prev => (
        prev.includes(key) ? prev.filter(k => k !== key) : prev.length < 4 ? [...prev, key] : prev
    ));

    const save = async () => {
        if (saving) return;
        setSaving(true);
        try { await onSave(selected); onClose(); } catch { /* toast already shown; keep the picker open */ } finally { setSaving(false); }
    };

    const categories = useMemo(() => {
        const out = {};
        Object.entries(registry).forEach(([key, metric]) => { (out[metric.category] ||= []).push({ key, ...metric }); });
        return out;
    }, [registry]);

    return (
        <Sheet
            open={open}
            onClose={saving ? () => {} : onClose}
            size="lg"
            header={(
                <div>
                    <h2 className="text-[24px] font-extrabold leading-tight tracking-[-0.03em]">Your numbers</h2>
                    <p className="mt-0.5 text-[13px] text-gray-500">Pick 4 to pin at the top · {selected.length} of 4 picked</p>
                    <div className="mt-3 grid grid-cols-4 gap-1.5">
                        {[0, 1, 2, 3].map(i => (
                            <div key={i} className={cn('h-1 rounded-full transition-colors', i < selected.length ? 'bg-emerald-500 dark:bg-neon-green' : 'bg-black/10 dark:bg-white/10')} />
                        ))}
                    </div>
                </div>
            )}
            bodyClassName="space-y-6"
            footer={(
                <div className="flex gap-2">
                    <Button variant="ghost" onClick={onClose} disabled={saving} className="h-12">Cancel</Button>
                    <Button variant="primary" onClick={save} disabled={selected.length !== 4 || saving} className="h-12 flex-1">
                        {saving ? 'Saving…' : selected.length === 4 ? 'Save metrics' : `Pick ${4 - selected.length} more`}
                    </Button>
                </div>
            )}
        >
            {Object.entries(categories).map(([category, metrics]) => (
                <div key={category}>
                    <p className="mb-2 text-[12px] font-bold text-gray-500">{category}</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {metrics.map(metric => {
                            const on = selected.includes(metric.key);
                            const disabled = !on && selected.length >= 4;
                            const Icon = metric.icon;
                            const a = accent('ink');
                            return (
                                <button
                                    key={metric.key}
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => toggle(metric.key)}
                                    aria-pressed={on}
                                    className={cn(
                                        'flex min-h-[56px] items-center gap-3 rounded-2xl border px-3 text-left transition-colors',
                                        on ? cn(a.border, a.soft) : 'border-black/[0.07] hover:border-black/20 dark:border-white/[0.07] dark:hover:border-white/20',
                                        disabled && 'opacity-35'
                                    )}
                                >
                                    {on ? <Check size={18} className="shrink-0" /> : <Icon size={18} className={cn('shrink-0', MUTED)} />}
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[13px] font-bold">{metric.label}</span>
                                        <span className="block truncate text-[12px] text-gray-600 dark:text-zinc-400">{metric.detail}</span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            ))}
        </Sheet>
    );
};

// ─── dashboard ─────────────────────────────────────────────────────────────

const Dashboard = () => {
    const user = useStore(s => s.user);
    const maintenanceState = useStore(s => s.maintenanceState);
    const dashboardWidgets = useStore(s => s.dashboardWidgets);
    const saveDashboardWidgets = useStore(s => s.saveDashboardWidgets);
    const archivePastEvents = useStore(s => s.archivePastEvents);
    const addToast = useStore(s => s.addToast);

    const role = user?.role;
    const isFinance = FINANCE_ROLES.includes(role);
    const isFullAccess = FULL_ACCESS_ROLES.includes(role);
    const cards = maintenanceState?.features || {};
    const nav = useMemo(() => getAdminNav(role, cards), [role, cards]);
    const visible = useMemo(() => new Set(getNavPages(nav).map(p => p.id)), [nav]);
    const showEvents = visible.has('ticketing') && !SCANNER_ROLES.includes(role);
    const quickActions = useMemo(() => getQuickActions(nav), [nav]);

    const [pickerOpen, setPickerOpen] = useState(false);
    const [members, setMembers] = useState(null);

    const widgetKeys = (dashboardWidgets?.length ? dashboardWidgets : DEFAULT_WIDGETS);

    // Collections the attention list, schedule and recent activity read.
    const baseNeeds = useMemo(() => {
        const keys = attentionNeeds(visible, { isFinance });
        if (showEvents) keys.push('upcomingEvents', 'ticketOrders');
        // The Landing site and App areas.
        if (visible.has('inbox')) keys.push('messages');
        if (visible.has('portfolio')) keys.push('portfolio');
        if (visible.has('blog')) keys.push('posts');
        if (visible.has('creators') || visible.has('campaigns')) keys.push('creators', 'campaigns');
        if (visible.has('giveaways')) keys.push('giveaways');
        if (visible.has('gigs')) keys.push('volunteerGigs');
        if (visible.has('forms')) keys.push('forms');
        return keys;
    }, [visible, isFinance]);

    // The registry is rebuilt from live state; first pass is only for its `needs` lists.
    const state = useStore();
    const registry = useMemo(() => {
        const all = buildRegistry(state, members);
        if (isFinance) return all;
        return Object.fromEntries(Object.entries(all).filter(([, m]) => !m.finance));
    }, [state, members, isFinance]);

    const widgetNeeds = useMemo(() => {
        const keys = pickerOpen ? Object.keys(registry) : widgetKeys;
        return keys.flatMap(k => registry[k]?.needs || []);
    }, [pickerOpen, registry, widgetKeys]);

    const subscriptions = useMemo(() => [...new Set([...baseNeeds, ...widgetNeeds])].sort(), [baseNeeds, widgetNeeds]);
    useStoreSnapshot(subscriptions);

    const showMemberCounts = pickerOpen || widgetKeys.some(k => MEMBER_METRICS.has(k));

    useEffect(() => {
        // Moves past events into the portfolio; runs on dashboard visits by full-access staff.
        if (isFullAccess) archivePastEvents?.();
    }, [isFullAccess, archivePastEvents]);

    // Tiles saved earlier that no longer exist (e.g. the old Artistant ones) just drop out.
    const widgets = widgetKeys.filter(key => registry[key]).map(key => ({ key, ...registry[key] }));

    // ── needs attention ── (rules live in components/admin/dashboard/attention.js)
    const attention = useMemo(
        () => buildAttention(state, visible, { isFinance, isFullAccess }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [state.invoices, state.spends, state.ticketOrders, state.upcomingEvents, state.proposals, state.agreements, state.creators, state.campaigns, state.giveaways, state.emailCampaigns, state.admins, state.messages, state.maintenanceState, visible, isFinance, isFullAccess]
    );
    const [showAllAttention, setShowAllAttention] = useState(false);
    const attentionShown = showAllAttention ? attention : attention.slice(0, 5);

    // ── schedule ──
    const upcoming = useMemo(() => {
        const now = Date.now() - 6 * 3600000; // keep tonight's event on the list while it runs
        return withoutTrips(state.upcomingEvents)
            .filter(e => !e.isForm)
            .map(e => ({ ...e, when: toDate(e.date) }))
            .filter(e => e.when && e.when.getTime() >= now)
            .sort((a, b) => a.when - b.when)
            .slice(0, 5);
    }, [state.upcomingEvents]);

    const ordersByEvent = useMemo(() => {
        const map = {};
        (state.ticketOrders || []).forEach(o => {
            if (!['approved', 'dispatched', 'confirmed', 'attended'].includes(o.status)) return;
            map[o.eventId] = (map[o.eventId] || 0) + ((o.items || []).reduce((n, it) => n + Number(it.count || 0), 0) || 1);
        });
        return map;
    }, [state.ticketOrders]);

    // ── recent documents ──
    const recent = useMemo(() => {
        const rows = [];
        if (visible.has('invoices')) (state.invoices || []).forEach(i => rows.push({ id: `i-${i.id}`, kind: 'Invoice', tone: 'blue', icon: FileText, title: i.clientName || 'Untitled invoice', meta: i.invoiceNumber ? `#${i.invoiceNumber}` : inr(invoiceTotal(i)), status: i.status, at: toDate(i.updatedAt || i.createdAt), link: `/admin/edit-invoice/${i.id}` }));
        if (visible.has('proposals')) (state.proposals || []).forEach(p => rows.push({ id: `p-${p.id}`, kind: 'Proposal', tone: 'violet', icon: FileSpreadsheet, title: p.clientName || 'Untitled proposal', meta: p.proposalNumber || '', status: p.status || 'Draft', at: toDate(p.updatedAt || p.createdAt), link: `/admin/edit-proposal/${p.id}` }));
        if (visible.has('contracts')) (state.agreements || []).forEach(a => rows.push({ id: `a-${a.id}`, kind: 'Contract', tone: 'amber', icon: Scale, title: a.parties?.secondParty?.name || a.details?.projectName || 'Untitled contract', meta: a.agreementNumber || '', status: a.status || 'Draft', at: toDate(a.updatedAt || a.createdAt), link: `/admin/agreements/edit/${a.id}` }));
        return rows.filter(r => r.at).sort((a, b) => b.at - a.at).slice(0, 6);
    }, [state.invoices, state.proposals, state.agreements, visible]);

    // ── finance snapshot ──
    const finance = useMemo(() => {
        if (!visible.has('invoices')) return null;
        const invoices = state.invoices || [];
        const unpaid = invoices.filter(i => invoiceBalance(i) > 0);
        const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
        // Money recorded this month (full and part payments), same as the invoices page.
        const paidThisMonth = invoices.reduce((sum, i) => sum + invoiceCollectedSince(i, monthStart), 0);
        // Who owes what: unpaid balances grouped by client, largest first.
        const clients = {};
        unpaid.forEach(i => {
            const name = (i.clientName || 'Unnamed client').trim();
            const key = name.toLowerCase();
            clients[key] = clients[key] || { name, balance: 0, count: 0, overdue: false };
            clients[key].balance += invoiceBalance(i);
            clients[key].count += 1;
            if (isInvoiceOverdue(i)) clients[key].overdue = true;
        });
        return {
            outstanding: unpaid.reduce((a, i) => a + invoiceBalance(i), 0),
            unpaidCount: unpaid.length,
            paidThisMonth,
            total: invoices.length,
            byClient: Object.values(clients).sort((a, b) => b.balance - a.balance),
        };
    }, [state.invoices, visible]);

    // ── Landing site area ──
    const siteArea = useMemo(() => {
        if (!['site', 'portfolio', 'brands', 'blog', 'inbox'].some(id => visible.has(id))) return null;
        const ss = state.siteSettings || {};
        const locked = Boolean(state.maintenanceState?.global);
        const sectionsOn = ['showUpcomingEvents', 'showPastClients', 'showCreatorTestimonials'].filter(k => ss[k] !== false).length;
        const posts = state.posts || [];
        const published = posts.filter(p => String(p.status || '').toLowerCase() === 'published').length;
        const unread = (state.messages || []).filter(m => m.status === 'new').length;
        const rows = [];
        if (visible.has('site')) {
            rows.push({ label: 'Status', value: locked ? 'Locked' : 'Live', tone: locked ? 'red' : 'green', hint: locked ? 'Visitors see the maintenance page' : 'Open to everyone', to: '/admin/site' });
            rows.push({ label: 'Sections on', value: `${sectionsOn} of 3`, hint: 'Upcoming events, partner brands, testimonials', to: '/admin/site' });
        }
        if (visible.has('inbox')) rows.push({ label: 'New enquiries', value: unread, tone: unread ? 'amber' : undefined, hint: 'From the contact form', to: '/admin/messages' });
        if (visible.has('portfolio')) rows.push({ label: 'Work', value: (state.portfolio || []).length, hint: 'Projects in “Nights we built”', to: '/admin/concertzone' });
        if (visible.has('blog')) rows.push({ label: 'ConcertZone stories', value: published, hint: posts.length - published ? `${posts.length - published} in drafts` : 'Published', to: '/admin/blog' });
        return rows;
    }, [state.siteSettings, state.maintenanceState, state.posts, state.messages, state.portfolio, visible]);

    // ── App area ──
    const appArea = useMemo(() => {
        if (!['campaigns', 'creators', 'guestlists', 'giveaways', 'gigs', 'forms', 'ticketing'].some(id => visible.has(id))) return null;
        const now = new Date();
        const rows = [];
        if (visible.has('creators')) {
            const waiting = (state.creators || []).filter(c => !c.profileStatus || c.profileStatus === 'pending' || c.profileStatus === 'pending_verification').length;
            rows.push({ label: 'Creators waiting', value: waiting, tone: waiting ? 'amber' : undefined, hint: 'New applications to review', to: '/admin/creators?status=pending' });
        }
        if (visible.has('campaigns')) {
            const open = (state.campaigns || []).filter(c => campaignStatus(c) === 'open').length;
            rows.push({ label: 'Open campaigns', value: open, tone: open ? 'pink' : undefined, hint: `${(state.campaigns || []).length} in total`, to: '/admin/campaigns' });
        }
        if (visible.has('guestlists')) {
            const lists = (state.upcomingEvents || []).filter(e => (e.isGuestlistEnabled || e.guestlistEnabled) && (toDate(e.date)?.getTime() || 0) >= now.getTime() - 6 * 3600000).length;
            rows.push({ label: 'Guestlists coming up', value: lists, hint: 'Upcoming events with a guestlist', to: '/admin/guestlists' });
        }
        if (visible.has('giveaways')) {
            const open = (state.giveaways || []).filter(g => giveawayState(g, now) === 'open').length;
            rows.push({ label: 'Giveaways running', value: open, hint: 'Open for entries', to: '/admin/giveaways' });
        }
        if (visible.has('gigs')) rows.push({ label: 'Volunteer gigs', value: (state.volunteerGigs || []).length, hint: 'Listed in Community', to: '/admin/volunteer-gigs' });
        if (visible.has('forms')) rows.push({ label: 'Forms', value: (state.forms || []).length, hint: 'Public forms', to: '/admin/forms' });
        return rows;
    }, [state.creators, state.campaigns, state.upcomingEvents, state.giveaways, state.volunteerGigs, state.forms, visible]);

    const saveWidgets = async (keys) => {
        try {
            await saveDashboardWidgets(keys);
            addToast('Dashboard updated.', 'success');
        } catch {
            addToast('Please try again.', 'error', { title: 'Dashboard not saved' });
            throw new Error('save failed');
        }
    };

    const firstName = (user?.displayName || '').split(' ')[0] || (user?.email || '').split('@')[0];
    const dateLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

    // ── sales chart ──
    const salesViews = useMemo(() => {
        const views = [];
        if (showEvents) {
            const bars = ticketsByDay(state.ticketOrders);
            const sum = (k) => bars.reduce((n, b) => n + b[k], 0);
            views.push({
                id: 'tickets', label: 'Tickets', title: 'Tickets sold in 14 days', total: sum('value').toLocaleString('en-IN'), bars,
                note: isFinance ? `${inr(sum('extra'))} from paid orders.` : 'Paid orders only.', to: '/admin/ticketing', link: 'Ticket sales',
                say: b => plural(b.value, 'ticket'), say2: isFinance ? b => inr(b.extra) : undefined,
            });
        }
        if (visible.has('invoices')) {
            const bars = collectedByMonth(state.invoices);
            views.push({
                id: 'invoices', label: 'Invoices', title: 'Collected on invoices in 6 months', total: inr(bars.reduce((n, b) => n + b.value, 0)), bars,
                note: finance?.outstanding > 0 ? `${inr(finance.outstanding)} still to come.` : 'Nothing outstanding.', to: '/admin/invoices', link: 'Invoices',
                say: b => inr(b.value),
            });
        }
        return views;
    }, [showEvents, isFinance, visible, state.ticketOrders, state.invoices, finance]);

    const waiting = attention.length;

    return (
        <div className={cn(PAGE, 'space-y-11 lg:space-y-14')}>
            {showMemberCounts && <MemberCounts onChange={setMembers} />}

            {/* The app's two-line opening: hello, then how much is waiting. */}
            <div>
                <Headline
                    before={`${greeting()}${firstName ? `, ${firstName}` : ''}.`}
                    title={waiting ? (waiting === 1 ? 'One thing' : `${waiting} things`) : 'You’re all'}
                    word={waiting ? (waiting === 1 ? 'needs you.' : 'need you.') : 'caught up.'}
                    to={waiting === 1 ? attention[0].link : undefined}
                />
                <p className={cn('mt-4 text-[15px]', MUTED)}>
                    {dateLabel}
                    {maintenanceState?.global && <> · <Link to="/admin/system-command" className={cn('font-bold underline underline-offset-4', accent('red').text)}>The site is in maintenance mode</Link></>}
                </p>
                {quickActions.length > 0 && (
                    <nav aria-label="Start something" className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
                        {quickActions.filter(q => q.id !== 'new-event').slice(0, 7).map((q, i) => <Button key={q.id} as={Link} to={q.path} variant={i === 0 ? 'primary' : 'secondary'}><q.icon size={16} /> {q.name}</Button>)}
                    </nav>
                )}
            </div>

            {/* How it's selling, and everything waiting on you across the site, the app and money. */}
            <div className={cn('grid grid-cols-1 gap-4', salesViews.length > 0 && 'xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]')}>
                {salesViews.length > 0 && <SalesCard views={salesViews} className="max-xl:order-2" />}
                <section id="waiting" aria-label="Your move" className={cn(SURFACE, 'flex min-w-0 scroll-mt-24 flex-col p-5 sm:p-6')}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                        <h2 className={cn(H3, 'flex items-center gap-2')}>Your move {waiting > 0 && <span className={cn('text-[0.8em] tabular-nums tracking-normal', MUTED)}>{waiting}</span>}</h2>
                        {waiting > 5 && <button type="button" onClick={() => setShowAllAttention(v => !v)} className={cn(WORD_LINK, '-my-2')}>{showAllAttention ? 'Show fewer' : 'Show all'}</button>}
                    </div>
                    {waiting > 0 ? <ul>{attentionShown.map(item => <MoveRow key={item.id} item={item} />)}</ul> : (
                        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                            <IconTile icon={CheckCircle2} size="lg" />
                            <p className="mt-4 text-[20px] font-extrabold tracking-[-0.03em]">All done</p>
                            <p className={cn('mt-1 text-[15px]', MUTED)}>Nothing is waiting on you right now.</p>
                        </div>
                    )}
                </section>
            </div>

            {/* Pinned numbers */}
            <Section
                title="In numbers"
                action={isFullAccess && <Button size="sm" onClick={() => setPickerOpen(true)}>Choose</Button>}
            >
                <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                    {widgets.map(w => <StatTile key={w.key} to={w.link} tone={w.tone} icon={w.icon} label={w.label} value={w.value} hint={w.detail} />)}
                </div>
            </Section>

            {showEvents && (
                <Section title="Coming up" action={<Link to="/admin/ticketing" className={WORD_LINK}>All shows</Link>}>
                    {upcoming.length === 0 ? (
                        <div className={SURFACE}><EmptyState icon={Ticket} title="No shows ahead" description="Add one and it shows up here with its sales." action={<Button as={Link} to="/admin/ticketing?new=sale" variant="primary">New ticket sale</Button>} /></div>
                    ) : (
                        <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:gap-4 sm:px-0 [&::-webkit-scrollbar]:hidden">
                            {upcoming.map(event => <li key={event.id} className="w-[78%] max-w-[330px] shrink-0 snap-start"><ShowCard event={event} sold={ordersByEvent[event.id] || 0} /></li>)}
                        </ul>
                    )}
                </Section>
            )}

            {/* The three parts of the business: the app, money, the website. */}
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
                {appArea?.length > 0 && <AreaCard title="The app" icon={Smartphone}><Lines rows={appArea} /></AreaCard>}
                {(finance || siteArea?.length > 0) && (
                <div className="space-y-4">
                {finance && (
                    <AreaCard title="Money" icon={Wallet}>
                        <ul className={HAIR}>
                            <Line to="/admin/invoices?filter=unpaid" title="Still owed to us" hint={`${finance.unpaidCount} unpaid ${finance.unpaidCount === 1 ? 'invoice' : 'invoices'}`} end={inr(finance.outstanding)} endClass={finance.outstanding > 0 ? accent('amber').text : undefined} />
                            <Line to="/admin/invoices" title="Collected this month" hint={`${finance.total} invoices in total`} end={inr(finance.paidThisMonth)} endClass={finance.paidThisMonth > 0 ? accent('green').text : undefined} />
                            {finance.byClient.slice(0, 4).map(c => (
                                <Line key={c.name} to={`/admin/invoices?filter=unpaid&q=${encodeURIComponent(c.name)}`} title={c.name} hint={`Owes on ${plural(c.count, 'invoice')}${c.overdue ? ', overdue' : ''}`} end={inr(c.balance)} endClass={c.overdue ? accent('red').text : undefined} />
                            ))}
                        </ul>
                        {finance.byClient.length > 4 && <Link to="/admin/invoices?filter=unpaid" className={WORD_LINK}>{finance.byClient.length - 4} more clients</Link>}
                    </AreaCard>
                )}
                {siteArea?.length > 0 && <AreaCard title="The website" icon={Globe}><Lines rows={siteArea} /></AreaCard>}
                </div>
                )}
                {recent.length > 0 && (
                    <AreaCard title="Recently edited" icon={FileText}>
                        <ul className={HAIR}>
                            {recent.map(row => <Line key={row.id} to={row.link} title={row.title} hint={[row.kind, row.meta, relative(row.at)].filter(Boolean).join(' · ')} end={row.status ? <Badge tone={statusTone(row.status)}>{row.status}</Badge> : undefined} />)}
                        </ul>
                    </AreaCard>
                )}
            </div>

            {isFullAccess && (
                <WidgetPicker
                    open={pickerOpen}
                    onClose={() => setPickerOpen(false)}
                    registry={registry}
                    current={widgetKeys}
                    onSave={saveWidgets}
                />
            )}
        </div>
    );
};

export default Dashboard;
