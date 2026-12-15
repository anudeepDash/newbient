import { firstName } from '../layout.js';

/** A paid order waiting for the team to check the payment. data: { name, eventName, ref, items, totalAmount, paymentRef } */
export default (data = {}) => ({
    // A Ghumi Ghumi India trip goes out from its own address, in its colours.
    sender: data.trip ? 'ghumi' : 'tickets',
    ...(data.trip ? { brand: 'ghumi', badge: 'booking received', tagline: data.eventName || '' } : {}),
    kind: 'transactional',
    subject: `${data.trip ? 'Booking received' : 'Order received'}: ${data.eventName || (data.trip ? 'your trip' : 'your tickets')}`,
    preheader: data.trip ? "We've got your booking and are checking the payment." : "We've got your order and are checking the payment.",
    eyebrow: data.trip ? 'Booking received' : 'Order received',
    title: data.trip ? "We've got your booking" : "We've got your order",
    blocks: [
        { p: `Hi ${firstName(data.name)}, thanks for booking${data.eventName ? ` ${data.eventName}` : ''}. We're checking your payment now. ${data.trip ? 'Your booking confirmation arrives' : 'Your tickets arrive'} in another email as soon as it's verified, usually within a few hours.` },
        { items: data.items || [], total: data.totalAmount, totalLabel: 'Total' },
        { details: [['Payment ref (UTR)', data.paymentRef]] },
        { code: data.ref, label: 'Booking reference' },
        { note: data.trip ? 'Keep this reference handy if you contact us about the booking.' : 'Keep this reference handy if you contact us about the order.' },
    ],
    reason: "You're getting this because you placed an order with Newbi.",
});
