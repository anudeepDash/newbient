import { describe, it, expect } from 'vitest';
import { isTrip, carouselOf, eventTiers } from '../src/lib/ticketing.js';
import { fromEvent, toPayload, EMPTY_SALE, saleProblems } from '../src/components/admin/ticketing/saleModel.js';
import { setApprovedTemplatesForTests } from '../api/_lib/whatsapp.js';
import { EVENTS } from '../api/_lib/notify.js';
import { promoFacts, promoParams, promoTemplatesFor } from '../api/_lib/eventPromo.js';
import passConfirmed from '../api/_lib/mail/templates/pass-confirmed.js';
import { dayLabel, quickFacts, tripDays } from '../src/app/tickets/eventDetails.js';

/* Ghumi Ghumi India trips: a ticket sale with saleKind 'trip', a photo carousel and packages. */

const trip = {
    id: 't1', isTicketed: true, saleKind: 'trip', title: 'Coorg Monsoon Weekend', date: '2027-01-08T06:00', time: '06:00', endDate: '2027-01-10',
    location: 'Coorg', city: 'Bengaluru', carousel: ['https://a.test/1.jpg', 'http://insecure/2.jpg', 'https://a.test/3.jpg'],
    ticketCategories: [{ id: 'a', name: 'Triple sharing', price: 6499, duration: '2 nights · 3 days', includes: ['Travel', 'Stay'], excludes: ['Lunch'] }],
};

describe('trip sales', () => {
    it('tells a trip from an event and reads its photos and packages', () => {
        expect(isTrip(trip)).toBe(true);
        expect(isTrip({ isTicketed: true })).toBe(false);
        expect(carouselOf(trip)).toEqual(['https://a.test/1.jpg', 'https://a.test/3.jpg']);
        expect(eventTiers(trip)[0]).toMatchObject({ duration: '2 nights · 3 days', includes: ['Travel', 'Stay'], excludes: ['Lunch'] });
    });
    it('round-trips through the editor, and leaves event ticket types without package fields', () => {
        const out = toPayload(fromEvent(trip));
        expect(out.saleKind).toBe('trip');
        expect(out.endDate).toBe('2027-01-10');
        expect(out.carousel).toHaveLength(2);
        expect(out.image).toBe('https://a.test/1.jpg'); // no cover of its own: the first photo
        expect(out.ticketCategories[0]).toMatchObject({ duration: '2 nights · 3 days', includes: ['Travel', 'Stay'], excludes: ['Lunch'] });
        const ev = toPayload({ ...EMPTY_SALE(), title: 'Show', date: '2027-01-08', location: 'Venue' });
        expect(ev.saleKind).toBe('event');
        expect(ev.carousel).toEqual([]);
        expect(ev.ticketCategories[0]).not.toHaveProperty('includes');
    });
    it('starts a new trip with Ghumi Ghumi India as the presenter and no QR', () => {
        const form = EMPTY_SALE('trip');
        expect(form.kind).toBe('trip');
        expect(form.presenters[0].name).toBe('Ghumi Ghumi India');
        expect(form.delivery).toBe('confirmation');
        expect(saleProblems(form).map(p => p.message)).toContain('Add at least one package.');
    });
    it('shows the dates as a range and counts the days', () => {
        expect(dayLabel(trip)).toBe('Fri, 8 Jan – Sun, 10 Jan');
        expect(tripDays(trip)).toBe(3);
        expect(quickFacts(trip).find(f => f.key === 'duration').value).toBe('3 days · 2 nights');
    });
});

describe('trip messages', () => {
    const d = { trip: true, name: 'Riya Sharma', eventName: 'Coorg Monsoon Weekend', date: '2027-01-08', dateLabel: 'Fri, 8 Jan – Sun, 10 Jan 2027', venue: 'Coorg', city: 'Bengaluru', ref: 'NB-7K2QXM', mode: 'confirmation', items: [{ name: 'Triple sharing', count: 2 }] };
    it('uses the Ghumi Ghumi templates once Meta approves them, the event ones until then', () => {
        const wa = EVENTS['pass-confirmed'].whatsapp;
        setApprovedTemplatesForTests(['booking_confirmed', 'ticket_qr_confirmed']);
        expect(wa.template(d)).toBe('booking_confirmed');
        expect(wa.template({ ...d, mode: 'qr' })).toBe('ticket_qr_confirmed');
        setApprovedTemplatesForTests(['booking_confirmed', 'ticket_qr_confirmed', 'trip_booking_confirmed', 'trip_booking_qr']);
        expect(wa.template(d)).toBe('trip_booking_confirmed');
        expect(wa.template({ ...d, trip: undefined })).toBe('booking_confirmed');
        const built = wa.build(d);
        expect(built.header).toBeUndefined(); // the trip's picture, added when it's sent
        expect(built.bodyParams).toEqual(['Riya', 'Coorg Monsoon Weekend', 'Fri, 8 Jan – Sun, 10 Jan 2027', 'Coorg · leaves from Bengaluru', '2× Triple sharing', 'NB-7K2QXM']);
        expect(wa.template({ ...d, mode: 'qr' })).toBe('trip_booking_qr');
        expect(wa.build({ ...d, mode: 'qr' }).header.link).toMatch(/\/api\/qr\?ticket=NB-7K2QXM/);
        setApprovedTemplatesForTests([]);
    });
    it('says "Trip booked" in push and email', () => {
        expect(EVENTS['pass-confirmed'].push(d).title).toBe('Trip booked: Coorg Monsoon Weekend');
        expect(EVENTS['pass-confirmed'].push(d).body).toMatch(/pickup point/);
        const mail = passConfirmed({ ...d, brand: 'Ghumi Ghumi India', pickup: 'Majestic metro, gate 2', reportBy: '05:30', time: '06:00', passUrl: 'https://app.newbi.live/p/NB-7K2QXM' });
        expect(mail.subject).toBe('Trip booked: Coorg Monsoon Weekend');
        expect(mail.eyebrow).toBe('Ghumi Ghumi India');
        expect(JSON.stringify([mail.subject, mail.preheader, mail.title, mail.blocks, mail.cta])).not.toMatch(/ticket|at the gate/i);
        expect(mail.cta.label).toBe('Open my booking');
        expect(passConfirmed({ ...d, trip: undefined }).subject).toBe('Booking confirmed: Coorg Monsoon Weekend');
    });
    it('promotes a trip with its own templates and facts', () => {
        expect(promoTemplatesFor(trip)).toEqual({ listing: 'trip_new_listing', offer: 'trip_offer' });
        expect(promoTemplatesFor({ isTicketed: true }).listing).toBe('event_new_listing');
        const f = promoFacts(trip);
        expect(f).toMatchObject({ trip: true, city: 'Bengaluru', where: 'Coorg · leaves from Bengaluru', price: 'From ₹6,499 per person' });
        expect(f.when).toBe('Fri, 8 Jan – Sun, 10 Jan, 2027');
        expect(promoParams('listing', trip, 'Riya S')).toHaveLength(6);
        expect(promoParams('offer', trip, 'Riya S', '')[2]).toBe('Spots are filling up.');
    });
});

import { tripDeposit, bookingState, cleanTripDetails, tripDetailsProblems, lowestBookingAmount, canRunGhumi } from '../src/lib/trips.js';
import { tripBalanceDue } from '../api/_lib/mail/templates/trip-booking.js';
import { getAdminNav } from '../src/constants/adminNavigation.js';

describe('trip part payment', () => {
    const now = new Date('2026-12-15T06:00:00Z');
    const ev = { ...trip, balanceDueDate: '2027-01-01', ticketCategories: [
        { id: 'a', name: 'Triple sharing', price: 6499, bookingAmount: 2000 },
        { id: 'b', name: 'Couple room', price: 15999 },
    ] };
    it('asks for the booking amount per person now and the rest by the due date', () => {
        expect(tripDeposit(ev, [{ id: 'a', count: 2, price: 6499 }], 12998, now)).toEqual({ available: true, payNow: 4000, balance: 8998, dueDate: '2027-01-01' });
        // A package without a booking amount is paid in full up front, alongside one that has it.
        expect(tripDeposit(ev, [{ id: 'a', count: 1, price: 6499 }, { id: 'b', count: 1, price: 15999 }], 22498, now).payNow).toBe(17999);
    });
    it('is off without a due date, after it, for events, and when nothing would be left', () => {
        expect(tripDeposit({ ...ev, balanceDueDate: '' }, [{ id: 'a', count: 1, price: 6499 }], 6499, now).available).toBe(false);
        expect(tripDeposit(ev, [{ id: 'a', count: 1, price: 6499 }], 6499, new Date('2027-01-01T06:00:00Z')).available).toBe(false);
        expect(tripDeposit({ ...ev, saleKind: 'event' }, [{ id: 'a', count: 1, price: 6499 }], 6499, now).available).toBe(false);
        expect(tripDeposit(ev, [{ id: 'b', count: 1, price: 15999 }], 15999, now).available).toBe(false);
        // A coupon that brings the total under the booking amount: just pay it all.
        expect(tripDeposit(ev, [{ id: 'a', count: 1, price: 6499 }], 1500, now)).toMatchObject({ available: false, payNow: 1500 });
        expect(lowestBookingAmount({ ...ev, balanceDueDate: '2999-01-01' })).toBe(2000);
    });
    it('keeps the booking amount on the package only when it is below the price', () => {
        const out = toPayload({ ...fromEvent(ev), tiers: fromEvent(ev).tiers.map((t, i) => (i === 1 ? { ...t, bookingAmount: '20000' } : t)) });
        expect(out.balanceDueDate).toBe('2027-01-01');
        expect(out.ticketCategories[0].bookingAmount).toBe(2000);
        expect(out.ticketCategories[1]).not.toHaveProperty('bookingAmount');
        const form = { ...fromEvent(ev), balanceDueDate: '' };
        expect(saleProblems(form).map(p => p.message)).toContain('Add the date the balance is due by.');
    });
    it('says where a booking stands', () => {
        const paidPart = { saleKind: 'trip', status: 'dispatched', totalAmount: 12998, amountPaid: 4000, balanceDue: 8998, balanceDueDate: '2027-01-01' };
        expect(bookingState(paidPart, now)).toMatchObject({ state: 'due', needsPay: true, needsDetails: true, daysLeft: 17 });
        expect(bookingState(paidPart, new Date('2027-01-02T06:00:00Z')).state).toBe('overdue');
        expect(bookingState({ ...paidPart, balanceDue: 0, detailsSubmittedAt: 'x' }, now).state).toBe('ready');
        // Paid in full, but the travellers' details are still owed.
        expect(bookingState({ ...paidPart, balanceDue: 0 }, new Date('2027-01-02T06:00:00Z'))).toMatchObject({ state: 'overdue', needsPay: false, needsDetails: true });
        expect(bookingState({ ...paidPart, status: 'rejected', cancelledAt: 'x' }, now).state).toBe('cancelled');
        expect(bookingState({ ...paidPart, status: 'awaiting_payment' }, now).state).toBe('pending');
    });
    it('checks every traveller and the emergency contact', () => {
        const d = cleanTripDetails({ travellers: [{ name: 'Riya Sharma', age: 26, idType: 'aadhaar', idNumber: '1234 5678 9012' }, { name: 'Al' }], emergency: { name: 'Meera Sharma', phone: '98765 43210', relation: 'Mother' } }, 2);
        expect(d.travellers[0].idNumber).toBe('123456789012');
        const problems = tripDetailsProblems(d, [true, false], '+919876543210').map(p => p.field);
        expect(problems).toEqual(expect.arrayContaining(['t1.name', 't1.age', 't1.idType', 't1.photo', 'emergency.phone']));
        expect(problems).not.toContain('t0.idNumber');
        const ok = cleanTripDetails({ travellers: [{ name: 'Riya Sharma', age: 26, idType: 'passport', idNumber: 'M1234567' }], emergency: { name: 'Meera Sharma', phone: '9811122233', relation: 'Mother' } }, 1);
        expect(tripDetailsProblems(ok, [true], '9876543210')).toEqual([]);
    });
    it('reminds with what is left to do', () => {
        const mail = tripBalanceDue({ name: 'Riya', eventName: 'Coorg', balance: 8998, totalAmount: 12998, amountPaid: 4000, dueLabel: 'Fri, 1 Jan, 2027', daysLeft: 3, needsPay: true, needsDetails: true, ref: 'NB-7K2QXM', passUrl: 'https://app.newbi.live/p/NB-7K2QXM' });
        expect(mail.subject).toBe('To finish: your booking for Coorg');
        expect(mail.blocks.find(b => b.list).list).toHaveLength(2);
        expect(mail.cta.label).toBe('Finish and pay');
        expect(EVENTS['trip-balance-due'].whatsapp.template({})).toBe(null); // until Meta approves trip_balance_due
        expect(EVENTS['trip-balance-due'].push({ eventName: 'Coorg', balance: 8998, needsPay: true, needsDetails: false, daysLeft: 3, ref: 'NB-1' }).body).toMatch(/Pay the balance of ₹8,998/);
    });
});

describe('the Ghumi Ghumi admin is its own', () => {
    it('shows the Ghumi role only its section, and Newbi admins that section too', () => {
        const own = getAdminNav('ghumi_admin');
        expect(own.map(g => g.id)).toEqual(['ghumi']);
        expect(own[0].items.map(i => i.path)).toEqual(['/admin/ghumi']);
        expect(getAdminNav('admin').some(g => g.id === 'ghumi')).toBe(true);
        expect(getAdminNav('scanner').some(g => g.id === 'ghumi')).toBe(false);
        expect(canRunGhumi('ghumi_admin')).toBe(true);
        expect(canRunGhumi('editor')).toBe(false);
    });
});

import { itineraryOf } from '../src/lib/ticketing.js';

describe('trip plan', () => {
    it('keeps the days in order, drops blank ones and unsafe pictures', () => {
        const ev = { ...trip, itinerary: [{ title: 'Delhi → the hills', text: 'Evening departure.', image: 'https://a.test/d1.jpg' }, { title: '', text: '' }, { title: 'Hello, Manali', image: 'http://insecure' }] };
        expect(itineraryOf(ev)).toEqual([{ title: 'Delhi → the hills', text: 'Evening departure.', image: 'https://a.test/d1.jpg' }, { title: 'Hello, Manali', text: '', image: '' }]);
        const out = toPayload(fromEvent(ev));
        expect(out.itinerary).toHaveLength(2);
        expect(out.itinerary[0]).toEqual({ title: 'Delhi → the hills', text: 'Evening departure.', image: 'https://a.test/d1.jpg' });
        expect(toPayload({ ...fromEvent(ev), kind: 'event' }).itinerary).toEqual([]);
        const form = { ...fromEvent(ev), itinerary: [{ id: 'x', title: '', text: 'No title', image: '' }] };
        expect(saleProblems(form).map(p => p.section)).toContain('plan');
    });
});

import { resolveSender } from '../api/_lib/mail/accounts.js';
import { render } from '../api/_lib/mail/templates/index.js';

describe('Ghumi Ghumi emails come from its own domain', () => {
    const keys = ['SMTP_USER', 'SMTP_PASS', 'SMTP_USER_GHUMI', 'SMTP_PASS_GHUMI', 'SMTP_FROM_GHUMI', 'SMTP_HOST_GHUMI', 'SMTP_PORT_GHUMI', 'SMTP_SECURE_GHUMI', 'SMTP_FROM_TICKETS', 'SMTP_USER_TICKETS', 'SMTP_PASS_TICKETS'];
    const withEnv = (env, fn) => {
        const before = Object.fromEntries(keys.map(k => [k, process.env[k]]));
        keys.forEach(k => delete process.env[k]);
        Object.assign(process.env, env);
        try { return fn(); } finally { keys.forEach(k => { if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k]; }); }
    };
    it('uses its own mailbox and server once the login is set', () => withEnv({
        SMTP_USER: 'partnership@newbi.live', SMTP_PASS: 'x', SMTP_USER_GHUMI: 'hello@ghumighumiindia.com', SMTP_PASS_GHUMI: 'y', SMTP_HOST_GHUMI: 'smtp.example.test', SMTP_PORT_GHUMI: '465', SMTP_SECURE_GHUMI: 'true',
    }, () => {
        const a = resolveSender('ghumi');
        expect(a.from).toBe('"Ghumi Ghumi India" <hello@ghumighumiindia.com>');
        expect(a).toMatchObject({ smtpUser: 'hello@ghumighumiindia.com', smtpPass: 'y', smtpHost: 'smtp.example.test', smtpPort: 465, smtpSecure: true });
        expect(a.viaFallback).toBeUndefined();
        // Newbi's own senders are untouched.
        expect(resolveSender('tickets')).toMatchObject({ smtpUser: 'partnership@newbi.live', smtpHost: null, fromEmail: 'booking@newbi.live' });
    }));
    it('never sends as its domain through a Newbi login: until then, the ticket address under its name, replies to it', () => withEnv({ SMTP_USER: 'partnership@newbi.live', SMTP_PASS: 'x' }, () => {
        const a = resolveSender('ghumi');
        expect(a.from).toBe('"Ghumi Ghumi India" <booking@newbi.live>');
        expect(a.replyTo).toBe('hello@ghumighumiindia.com');
        expect(a.smtpUser).toBe('partnership@newbi.live');
        expect(a.viaFallback).toBe(true);
    }));
    it('sends every trip email as Ghumi Ghumi, in its colours, and leaves event emails as they were', () => {
        const d = { trip: true, name: 'Riya', eventName: 'Manali × Kasol', ref: 'NB-7K2QXM', mode: 'confirmation', balance: 8998, amountPaid: 4000, totalAmount: 12998, needsPay: true, needsDetails: true, dueLabel: 'Mon, 28 Dec, 2026' };
        for (const name of ['pass-confirmed', 'order-received', 'trip-balance-due', 'trip-balance-paid', 'trip-booking-cancelled']) {
            const out = render(name, d, { origin: 'https://newbi.live' });
            expect(out.sender, name).toBe('ghumi');
            expect(out.html, name).toContain('/brand/ghumi-logo-email.png');
            expect(out.html, name).toContain('#3D3BF3');
        }
        const ev = render('pass-confirmed', { ...d, trip: undefined }, { origin: 'https://newbi.live' });
        expect(ev.sender).toBe('tickets');
        expect(ev.html).not.toContain('ghumi-logo-email');
    });
});
