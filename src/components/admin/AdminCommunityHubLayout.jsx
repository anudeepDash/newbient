import React, { createContext, useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { useStore } from '../../lib/store';
import { getAdminNav, findActiveNavItem } from '../../constants/adminNavigation';
import { sizedImage } from '../../lib/image';
import { IconTile } from './ui';
import { usePageBadges } from './shell/pageBadges';

/*
 * Page frame for admin screens: the page's icon and its name in the app's big headline
 * type, one line under it, and the page's buttons on the right; then the content.
 * The row of sibling pages above it belongs to the shell. `tabBadges` puts counts on
 * that row by page id.
 */

const ActionSlot = createContext(null);

/** Puts a page's buttons in the title row when the page sits inside a shared layout. */
export const HeaderActions = ({ children }) => {
    const slot = useContext(ActionSlot);
    return slot ? createPortal(children, slot) : null;
};

/** Width and side padding of every admin page; the same as the top bar's. */
export const PAGE = 'mx-auto w-full max-w-[1480px] px-4 pb-10 pt-7 font-heading sm:px-6 lg:px-8 lg:pt-10';
export const PAGE_TITLE = 'font-heading text-[32px] font-extrabold leading-[1.12] tracking-[-0.03em] text-gray-950 dark:text-white sm:text-[38px] lg:text-[46px]';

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

const AdminCommunityHubLayout = ({ children, title, description, action, studioHeader, tabBadges }) => {
    const location = useLocation();
    const role = useStore(s => s.user?.role);
    const cards = useStore(s => s.maintenanceState?.features);
    const [slot, setSlot] = useState(null);
    const entry = useMemo(() => findActiveNavItem(getAdminNav(role, cards || {}), location.pathname), [role, cards, location.pathname]);
    usePageBadges(tabBadges);
    const header = studioHeader || { title: entry?.name || 'Admin' };
    const Mark = header.icon || entry?.icon;
    const heading = [humanize(header.title), humanize(header.subtitle)].filter(Boolean).join(' ');
    // A record's own name (an event, a client) can be long: a step smaller, so it stays on two lines.
    const long = String(heading).length > 26;

    return (
        <ActionSlot.Provider value={slot}>
            <div className={PAGE}>
                <header className="mb-7 flex flex-col gap-5 lg:mb-9 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
                    <div className="flex min-w-0 items-center gap-4">
                        {!header.logo && Mark && <IconTile icon={Mark} size="lg" />}
                        {header.logo && (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-black p-0.5 dark:bg-white/5">
                                <img src={sizedImage(header.logo, 160)} alt="" className="h-full w-full object-contain" />
                            </div>
                        )}
                        <div className="min-w-0">
                            <h1 className={cn(PAGE_TITLE, 'line-clamp-2 break-words', long && 'text-[26px] sm:text-[30px] lg:text-[36px]')}>{heading}</h1>
                            {header.description && <p className="mt-2 max-w-2xl text-[15px] leading-snug text-gray-600 dark:text-zinc-400">{header.description}</p>}
                        </div>
                    </div>
                    {/* The page's buttons: right of the title on wide screens, under it on smaller ones. */}
                    <div ref={setSlot} className="relative z-20 w-full shrink-0 empty:hidden sm:w-auto">{action || null}</div>
                </header>

                <div className="relative min-h-[50dvh]">
                    {(title || description) && (
                        <div className="mb-6 min-w-0">
                            {title && <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.03em]">{humanize(title)}</h2>}
                            {description && <p className="mt-1 text-[14px] text-gray-600 dark:text-zinc-400">{sentence(description)}</p>}
                        </div>
                    )}
                    {children}
                </div>
            </div>
        </ActionSlot.Provider>
    );
};

export default AdminCommunityHubLayout;
