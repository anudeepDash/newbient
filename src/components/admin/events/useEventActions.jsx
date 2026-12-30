import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Edit from 'lucide-react/dist/esm/icons/edit';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import Pin from 'lucide-react/dist/esm/icons/pin';
import EyeOff from 'lucide-react/dist/esm/icons/eye-off';
import Bell from 'lucide-react/dist/esm/icons/bell';
import Mail from 'lucide-react/dist/esm/icons/mail';
import Link2 from 'lucide-react/dist/esm/icons/link-2';
import CopyPlus from 'lucide-react/dist/esm/icons/copy-plus';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import MoreHorizontal from 'lucide-react/dist/esm/icons/more-horizontal';
import { useStore } from '../../../lib/store';
import { copyToClipboard } from '../../../lib/clipboard';
import { appUrl } from '../../../app/host';
import { cn } from '../../../lib/utils';
import { Menu, MenuItem } from '../ui';
import { useConfirm } from '../forms/kit';
import { appPathFor, eventState, homeCardSource } from './eventModel';
import { notifyAboutEvent } from './publish';

/*
 * What can be done with an event besides selling tickets for it: pin, notify,
 * email, duplicate, hide, delete. One menu, shown on every card, row and event
 * page in Ticket sales and Guestlists.
 */
const useEventActions = ({ ordersByEvent = {}, onEdit, onSell, onDuplicated, onDeleted }) => {
    const navigate = useNavigate();
    const addToast = useStore(s => s.addToast);
    const [busyId, setBusyId] = useState(null);
    const [confirm, confirmEl] = useConfirm();
    const store = () => useStore.getState();
    const linkFor = (e) => appUrl(appPathFor(e));

    const run = async (id, fn, success) => {
        if (busyId) return;
        setBusyId(id);
        try {
            await fn();
            if (success) addToast(success, 'success');
        } catch (err) {
            console.error(err);
            addToast('Check your connection and try again.', 'error', { title: 'Change not saved' });
        } finally {
            setBusyId(null);
        }
    };

    const hide = async (e) => {
        if (!(await confirm({ title: `Hide “${e.title || 'this event'}”?`, body: 'It moves to Drafts and comes off the website and the app until you publish it again. Tickets already sold stay valid.', confirmLabel: 'Hide', tone: 'accent' }))) return;
        run(e.id, async () => {
            await store().updateUpcomingEvent(e.id, { status: 'draft', updatedAt: new Date().toISOString() });
            if (e.isGuestlistEnabled) await store().updateGuestlist(e.id, { status: 'draft' }).catch(err => console.warn(err));
        }, 'Moved to drafts.');
    };

    const notify = async (e) => {
        if (!(await confirm({ title: 'Notify everyone?', body: `Every app user gets an in-app and push notification about “${e.title}”.`, confirmLabel: 'Send', tone: 'accent' }))) return;
        run(e.id, () => notifyAboutEvent(e), 'Notification sent.');
    };

    const email = (e) => {
        const q = new URLSearchParams({
            subject: e.title || 'Upcoming event',
            header: e.title || '',
            body: e.description || '',
            heroImage: e.image || e.hubImage || '',
            ctaText: e.isTicketed ? 'Get tickets' : e.isGuestlistEnabled ? 'Join the guestlist' : 'See details',
            ctaUrl: linkFor(e),
        });
        navigate(`/admin/mailing?${q.toString()}`);
    };

    const copyLink = async (e) => {
        const ok = await copyToClipboard(linkFor(e));
        addToast(ok ? 'Event link copied.' : "Couldn't copy the link.", ok ? 'success' : 'error');
    };

    const duplicate = (e) => run(e.id, async () => {
        // eslint-disable-next-line no-unused-vars
        const { id, order, createdAt, updatedAt, isPinned, ...rest } = e;
        const copy = { ...JSON.parse(JSON.stringify(rest)), title: `${e.title || 'Event'} (copy)`, status: 'draft', isPinned: false, createdAt: new Date().toISOString() };
        const newId = await store().addUpcomingEvent(copy, false);
        if (newId && copy.isGuestlistEnabled) await store().updateGuestlist(newId, { status: 'draft' }).catch(err => console.warn(err));
        if (newId) onDuplicated?.(newId);
    }, 'Copy saved as a draft. Change its date and publish.');

    const remove = async (e) => {
        const orders = (ordersByEvent[e.id] || []).filter(o => o.status !== 'rejected').length;
        const source = homeCardSource(e);
        const parts = [];
        if (orders) parts.push(`Its ${orders} ticket ${orders === 1 ? 'order stays' : 'orders stay'} saved, but the event page goes away.`);
        if (e.isGuestlistEnabled) parts.push('Guestlist sign-ups stay in Guestlists.');
        if (source) parts.push(`The ${source.label.toLowerCase()} itself is not deleted.`);
        if (!(await confirm({ title: `Delete “${e.title || 'this event'}”?`, body: `${parts.join(' ')} This can’t be undone.`.trim(), confirmLabel: 'Delete event' }))) return;
        run(e.id, async () => { await store().deleteUpcomingEvent(e.id); onDeleted?.(e.id); }, 'Event deleted.');
    };

    /** `inPage` leaves out what the event's own page already has as buttons or in Settings. */
    const menu = (e, { inPage = false, className, extra = null } = {}) => {
        const state = eventState(e);
        const live = state !== 'draft';
        const source = homeCardSource(e);
        const hasPage = e.isTicketed || e.isGuestlistEnabled;
        return (
            <Menu trigger={({ toggle }) => (
                <button type="button" onClick={toggle} disabled={busyId === e.id} aria-label={`More for ${e.title || 'this event'}`}
                    className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-500 transition-colors hover:bg-black/[0.05] hover:text-gray-900 disabled:opacity-50 dark:hover:bg-white/[0.08] dark:hover:text-white', className)}>
                    <MoreHorizontal size={18} />
                </button>
            )}>
                {!inPage && <MenuItem icon={Edit} onClick={() => onEdit(e)}>{live ? 'Edit' : 'Edit and publish'}</MenuItem>}
                {!e.isTicketed && !source && onSell && <MenuItem icon={Ticket} hint="Uses this event’s details" onClick={() => onSell(e)}>Sell tickets</MenuItem>}
                {source && <MenuItem icon={ExternalLink} as={Link} to={source.to}>Open the {source.label.toLowerCase()}</MenuItem>}
                {live && hasPage && <MenuItem as="a" href={linkFor(e)} target="_blank" rel="noopener noreferrer" icon={ExternalLink}>Open in the app</MenuItem>}
                {hasPage && <MenuItem icon={Link2} onClick={() => copyLink(e)}>Copy link</MenuItem>}
                <MenuItem icon={Pin} onClick={() => run(e.id, () => store().togglePinUpcomingEvent(e.id), e.isPinned ? 'Unpinned.' : 'Pinned to the top.')}>{e.isPinned ? 'Unpin' : 'Pin to the top'}</MenuItem>
                {extra}
                {live && <MenuItem icon={Bell} hint="In-app and push" onClick={() => notify(e)}>Notify everyone</MenuItem>}
                {live && <MenuItem icon={Mail} hint="Opens the mailing composer" onClick={() => email(e)}>Email subscribers</MenuItem>}
                <MenuItem icon={CopyPlus} onClick={() => duplicate(e)}>Duplicate as a draft</MenuItem>
                {live && state !== 'past' && <MenuItem icon={EyeOff} onClick={() => hide(e)}>Hide (move to drafts)</MenuItem>}
                {!inPage && <MenuItem icon={Trash2} danger onClick={() => remove(e)}>Delete</MenuItem>}
            </Menu>
        );
    };

    return { menu, run, busyId, confirmEl };
};

export default useEventActions;
