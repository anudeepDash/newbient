import { describe, it, expect } from 'vitest';
import { isTrip, carouselOf, eventTiers, computeAvailability } from '../src/lib/ticketing.js';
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

import { tripDeposit, tripPlatformFee, tripFeePerPerson, bookingState, cleanTripDetails, tripDetailsProblems, lowestBookingAmount, canRunGhumi } from '../src/lib/trips.js';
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
        expect(a.from).toBe('"Ghumi Ghumi India" <booking@ghumighumiindia.com>');
        expect(a).toMatchObject({ smtpUser: 'hello@ghumighumiindia.com', smtpPass: 'y', smtpHost: 'smtp.example.test', smtpPort: 465, smtpSecure: true });
        expect(a.viaFallback).toBeUndefined();
        // Newbi's own senders are untouched.
        expect(resolveSender('tickets')).toMatchObject({ smtpUser: 'partnership@newbi.live', smtpHost: null, fromEmail: 'booking@newbi.live' });
    }));
    it('never sends as its domain through a Newbi login: until then, the ticket address under its name, replies to it', () => withEnv({ SMTP_USER: 'partnership@newbi.live', SMTP_PASS: 'x' }, () => {
        const a = resolveSender('ghumi');
        expect(a.from).toBe('"Ghumi Ghumi India" <booking@newbi.live>');
        expect(a.replyTo).toBe('booking@ghumighumiindia.com');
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

import { onePerTrip, tripDepartures, placesOf, includedOf } from '../src/lib/ticketing.js';
import { shiftTrip } from '../api/_lib/trips.js';

describe('a trip on several dates', () => {
    it('moves every date in the trip by the same number of days', () => {
        const out = shiftTrip({ title: 'Manali × Kasol', date: '2027-01-02T19:00', endDate: '2027-01-05', balanceDueDate: '2026-12-28', salesEnd: '2027-01-01T18:00', salesStart: null }, '2027-01-02', '2027-01-16');
        expect(out).toMatchObject({ title: 'Manali × Kasol', date: '2027-01-16T19:00', endDate: '2027-01-19', balanceDueDate: '2027-01-11', salesEnd: '2027-01-15T18:00', salesStart: null });
    });
    it('lists a trip once, with how many other dates it has, and finds its departures', () => {
        const a = { id: 'a', saleKind: 'trip', tripGroup: 'a', date: '2027-01-16' };
        const b = { id: 'b', saleKind: 'trip', tripGroup: 'a', date: '2027-01-02T19:00' };
        const solo = { id: 'c', saleKind: 'trip', date: '2027-01-09' };
        const show = { id: 'd', date: '2027-01-03', tripGroup: 'a' }; // not a trip: tripGroup means nothing on it
        const list = onePerTrip([a, b, solo, show]);
        expect(list.map(e => e.id)).toEqual(['b', 'd', 'c']);
        expect(list[0].moreDates).toBe(1);
        expect(tripDepartures([a, b, solo, show], a).map(e => e.id)).toEqual(['b', 'a']);
        expect(tripDepartures([a, b, solo], solo)).toEqual([solo]);
    });
    it('saves the places and what is included with the trip', () => {
        const ev = { ...trip, places: [{ name: 'Manali', image: 'https://a.test/m.jpg' }, { name: '', image: 'https://a.test/x.jpg' }, { name: 'Kasol', image: 'ftp://nope' }], included: [{ title: 'travel', text: 'All rides covered' }, { title: '' }], notIncluded: ['Lunch on travel days', ''] };
        expect(placesOf(ev)).toEqual([{ name: 'Manali', image: 'https://a.test/m.jpg' }, { name: 'Kasol', image: '' }]);
        expect(includedOf(ev)).toEqual([{ title: 'travel', text: 'All rides covered' }]);
        const out = toPayload(fromEvent(ev));
        expect(out.places).toHaveLength(2);
        expect(out.included).toEqual([{ title: 'travel', text: 'All rides covered' }]);
        expect(out.notIncluded).toEqual(['Lunch on travel days']);
    });
    it('draws trip emails in the Ghumi Ghumi design, always light', () => {
        const html = render('trip-balance-due', { trip: true, name: 'Riya', eventName: 'Manali × Kasol', balance: 8998, needsPay: true, needsDetails: true, dueLabel: 'Mon, 28 Dec, 2026', ref: 'NB-7K2QXM', passUrl: 'https://app.newbi.live/p/NB-7K2QXM' }, { origin: 'https://newbi.live' }).html;
        expect(html).toContain('light only');
        expect(html).toContain('#FFF6E8');
        expect(html).toContain('let&rsquo;s roam together');
        expect(html).not.toContain('newbi-logo-email');
    });
});

import { parseTripFormat, readDate, readTime, TRIP_FORMAT, TRIP_FORMAT_EXAMPLE } from '../src/lib/tripFormat.js';

describe('the trip format', () => {
    const today = '2026-12-16';
    it('reads dates and times the way people write them', () => {
        expect(readDate('2 Jan 2027', today)).toBe('2027-01-02');
        expect(readDate('Sat, 2nd January', today)).toBe('2027-01-02');
        expect(readDate('Jan 2, 2027', today)).toBe('2027-01-02');
        expect(readDate('02/01/2027', today)).toBe('2027-01-02');
        expect(readDate('2027-01-02', today)).toBe('2027-01-02');
        expect(readDate('28 Dec', today)).toBe('2026-12-28');
        expect(readDate('31 Feb 2027', today)).toBe('');
        expect(readDate('soon', today)).toBe('');
        expect(readTime('6:30 PM')).toBe('18:30');
        expect(readTime('7pm')).toBe('19:00');
        expect(readTime('05:45')).toBe('05:45');
        expect(readTime('evening')).toBe('');
    });
    it('fills the whole trip from the example', () => {
        const { patch, dates, read, unread } = parseTripFormat(TRIP_FORMAT_EXAMPLE, { today });
        expect(unread).toEqual([]);
        expect(patch).toMatchObject({ title: 'Manali × Kasol', city: 'Delhi', location: 'Manali and Kasol', date: '2027-01-02', endDate: '2027-01-05', category: 'Group trip', venueAddress: 'Kashmere Gate ISBT, gate 3', doorsOpen: '18:30', time: '19:00', balanceDueDate: '2026-12-28', info: { ageLimit: '18+' } });
        expect(dates).toEqual(['2027-01-16', '2027-01-30']);
        expect(patch.places.map(p => p.name)).toEqual(['Manali', 'Kasol']);
        expect(patch.included).toHaveLength(6);
        expect(patch.included[0]).toMatchObject({ title: 'Travel', text: 'Delhi → Manali → Kasol → Delhi, all rides covered' });
        expect(patch.notIncluded).toBe('Lunch on travel days\nPersonal shopping');
        expect(patch.itinerary.map(d => d.title)).toEqual(['Delhi → the hills', 'Hello, Manali', 'Adventure day', 'Kasol → home']);
        expect(patch.itinerary[3].text).toMatch(/Parvati river/);
        expect(patch.packages).toEqual([
            { name: 'Triple sharing', price: '9999', bookingAmount: '2000', capacity: '18', description: 'Three to a room' },
            { name: 'Double sharing', price: '11499', bookingAmount: '2000', capacity: '10', description: 'Two to a room' },
        ]);
        expect(patch.thingsToKnow.split('\n')).toHaveLength(3);
        expect(patch.faqs[0]).toMatchObject({ q: 'Can I come alone?', a: 'Yes. Most people do, and leave with a gang.' });
        expect(read).toContain('4-day plan');
    });
    it('skips what is left blank, and says what it could not read', () => {
        const blank = parseTripFormat(TRIP_FORMAT, { today });
        expect(blank.patch).toEqual({});
        expect(blank.unread).toEqual([]);
        const odd = parseTripFormat('TRIP\nName: Goa\nLeaves on: sometime in March\nBudget: low\n\nPACKAGES\njust one\nDorm | ₹4,999/- | | 20', { today });
        expect(odd.patch.title).toBe('Goa');
        expect(odd.patch.date).toBeUndefined();
        expect(odd.patch.packages).toEqual([{ name: 'Dorm', price: '4999', bookingAmount: '', capacity: '20', description: '' }]);
        expect(odd.unread).toEqual(['Leaves on: sometime in March', 'Budget: low', 'just one']);
    });
});

import { TRIP_FORMAT_PROMPT } from '../src/lib/tripFormat.js';

describe('the trip format, filled by an assistant', () => {
    it('reads the reply as it comes: a code block, bold labels, bullets and a note after', () => {
        const reply = `Here's the filled format:

\`\`\`text
GHUMI GHUMI TRIP

## TRIP
**Name:** Manali × Kasol
- Leaves from: Delhi
**Leaves on:** 2 Jan 2027
Back on: 5 Jan 2027

**PLAN**
Day 1: Delhi → the hills | Evening departure from Delhi.
- Day 2: Hello, Manali | Roam the town.

PACKAGES
Triple sharing |  |  |  | Three to a room

BEFORE YOU GO
Pickup point: 
Due date: 5 days before
\`\`\`

Still needed: the price per person, spots and the pickup point.`;
        const { patch, unread } = parseTripFormat(reply, { today: '2026-12-16' });
        expect(unread).toEqual([]);
        expect(patch).toMatchObject({ title: 'Manali × Kasol', city: 'Delhi', date: '2027-01-02', endDate: '2027-01-05', balanceDueDate: '2026-12-28' });
        expect(patch.itinerary.map(d => d.title)).toEqual(['Delhi → the hills', 'Hello, Manali']);
        expect(patch.packages).toEqual([{ name: 'Triple sharing', price: '', bookingAmount: '', capacity: '', description: 'Three to a room' }]);
        expect(patch.venueAddress).toBeUndefined();
    });
    it('gives the assistant the format and tells it not to invent anything', () => {
        expect(TRIP_FORMAT_PROMPT).toContain('BEFORE YOU GO');
        expect(TRIP_FORMAT_PROMPT).toMatch(/Never make up prices/);
        expect(TRIP_FORMAT_PROMPT.trim().endsWith('My trip details:')).toBe(true);
    });
});

describe('the trip booking message after Meta rejected the first one', () => {
    it('prefers the plain replacement once approved', () => {
        const wa = EVENTS['pass-confirmed'].whatsapp;
        const d = { trip: true, name: 'Riya', eventName: 'Coorg', date: '2027-01-08', venue: 'Coorg', city: 'Bengaluru', ref: 'NB-7K2QXM', mode: 'confirmation', items: [{ name: 'Triple sharing', count: 2 }] };
        setApprovedTemplatesForTests(['booking_confirmed', 'trip_booking_details']);
        expect(wa.template(d)).toBe('trip_booking_details');
        const built = wa.build(d);
        expect(built.header).toBeUndefined();
        expect(built.bodyParams).toHaveLength(6);
        setApprovedTemplatesForTests(['booking_confirmed']);
        expect(wa.template(d)).toBe('booking_confirmed');
        setApprovedTemplatesForTests([]);
    });
});

import { tripCardFacts, tripDatesLabel, tripCardTree, tripPassTree, renderTripCardPng } from '../api/_lib/tripImage.js';

describe('Ghumi Ghumi trip pictures', () => {
    const ev = { saleKind: 'trip', title: 'Manali × Kasol', description: '4 days of snow, adventures and bonfire nights, straight from Delhi. Bring the gang or make a new one.', date: '2027-01-02T19:00', endDate: '2027-01-05', city: 'Delhi', location: 'Manali and Kasol', balanceDueDate: '2999-01-01', included: [{ title: 'Travel' }, { title: 'Stay' }], carousel: ['https://a.test/1.jpg'], ticketCategories: [{ id: 'a', name: 'Triple', price: 9999, bookingAmount: 2000 }, { id: 'b', name: 'Double', price: 11499 }] };
    it('writes the dates the way the brochure does', () => {
        expect(tripDatesLabel(ev)).toBe('2–5 jan');
        expect(tripDatesLabel({ date: '2027-01-30', endDate: '2027-02-02' })).toBe('30 jan – 2 feb');
        expect(tripDatesLabel({ date: '2027-01-30' })).toBe('30 jan');
        expect(tripDatesLabel({})).toBe('');
    });
    it('takes what the card says from the trip, and never cuts the one-liner mid-word', () => {
        const f = tripCardFacts(ev);
        expect(f).toMatchObject({ title: 'manali × kasol', dates: '2–5 jan', from: 'delhi', days: '4 days', chips: ['travel', 'stay'], price: 'Rs 9,999', hold: 'Rs 2,000', image: 'https://a.test/1.jpg' });
        expect(f.line).toBe('4 days of snow, adventures and bonfire nights, straight from Delhi.');
        expect(tripCardFacts({ saleKind: 'trip', title: 'Goa' })).toMatchObject({ title: 'goa', price: '', hold: '', days: '' });
    });
    it('draws the card and the pass without a photo too', async () => {
        expect(JSON.stringify(tripCardTree(tripCardFacts(ev), { kind: 'booked' }))).toContain("you're in.");
        expect(JSON.stringify(tripPassTree({ ref: 'NB-7K2QXM', title: 'Manali × Kasol', dates: '2–5 jan', city: 'Delhi', venue: 'manali and kasol', tier: '2× Triple', people: 2, holder: 'Riya S.' }, { qr: 'data:image/png;base64,AAAA' }))).toContain('NB-7K2QXM');
        const png = await renderTripCardPng({ ...ev, carousel: [], image: '' });
        expect(png.subarray(1, 4).toString()).toBe('PNG');
        expect(png.length).toBeGreaterThan(10000);
    });
    it('puts the trip card on its booking message', () => {
        setApprovedTemplatesForTests(['trip_booking_details']);
        const built = EVENTS['pass-confirmed'].whatsapp.build({ trip: true, eventId: 'ev1', name: 'Riya', eventName: 'Manali × Kasol', ref: 'NB-7K2QXM', mode: 'confirmation' });
        expect(built.header.link).toMatch(/\/api\/qr\?trip=ev1&kind=booked/);
        setApprovedTemplatesForTests([]);
    });
});

import { cleanTravellerNames, travellerNamesProblem, detailsSeed } from '../src/lib/trips.js';

describe('every traveller is named at checkout', () => {
    it('keeps one name per spot', () => {
        expect(cleanTravellerNames(['  Asha  Rao ', 'Vik'], 4)).toEqual(['Asha Rao', 'Vik', '', '']);
        expect(cleanTravellerNames(['A', 'B', 'C'], 2)).toHaveLength(2);
        expect(cleanTravellerNames(undefined, 0)).toEqual(['']);
    });
    it('names the first traveller left blank', () => {
        expect(travellerNamesProblem(['Asha Rao', 'Vikram Shah'])).toBe('');
        expect(travellerNamesProblem(['Asha Rao', '', ''])).toMatch(/traveller 2/);
        expect(travellerNamesProblem(['Al'])).toMatch(/traveller’s full name/);
    });
    it('starts the ID step from those names', () => {
        const d = cleanTripDetails(detailsSeed(null, ['Asha Rao', 'Vikram Shah'], 'Asha'), 2);
        expect(d.travellers.map(t => t.name)).toEqual(['Asha Rao', 'Vikram Shah']);
        expect(tripDetailsProblems(d, [true, false]).some(p => p.field === 't1.photo')).toBe(true);
        // Saved details win over the checkout names; old bookings fall back to the booker.
        expect(detailsSeed({ travellers: [{ name: 'X Y Z' }] }, ['Asha Rao'])).toEqual({ travellers: [{ name: 'X Y Z' }] });
        expect(detailsSeed(null, [], 'Booker Name').travellers[0].name).toBe('Booker Name');
    });
});

import { cleanTravellerGenders, travellerGendersProblem } from '../src/lib/trips.js';

describe('every traveller’s gender is asked at checkout', () => {
    it('keeps one known gender per spot', () => {
        expect(cleanTravellerGenders(['female', 'robot', 'male'], 4)).toEqual(['female', '', 'male', '']);
        expect(cleanTravellerGenders(undefined, 0)).toEqual(['']);
    });
    it('names the first traveller without one', () => {
        expect(travellerGendersProblem(['female', 'other'])).toBe('');
        expect(travellerGendersProblem(['female', ''])).toMatch(/traveller 2/);
        expect(travellerGendersProblem([''])).toMatch(/traveller’s gender/);
    });
    it('starts the ID step with them, without overwriting a gender already saved', () => {
        expect(detailsSeed(null, ['Asha Rao', 'Vikram Shah'], '', ['female', 'male']).travellers).toEqual([{ name: 'Asha Rao', gender: 'female' }, { name: 'Vikram Shah', gender: 'male' }]);
        const saved = { travellers: [{ name: 'Asha Rao', gender: 'other' }, { name: 'Vikram Shah' }] };
        expect(detailsSeed(saved, [], '', ['female', 'male']).travellers.map(t => t.gender)).toEqual(['other', 'male']);
        expect(detailsSeed(saved, [], '', [])).toBe(saved);
    });
});

import { onlyGenderOf, onlyGenderProblem, cleanOnlyGender } from '../src/lib/trips.js';
import { parseTripFormat } from '../src/lib/tripFormat.js';
import { fromEvent, toPayload, EMPTY_SALE } from '../src/components/admin/ticketing/saleModel.js';

describe('a trip for one gender only (a girls’ trip)', () => {
    it('is only ever female, male or everyone, and only on trips', () => {
        expect(onlyGenderOf({ saleKind: 'trip', onlyGender: 'female' })).toBe('female');
        expect(onlyGenderOf({ saleKind: 'trip', onlyGender: 'robots' })).toBe('');
        expect(onlyGenderOf({ onlyGender: 'female' })).toBe('');
        expect(cleanOnlyGender(undefined)).toBe('');
    });
    it('refuses a booking with anyone else on it', () => {
        expect(onlyGenderProblem('female', ['female', 'female'])).toBe('');
        expect(onlyGenderProblem('female', ['female', 'male'])).toMatch(/women only/);
        expect(onlyGenderProblem('male', ['other'])).toMatch(/men only/);
        expect(onlyGenderProblem('', ['male', 'female'])).toBe('');
    });
    it('is saved from the builder and read back', () => {
        const form = { ...EMPTY_SALE('trip'), title: 'Girls trip', onlyGender: 'female' };
        expect(toPayload(form).onlyGender).toBe('female');
        expect(fromEvent({ saleKind: 'trip', onlyGender: 'female' }).onlyGender).toBe('female');
        expect(toPayload({ ...EMPTY_SALE('event'), title: 'A show', onlyGender: 'female' }).onlyGender).toBe('');
    });
    it('can be set from the trip format', () => {
        expect(parseTripFormat('TRIP\nName: Rishikesh\nWho can book: Girls only').patch.onlyGender).toBe('female');
        expect(parseTripFormat('TRIP\nName: Rishikesh\nWho can book: Everyone').patch.onlyGender).toBe('');
    });
});

import { bookerGenderCheck, profileGenderOf } from '../src/lib/trips.js';

describe('who can book a trip for one gender', () => {
    it('reads the account’s own gender', () => {
        expect(profileGenderOf('Female')).toBe('female');
        expect(profileGenderOf('Male')).toBe('male');
        expect(profileGenderOf('Prefer not to say')).toBe('');
        expect(profileGenderOf(null)).toBe('');
    });
    it('lets a woman book a women-only trip, and refuses a profile that says male', () => {
        expect(bookerGenderCheck('female', 'Female')).toMatchObject({ blocked: false, needsConfirm: false, message: '' });
        const man = bookerGenderCheck('female', 'Male', true);
        expect(man.blocked).toBe(true);
        expect(man.message).toMatch(/women only/);
    });
    it('asks someone whose profile says nothing to confirm, and lets them on once they do', () => {
        expect(bookerGenderCheck('female', '')).toMatchObject({ blocked: false, needsConfirm: true });
        expect(bookerGenderCheck('female', 'Prefer not to say').message).toMatch(/Tick the box/);
        expect(bookerGenderCheck('female', 'Non-binary', true)).toMatchObject({ blocked: false, message: '' });
    });
    it('changes nothing on a trip for everyone', () => {
        expect(bookerGenderCheck('', 'Male')).toMatchObject({ blocked: false, needsConfirm: false, message: '' });
    });
});

describe('trip platform fee', () => {
    const now = new Date('2026-12-15T06:00:00Z');
    const ev = { ...trip, balanceDueDate: '2027-01-01', ticketCategories: [{ id: 'a', name: 'Triple sharing', price: 6499, bookingAmount: 2000 }, { id: 'b', name: 'Couple room', price: 15999 }] };
    const two = [{ id: 'a', count: 2, price: 6499 }];
    it('is ₹129 for each traveller, on trips that cost something only', () => {
        expect(tripPlatformFee(ev, 1, 6499)).toBe(129);
        expect(tripPlatformFee(ev, 3, 19497)).toBe(387);
        expect(tripPlatformFee(ev, 2, 0)).toBe(0);
        expect(tripPlatformFee({ ...ev, saleKind: 'event' }, 2, 12998)).toBe(0);
    });
    it('is set per trip: its own amount, 0 for none, the usual one when never set', () => {
        expect(tripPlatformFee({ ...ev, platformFeePerPerson: 199 }, 2, 12998)).toBe(398);
        expect(tripPlatformFee({ ...ev, platformFeePerPerson: 0 }, 2, 12998)).toBe(0);
        for (const v of [null, '']) expect(tripFeePerPerson({ ...ev, platformFeePerPerson: v })).toBe(0);
        for (const v of [undefined, 'abc', -5]) expect(tripFeePerPerson({ ...ev, platformFeePerPerson: v })).toBe(129);
        expect(tripFeePerPerson({ platformFeePerPerson: 50 })).toBe(0);
    });
    it('is kept by the trip builder', () => {
        expect(fromEvent(ev).platformFeePerPerson).toBe('129');
        expect(fromEvent({ ...ev, platformFeePerPerson: 0 }).platformFeePerPerson).toBe('0');
        const save = (v) => toPayload({ ...fromEvent(ev), platformFeePerPerson: v }).platformFeePerPerson;
        expect([save('199'), save('0'), save('')]).toEqual([199, 0, 0]);
        expect(toPayload({ ...EMPTY_SALE('event'), title: 'A show' }).platformFeePerPerson).toBe(null);
        const says = (v) => saleProblems({ ...fromEvent(ev), platformFeePerPerson: v }).map(p => p.message).join(' ');
        // Cleared is no fee, and never turns the trip into a draft.
        expect(says('')).not.toMatch(/platform fee/);
        expect(says('-1')).toMatch(/platform fee/);
        expect(says('0')).not.toMatch(/platform fee/);
    });
    it('is paid once, with the booking amount, and never with the balance', () => {
        expect(tripDeposit(ev, two, 12998, now, 258)).toEqual({ available: true, payNow: 4258, balance: 8998, dueDate: '2027-01-01' });
    });
    it('goes with the final payment when the trip says so, still once', () => {
        const later = { ...ev, platformFeeWhen: 'balance' };
        expect(tripDeposit(later, two, 12998, now, 258)).toEqual({ available: true, payNow: 4000, balance: 9256, dueDate: '2027-01-01' });
        expect(tripDeposit(later, [{ id: 'b', count: 1, price: 15999 }], 15999, now, 129)).toMatchObject({ available: false, payNow: 16128 });
        expect(tripDeposit(later, two, 12998, now, 0)).toMatchObject({ payNow: 4000, balance: 8998 });
        expect(toPayload(fromEvent(later)).platformFeeWhen).toBe('balance');
        expect(toPayload(fromEvent(ev)).platformFeeWhen).toBe('booking');
    });
    it('is paid up front when there is no part payment, and never makes one by itself', () => {
        expect(tripDeposit(ev, [{ id: 'b', count: 1, price: 15999 }], 15999, now, 129)).toMatchObject({ available: false, payNow: 16128, balance: 0 });
    });
    it('shows as its own line in the booking email, and leaves package revenue alone', () => {
        const data = { trip: true, name: 'Asha', eventName: 'Manali', ref: 'NB1', items: [{ name: 'Triple sharing', count: 2, price: 6499 }], platformFee: 258, totalAmount: 13256, amountPaid: 4258, balance: 8998 };
        const items = (d) => passConfirmed(d).blocks.find(b => b?.items).items;
        expect(items(data).at(-1)).toEqual({ name: 'Platform fee', count: 1, price: 258 });
        expect(items({ ...data, platformFee: 0 })).toHaveLength(1);
        const sold = computeAvailability(ev, [{ status: 'dispatched', items: [{ id: 'a', count: 2, price: 6499 }], totalAmount: 13256, platformFee: 258 }], now);
        expect(sold.tiers.a.revenue).toBe(12998);
    });
});
