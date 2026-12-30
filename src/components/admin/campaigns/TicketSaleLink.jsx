import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Plus from 'lucide-react/dist/esm/icons/plus';
import { useStore } from '../../../lib/store';
import { useStoreSnapshot } from '../../../hooks/useStoreSubscription';
import { isTrip } from '../../../lib/ticketing';
import { formatWhen, homeCardSource } from '../events/eventModel';
import ThemedSelect from '../ThemedSelect';
import { Button } from '../ui';
import { fieldCls } from '../uploads/UploadKit';
import { cn } from '../../../lib/utils';

/*
 * Which ticket sale a campaign's tickets come out of. With one, they take its
 * seats and show in Ticket sales and at check-in. Without one, pick or make it
 * here: tickets already sent join it too, unchanged.
 */
const TicketSaleLink = ({ campaign, className }) => {
    useStoreSnapshot(['upcomingEvents']);
    const events = useStore(s => s.upcomingEvents);
    const addToast = useStore(s => s.addToast);
    const [saving, setSaving] = useState(false);
    const event = (events || []).find(e => e.id === campaign.eventId) || null;
    const options = useMemo(() => (events || []).filter(e => !isTrip(e) && !homeCardSource(e))
        .sort((a, b) => Number(Boolean(b.isTicketed)) - Number(Boolean(a.isTicketed)) || String(b.date || '').localeCompare(String(a.date || ''))), [events]);

    if (campaign.eventId) {
        return (
            <Link to={`/admin/ticketing?eventId=${encodeURIComponent(campaign.eventId)}`} className={cn('flex min-h-12 items-center gap-3 rounded-xl border border-black/[0.06] px-3.5 py-2.5 text-[13px] hover:bg-black/[0.02] dark:border-white/[0.08] dark:hover:bg-white/[0.04]', className)}>
                <Ticket size={16} className="shrink-0 text-gray-500" />
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{event?.title || 'Its event'}</span>
                    <span className="block text-gray-500">{event && !event.isTicketed ? 'Counted on this event, which has no tickets on sale' : 'Tickets take seats from this ticket sale'}</span>
                </span>
                <ChevronRight size={15} className="shrink-0 text-gray-400" />
            </Link>
        );
    }

    const link = async (eventId) => {
        if (!eventId || saving) return;
        setSaving(true);
        try {
            await useStore.getState().updateCampaign(campaign.id, { eventId });
            useStore.setState(s => ({ campaigns: (s.campaigns || []).map(c => (c.id === campaign.id ? { ...c, eventId } : c)) }));
            addToast('Its tickets now count there, including any already sent.', 'success', { title: 'Linked to the ticket sale' });
        } catch (e) {
            console.error(e);
            addToast('Check your connection and try again.', 'error', { title: 'Not linked' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={cn('rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3.5', className)}>
            <p className="text-[14px] font-bold">Not in a ticket sale yet</p>
            <p className="mt-0.5 text-[13px] text-gray-600 dark:text-zinc-300">Link one so these tickets take its seats and show in Ticket sales and at check-in. Without it, they’re only recorded here.</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                {options.length > 0 && (
                    <ThemedSelect className={cn(fieldCls, 'h-11 shrink-0 cursor-pointer text-[14px] sm:flex-1 sm:shrink')} value="" disabled={saving} onChange={(e) => link(e.target.value)} aria-label="Choose its ticket sale">
                        <option value="">{saving ? 'Linking…' : 'Choose its event'}</option>
                        {options.map(e => <option key={e.id} value={e.id}>{e.title || 'Untitled event'} · {formatWhen(e)}{e.isTicketed ? '' : ' · no tickets on sale'}</option>)}
                    </ThemedSelect>
                )}
                <Button as={Link} to={`/admin/ticketing?new=sale&campaign=${encodeURIComponent(campaign.id)}`} variant="secondary" className="h-11"><Plus size={14} /> New ticket sale</Button>
            </div>
        </div>
    );
};

export default TicketSaleLink;
