import { formatDate } from '../layout.js';
import { bought, hi, rupees, top } from './shared.js';

/**
 * A resale ticket paid through a Razorpay payment link the team sent by hand.
 * Only confirms the money: the tickets themselves go out separately, by hand.
 * data: { name, eventName, image, eventDate, venue, ticketType, quantity, unitPrice, amount, ref, paymentId, paidAt }
 */
export default (data = {}) => {
    const event = data.eventName || 'your tickets';
    const qty = Math.max(1, Number(data.quantity) || 1);
    return {
        sender: 'tickets',
        kind: 'transactional',
        subject: `Payment received: ${event}`,
        preheader: `We've received your payment${data.amount ? ` of ₹${data.amount}` : ''}. Your tickets come from our team separately.`,
        before: hi(data.name),
        title: 'We got your payment.',
        word: 'payment',
        blocks: [
            { panel: { ...top(data.image, data.eventName, 'top-paid'), label: data.eventName || 'Your tickets', big: rupees(data.amount) || 'Paid', line: data.amount ? 'Paid' : '', code: data.ref, codeLabel: 'Reference' } },
            { p: 'Our team will send your tickets to you separately, and will reach out on this email or your phone.' },
            { title: 'What you paid for', ...bought([{ name: data.ticketType || data.eventName || 'Tickets', count: qty, price: Number(data.unitPrice) || (Number(data.amount) || 0) / qty }], data.amount, 'Total paid') },
            { rows: [['Date', formatDate(data.eventDate)], ['Venue', data.venue], ['Paid on', formatDate(data.paidAt, { withTime: true })], ['Razorpay payment ID', data.paymentId]] },
            { note: 'Keep this email. Quote the reference if you contact us about this order.' },
        ],
        reason: "You're getting this because you paid Newbi for tickets.",
    };
};
