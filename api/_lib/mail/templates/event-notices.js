import { formatDate } from '../layout.js';
import { hi } from './shared.js';

/*
 * To people holding a pass: the day before, a change, or a cancellation (api/_lib/eventReminders.js, passHolders.js).
 * data: { name, eventName, date, doors, entryUntil, venue, mapUrl, mode, trip, ref, passUrl, image, change, refund }
 */
const day = (d) => formatDate(d).replace(/,?\s*\d{4}$/, '');
const notice = (data, mail) => ({
    sender: 'tickets', kind: 'transactional', before: hi(data.name),
    reason: "You're getting this because you have a pass with Newbi.", ...mail,
});
const open = (data) => (data.passUrl ? { label: 'Open my pass', url: data.passUrl } : null);
const name = (data) => data.eventName || 'your event';
/* No QR code on a guestlist place or a confirmation, so never ask for one. */
const hasQr = (data) => !['rsvp', 'confirmation', 'guestlist'].includes(data.mode);
const atDoor = (data) => {
    const qr = hasQr(data);
    if (data.trip) return qr ? 'Show your QR code at the pickup point.' : 'Give your name or booking reference at the pickup point.';
    return qr ? 'Show your QR code at the entrance.' : 'Give your name at the entrance.';
};

/** Tomorrow, or (with entryUntil) today's guestlist cutoff. */
export const eventReminder = (data = {}) => {
    const today = Boolean(data.entryUntil);
    return notice(data, {
        subject: `${today ? 'Today' : 'Tomorrow'}: ${name(data)}`,
        preheader: [today ? `Guestlist entry until ${data.entryUntil}` : data.doors, data.venue].filter(Boolean).join(' · ') || 'Your pass is ready.',
        title: today ? 'It’s today.' : 'It’s tomorrow.',
        blocks: [
            { ticket: { image: data.image, alt: data.eventName, label: [day(data.date), data.doors].filter(Boolean).join(', '), big: name(data), line: data.entryUntil ? `Guestlist entry until ${data.entryUntil}` : '', qr: hasQr(data) ? data.ref : '', code: data.ref, codeLabel: hasQr(data) ? 'Pass code' : 'Booking reference' } },
            { rows: [['Where', data.venue]] },
            { p: atDoor(data) },
            data.mapUrl ? { button: { label: 'Get directions', url: data.mapUrl } } : null,
        ],
        cta: open(data),
    });
};

export const eventChanged = (data = {}) => notice(data, {
    subject: `Change to ${name(data)}`,
    preheader: data.change || 'Something about your event changed.',
    title: 'Something changed.',
    blocks: [
        { figure: { image: data.image, alt: data.eventName, label: 'Update for', big: name(data) } },
        { bubble: data.change, from: 'The Newbi team' },
        { p: 'Your pass still works. You don’t need to do anything.' },
    ],
    cta: open(data),
});

export const eventCancelled = (data = {}) => notice(data, {
    subject: `Cancelled: ${name(data)}`,
    preheader: `Please don’t travel to the venue. ${data.refund ? `Refund: ${data.refund}.` : ''}`.trim(),
    title: 'This event is cancelled.',
    blocks: [
        { figure: { label: day(data.date), big: name(data) } },
        { title: 'Your money', rows: [['Refund', data.refund || 'Nothing to refund']], wrap: true },
        { p: 'We’re sorry. Your pass no longer works, so please don’t travel to the venue. Reply to this email if you have a question.' },
        { rows: [['Cancelled pass', data.ref]] },
    ],
});
