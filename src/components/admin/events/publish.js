import { useStore } from '../../../lib/store';
import { notifyAllUsers } from '../../../lib/notificationTriggers';
import { notifyEvent } from '../../../lib/mailApi';
import { appPathFor, formatWhen, todayKey } from './eventModel';

/*
 * What happens around saving an event, the same for a ticket sale and an event
 * without tickets: its guestlist document, the announcement and the
 * notification to everyone. `payload` is what was saved, `event` what was
 * stored before (null for a new one).
 */

/** The guestlist page reads capacity, entry time and status from the guestlist document first. */
export const syncGuestlist = async ({ id, payload, event, asDraft, wasDraft }) => {
    if (!payload.isGuestlistEnabled || !id) return;
    const patch = { maxSpots: payload.maxSpots, entryUntil: payload.entryUntil };
    if (asDraft) patch.status = 'draft';
    else if (wasDraft) patch.status = 'Open';
    await useStore.getState().updateGuestlist(id, patch).catch(e => console.warn('Guestlist sync failed:', e));
    const before = Number(event?.maxSpots) || 0;
    if (event?.isGuestlistEnabled && before > 0 && (payload.maxSpots === 0 || payload.maxSpots > before)) {
        notifyEvent('guestlist-spot-freed', { guestlistId: id });
    }
};

/** Post an event that already exists to Announcements (a new one is posted by addUpcomingEvent). */
export const announceEvent = (id, payload) => useStore.getState().addAnnouncement({
    title: payload.title,
    content: payload.description || `Join us on ${formatWhen(payload)}${payload.location ? ` at ${payload.location}` : ''}.`,
    date: String(payload.date || '').slice(0, 10) || todayKey(),
    image: payload.image || payload.hubImage || '',
    isPinned: false,
    linkedEventId: id,
});

/** In-app and push, to every app user. */
export const notifyAboutEvent = (event, id = event.id) => notifyAllUsers(
    `New event: ${event.title}`,
    `${formatWhen(event, { year: false })}${event.location ? ` at ${event.location}` : ''}.`,
    appPathFor(event, id),
    event.image || event.hubImage || '',
);

/** Everything after the event itself is saved. A failure here never looks like a failed save. */
export const afterSave = async ({ id, payload, event, asDraft, wasDraft, publishing, notify, announce }) => {
    const addToast = useStore.getState().addToast;
    await syncGuestlist({ id, payload, event, asDraft, wasDraft });
    if (!publishing || !id) return;
    if (event?.id && announce) {
        await announceEvent(id, payload).catch(e => {
            console.warn(e);
            addToast("We couldn't post the announcement.", 'warning', { title: 'Event published' });
        });
    }
    if (notify) {
        notifyAboutEvent(payload, id).catch(e => {
            console.warn('Event notification failed:', e);
            addToast('Use “Notify everyone” in the event’s menu to try again.', 'warning', { title: 'Saved, but the notification didn’t go out' });
        });
    }
};
