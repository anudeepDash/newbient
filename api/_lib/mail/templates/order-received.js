import { firstName } from '../layout.js';
import { bought, hi, top } from './shared.js';

/* A Ghumi Ghumi India trip goes out from its own address, in its colours (ghumiLayout.js). */
const trip = (data) => ({
    sender: 'ghumi',
    brand: 'ghumi',
    badge: 'booking received',
    tagline: data.eventName || '',
    kind: 'transactional',
    subject: `Booking received: ${data.eventName || 'your trip'}`,
    preheader: "We've got your booking and are checking the payment.",
    eyebrow: 'Booking received',
    title: "We've got your booking",
    blocks: [
        { p: `Hi ${firstName(data.name)}, thanks for booking${data.eventName ? ` ${data.eventName}` : ''}. We're checking your payment now. Your booking confirmation arrives in another email as soon as it's verified, usually within a few hours.` },
        { items: data.items || [], total: data.totalAmount, totalLabel: 'Total' },
        { details: [['Payment ref (UTR)', data.paymentRef]] },
        { code: data.ref, label: 'Booking reference' },
        { note: 'Keep this reference handy if you contact us about the booking.' },
    ],
    reason: "You're getting this because you placed an order with Newbi.",
});

/** A paid order waiting for the team to check the payment. data: { name, eventName, ref, items, totalAmount, paymentRef, image, trip } */
export default (data = {}) => (data.trip ? trip(data) : {
    sender: 'tickets',
    kind: 'transactional',
    subject: `Order received: ${data.eventName || 'your tickets'}`,
    preheader: "We've got your order and are checking the payment.",
    before: hi(data.name),
    title: 'We have your order.',
    word: 'order',
    blocks: [
        { panel: { ...top(data.image, data.eventName, 'top-ticket'), label: 'Checking your payment', big: data.eventName || 'Your tickets', code: data.ref, codeLabel: 'Booking reference' } },
        { p: 'Your tickets arrive in another email as soon as the payment is verified, usually within a few hours.' },
        { title: 'Your order', ...bought(data.items, data.totalAmount) },
        { rows: [['Payment ref (UTR)', data.paymentRef]] },
        { note: 'Keep the booking reference handy if you contact us about the order.' },
    ],
    reason: "You're getting this because you placed an order with Newbi.",
});
