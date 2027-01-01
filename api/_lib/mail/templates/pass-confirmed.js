import { firstName, formatDate } from '../layout.js';
import { bought, hi, top } from './shared.js';

/**
 * A confirmed place: guestlist spot, RSVP, free ticket or a paid order the
 * team has dispatched. Merges the old guestlist, free ticket and booking emails.
 * data: { name, eventName, date, time, venue, mapUrl, qty, guestNames, tier, ref, passUrl,
 *         mode: 'qr'|'rsvp'|'confirmation'|'guestlist' (the last two: ticket orders without a QR code),
 *         source: 'guestlist'|'order', items, totalAmount, paymentRef,
 *         trip (a Ghumi Ghumi India trip: booking wording), brand, pickup, reportBy,
 *         reentryLabel / newCode (sent again for another day of the show: the same QR, or a new one) }
 */
/* A booked Ghumi Ghumi India trip: the same facts in a traveller's words (trip, dates, pickup, package). */
const tripEmail = (data, { noQr, paid }) => {
    const trip = data.eventName || 'your trip';
    const brand = data.brand || 'Ghumi Ghumi India';
    const rupee = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;
    const clock = (v) => { const m = String(v || '').match(/^(\d{2}):(\d{2})$/); if (!m) return String(v || ''); const h = Number(m[1]); return `${((h + 11) % 12) + 1}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`; };
    return {
        // From Ghumi Ghumi India's own address (api/_lib/mail/accounts.js), in its colours.
        sender: 'ghumi',
        brand: 'ghumi',
        kind: 'transactional',
        subject: `Trip booked: ${trip}`,
        preheader: `Your booking for ${trip} with ${brand} is confirmed.`,
        eyebrow: brand,
        badge: 'trip booked',
        title: 'Your trip is booked',
        tagline: [data.eventName, data.dateLabel].filter(Boolean).join(' · '),
        hero: data.image ? { url: data.image, alt: data.eventName || '' } : null,
        blocks: [
            { p: `Hi ${firstName(data.name)}, ${paid ? `your payment has gone through and your booking for ${trip} is confirmed.` : `your booking for ${trip} is confirmed.`} ${noQr ? 'Give your name or the booking reference below at the pickup point.' : 'Show the QR code below at the pickup point.'}` },
            { details: [['Trip', data.eventName], ['Dates', data.dateLabel || formatDate(data.date)], ['Destination', data.venue], ['Leaves from', [data.pickup, data.city].filter(Boolean).join(', ')], ['Report by', clock(data.reportBy)], ['Leaves at', clock(data.time)], ['Payment ref', paid ? data.paymentRef : ''],
                ['Paid now', data.balance > 0 ? rupee(data.amountPaid) : ''], ['Balance', data.balance > 0 ? `${rupee(data.balance)}${data.dueLabel ? `, due by ${data.dueLabel}` : ''}` : '']] },
            data.balance > 0 || data.needsDetails ? { note: `${data.balance > 0 ? `Pay the balance of ${rupee(data.balance)}` : 'Add every traveller’s ID and an emergency contact'}${data.balance > 0 && data.needsDetails ? ' and add every traveller’s ID and an emergency contact' : ''}${data.dueLabel ? ` by ${data.dueLabel}` : ' before the trip'}. Open your booking to do it. Bookings that aren’t complete by then can be cancelled.` } : null,
            data.mapUrl ? { button: { label: 'Directions to the pickup point', url: data.mapUrl } } : null,
            data.items && data.items.length ? { items: Number(data.platformFee) > 0 ? [...data.items, { name: 'Platform fee', count: 1, price: Number(data.platformFee) }] : data.items, total: paid ? data.totalAmount : null, totalLabel: data.balance > 0 ? 'Trip total' : 'Total paid' } : null,
            !noQr ? { qr: { value: data.ref, caption: 'Show this at the pickup point.' } } : null,
            { code: data.ref, label: 'Booking reference' },
            { note: "We'll let you know if anything about the trip changes." },
        ],
        cta: data.passUrl ? { label: 'Open my booking', url: data.passUrl } : null,
        reason: `You're getting this because you booked a ${brand} trip on Newbi.`,
    };
};

export default (data = {}) => {
    // A guestlist place (an RSVP list, or a ticket sold as "name on the guestlist"): no QR code, the door checks the name.
    const rsvp = data.mode === 'rsvp' || data.mode === 'guestlist';
    // A ticket sold as a confirmation: the booking is confirmed, but there's no QR code to scan.
    const confirmation = data.mode === 'confirmation';
    const noQr = rsvp || confirmation;
    const paid = Number(data.totalAmount) > 0;
    const event = data.eventName || 'your event';
    if (data.trip) return tripEmail(data, { noQr, paid });
    // Sent again for another day of the show (Ticketing → Another day): the same QR again, or a new one.
    if (!noQr && (data.reentryLabel || data.newCode)) {
        const day = data.reentryLabel || '';
        return {
            sender: 'tickets',
            kind: 'transactional',
            subject: `Your ${day ? `${day} ` : ''}pass for ${event}`,
            preheader: data.newCode ? 'A new QR code: your earlier one no longer works.' : 'Show your pass at the gate again.',
            before: hi(data.name),
            title: `Your ${day ? `${day} ` : ''}pass is ready.`,
            word: 'pass',
            blocks: [
                { panel: { ...top(data.image, data.eventName, 'top-ticket'), label: [day, data.time].filter(Boolean).join(', '), big: data.eventName || 'Your event', line: data.newCode ? 'Show this new code at the gate' : 'Show the same code at the gate', qr: data.ref, code: data.ref, codeLabel: 'Pass code' } },
                {
                    p: data.newCode
                        ? `This is a new pass${day ? ` for ${day}` : ''}. Your earlier QR code no longer works, so use this one.`
                        : `Your pass works again${day ? ` for ${day}` : ''}. It’s the same QR code as before.`,
                },
                { rows: [['Venue', data.venue], ['Tier', data.tier], ['Guests', Number(data.qty) > 1 ? data.qty : '']] },
                data.mapUrl ? { button: { label: 'Get directions', url: data.mapUrl } } : null,
            ],
            cta: data.passUrl ? { label: 'Open my pass', url: data.passUrl } : null,
            reason: "You're getting this because you booked or registered with Newbi.",
        };
    }
    return {
        sender: 'tickets',
        kind: 'transactional',
        subject: rsvp ? `You're on the list: ${event}` : confirmation ? `Booking confirmed: ${event}` : `Your pass for ${event}`,
        preheader: rsvp ? `Your spot at ${event} is saved.` : confirmation ? `Your booking for ${event} is confirmed.` : `Your pass for ${event} is ready. Show the QR code at the gate.`,
        before: hi(data.name),
        title: rsvp ? 'You’re on the list.' : confirmation ? 'Your booking is confirmed.' : 'Your pass is ready.',
        word: rsvp ? 'list' : confirmation ? 'confirmed' : 'pass',
        blocks: [
            {
                panel: {
                    ...top(data.image, data.eventName, rsvp ? 'top-list' : 'top-ticket'),
                    label: [data.dateLabel || formatDate(data.date, { withTime: !data.time && /T\d\d:/.test(String(data.date || '')) }), data.time].filter(Boolean).join(', '),
                    big: data.eventName || 'Your event',
                    line: rsvp ? 'Give your name at the door' : confirmation ? 'Give your name or this reference at the entrance' : 'Show this at the gate',
                    qr: noQr ? '' : data.ref,
                    code: data.ref,
                    codeLabel: rsvp ? 'Reference' : confirmation ? 'Booking reference' : 'Pass code',
                },
            },
            { p: rsvp ? 'Your spot is saved. There’s no QR code or ticket to show.' : confirmation ? 'There’s no QR code for this booking, so there’s nothing to scan.' : paid ? 'Your payment is verified and your tickets are ready.' : '' },
            { rows: [['Venue', data.venue], ['Tier', data.tier], ['Guests', Number(data.qty) > 1 ? data.qty : ''], ['Coming with you', Array.isArray(data.guestNames) ? data.guestNames.filter(Boolean).join(', ') : ''], ['Payment ref', paid ? data.paymentRef : '']] },
            data.mapUrl ? { button: { label: 'Get directions', url: data.mapUrl } } : null,
            data.items && data.items.length ? { title: 'Your order', ...bought(data.items, paid ? data.totalAmount : null, 'Total paid') } : null,
            noQr ? { note: "We'll let you know if anything about entry changes." } : null,
        ],
        cta: !rsvp && data.passUrl ? { label: 'Open my pass', url: data.passUrl } : null,
        reason: "You're getting this because you booked or registered with Newbi.",
    };
};
