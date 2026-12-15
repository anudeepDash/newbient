import { firstName } from '../layout.js';

/**
 * Ghumi Ghumi India trip bookings after they're made (api/_lib/trips.js):
 * what's still to finish, the balance received, and a booking the team cancelled.
 * data: { name, eventName, brand, ref, passUrl, image, totalAmount, amountPaid, balance, dueLabel,
 *         daysLeft, needsPay, needsDetails, paidNow, reason }
 */
const rupee = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;
const base = (data) => ({
    // From Ghumi Ghumi India's own address (api/_lib/mail/accounts.js), in its colours.
    sender: 'ghumi',
    brand: 'ghumi',
    kind: 'transactional',
    eyebrow: data.brand || 'Ghumi Ghumi India',
    hero: data.image ? { url: data.image, alt: data.eventName || '' } : null,
    reason: `You're getting this because you booked a ${data.brand || 'Ghumi Ghumi India'} trip on Newbi.`,
});

export const tripBalanceDue = (data = {}) => {
    const trip = data.eventName || 'your trip';
    const overdue = Number(data.daysLeft) < 0;
    const todo = [
        data.needsPay ? `Pay the balance of ${rupee(data.balance)}` : '',
        data.needsDetails ? 'Add every traveller’s ID (a photo and its number) and an emergency contact' : '',
    ].filter(Boolean);
    return {
        ...base(data),
        subject: `${overdue ? 'Overdue' : 'To finish'}: your booking for ${trip}`,
        preheader: `${todo.join(' and ')}${data.dueLabel ? ` by ${data.dueLabel}` : ''}.`,
        badge: overdue ? 'overdue' : 'to finish',
        tagline: [data.eventName, data.dueLabel ? `due by ${data.dueLabel}` : ''].filter(Boolean).join(' · '),
        title: overdue ? 'Your booking is overdue' : 'Finish your booking',
        blocks: [
            { p: `Hi ${firstName(data.name)}, your spot on ${trip} is held${data.dueLabel ? (overdue ? `, but what was due by ${data.dueLabel} is still open` : ` until ${data.dueLabel}`) : ''}. To keep it:` },
            { list: todo },
            { details: [['Trip', data.eventName], ['Trip total', rupee(data.totalAmount)], ['Paid so far', rupee(data.amountPaid)], ['Balance', data.needsPay ? rupee(data.balance) : 'Paid'], ['Due by', data.dueLabel]] },
            { code: data.ref, label: 'Booking reference' },
            { note: overdue ? 'The team can cancel a booking that is overdue. Finish it now, or reply to this email if you need more time.' : 'Bookings that aren’t complete by the due date can be cancelled, so the spot can go to someone else.' },
        ].filter(b => !b.list || b.list.length),
        cta: data.passUrl ? { label: data.needsPay ? 'Finish and pay' : 'Add traveller details', url: data.passUrl } : null,
    };
};

export const tripBalancePaid = (data = {}) => {
    const trip = data.eventName || 'your trip';
    return {
        ...base(data),
        subject: `Paid in full: ${trip}`,
        preheader: `We've received the balance for ${trip}.`,
        badge: 'paid in full',
        tagline: data.eventName || '',
        title: 'Your trip is paid in full',
        blocks: [
            { p: `Hi ${firstName(data.name)}, we've received ${rupee(data.paidNow)}. ${trip} is now paid in full.${data.needsDetails ? ' One thing left: add every traveller’s ID and an emergency contact from your booking.' : ' Your booking is complete.'}` },
            { details: [['Trip', data.eventName], ['Trip total', rupee(data.totalAmount)], ['Paid', rupee(data.totalAmount)], ['Balance', 'Nothing left to pay']] },
            { code: data.ref, label: 'Booking reference' },
        ],
        cta: data.passUrl ? { label: 'Open my booking', url: data.passUrl } : null,
    };
};

export const tripBookingCancelled = (data = {}) => {
    const trip = data.eventName || 'your trip';
    return {
        ...base(data),
        hero: null,
        subject: `Booking cancelled: ${trip}`,
        preheader: `Your booking for ${trip} has been cancelled.`,
        badge: 'cancelled',
        tagline: data.eventName || '',
        title: 'Your booking was cancelled',
        blocks: [
            { p: `Hi ${firstName(data.name)}, your booking for ${trip} has been cancelled.` },
            { details: [['Reason', data.reason], ['Paid so far', Number(data.amountPaid) > 0 ? rupee(data.amountPaid) : '']] },
            { code: data.ref, label: 'Booking reference' },
            { note: 'If you think this is a mistake, or to ask about the amount you paid, reply to this email with your booking reference.' },
        ],
    };
};
