/*
 * Dev server only. main.jsx loads this file only when import.meta.env.DEV is
 * true, so none of it is in a production build.
 *
 * It lets you look at signed-in screens and the booking steps on the local
 * dev server without a real login and without touching live data. Both parts
 * are off until a key is set in the tab's sessionStorage, and both end when
 * the tab closes.
 *
 *   nb-preview-account   {"name": "...", "role": "developer", "sample": true}
 *       A stand-in account, in the page's memory. It is not a login: the
 *       database still sees a signed-out visitor, so private data stays empty
 *       and nothing can be saved. With "sample": true the account is also a
 *       creator with made-up passes, points, campaigns and referrals
 *       (./previewData.js), so those screens can be seen filled in.
 *
 *       With "signedOut": true as well there is no account, only the samples: the
 *       guest paths and the sign-in sheet. Asking for a code "sends" one without
 *       sending anything, and no code is ever right, so nobody gets signed in.
 *
 *   nb-sample-events     [ { id: "sample-...", ... } ]
 *       Sample ticket sales (read by src/app/tickets/useTicketedEvents.js).
 *       Booking one never reaches the ticket service: the answers below stand
 *       in for it. A sample that charges stops at the pay screen; a free one
 *       goes through to the booked screen.
 */
import { useStore } from '../lib/store';
import { applyCoupon, linesAdmit, priceCart } from '../lib/ticketing';
import { tripDeposit, tripPlatformFee } from '../lib/trips';
import { applySampleData } from './previewData';
import { sampleTripService } from './sampleTrip';

const read = (key) => {
    try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; }
};

const applyAccount = () => {
    const account = read('nb-preview-account');
    if (!account) return;
    const name = account.name || 'Preview Admin';
    // A signed-out visitor: the samples, and no account.
    if (account.signedOut) {
        if (!window.__nbPreview) applySampleData(name, { signedOut: true });
        return;
    }
    // Before the account is set, so the app session opens on the sample records.
    if (account.sample) applySampleData(name);
    useStore.setState({
        // Keeps the real sign-in listener from clearing the stand-in.
        checkUserRole: async () => {},
        // The dashboard runs this for full-access roles and it writes to live data.
        archivePastEvents: async () => {},
        // A made-up number, so flows that need a verified phone (booking) don't stop to send a code.
        user: { uid: 'preview-user', email: 'preview@newbi.local', displayName: name, name, phoneNumber: '+919000000000', photoURL: '', role: account.role || 'developer', emailVerified: true },
        authInitialized: true,
        loading: false,
    });
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const sampleTicketService = () => {
    if (window.__nbSampleFetch) return;
    const real = window.fetch.bind(window);
    window.__nbSampleFetch = true;
    window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : input?.url || '';
        if (!url.includes('/api/creator-join?action=ticket-') || !init?.body) return real(input, init);
        let body = null;
        try { body = JSON.parse(init.body); } catch { return real(input, init); }
        const samples = read('nb-sample-events') || [];
        const event = samples.find(e => e.id === body.eventId);
        const sampleRef = String(body.bookingRef || '').startsWith('SAMPLE-');
        if (!event && !sampleRef) return real(input, init);

        const free = event?.payments?.free === true;
        // Made-up coupons on a paid sample, so coupons at checkout can be looked at. A sale with `noOffers` shows none.
        const sampleCoupons = [
            { code: 'SAMPLE500', discountType: 'flat', discountValue: 500, expiryDate: null },
            { code: 'SAMPLE10', discountType: 'percentage', discountValue: 10, expiryDate: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10) },
        ];
        const couponFor = (code) => (free ? null : sampleCoupons.find(c => c.code === code) || null);
        const availability = { soldOut: false, tiers: {}, total: { remaining: null }, payments: { gateway: !free, free }, offers: free || event?.noOffers ? [] : sampleCoupons };
        // Priced by the same rules as the server, a trip's platform fee and part payment included.
        const { lines, subtotal } = priceCart(event, Object.fromEntries((body.items || []).map(it => [it.id, it.count])));
        const platformFee = free ? 0 : tripPlatformFee(event, linesAdmit(lines), subtotal);
        const off = applyCoupon(free ? 0 : subtotal, couponFor(body.couponCode)).discount;
        const total = free ? 0 : subtotal - off + platformFee;
        const deposit = tripDeposit(event, lines, free ? 0 : subtotal, new Date(), platformFee);
        const part = deposit.available ? deposit : null;
        const action = body.action;
        // The price summary was reached: a sample keeps nothing.
        if (action === 'ticket-left') return json({ success: true, saved: false });
        if (action === 'ticket-availability') return json({ success: true, availability });
        if (action === 'ticket-check') return json({ success: true, availability, bookingRef: 'SAMPLE-0001', platformFee, total, part });
        if (action === 'ticket-order') return json({ success: true, bookingRef: 'SAMPLE-0001', status: 'confirmed', totalAmount: 0, emailed: false });
        if (action === 'ticket-coupon') {
            return couponFor(body.code)
                ? json({ success: true, coupon: couponFor(body.code) })
                : json({ success: false, code: 'COUPON_INVALID', error: 'That coupon code doesn’t exist.' }, 400);
        }
        return json({ success: false, code: 'SAMPLE', error: 'This is a sample sale, so payment is switched off here.' }, 400);
    };
};

/*
 * Ticketing → an event → Left before paying (components/admin/ticketing/LeftBookingsSheet.jsx), with the
 * stand-in account: made-up people, so the screen can be looked at. Nothing is read, saved or sent.
 */
const sampleLeftService = () => {
    if (window.__nbSampleLeft) return;
    const real = window.fetch.bind(window);
    window.__nbSampleLeft = true;
    const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
    const people = [
        { key: '919000000011', name: 'Riya Sharma', phone: '+919000000011', stage: 'payment', picked: '2× GA – Day 1', amount: 1998, leftAt: ago(48), told: null },
        { key: '919000000012', name: 'Aman Verma', phone: '+919000000012', stage: 'summary', picked: '1× VIP Standing – Day 1, 2× GA – Day 2', amount: 4497, leftAt: ago(190), told: null },
        { key: '919000000013', name: 'Kabir Singh', phone: '+919000000013', stage: 'summary', picked: '4× Student Pass', amount: 1596, leftAt: ago(60 * 26), told: 'sent' },
        { key: '919000000014', name: '', phone: '+919000000014', stage: 'payment', picked: '1× Season Pass', amount: 2999, leftAt: ago(60 * 70), told: 'failed' },
    ];
    let auto = false;
    window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : input?.url || '';
        if (!url.includes('/api/creator-join?action=left-booking-')) return real(input, init);
        const action = new URL(url, window.location.origin).searchParams.get('action');
        const autoState = { on: auto, afterMinutes: 60, from: 9, to: 21 };
        if (action === 'left-booking-auto') { auto = JSON.parse(init?.body || '{}').on === true; return json({ success: true, auto: { ...autoState, on: auto } }); }
        if (action === 'left-booking-send') {
            const keys = JSON.parse(init?.body || '{}').keys || [];
            people.forEach((p) => { if (keys.includes(p.key)) p.told = 'queued'; });
            return json({ success: true, queued: keys.length, skipped: { already: 0, notListed: 0, paid: 0 }, rate: { perMinute: 20, dailyCap: 1000, sentToday: keys.length } });
        }
        return json({
            success: true,
            event: { id: 'sample', title: 'Sample show', trip: false, problem: null, facts: { title: 'Pinnaca Music Festival', when: 'Sat, 19 Dec, 4:00 PM', where: 'Ekana Football Stadium, Lucknow' } },
            people, skipped: { noNumber: 2, whatsappOff: 1, optedOut: 1 }, booking: 3,
            template: 'booking_left_reminder', live: true, auto: autoState, rate: { perMinute: 20, dailyCap: 1000, sentToday: 0 },
        });
    };
};

export const startPreview = () => {
    applyAccount();
    // The real sign-in check can finish after this and clear the stand-in: put it back.
    useStore.subscribe((state) => { if (state.user?.uid !== 'preview-user' && read('nb-preview-account')) applyAccount(); });
    if (read('nb-sample-events')) sampleTicketService();
    if (read('nb-preview-account')) sampleLeftService();
    // After the ticket service: it answers for the sample trip and passes the rest on.
    if (read('nb-preview-account')?.sample) sampleTripService();
};
