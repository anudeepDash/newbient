import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import House from 'lucide-react/dist/esm/icons/house';
import TrendingUp from 'lucide-react/dist/esm/icons/trending-up';
import BriefcaseBusiness from 'lucide-react/dist/esm/icons/briefcase-business';
import ReceiptIndianRupee from 'lucide-react/dist/esm/icons/receipt-indian-rupee';
import MessageCircle from 'lucide-react/dist/esm/icons/message-circle';
import { cn } from '../../lib/utils';

/*
 * The client's menu, built like the app's own tab bar (src/app/AppLayout.jsx): on phones and tablets a
 * floating glass pill where only the active place shows its name; on desktop a pill in the top bar.
 * Keep the two looking the same.
 */
const ICONS = { home: House, results: TrendingUp, work: BriefcaseBusiness, billing: ReceiptIndianRupee, chat: MessageCircle };
const spring = { type: 'spring', stiffness: 500, damping: 40 };

const TabIcon = ({ item, size }) => {
    const Icon = ICONS[item.id];
    return (
        <span className="relative">
            <Icon size={size} strokeWidth={item.active ? 2.3 : 1.9} className={item.active ? 'text-emerald-600 dark:text-neon-green' : undefined} />
            {item.todo && !item.active && <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-red-500" />}
        </span>
    );
};

export const TopMenu = ({ items, className }) => (
    <nav aria-label="Dashboard" className={cn('hidden w-fit items-center gap-1 rounded-full bg-black/[0.04] p-1 ring-1 ring-inset ring-black/[0.04] dark:bg-white/[0.05] dark:ring-white/[0.06] lg:flex', className)}>
        {items.map(m => (
            <Link key={m.id} to={m.to} aria-current={m.active ? 'page' : undefined} className={cn('relative flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14px] font-bold transition-colors', m.active ? 'text-gray-900 dark:text-white' : 'text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white')}>
                {m.active && <motion.span layoutId="client-top-tab" transition={spring} className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.1)] dark:bg-white/[0.14] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]" />}
                <TabIcon item={m} size={17} />
                <span className="relative">{m.label}{m.todo && <span className="sr-only">, needs you</span>}</span>
            </Link>
        ))}
    </nav>
);

/** `inline`: in the page instead of floating (the team's preview, where the admin has its own bar). */
export const BottomMenu = ({ items, inline }) => (
    <nav aria-label="Dashboard" className={cn('pointer-events-none flex justify-center lg:hidden', inline ? 'mb-6' : 'fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-5')}>
        <div className="pointer-events-auto relative flex items-center gap-1 rounded-full border border-white/60 bg-white/80 p-1.5 shadow-[0_10px_40px_-8px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.9)] supports-[backdrop-filter]:bg-white/55 supports-[backdrop-filter]:backdrop-blur-2xl supports-[backdrop-filter]:backdrop-saturate-[1.8] dark:border-white/[0.12] dark:bg-[#15171d]/90 dark:shadow-[0_10px_40px_-8px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)] dark:supports-[backdrop-filter]:bg-[#15171d]/55">
            {items.map(m => (
                <Link
                    key={m.id}
                    to={m.to}
                    aria-current={m.active ? 'page' : undefined}
                    aria-label={m.todo ? `${m.label}, needs you` : m.label}
                    className={cn('relative flex h-12 items-center justify-center rounded-full transition-[padding,color] duration-300', m.active ? 'gap-2 pl-4 pr-5 text-gray-900 max-[359px]:w-12 max-[359px]:px-0 dark:text-white' : 'w-12 text-gray-500 active:scale-95 dark:text-zinc-400')}
                    style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                    {m.active && <motion.span layoutId="client-tab-pill" transition={spring} className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.12)] dark:bg-white/[0.14] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]" />}
                    <TabIcon item={m} size={21} />
                    {m.active && <span className="relative whitespace-nowrap text-[14px] font-bold max-[359px]:sr-only">{m.label}</span>}
                </Link>
            ))}
        </div>
    </nav>
);
