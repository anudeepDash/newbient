import { hi } from './shared.js';

/** A ticket order the team cancelled. data: { name, eventName, ref, refund (what happens with the money) } */
export default (data = {}) => ({
    sender: 'tickets',
    kind: 'transactional',
    subject: `Order cancelled: ${data.eventName || 'your tickets'}`,
    preheader: data.refund || 'These tickets no longer work.',
    before: hi(data.name),
    title: 'Your order is cancelled.',
    blocks: [
        { figure: { label: 'Cancelled', big: data.eventName || 'Your tickets' } },
        { heading: 'Your money' },
        { p: data.refund || 'There’s nothing to refund.' },
        { p: 'These tickets no longer work at the entrance. If you think this is a mistake, reply to this email.' },
        { rows: [['Booking reference', data.ref]] },
    ],
    reason: "You're getting this because you booked with Newbi.",
});
