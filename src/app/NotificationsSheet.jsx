import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Bell from '../icons/bell';
import Ticket from '../icons/ticket';
import List from '../icons/list';
import CalendarDays from '../icons/calendar-days';
import Clapperboard from '../icons/clapperboard';
import HandCoins from '../icons/hand-coins';
import Zap from '../icons/zap';
import Gift from '../icons/gift';
import GraduationCap from '../icons/graduation-cap';
import MessageSquare from '../icons/message-square';
import Users from '../icons/users';
import ClipboardList from '../icons/clipboard-list';
import Megaphone from '../icons/megaphone';
import LayoutDashboard from '../icons/layout-dashboard';
import { cn } from '../lib/utils';
import { isPresent } from '../lib/present';
import { sizedImage } from '../lib/image';
import { isRealNotificationImage } from '../components/ui/NotificationIcon';
import { isNotificationForViewer } from '../lib/store/notifications';
import { filterOf, filtersFor, groupByDay, kindOf, titleOf, whenText } from '../lib/notificationList';
import { useAppStore } from '../lib/store/appStore';
import { Sheet, Button, SmoothImage, useIsPhone } from '../components/app';
import { appPath, isAppHost, landingUrl } from './host';
import { legacyAppPath } from './redirects';
import { moduleForPath } from './modules';
import PushOffer from './PushOffer';
import AuthGate from './auth/AuthGate';
import { useT } from '../i18n';

/*
 * The bell's list: your notifications plus global announcements, by day.
 * Text first: plain rows with a hairline between them, a bare icon, the time on
 * the right, and a poster when there is one. No cards, tiles, stickers, glow or
 * dot grid (owner, 2027-01-01). New ones have a dot and full-strength text; ones
 * you've opened go quiet. lib/notificationList decides what each one is about.
 * Phones: a sheet. Desktop: a panel on the right, under the bell.
 */

const LOOK = {
    ticket: { icon: Ticket, label: 'Ticket' },
    guestlist: { icon: List, label: 'Guestlist' },
    event: { icon: CalendarDays, label: 'Event' },
    campaign: { icon: Clapperboard, label: 'Campaign' },
    payout: { icon: HandCoins, label: 'Payout' },
    creator: { icon: Zap, label: 'Creator' },
    campus: { icon: GraduationCap, label: 'Campus' },
    win: { icon: Gift, label: 'Giveaway' },
    message: { icon: MessageSquare, label: 'Message' },
    gig: { icon: Users, label: 'Gig' },
    form: { icon: ClipboardList, label: 'Form' },
    news: { icon: Megaphone, label: 'News' },
    staff: { icon: LayoutDashboard, label: 'Admin' },
    other: { icon: Bell, label: 'Update' },
};
const FILTERS = { all: 'All', tickets: 'Tickets', creator: 'Creator', campus: 'Campus', other: 'Other' };
const DAYS = { today: 'Today', yesterday: 'Yesterday', week: 'This week', earlier: 'Earlier' };

// Older notifications carry a drawn emoji as a data URL; only a real picture is shown.
const pictureOf = (n) => (isPresent(n.image) && isRealNotificationImage(n.image) ? n.image : null);

const Row = ({ n, onOpen }) => {
    const t = useT();
    const { icon: Icon, label } = LOOK[kindOf(n)];
    const picture = pictureOf(n);
    const linked = isPresent(n.link || n.url);
    const body = n.content || n.message;
    const when = whenText(n);
    const unread = !n.isRead;
    // Nothing to open and already read: it's only text.
    const Tag = linked || unread ? 'button' : 'div';
    return (
        <Tag
            {...(Tag === 'button' && { type: 'button', onClick: () => onOpen(n) })}
            style={{ WebkitTapHighlightColor: 'transparent' }}
            className={cn('group flex w-full items-start gap-4 text-left', Tag === 'button' && 'transition-opacity active:opacity-60')}
        >
            <Icon size={22} aria-hidden="true" className={cn('mt-4 shrink-0', unread ? 'text-gray-900 dark:text-white' : 'text-gray-400 dark:text-zinc-500')} />
            <span className="flex min-w-0 flex-1 items-start gap-4 border-b border-black/[0.07] py-4 group-data-[last]/row:border-0 dark:border-white/[0.08]">
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-3">
                        <span className={cn('min-w-0 flex-1 text-[16px] leading-snug tracking-[-0.01em] [overflow-wrap:anywhere]', unread ? 'font-bold' : 'font-medium text-gray-700 dark:text-zinc-300', linked && 'group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4')}>{titleOf(n)}</span>
                        <span className="flex shrink-0 items-center gap-2 text-[13px] text-gray-600 dark:text-zinc-400">
                            <span className="sr-only">{t(label)}</span>
                            {when}
                            {unread && <span className="h-2 w-2 rounded-full bg-neon-pink"><span className="sr-only">{t('New')}</span></span>}
                        </span>
                    </span>
                    {/* Cut short only when tapping shows the rest. */}
                    {isPresent(body) && <span className={cn('mt-1 block whitespace-pre-line text-[14px] leading-[1.45] text-gray-600 [overflow-wrap:anywhere] dark:text-zinc-400', linked && 'line-clamp-2')}>{body}</span>}
                </span>
                {/* A poster keeps its own 16:9 shape. */}
                {picture && (
                    <span aria-hidden="true" className="relative mt-0.5 aspect-video w-[80px] shrink-0 overflow-hidden rounded-lg bg-black/[0.05] dark:bg-white/[0.07]">
                        <SmoothImage src={sizedImage(picture, 320)} placeholder={sizedImage(picture, 160)} whole className="h-full w-full object-cover" />
                    </span>
                )}
            </span>
        </Tag>
    );
};

const Empty = ({ onExplore }) => {
    const t = useT();
    return (
        <div className="flex flex-col items-center px-4 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/[0.05] text-gray-700 dark:bg-white/[0.07] dark:text-zinc-300"><Bell size={24} /></span>
            <p className="mt-4 font-heading text-[22px] font-extrabold tracking-[-0.03em]">{t('You’re all caught up')}</p>
            <p className="mt-1.5 max-w-[17rem] text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{t('Your passes, campaigns and wins show up here.')}</p>
            <Button variant="secondary" size="sm" className="mt-5" onClick={onExplore}>{t('See what’s on')}</Button>
        </div>
    );
};

const NotificationsSheet = ({ open, onClose }) => {
    const t = useT();
    const navigate = useNavigate();
    const phone = useIsPhone();
    const signedIn = useAppStore(s => Boolean(s.authUser));
    const allNotifications = useAppStore(s => s.notifications);
    const isCreator = useAppStore(s => Boolean(s.profile?.capabilities?.creator || s.creatorProfile));
    // Creators-only notifications are hidden from everyone else.
    const notifications = useMemo(() => (allNotifications || []).filter(n => isNotificationForViewer(n, isCreator)), [allNotifications, isCreator]);
    const unreadCount = signedIn ? notifications.filter(n => !n.isRead).length : 0;
    const markRead = useAppStore(s => s.markNotificationRead);
    const markAllRead = useAppStore(s => s.markAllNotificationsRead);

    const [picked, setPicked] = useState('all');
    const filters = useMemo(() => filtersFor(notifications), [notifications]);
    // A filter whose last notification has gone falls back to All.
    const filter = filters.some(f => f.id === picked) ? picked : 'all';
    const groups = useMemo(() => groupByDay(filter === 'all' ? notifications : notifications.filter(n => filterOf(n) === filter)), [notifications, filter]);

    const openItem = (n) => {
        if (!n.isRead) markRead(n.id);
        const link = n.link || n.url;
        if (!isPresent(link)) return;
        onClose();
        const [linkPath, linkQuery = ''] = link.split('#')[0].split('?');
        const legacy = legacyAppPath(linkPath, linkQuery ? `?${linkQuery}` : '');
        // Links to app.newbi.live (passes, tickets, campaigns) open inside this app, also on previews.
        const appLink = link.match(/^https?:\/\/app\.newbi\.live(\/[^#]*)?/i);
        if (appLink) navigate(appPath(appLink[1] || '/'));
        else if (/^https?:\/\//.test(link)) window.location.href = link;
        // In-app links stay in the app; everything else still lives on the landing site.
        else if (link.startsWith('/app/') || link === '/app') navigate(appPath(link.replace(/^\/app/, '') || '/'));
        // Old creator links (/creator-dashboard?campaignId=…, /campaign/:id) open their app page.
        else if (legacy) navigate(appPath(legacy));
        // Any page of the app: Campus, shows, creators, Explore, passes (modules.js knows them all).
        else if (/^\/(p|t|c|forms|community)(\/|$)/.test(link) || (linkPath !== '/' && moduleForPath(linkPath))) navigate(appPath(link));
        else if (isAppHost()) window.location.href = landingUrl(link);
        else navigate(link);
    };

    return (
        <Sheet
            open={open}
            onClose={onClose}
            side
            // A longer list keeps one height, so switching filters doesn't make the sheet jump.
            size={signedIn && notifications.length > 4 ? 'full' : 'auto'}
            title={t('Notifications')}
            backdrop={<div className="h-full w-full bg-[#f7f7f3] dark:bg-[#0b0d12]" />}
            header={(
                <div className="flex min-h-10 items-center">
                    <h2 className="font-heading text-[24px] font-extrabold tracking-[-0.03em] lg:text-[28px]">{t('Notifications')}</h2>
                </div>
            )}
        >
            <AuthGate title={t('Your notifications')} message={t('Sign in to see updates about your passes, campaigns and giveaways.')}>
                {filters.length > 0 && (
                    <div role="group" aria-label={t('Show')} className={cn('mb-5 flex gap-6 overflow-x-auto border-b border-black/[0.08] [scrollbar-width:none] dark:border-white/[0.1] [&::-webkit-scrollbar]:hidden', phone ? '-mx-5 px-5' : '-mx-7 px-7')}>
                        {filters.map(({ id, unread }) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={filter === id}
                                onClick={() => setPicked(id)}
                                className={cn(
                                    'flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-[15px] font-semibold transition-colors',
                                    filter === id ? 'border-current text-gray-950 dark:text-white' : 'border-transparent text-gray-600 hover:text-gray-950 dark:text-zinc-400 dark:hover:text-white'
                                )}
                            >
                                {t(FILTERS[id])}
                                {unread > 0 && <span className="text-[13px] font-medium tabular-nums opacity-70">{unread}<span className="sr-only"> {t('new')}</span></span>}
                            </button>
                        ))}
                    </div>
                )}
                <PushOffer />
                {notifications.length === 0 ? <Empty onExplore={() => { onClose(); navigate(appPath('/explore')); }} /> : (
                    <div className="space-y-5">
                        {groups.map(({ id, items }, i) => (
                            <section key={id} aria-label={t(DAYS[id])}>
                                <div className="flex min-h-8 items-center justify-between gap-3">
                                    <h3 className="text-[13px] font-semibold text-gray-600 dark:text-zinc-400">{t(DAYS[id])}</h3>
                                    {/* Reads everything, so it's offered on All only. */}
                                    {i === 0 && filter === 'all' && unreadCount > 0 && <button type="button" onClick={() => markAllRead()} className="-my-2 flex h-11 items-center whitespace-nowrap text-[13px] font-semibold underline decoration-black/25 underline-offset-4 dark:decoration-white/30">{t('Mark all read')}</button>}
                                </div>
                                <ul>
                                    {items.map((n, k) => <li key={n.id} className="group/row" data-last={k === items.length - 1 || undefined}><Row n={n} onOpen={openItem} /></li>)}
                                </ul>
                            </section>
                        ))}
                    </div>
                )}
            </AuthGate>
        </Sheet>
    );
};

export default NotificationsSheet;
