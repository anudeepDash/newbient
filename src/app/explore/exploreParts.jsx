import React from 'react';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import ListChecks from 'lucide-react/dist/esm/icons/list-checks';
import Gift from 'lucide-react/dist/esm/icons/gift';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';

/* Small pieces Explore's featured carousel and tiles share. */

export const KIND_ICON = { shows: Ticket, guestlist: ListChecks, giveaway: Gift };

/* "Promoted" for paid placements, "Featured" for ones the team pinned, else the admin's own label. */
export const FlagChip = ({ item, className }) => {
    const t = useT();
    const text = item.promoted ? t('Promoted') : item.featured ? t('Featured') : item.label;
    if (!text) return null;
    return (
        <span className={cn(
            'rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em]',
            item.promoted ? 'bg-neon-green text-black' : 'bg-black/55 text-white ring-1 ring-inset ring-white/25 backdrop-blur-md',
            className
        )}>{text}</span>
    );
};

/* A poster with no picture: the kind's mark on the brand gradient. */
export const PosterFallback = ({ kind, className }) => {
    const Icon = KIND_ICON[kind] || Ticket;
    return (
        <div className={cn('flex h-full w-full items-center justify-center bg-[radial-gradient(80%_80%_at_80%_10%,rgba(57,255,20,0.25),transparent_60%),linear-gradient(160deg,#15171d,#050608)]', className)}>
            <Icon size={34} className="text-neon-green/70" strokeWidth={1.6} />
        </div>
    );
};
