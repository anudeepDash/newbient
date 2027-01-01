import React from 'react';
import { GhumiMark } from '../../components/app/GhumiBrand';
import Ticket from '../../icons/ticket';
import ListChecks from '../../icons/list-checks';
import Gift from '../../icons/gift';
import { GlassChip, MetaPill } from '../../components/app';
import { cn } from '../../lib/utils';
import { t as tNow } from '../../i18n';

/* Small pieces Explore's cards share. */

/* Trips carry Ghumi Ghumi India's plane-and-loop mark (lime on the cobalt tile). */
const TripsMark = ({ size = 20 }) => <GhumiMark size={size + 8} tile={false} title="" className="-ml-1 -mt-1" />;
export const KIND_ICON = { shows: Ticket, trips: TripsMark, guestlist: ListChecks, giveaway: Gift };

/* One of a kind, for a line above a title ("GROUP TRIP · 7:30 PM"). */
export const KIND_ONE = { shows: 'Show', trips: 'Group trip', guestlist: 'Guestlist', giveaway: 'Giveaway' };

/* A poster with no picture: the kind's mark on the brand gradient. */
export const PosterFallback = ({ kind, className }) => {
    const Icon = KIND_ICON[kind] || Ticket;
    return (
        <div className={cn('flex h-full w-full items-center justify-center bg-[radial-gradient(80%_80%_at_80%_10%,rgba(57,255,20,0.25),transparent_60%),linear-gradient(160deg,#15171d,#050608)]', className)}
            style={kind === 'trips' ? { background: '#3D3BF3' } : undefined}>
            <Icon size={52} variant="sticker" className="-rotate-6" />
        </div>
    );
};

/*
 * Every item draws as the app's own Card (the same cards as Home), built by
 * cards.jsx / tickets/ticketCard. A paid one says so; one of ours (`ours`, set
 * by home/useHomeItems) or one the team pinned says Featured. Never both: a paid place is always named as one.
 */
export const withCard = (item, card) => {
    if (!item.promoted && !item.ours && !item.featured) return { ...item, card };
    const label = item.promoted ? tNow('Promoted') : tNow('Featured');
    // A "Women only" or "Men only" trip already fills the pill row: beside its logo instead, or the dates get cut off.
    if (item.onlyGender && card.brand) return { ...item, card: { ...card, eyebrow: null, brand: <>{card.brand}<MetaPill label={label} tone="accent" /></> } };
    return { ...item, card: { ...card, badges: <>{card.badges}<GlassChip label={label} tone="accent" /></> } };
};
