import React, { useEffect, useState } from 'react';
import TicketSheet from '../tickets/TicketSheet';
import { useTicketedEvents } from '../tickets/useTicketedEvents';
import { isTrip } from '../../lib/ticketing';
import { closeBooking, useAsk } from './askStore';

/*
 * Booking one of Newbi's own events without leaving the chat: the same checkout as the
 * event's page (tickets, details, payment, the booked screen), opened over the sheet.
 * Closing it lands back in the conversation. Shows sold on other apps can't be booked
 * here: their tickets are on that app.
 */
const AskBooking = () => {
    const id = useAsk(s => s.booking);
    const { events } = useTicketedEvents();
    const event = id ? (events || []).find(e => e.id === id) || null : null;
    // Kept while it slides away, so the sheet doesn't empty mid-close.
    const [shown, setShown] = useState(null);
    if (event && event !== shown) setShown(event);
    // Asked for one that isn't on sale any more: nothing to open.
    useEffect(() => { if (id && events?.length && !event) closeBooking(); }, [id, events, event]);
    if (!shown) return null;
    return <TicketSheet event={shown} open={Boolean(event)} onClose={closeBooking} theme={isTrip(shown) ? 'ghumi' : undefined} />;
};

export default AskBooking;
