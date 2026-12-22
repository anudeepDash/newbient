import React from 'react';
import { GhumiBadge, GhumiMark, OnlyGenderBadge } from '../../components/app/GhumiBrand';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import ListChecks from 'lucide-react/dist/esm/icons/list-checks';
import Gift from 'lucide-react/dist/esm/icons/gift';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';

/* Small pieces Explore's featured carousel and tiles share. */

/* Trips carry Ghumi Ghumi India's plane-and-loop mark (lime on the cobalt tile). */
const TripsMark = ({ size = 20 }) => <GhumiMark size={size + 8} tile={false} title="" className="-ml-1 -mt-1" />;
export const KIND_ICON = { shows: Ticket, trips: TripsMark, guestlist: ListChecks, giveaway: Gift };

/* "Promoted" for paid placements, "Featured" for ones the team pinned, else the admin's own label. */
export const FlagChip = ({ item, className }) => {
    const t = useT();
    const text = item.promoted ? t('Promoted') : item.featured ? t('Featured') : item.label;
    // A Ghumi Ghumi India trip carries the brand's badge, next to any flag.
    if (item.brand === 'ghumi') {
        return (
            <span className={cn('flex items-center gap-1.5', className)}>
                <GhumiBadge className="shadow-md" />
                {item.onlyGender && <OnlyGenderBadge gender={item.onlyGender} />}
                {text && <FlagChip item={{ ...item, brand: null }} />}
            </span>
        );
    }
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
        <div className={cn('flex h-full w-full items-center justify-center bg-[radial-gradient(80%_80%_at_80%_10%,rgba(57,255,20,0.25),transparent_60%),linear-gradient(160deg,#15171d,#050608)]', className)}
            style={kind === 'trips' ? { background: '#3D3BF3' } : undefined}>
            <Icon size={34} className="text-neon-green/70" strokeWidth={1.6} />
        </div>
    );
};
