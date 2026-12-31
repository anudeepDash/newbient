import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CheckCheck from '../icons/check-check';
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
 * The bell's list: your notifications plus global announcements, by day, each
 * with its poster or a small plain icon on a quiet tile (stickers and colour
 * blocks were too much here). New ones sit on a card; ones you've opened go flat. lib/notificationList
 * decides what each one is about. Phones: a sheet. Desktop: a panel on the
 * right, under the bell.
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
            className={cn(
                'flex w-full items-start gap-3.5 rounded-[1.25rem] p-3 text-left',
                Tag === 'button' && 'transition-[background-color,transform] duration-200 active:scale-[0.985]',
                unread
                    ? 'bg-white shadow-[0_10px_26px_-18px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-black/[0.06] dark:bg-white/[0.08] dark:shadow-none dark:ring-white/[0.1]'
                    : linked && 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
            )}
        >
            {/* One shape for posters and icons (16:9), so the text starts on one line all the way down. */}
            <span aria-hidden="true" className={cn('relative mt-0.5 flex aspect-video w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-[0.65rem] bg-black/[0.05] dark:bg-white/[0.07]', unread ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-zinc-400')}>
                {picture
                    ? <SmoothImage src={sizedImage(picture, 320)} placeholder={sizedImage(picture, 160)} whole className="h-full w-full object-cover" />
                    : <Icon size={18} />}
            </span>
            <span className="min-w-0 flex-1">
                <span className={cn('block text-[15px] leading-snug [overflow-wrap:anywhere]', unread ? 'font-bold' : 'font-semibold text-gray-700 dark:text-zinc-300')}>{titleOf(n)}</span>
                {/* Cut short only when tapping shows the rest. */}
                {isPresent(body) && <span className={cn('mt-0.5 block whitespace-pre-line text-[14px] leading-snug text-gray-600 [overflow-wrap:anywhere] dark:text-zinc-400', linked && 'line-clamp-3')}>{body}</span>}
                <span className="mt-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-gray-600 dark:text-zinc-400">
                    {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-neon-pink"><span className="sr-only">{t('New')}</span></span>}
                    {[t(label), when].filter(Boolean).join(' · ')}
                </span>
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
            header={(
                <div className="flex min-h-10 flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <h2 className="font-heading text-[24px] font-extrabold tracking-[-0.03em] lg:text-[28px]">{t('Notifications')}</h2>
                    {unreadCount > 0 && <span className="text-[14px] font-semibold text-gray-600 dark:text-zinc-400">{t('{n} new', { n: unreadCount })}</span>}
                </div>
            )}
        >
            <AuthGate title={t('Your notifications')} message={t('Sign in to see updates about your passes, campaigns and giveaways.')}>
                {filters.length > 0 && (
                    <div role="group" aria-label={t('Show')} className={cn('mb-5 flex gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', phone ? '-mx-5 px-5' : '-mx-7 px-7')}>
                        {filters.map(({ id, unread }) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={filter === id}
                                onClick={() => setPicked(id)}
                                className={cn(
                                    'flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition-colors',
                                    filter === id ? 'bg-gray-950 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] text-gray-700 hover:bg-black/[0.08] dark:bg-white/[0.07] dark:text-zinc-300 dark:hover:bg-white/[0.12]'
                                )}
                            >
                                {t(FILTERS[id])}
                                {id !== 'all' && unread > 0 && <span className="h-1.5 w-1.5 rounded-full bg-neon-pink"><span className="sr-only">{t('{n} new', { n: unread })}</span></span>}
                            </button>
                        ))}
                    </div>
                )}
                <PushOffer />
                {notifications.length === 0 ? <Empty onExplore={() => { onClose(); navigate(appPath('/explore')); }} /> : (
                    <div className="space-y-6">
                        {groups.map(({ id, items }, i) => (
                            <section key={id} aria-label={t(DAYS[id])}>
                                <div className="mb-2 flex items-center justify-between gap-3">
                                    <h3 className="font-heading text-[16px] font-extrabold tracking-[-0.02em]">{t(DAYS[id])}</h3>
                                    {/* Reads everything, so it's offered on All only. */}
                                    {i === 0 && filter === 'all' && unreadCount > 0 && <Button size="sm" variant="ghost" icon={CheckCheck} className="-my-2 -mr-3 whitespace-nowrap px-3" onClick={() => markAllRead()}>{t('Mark all read')}</Button>}
                                </div>
                                <ul className="-mx-2 space-y-1.5">
                                    {items.map(n => <li key={n.id}><Row n={n} onOpen={openItem} /></li>)}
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
