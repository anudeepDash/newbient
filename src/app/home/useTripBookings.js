import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { callTicketApi } from '../../lib/ticketApi';
import { useAppStore } from '../../lib/store/appStore';
import { isUpcomingPass } from '../passes/passCards';

/*
 * Where each trip you've booked stands (what's left to pay, whether the travellers'
 * details are in), for Home's "Your move". Asked only for people with a trip coming up,
 * once per visit; the trip's own page (tickets/TripBooking) passes on what changes.
 */
let known = {}; // ref → { uid, booking }
const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const asked = new Set();

export const noteTrip = (ref, booking) => {
    if (!ref || !booking) return;
    known = { ...known, [ref]: { uid: useAppStore.getState().authUser?.uid || null, booking } };
    listeners.forEach(fn => fn());
};

export const useTripBookings = (passes) => {
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const all = useSyncExternalStore(subscribe, () => known, () => known);
    const trips = useMemo(() => passes.filter(p => p.source === 'order' && p.event?.trip === true && isUpcomingPass(p)).slice(0, 4), [passes]);
    useEffect(() => {
        if (!uid) return;
        trips.forEach(async ({ ref }) => {
            const key = `${uid}:${ref}`;
            if (asked.has(key)) return;
            asked.add(key);
            const res = await callTicketApi('trip-booking', { ref });
            if (res.ok) noteTrip(ref, res.data.booking);
            else if (res.unavailable) asked.delete(key);
        });
    }, [uid, trips]);
    return useMemo(() => trips.filter(p => all[p.ref]?.uid === uid).map(p => ({ ref: p.ref, title: p.event.title, booking: all[p.ref].booking })), [trips, all, uid]);
};
