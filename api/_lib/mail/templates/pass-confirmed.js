import { firstName, formatDate } from '../layout.js';

/**
 * A confirmed place: guestlist spot, RSVP, free ticket or a paid order the
 * team has dispatched. Merges the old guestlist, free ticket and booking emails.
 * data: { name, eventName, date, time, venue, mapUrl, qty, guestNames, tier, ref, passUrl,
 *         mode: 'qr'|'rsvp'|'confirmation'|'guestlist' (the last two: ticket orders without a QR code),
 *         source: 'guestlist'|'order', items, totalAmount, paymentRef }
 */
export default (data = {}) => {
    // A guestlist place (an RSVP list, or a ticket sold as "name on the guestlist"): no QR code, the door checks the name.
    const rsvp = data.mode === 'rsvp' || data.mode === 'guestlist';
    // A ticket sold as a confirmation: the booking is confirmed, but there's no QR code to scan.
    const confirmation = data.mode === 'confirmation';
    const noQr = rsvp || confirmation;
    const paid = Number(data.totalAmount) > 0;
    const event = data.eventName || 'your event';
    return {
        sender: 'tickets',
        kind: 'transactional',
        subject: rsvp ? `You're on the list: ${event}` : confirmation ? `Booking confirmed: ${event}` : `Your pass for ${event}`,
        preheader: rsvp ? `Your spot at ${event} is saved.` : confirmation ? `Your booking for ${event} is confirmed.` : `Your pass for ${event} is ready. Show the QR code at the gate.`,
        eyebrow: rsvp ? 'Guestlist' : data.source === 'order' ? 'Tickets' : 'Guestlist',
        title: rsvp ? "You're on the list" : confirmation ? 'Your booking is confirmed' : 'Your pass is ready',
        hero: data.image ? { url: data.image, alt: data.eventName || '' } : null,
        blocks: [
            { p: `Hi ${firstName(data.name)}, ${rsvp ? `your spot at ${event} is saved. Give your name at the door.` : confirmation ? `your booking for ${event} is confirmed. There's no QR code: give your name or the booking reference below at the entrance.` : paid ? `your payment for ${event} is verified and your tickets are ready.` : `your place at ${event} is confirmed.`}` },
            { details: [['Event', data.eventName], ['Date', data.dateLabel || formatDate(data.date, { withTime: !data.time && /T\d\d:/.test(String(data.date || '')) })], ['Time', data.time], ['Venue', data.venue], ['Tier', data.tier], ['Guests', Number(data.qty) > 1 ? data.qty : ''], ['Coming with you', Array.isArray(data.guestNames) ? data.guestNames.filter(Boolean).join(', ') : ''], ['Payment ref', paid ? data.paymentRef : '']] },
            data.mapUrl ? { button: { label: 'Get directions', url: data.mapUrl } } : null,
            data.items && data.items.length ? { items: data.items, total: paid ? data.totalAmount : null, totalLabel: 'Total paid' } : null,
            !noQr ? { qr: { value: data.ref, caption: 'Show this at the gate.' } } : null,
            { code: data.ref, label: rsvp ? 'Reference' : confirmation ? 'Booking reference' : 'Pass code' },
            noQr ? { note: "We'll let you know if anything about entry changes." } : null,
        ],
        cta: !rsvp && data.passUrl ? { label: 'Open my pass', url: data.passUrl } : null,
        reason: "You're getting this because you booked or registered with Newbi.",
    };
};
