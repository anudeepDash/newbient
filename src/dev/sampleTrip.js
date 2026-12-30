/*
 * Dev server only (loaded by ./preview.js for the sample account).
 *
 * A made-up Ghumi Ghumi trip whose booking can be walked from packages to the
 * booked screen and on to its booking page, with nothing sent or charged:
 *
 *   /app/tickets/sample-trip          packages, part payment, a platform fee
 *   /app/tickets/sample-trip-women    women only     /sample-trip-men  men only (this account is refused)
 *   /app/p/SMPLTRIP01                 the booking just made (part paid until its balance is paid)
 *   /app/p/SMPLTRIP02  overdue        /app/p/SMPLTRIP03  cancelled     /app/p/SMPLTRIP04  all set
 *
 * Razorpay is never loaded in a sample tab: a labelled stand-in window takes its place.
 */
import { linesAdmit, priceCart } from '../lib/ticketing';
import { bookingState, tripDeposit, tripPlatformFee } from '../lib/trips';

const DAY = 86400000;
const day = (n) => new Date(Date.now() + n * DAY + 330 * 60000).toISOString().slice(0, 10);
const KEY = 'nb-sample-trip-booking';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (v) => { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } };

export const sampleTrips = (image) => {
    const trip = {
        id: 'sample-trip', isTicketed: true, saleKind: 'trip', title: 'Spiti × Chandratal (sample)', image, date: day(40), endDate: day(45),
        city: 'Hyderabad', location: 'Spiti Valley', venueAddress: 'Gate 2, Secunderabad Junction', doorsOpen: '18:30',
        description: 'Six days, one big group, two mountain passes. A sample trip for previewing the booking.',
        balanceDueDate: day(25), platformFeePerPerson: 129,
        ticketCategories: [
            { id: 'quad', name: 'Quad sharing', price: 14999, originalPrice: 16999, bookingAmount: 3000, capacity: 24, duration: '6 days, 5 nights', description: 'Four to a room, breakfast and dinner every day.', badge: 'Popular' },
            { id: 'twin', name: 'Twin sharing with a mountain view', price: 18999, bookingAmount: 4000, capacity: 8, duration: '6 days, 5 nights', description: 'Two to a room.' },
            { id: 'pair', name: 'Bring a friend', price: 28999, admits: 2, bookingAmount: 6000, duration: '6 days, 5 nights', description: 'Two spots in quad sharing, booked together.' },
        ],
        included: [{ title: 'travel', text: 'All rides from Chandigarh and back' }, { title: 'stay', text: 'Five nights' }, { title: 'food', text: 'Breakfast and dinner' }],
        notIncluded: ['Flights or trains to Chandigarh', 'Lunches'],
        itinerary: [{ title: 'Chandigarh to Shimla', text: 'Meet, drive up, settle in.' }, { title: 'Shimla to Kalpa', text: 'First views of Kinner Kailash.' }],
        thingsToKnow: ['A government ID, the one you book with.', 'Warm layers: nights go below zero.'],
        faqs: [{ q: 'Is this good for solo travellers?', a: 'Yes, most people come alone.' }],
        ticketingRules: 'Booking amounts are not refundable\nThe route can change with the weather',
    };
    return [
        trip,
        { ...trip, id: 'sample-trip-women', title: 'Spiti for women (sample)', onlyGender: 'female', listed: false },
        { ...trip, id: 'sample-trip-men', title: 'Spiti for men (sample)', onlyGender: 'male', listed: false },
    ];
};

const REFS = ['SMPLTRIP01', 'SMPLTRIP02', 'SMPLTRIP03', 'SMPLTRIP04'];
const baseOrder = {
    status: 'confirmed', saleKind: 'trip', paymentPlan: 'part', totalAmount: 30256, platformFee: 258, amountPaid: 6258, balanceDue: 23998, balanceDueDate: day(25),
    people: 2, travellerNames: ['Preview Admin', 'Priyanka Subramaniam Iyer'], travellerGenders: ['female', 'female'],
};
const orderFor = (ref) => ({
    SMPLTRIP01: read() || baseOrder,
    SMPLTRIP02: { ...baseOrder, balanceDueDate: day(-2) },
    SMPLTRIP03: { ...baseOrder, status: 'cancelled', cancelledAt: new Date().toISOString(), cancelReason: 'The balance wasn’t paid by the due date. Write to us if you think this is a mistake.' },
    SMPLTRIP04: { ...baseOrder, amountPaid: 30256, balanceDue: 0, detailsSubmittedAt: new Date().toISOString() },
}[ref] || null);

export const sampleTripPass = (ref, name, image) => {
    if (!REFS.includes(ref)) return null;
    const o = orderFor(ref);
    return {
        ref, docRef: ref, source: 'order', status: o.cancelledAt ? 'revoked' : 'issued', qty: o.people, tier: 'Quad sharing', holderName: name, isHolder: true,
        plusOneNames: o.travellerNames.slice(1),
        event: { title: 'Spiti × Chandratal (sample)', trip: true, date: day(40), lastDate: day(45), venue: 'Spiti Valley', city: 'Hyderabad', image, mapUrl: 'https://maps.google.com/?q=Secunderabad' },
    };
};

const view = (o, ref) => {
    const st = bookingState(o);
    return {
        ref, people: o.people, names: o.travellerNames, genders: o.travellerGenders, onlyGender: o.onlyGender || '', platformFee: o.platformFee, platformFeeWith: 'booking',
        total: o.totalAmount, paid: o.amountPaid, balance: st.balance, dueDate: st.dueDate, daysLeft: st.daysLeft, state: st.state,
        needsPay: st.needsPay, needsDetails: st.needsDetails, plan: o.paymentPlan, cancelReason: o.cancelReason || '',
    };
};

/* The stand-in payment window: says what it is, and "pays" or closes. */
const standInRazorpay = () => {
    window.Razorpay = class {
        constructor(options) { this.options = options; }
        on() {}
        open() {
            const { options } = this;
            const box = document.createElement('div');
            box.setAttribute('data-sample-payment', '');
            box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(8,8,10,.72);font:600 15px/1.4 system-ui';
            const card = document.createElement('div');
            card.style.cssText = 'width:min(300px,86vw);padding:20px;border-radius:20px;background:#fff;color:#111;text-align:center';
            const text = document.createElement('p');
            text.textContent = `Sample payment of ₹${(options.amount / 100).toLocaleString('en-IN')}. This is not Razorpay and nothing is charged.`;
            const button = (label, bg, onClick) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.style.cssText = `display:block;width:100%;height:44px;margin-top:10px;border-radius:12px;background:${bg};color:#111`; b.onclick = () => { box.remove(); onClick(); }; return b; };
            card.append(text,
                button('Pretend to pay', '#39FF14', () => options.handler?.({ razorpay_payment_id: 'sample_pay', razorpay_order_id: options.order_id, razorpay_signature: 'sample' })),
                button('Close without paying', '#eee', () => options.modal?.ondismiss?.()));
            box.append(card);
            document.body.append(box);
        }
    };
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const sampleTripService = () => {
    if (window.__nbSampleTrip) return;
    window.__nbSampleTrip = true;
    standInRazorpay();
    const real = window.fetch.bind(window);
    let started = null; // the booking being paid for
    let paid = false;
    window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : input?.url || '';
        if (!/\/api\/creator-join\?action=(ticket|trip)-/.test(url) || !init?.body) return real(input, init);
        let body = null;
        try { body = JSON.parse(init.body); } catch { return real(input, init); }
        const { action } = body;

        if (action.startsWith('trip-')) {
            const order = orderFor(body.ref);
            if (!order) return real(input, init);
            const save = (patch) => { const next = { ...order, ...patch }; if (body.ref === REFS[0]) write(next); return next; };
            const customer = { name: 'Preview Admin', phone: '+919000000000' };
            if (action === 'trip-booking') return json({ success: true, booking: view(order, body.ref), customer, details: order.details || null, hasPhoto: order.photos || [] });
            if (action === 'trip-id-upload') { const photos = [...(order.photos || [])]; photos[body.index] = true; save({ photos }); return json({ success: true }); }
            if (action === 'trip-details-save') return json({ success: true, booking: view(save({ details: body.details, detailsSubmittedAt: new Date().toISOString() }), body.ref) });
            if (action === 'trip-balance-start') { paid = false; return json({ success: true, keyId: 'sample', gatewayOrderId: 'sample_balance', amount: order.balanceDue * 100, currency: 'INR', name: 'Sample', description: 'Balance' }); }
            if (action === 'trip-balance-confirm') {
                if (body.razorpay_payment_id) paid = true;
                if (!paid) return json({ success: true, paid: false });
                return json({ success: true, paid: true, booking: view(save({ amountPaid: order.totalAmount, balanceDue: 0 }), body.ref) });
            }
            return real(input, init);
        }

        const event = JSON.parse(sessionStorage.getItem('nb-sample-events') || '[]').find(e => e.id === body.eventId);
        const forTrip = event?.saleKind === 'trip' || body.orderId === 'sample_trip_order';
        if (!forTrip) return real(input, init);
        if (action === 'ticket-check') {
            const res = await (await real(input, init)).json();
            return json({ ...res, bookingRef: REFS[0] });
        }
        if (action === 'ticket-gateway-start') {
            const { lines, subtotal } = priceCart(event, Object.fromEntries((body.items || []).map(it => [it.id, it.count])));
            const people = linesAdmit(lines);
            const fee = tripPlatformFee(event, people, subtotal);
            const part = tripDeposit(event, lines, subtotal, new Date(), fee);
            const split = body.payPlan === 'part' && part.available;
            paid = false;
            started = {
                ...baseOrder, people, travellerNames: body.travellerNames, travellerGenders: body.travellerGenders, onlyGender: event.onlyGender || '', platformFee: fee, totalAmount: subtotal + fee,
                paymentPlan: split ? 'part' : 'full', amountPaid: split ? part.payNow : subtotal + fee, balanceDue: split ? part.balance : 0, balanceDueDate: event.balanceDueDate,
            };
            return json({ success: true, keyId: 'sample', gatewayOrderId: 'sample_order', orderId: 'sample_trip_order', bookingRef: REFS[0], amount: started.amountPaid * 100, currency: 'INR', name: 'Sample', description: event.title });
        }
        if (action === 'ticket-gateway-confirm') {
            if (body.razorpay_payment_id) paid = true;
            if (!paid || !started) return json({ success: true, paid: false });
            write(started);
            return json({ success: true, paid: true, bookingRef: REFS[0], status: 'confirmed', emailed: true });
        }
        return real(input, init);
    };
};
