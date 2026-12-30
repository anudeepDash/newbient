import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { useStore } from '../../lib/store';
import { accent, useAccent } from './theme';
import { getAdminNav, findActiveNavItem, findActiveTab } from '../../constants/adminNavigation';
import { sizedImage } from '../../lib/image';

/*
 * Page frame for admin screens: title row (with the page's buttons on the right),
 * then the tabs of the sidebar entry the page belongs to, then the content.
 * Tabs come from constants/adminNavigation.js, never from the page. A page showing
 * one record or an editor passes `hideTabs`; `tabBadges` puts counts on tabs by id.
 */

const ActionSlot = createContext(null);

/** Puts a page's buttons in the title row when the page sits inside a shared layout. */
export const HeaderActions = ({ children }) => {
    const slot = useContext(ActionSlot);
    return slot ? createPortal(children, slot) : null;
};

// Older pages pass titles in capitals ("CREATOR", "PORTAL"); show them as words.
const humanize = (text) => {
    if (typeof text !== 'string') return text;
    if (text !== text.toUpperCase() || !/[A-Z]/.test(text)) return text;
    return text.toLowerCase().replace(/(^|\s|-)([a-z])/g, (m, sep, ch) => sep + ch.toUpperCase());
};

const sentence = (text) => {
    if (typeof text !== 'string' || text !== text.toUpperCase() || !/[A-Z]/.test(text)) return text;
    const lower = text.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
};

const SectionTabs = ({ tabs, activeTab, badges }) => {
    const location = useLocation();
    const a = useAccent();
    const scrollerRef = useRef(null);

    // Keep the active tab visible on narrow screens.
    useEffect(() => {
        const el = scrollerRef.current?.querySelector('[aria-current="page"]');
        el?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }, [location.pathname, location.search]);

    return (
        <div className="relative -mx-4 sm:mx-0">
            <div
                ref={scrollerRef}
                className="flex gap-1 overflow-x-auto border-b border-black/[0.07] px-4 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] dark:border-white/[0.07] sm:px-0 [&::-webkit-scrollbar]:hidden"
            >
                {tabs.map(tab => {
                    const Icon = tab.icon;
                    const active = tab === activeTab;
                    const badge = badges?.[tab.id];
                    return (
                        <Link
                            key={tab.id}
                            to={tab.path}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                                'relative flex h-11 shrink-0 items-center gap-2 px-3 text-[13px] font-semibold transition-colors',
                                active ? 'text-gray-900 dark:text-white' : 'text-gray-500 hover:text-gray-900 dark:text-zinc-500 dark:hover:text-white'
                            )}
                        >
                            {Icon && <Icon size={15} className={active ? a.text : ''} />}
                            <span className="whitespace-nowrap">{tab.name}</span>
                            {badge > 0 && (
                                <span className={cn('rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums', accent('amber').chip)}>
                                    {badge}
                                </span>
                            )}
                            {active && <span className={cn('absolute inset-x-2 -bottom-px h-0.5 rounded-full', a.dot)} />}
                        </Link>
                    );
                })}
            </div>
        </div>
    );
};

const AdminCommunityHubLayout = ({ children, title, description, action, studioHeader, hideTabs = false, tabBadges }) => {
    const moduleAccent = useAccent();
    const location = useLocation();
    const role = useStore(s => s.user?.role);
    const cards = useStore(s => s.maintenanceState?.features);
    const [slot, setSlot] = useState(null);
    const entry = useMemo(() => findActiveNavItem(getAdminNav(role, cards || {}), location.pathname), [role, cards, location.pathname]);
    const tabs = entry?.tabs || [];
    const header = studioHeader || { title: entry?.name || 'Admin', icon: entry?.icon };
    const HeaderIcon = header.icon;
    const heading = [humanize(header.title), humanize(header.subtitle)].filter(Boolean).join(' ');

    return (
        <ActionSlot.Provider value={slot}>
            <div className="mx-auto w-full max-w-[1600px] px-4 pb-10 pt-5 font-heading sm:px-6 lg:px-10 lg:pt-8">
                <header className="mb-5 flex flex-col gap-4 lg:mb-6 xl:flex-row xl:items-center xl:justify-between">
                    <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                        {header.logo ? (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-black/[0.06] bg-black p-0.5 dark:border-white/[0.08] dark:bg-white/5">
                                <img src={sizedImage(header.logo, 160)} alt="" className="h-full w-full object-contain" />
                            </div>
                        ) : HeaderIcon ? (
                            // The section colour, so every page header matches its sidebar entry.
                            <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl sm:h-12 sm:w-12', moduleAccent.chip)}>
                                <HeaderIcon size={21} />
                            </div>
                        ) : null}
                        <div className="min-w-0">
                            <h1 className="truncate text-xl font-extrabold tracking-tight text-gray-950 dark:text-white sm:text-2xl lg:text-[28px] lg:leading-tight">{heading}</h1>
                            {/* Phones wrap the line rather than cut it off mid-word. */}
                            {header.description && <p className="mt-0.5 line-clamp-2 text-[13px] font-medium leading-snug text-gray-500 dark:text-zinc-400 sm:line-clamp-1 sm:text-sm">{header.description}</p>}
                        </div>
                    </div>
                    {/* The page's buttons: right of the title on wide screens, under it on smaller ones. */}
                    <div ref={setSlot} className="relative z-20 w-full shrink-0 empty:hidden sm:w-auto">{action || null}</div>
                </header>

                {!hideTabs && tabs.length > 1 && (
                    <div className="mb-6">
                        <SectionTabs tabs={tabs} activeTab={findActiveTab(entry, location.pathname)} badges={tabBadges} />
                    </div>
                )}

                <div className="relative min-h-[50dvh]">
                    {(title || description) && (
                        <div className="mb-6 min-w-0">
                            {title && <h2 className="text-lg font-extrabold tracking-tight text-gray-900 dark:text-white sm:text-xl">{humanize(title)}</h2>}
                            {description && <p className="mt-1 text-[13px] font-medium text-gray-500 dark:text-zinc-400">{sentence(description)}</p>}
                        </div>
                    )}
                    {children}
                </div>
            </div>
        </ActionSlot.Provider>
    );
};

export default AdminCommunityHubLayout;
