import { eventTiers, isTrip } from './ticketing.js';

/*
 * Ghumi Ghumi India trips: paying part now and the rest later, and the
 * traveller details (ID, emergency contact) a booking needs before the trip.
 * Pure, shared by the checkout, the balance step, the admin and the server.
 *
 * On the trip (upcoming_events, saleKind 'trip'):
 *   balanceDueDate            'YYYY-MM-DD': the balance and every traveller's details are due by the end of this day (IST)
 *   ticketCategories[].bookingAmount   what one person pays now to hold a spot on that package (blank: the full price)
 *
 * On the booking (ticket_orders):
 *   saleKind 'trip', paymentPlan 'part' | 'full', totalAmount (the whole price, platformFee included), platformFee, amountPaid, balanceDue,
 *   balanceDueDate, payments[{ id, amount, at, kind: 'booking' | 'balance' | 'manual' }],
 *   detailsSubmittedAt (every traveller's ID and the emergency contact are in), cancelledAt, cancelReason
 *
 * The details themselves are never on the booking: they're in
 * ticket_orders/{id}/private/travellers (server only) and the ID photos in
 * storage under trip-ids/ (server only, shown to the Ghumi Ghumi admin through
 * short-lived links, deleted 30 days after the trip ends).
 */

export const ID_TYPES = [
    { value: 'aadhaar', label: 'Aadhaar card' },
    { value: 'passport', label: 'Passport' },
    { value: 'driving', label: 'Driving licence' },
    { value: 'voter', label: 'Voter ID' },
];
/** A traveller's gender, asked per traveller at checkout (rooms and sharing are planned by it). */
export const GENDERS = [
    { value: 'female', label: 'Female' },
    { value: 'male', label: 'Male' },
    { value: 'other', label: 'Other' },
];
export const genderLabel = (v) => GENDERS.find(g => g.value === v)?.label || '';

/*
 * Who can book a trip (the trip's onlyGender): everyone, or one gender only,
 * as on a girls' trip. Set in the trip builder; checkout then puts every
 * traveller down as that gender, and the server refuses anything else.
 */
export const ONLY_GENDERS = [
    { value: '', label: 'Everyone', short: '' },
    { value: 'female', label: 'Women only', short: 'Women-only trip' },
    { value: 'male', label: 'Men only', short: 'Men-only trip' },
];
export const cleanOnlyGender = (v) => (v === 'female' || v === 'male' ? v : '');
/** The one gender a trip is for, or '' when anyone can book. */
export const onlyGenderOf = (event) => (isTrip(event) ? cleanOnlyGender(event?.onlyGender) : '');
export const onlyGenderShort = (v) => ONLY_GENDERS.find(g => g.value === cleanOnlyGender(v))?.short || '';
/** An account's own gender (users.gender: 'Female', 'Male', 'Non-binary', 'Prefer not to say') as 'female' | 'male' | ''. */
export const profileGenderOf = (g) => {
    const v = String(g || '').trim().toLowerCase();
    return v === 'female' ? 'female' : v === 'male' ? 'male' : '';
};

/*
 * Whether the person booking may book a trip for one gender: their profile
 * says so, or (when it says nothing either way) they ticked that they are.
 * A profile that says the other gender can't book it at all.
 * Returns { blocked, needsConfirm, message }.
 */
export const bookerGenderCheck = (only, profileGender, confirmed = false) => {
    const o = cleanOnlyGender(only);
    const mine = profileGenderOf(profileGender);
    const who = o === 'female' ? 'women' : 'men';
    if (!o || mine === o) return { blocked: false, needsConfirm: false, message: '' };
    if (mine) return { blocked: true, needsConfirm: false, message: `This trip is for ${who} only, so it can’t be booked from this account.` };
    return confirmed === true
        ? { blocked: false, needsConfirm: true, message: '' }
        : { blocked: false, needsConfirm: true, message: `This trip is for ${who} only. Tick the box to confirm you’re ${o === 'female' ? 'a woman' : 'a man'}.` };
};

/** Why a booking can't go on such a trip, or '' when it can. */
export const onlyGenderProblem = (only, genders = []) => {
    const o = cleanOnlyGender(only);
    if (!o || genders.every(g => !g || g === o)) return '';
    return o === 'female' ? 'This trip is for women only. Every traveller on the booking must be a woman.' : 'This trip is for men only. Every traveller on the booking must be a man.';
};
export const idTypeLabel = (v) => ID_TYPES.find(t => t.value === v)?.label || '';
export const ID_RETENTION_DAYS = 30;

/** Roles that run the Ghumi Ghumi section. 'ghumi_admin' sees nothing else in the admin. */
export const GHUMI_ONLY_ROLE = 'ghumi_admin';
export const GHUMI_ROLES = ['founder', 'super_admin', 'developer', 'admin', GHUMI_ONLY_ROLE];
export const canRunGhumi = (role) => GHUMI_ROLES.includes(String(role || ''));

const money = (v) => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Today in India, 'YYYY-MM-DD'. */
export const istDay = (now = new Date()) => new Date(now.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

/** The day the balance is due, or '' when the trip doesn't take part payments. */
export const balanceDueDay = (event) => {
    const d = String(event?.balanceDueDate || '').slice(0, 10);
    return isTrip(event) && DAY.test(d) ? d : '';
};

/*
 * Newbi's platform fee on a Ghumi Ghumi trip: a flat amount per traveller, on
 * top of the package price and after any coupon. Charged once per booking. When
 * they pay part now, the trip's platformFeeWhen says which payment has it:
 * 'booking' (the first one, the usual) or 'balance' (the final one). Paying in
 * full pays it there and then. A booking that costs nothing has no fee.
 * Fixed on the booking (platformFee, and inside totalAmount) when it's made,
 * so changing it never changes bookings already taken.
 *
 * Each trip has its own, set in the trip builder (the trip's
 * platformFeePerPerson, 0 for none). A trip that never had one set uses
 * TRIP_PLATFORM_FEE, which is also what a new trip starts with. Saved blank
 * (null) is no fee.
 */
export const TRIP_PLATFORM_FEE = 129;
export const MAX_PLATFORM_FEE = 5000;
/** One traveller's platform fee on this trip (0 for none, and for anything that isn't a trip). */
export const tripFeePerPerson = (event) => {
    if (!isTrip(event)) return 0;
    const set = event.platformFeePerPerson;
    if (set === undefined) return TRIP_PLATFORM_FEE;
    if (!(Number(set) >= 0)) return TRIP_PLATFORM_FEE;
    return Math.min(MAX_PLATFORM_FEE, money(set));
};
/** Which payment has the fee when a trip is paid in two parts: 'booking' (the first) or 'balance' (the final one). */
export const platformFeeWhen = (event) => (event?.platformFeeWhen === 'balance' ? 'balance' : 'booking');
/** The fee on a booking. people: travellers on it, total: the packages after any coupon. */
export const tripPlatformFee = (event, people, total) => (isTrip(event) && Number(total) > 0
    ? money(tripFeePerPerson(event) * Math.max(0, Math.floor(Number(people) || 0)))
    : 0);

/**
 * What a cart costs now and later. lines: [{ id, count, price }] (priceCart), total: after any coupon,
 * without the platform fee. fee: the platform fee (tripPlatformFee), which goes with the payment platformFeeWhen says.
 * { available, payNow, balance, dueDate }: available is false when the trip takes no part payment, the
 * due date has passed, or the booking amounts add up to the whole price anyway.
 */
export const tripDeposit = (event, lines = [], total = 0, now = new Date(), fee = 0) => {
    const dueDate = balanceDueDay(event);
    const whole = money(total);
    const none = { available: false, payNow: money(whole + money(fee)), balance: 0, dueDate: '' };
    if (!dueDate || dueDate <= istDay(now) || event?.payments?.free === true) return none;
    const tiers = new Map(eventTiers(event).map(t => [t.id, t]));
    let now_ = 0;
    for (const l of lines) {
        const tier = tiers.get(l.id);
        const price = Number(l.price) || 0;
        const hold = Number(tier?.bookingAmount) > 0 ? Math.min(Number(tier.bookingAmount), price) : price;
        now_ += hold * (Number(l.count) || 0);
    }
    const payNow = Math.min(money(now_), whole);
    if (!(payNow > 0) || payNow >= whole) return none;
    const withBalance = platformFeeWhen(event) === 'balance';
    return {
        available: true,
        payNow: money(payNow + (withBalance ? 0 : money(fee))),
        balance: money(whole - payNow + (withBalance ? money(fee) : 0)),
        dueDate,
    };
};

/** The lowest booking amount among a trip's packages on sale (for "Book with ₹2,000"), or null. */
export const lowestBookingAmount = (event) => {
    if (!balanceDueDay(event) || balanceDueDay(event) <= istDay()) return null;
    const holds = eventTiers(event).filter(t => !t.hidden && Number(t.bookingAmount) > 0 && Number(t.bookingAmount) < t.price).map(t => Number(t.bookingAmount));
    return holds.length ? Math.min(...holds) : null;
};

const CONFIRMED = ['approved', 'dispatched', 'confirmed', 'attended'];

/**
 * Where a trip booking stands:
 *   state     'cancelled' | 'pending' (not paid for yet) | 'overdue' | 'due' | 'ready'
 *   needsPay  there's a balance to pay        needsDetails  traveller details are missing
 *   daysLeft  days until the due date (negative once it's passed), null when there's none
 */
export const bookingState = (order = {}, now = new Date()) => {
    const balance = money(order.balanceDue);
    const dueDate = DAY.test(String(order.balanceDueDate || '')) ? order.balanceDueDate : '';
    const daysLeft = dueDate ? Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${istDay(now)}T00:00:00Z`)) / 86400000) : null;
    const base = { balance, dueDate, daysLeft, needsPay: false, needsDetails: false };
    if (order.cancelledAt || order.status === 'rejected' || order.status === 'cancelled') return { ...base, state: 'cancelled' };
    if (!CONFIRMED.includes(order.status)) return { ...base, state: 'pending' };
    const needsPay = balance > 0;
    const needsDetails = order.saleKind === 'trip' && !order.detailsSubmittedAt;
    const open = needsPay || needsDetails;
    const state = !open ? 'ready' : (daysLeft !== null && daysLeft < 0 ? 'overdue' : 'due');
    return { ...base, needsPay, needsDetails, state };
};

export const BOOKING_STATE_LABEL = { ready: 'All set', due: 'To finish', overdue: 'Overdue', cancelled: 'Cancelled', pending: 'Not paid' };

const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const idNumberOk = (type, raw) => {
    const v = String(raw || '').replace(/[\s-]/g, '').toUpperCase();
    if (type === 'aadhaar') return /^\d{12}$/.test(v);
    if (type === 'passport') return /^[A-Z]\d{7}$/.test(v);
    return /^[A-Z0-9]{6,20}$/.test(v);
};

/** The details as stored: one row per traveller and the emergency contact. hasPhoto[i]: that traveller's ID photo is uploaded. */
export const cleanTripDetails = (raw = {}, people = 1) => ({
    travellers: Array.from({ length: Math.max(1, Math.min(20, people)) }, (_, i) => {
        const t = (Array.isArray(raw.travellers) ? raw.travellers : [])[i] || {};
        const idType = ID_TYPES.some(x => x.value === t.idType) ? t.idType : '';
        return {
            name: clean(t.name, 80),
            age: Math.max(0, Math.min(110, Math.floor(Number(t.age) || 0))) || '',
            gender: GENDERS.some(g => g.value === t.gender) ? t.gender : '',
            idType,
            idNumber: clean(t.idNumber, 24).replace(/[\s-]/g, '').toUpperCase(),
        };
    }),
    emergency: {
        name: clean(raw.emergency?.name, 80),
        phone: clean(raw.emergency?.phone, 20),
        relation: clean(raw.emergency?.relation, 40),
    },
    notes: clean(raw.notes, 300),
});

/** What's missing, as [{ field, message }] (empty when the details can be submitted). */
export const tripDetailsProblems = (details, hasPhoto = [], bookerPhone = '') => {
    const out = [];
    details.travellers.forEach((t, i) => {
        const who = details.travellers.length > 1 ? `Traveller ${i + 1}` : 'The traveller';
        if (t.name.length < 3) out.push({ field: `t${i}.name`, message: `${who}: add the full name, as on the ID.` });
        if (!t.age) out.push({ field: `t${i}.age`, message: `${who}: add the age.` });
        if (!t.idType) out.push({ field: `t${i}.idType`, message: `${who}: choose the kind of ID.` });
        else if (!idNumberOk(t.idType, t.idNumber)) out.push({ field: `t${i}.idNumber`, message: `${who}: that ${idTypeLabel(t.idType)} number doesn’t look right.` });
        if (!hasPhoto[i]) out.push({ field: `t${i}.photo`, message: `${who}: add a photo of the ID.` });
    });
    const e = details.emergency;
    const digits = e.phone.replace(/\D/g, '');
    if (e.name.length < 3) out.push({ field: 'emergency.name', message: 'Add the emergency contact’s name.' });
    if (digits.length < 10) out.push({ field: 'emergency.phone', message: 'Add the emergency contact’s phone number.' });
    else if (bookerPhone && digits.slice(-10) === String(bookerPhone).replace(/\D/g, '').slice(-10)) out.push({ field: 'emergency.phone', message: 'The emergency contact should be someone who isn’t on the trip, with a different number.' });
    if (!e.relation) out.push({ field: 'emergency.relation', message: 'Say how the emergency contact is related.' });
    return out;
};

/*
 * Who's travelling, asked at checkout: one full name per spot, so a booking of
 * four has four names. Stored on the booking as travellerNames (names only);
 * the ID step later starts from them and asks each one's ID.
 */
export const cleanTravellerNames = (raw, people = 1) => Array.from(
    { length: Math.max(1, Math.min(20, Math.floor(Number(people) || 1))) },
    (_, i) => clean((Array.isArray(raw) ? raw : [])[i], 80),
);

/** The first name that's missing, as a sentence, or '' when every traveller has one. */
export const travellerNamesProblem = (names = []) => {
    const i = names.findIndex(n => String(n || '').trim().length < 3);
    if (i < 0) return '';
    return names.length > 1
        ? `Add the full name of traveller ${i + 1}, as on their ID.`
        : 'Add the traveller’s full name, as on their ID.';
};

/** Each traveller's gender, one per spot, as stored on the booking (travellerGenders): '' where not chosen. */
export const cleanTravellerGenders = (raw, people = 1) => Array.from(
    { length: Math.max(1, Math.min(20, Math.floor(Number(people) || 1))) },
    (_, i) => {
        const v = (Array.isArray(raw) ? raw : [])[i];
        return GENDERS.some(g => g.value === v) ? v : '';
    },
);

/** The first traveller without a gender, as a sentence, or '' when every one has it. */
export const travellerGendersProblem = (genders = []) => {
    const i = genders.findIndex(g => !GENDERS.some(x => x.value === g));
    if (i < 0) return '';
    return genders.length > 1 ? `Choose the gender of traveller ${i + 1}.` : 'Choose the traveller’s gender.';
};

/** The details form's starting point: what they saved, else the names (and genders) from checkout. */
export const detailsSeed = (details, names = [], bookerName = '', genders = []) => {
    if (details) {
        // Saved before gender was asked at checkout: fill it in from the booking.
        if (!genders?.some(Boolean) || !Array.isArray(details.travellers)) return details;
        return { ...details, travellers: details.travellers.map((t, i) => (t?.gender ? t : { ...t, gender: genders[i] || '' })) };
    }
    return { travellers: (names.some(Boolean) ? names : [bookerName]).map((name, i) => ({ name, gender: genders?.[i] || '' })) };
};
