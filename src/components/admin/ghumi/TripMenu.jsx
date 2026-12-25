import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MoreHorizontal from 'lucide-react/dist/esm/icons/more-horizontal';
import Pencil from 'lucide-react/dist/esm/icons/pencil';
import Pin from 'lucide-react/dist/esm/icons/pin';
import Eye from 'lucide-react/dist/esm/icons/eye';
import EyeOff from 'lucide-react/dist/esm/icons/eye-off';
import Pause from 'lucide-react/dist/esm/icons/pause';
import Play from 'lucide-react/dist/esm/icons/play';
import Link2 from 'lucide-react/dist/esm/icons/link-2';
import Compass from 'lucide-react/dist/esm/icons/compass';
import CopyPlus from 'lucide-react/dist/esm/icons/copy-plus';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import Bell from 'lucide-react/dist/esm/icons/bell';
import Mail from 'lucide-react/dist/esm/icons/mail';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import { Button, Menu, MenuItem } from '../ui';
import { useConfirm } from '../ticketing/kit';
import { useStore } from '../../../lib/store';
import { callTicketApi } from '../../../lib/ticketApi';
import { notifyAllUsers } from '../../../lib/notificationTriggers';
import { copyToClipboard } from '../../../lib/clipboard';
import { GHUMI_ONLY_ROLE } from '../../../lib/trips';
import { APP_ORIGIN } from '../../../app/host';
import { cn } from '../../../lib/utils';

/*
 * Everything that can be done to a trip, for its card and its own page. Each action covers
 * the whole trip (all its dates) and goes through the trips API ('ghumi-trip-do'), so the
 * Ghumi Ghumi team can use it too. Notifying and emailing everyone are Newbi's own tools.
 *
 *   trip      { id, title, image, draft, hidden, listed, salesPaused, isPinned }
 *   dates     how many dates it has; bookings: live bookings across them
 *   when      its dates in words, for the notification
 */
const TripMenu = ({ trip, dates = 1, bookings = 0, when = '', onEdit, onChanged, onDeleted, onDuplicated, className }) => {
    const addToast = useStore(s => s.addToast);
    const isGhumiTeam = useStore(s => s.user?.role) === GHUMI_ONLY_ROLE;
    const navigate = useNavigate();
    const [ask, confirmSheet] = useConfirm();
    const [busy, setBusy] = useState(false);
    const name = trip.title || 'this trip';
    const url = `${APP_ORIGIN}/tickets/${encodeURIComponent(trip.id)}`;
    const live = !trip.draft && !trip.hidden;

    const call = async (what) => {
        const res = await callTicketApi('ghumi-trip-do', { eventId: trip.id, do: what }, { timeoutMs: 45000 });
        if (!res.ok) throw new Error(res.unavailable ? 'Check your connection and try again.' : res.error || 'Please try again.');
        return res.data;
    };
    const run = async (what, done) => {
        if (busy) return;
        setBusy(true);
        try {
            const data = await call(what);
            addToast(done, 'success');
            if (what === 'duplicate') onDuplicated?.(data.eventId); else onChanged?.();
        } catch (err) {
            addToast(err.message, 'error', { title: 'That didn’t work' });
        } finally {
            setBusy(false);
        }
    };

    const hide = () => ask({
        title: `Hide ${name}?`,
        body: `Its page and its place in Explore go away${dates > 1 ? `, for all ${dates} dates,` : ''} and nobody can book until you show it again. Bookings already made stay as they are.`,
        confirmLabel: 'Hide trip',
        action: async () => { await call('hide'); addToast('The trip is hidden.', 'success'); onChanged?.(); },
    });
    const remove = () => {
        if (bookings > 0) {
            ask({
                title: `${name} has ${bookings} ${bookings === 1 ? 'booking' : 'bookings'}`,
                body: `Cancel ${bookings === 1 ? 'it' : 'them'} first (open the trip, then the booking), so travellers are told and you can refund them. To take the trip down for now, hide it instead.`,
                cancelLabel: 'Close',
                confirmLabel: trip.hidden || trip.draft ? 'Got it' : 'Hide trip',
                action: async () => {
                    if (trip.hidden || trip.draft) return;
                    await call('hide'); addToast('The trip is hidden.', 'success'); onChanged?.();
                },
            });
            return;
        }
        ask({
            title: `Delete ${name}?`,
            body: `The trip${dates > 1 ? `, all ${dates} dates of it,` : ''} and its page are removed. Payment records of cancelled bookings stay, but their traveller details and ID photos are deleted. This can’t be undone.`,
            confirmLabel: 'Delete trip',
            busyLabel: 'Deleting…',
            danger: true,
            action: async () => { await call('delete'); addToast(`${name} is gone.`, 'success', { title: 'Trip deleted' }); (onDeleted || onChanged)?.(); },
        });
    };
    const notify = () => ask({
        title: 'Notify everyone?',
        body: `Every app user gets an in-app and push notification about ${name}.`,
        confirmLabel: 'Send',
        busyLabel: 'Sending…',
        action: async () => {
            await notifyAllUsers(`New Ghumi Ghumi trip: ${name}`, `${when ? `${when}. ` : ''}See the plan and book your spot.`, `/tickets/${encodeURIComponent(trip.id)}`, trip.image || '');
            addToast('Notification sent.', 'success');
        },
    });
    const email = () => navigate(`/admin/mailing?${new URLSearchParams({ subject: name, header: name, body: when, heroImage: trip.image || '', ctaText: 'See the trip', ctaUrl: url })}`);
    const copy = async () => {
        const ok = await copyToClipboard(url);
        addToast(ok ? 'Trip link copied.' : 'Couldn’t copy the link.', ok ? 'success' : 'error');
    };

    return (
        <>
            <Menu title={name} trigger={({ toggle }) => (
                <Button variant="secondary" onClick={toggle} disabled={busy} aria-label={`More actions for ${name}`} className={cn('h-11 w-11 px-0', className)}><MoreHorizontal size={17} /></Button>
            )}>
                <MenuItem icon={Pencil} onClick={onEdit}>{trip.draft ? 'Finish and publish' : 'Edit trip'}</MenuItem>
                {live && <MenuItem as="a" icon={ExternalLink} href={url} target="_blank" rel="noopener noreferrer">View page</MenuItem>}
                {live && <MenuItem icon={Link2} onClick={copy}>Copy link</MenuItem>}
                <MenuItem icon={Pin} hint={trip.isPinned ? undefined : 'First here, and featured in Explore'} onClick={() => run(trip.isPinned ? 'unpin' : 'pin', trip.isPinned ? 'Unpinned.' : 'Pinned to the top.')}>{trip.isPinned ? 'Unpin' : 'Pin to the top'}</MenuItem>
                {!trip.draft && (trip.salesPaused
                    ? <MenuItem icon={Play} onClick={() => run('resume', 'Bookings are open again.')}>Open bookings</MenuItem>
                    : <MenuItem icon={Pause} hint="The page stays up" onClick={() => run('pause', 'Bookings are paused.')}>Pause bookings</MenuItem>)}
                {!trip.draft && (trip.listed === false
                    ? <MenuItem icon={Compass} onClick={() => run('list', 'Listed under Trips in Explore.')}>List in Explore</MenuItem>
                    : <MenuItem icon={Link2} hint="Only people with the link see it" onClick={() => run('unlist', 'The trip is link only now.')}>Make it link only</MenuItem>)}
                {!trip.draft && (trip.hidden
                    ? <MenuItem icon={Eye} onClick={() => run('show', 'The trip is showing again.')}>Show the trip</MenuItem>
                    : <MenuItem icon={EyeOff} onClick={hide}>Hide the trip</MenuItem>)}
                {live && !isGhumiTeam && <MenuItem icon={Bell} hint="In-app and push" onClick={notify}>Notify everyone</MenuItem>}
                {live && !isGhumiTeam && <MenuItem icon={Mail} hint="Opens the mailing composer" onClick={email}>Email subscribers</MenuItem>}
                <MenuItem icon={CopyPlus} onClick={() => run('duplicate', 'Copy saved as a draft. Change its dates and save.')}>Duplicate as a draft</MenuItem>
                <MenuItem icon={Trash2} danger onClick={remove}>Delete</MenuItem>
            </Menu>
            {confirmSheet}
        </>
    );
};

export default TripMenu;
