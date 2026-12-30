import { cleanOnlyGender, MAX_PLATFORM_FEE, platformFeeWhen, TRIP_PLATFORM_FEE, tripFeePerPerson } from '../../../lib/trips.js';
import { MAX_PER_ORDER_CAP, ticketDeliveryOf, presentersOf, saleKindOf, carouselOf, itineraryOf, includedOf, notIncludedOf, placesOf, TRIP_BRAND } from '../../../lib/ticketing.js';
import { normalizeVenueMap } from '../../../lib/venueMap.js';
import { cleanAmbient } from '../../../lib/ambientColor.js';
import { artistRow, cleanLineup, lineupProblem } from '../../../lib/artists.js';
import { cleanMedia, mediaForm, mediaProblem } from '../../../lib/showcase.js';

/*
 * The ticket-sale editor's form ↔ the upcoming_events document. Pure, so it
 * can be tested. Every field the app's event page and checkout read:
 *
 *   The show      title, category, genres[], image (the one 16:9 banner, also
 *                 written to hubImage so every screen shows the same picture),
 *                 presenters[{ name, logo }] (organizer = their names, organizerLogo = the first logo,
 *                 for older screens), description, lineup[{ name, role, image,
 *                 instagram, spotify, bio }] (src/lib/artists.js), gallery[]
 *   When          date, time, endTime, doorsOpen ('HH:mm')
 *   Where         location (venue), venueAddress, city, locationUrl
 *   Good to know  info { ageLimit, languages, seating, venueType, kidFriendly,
 *                 petFriendly, accessible, parking, dressCode }, thingsToKnow[], faqs[{ q, a }]
 *   Tickets       ticketCategories[] (see eventTiers in src/lib/ticketing.js),
 *                 ticketCapacity, maxPerOrder, salesStart, salesEnd, salesPaused,
 *                 ticketingDescription (a note over the tickets), ticketingRules (terms),
 *                 ticketDelivery ('qr' | 'confirmation' | 'guestlist': what buyers get)
 *   Map           venueMap (src/lib/venueMap.js)
 *   Payments      payments { upi, gateway, requireProof }, upiId, upiName, upiMerchant, upiMerchantCode, qrCodeUrl
 *   Trips         saleKind ('trip': a Ghumi Ghumi India group trip; absent or 'event': a show),
 *                 carousel[] (the swipeable photos, up to 10), endDate ('YYYY-MM-DD', the day
 *                 the trip gets back), itinerary[{ title, text, image }] (the day-by-day plan, one
 *                 row per day from the start date), included[{ title, text }] (what every
 *                 traveller gets) and notIncluded[] (lines). A trip's ticketCategories are its packages, each with
 *                 duration, includes[], excludes[] and image on top of the usual fields.
 *   Where shown   listed (false: link only, off Explore, Home and the website),
 *                 showOnSite, showInApp (only while listed)
 *
 * Fields this editor doesn't know about (guestlist settings, the Events
 * editor's own) are left alone: saving only writes these keys.
 */

const str = (v) => (v === null || v === undefined ? '' : String(v));
const numOrBlank = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? '' : String(v));
const intOrNull = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Math.max(0, parseInt(v, 10) || 0));
const money = (v) => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);
const moneyOrNull = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : money(v));
const lines = (text) => str(text).split('\n').map(s => s.trim()).filter(Boolean);
const httpsOrBlank = (v) => (/^https:\/\/\S+$/i.test(str(v).trim()) ? str(v).trim() : '');

/* The presenters as saved: the list, plus organizer and organizerLogo for screens that read only those. */
const presenterFields = (rows = []) => {
    const presenters = presentersOf({ presenters: rows });
    return { presenters, organizer: presenters.map(p => p.name).filter(Boolean).join(' × '), organizerLogo: presenters.find(p => p.logo)?.logo || '' };
};

export const AGE_LIMITS = ['', 'All ages', '12+', '16+', '18+', '21+', '25+'];
export const SEATING = [
    { value: '', label: 'Not set' },
    { value: 'standing', label: 'Standing' },
    { value: 'seated', label: 'Seated' },
    { value: 'mixed', label: 'Standing and seated' },
];
export const VENUE_TYPES = [
    { value: '', label: 'Not set' },
    { value: 'indoor', label: 'Indoor' },
    { value: 'outdoor', label: 'Outdoor' },
    { value: 'both', label: 'Indoor and outdoor' },
];
export const TIER_BADGES = ['', 'Early bird', 'Selling fast', 'Best value', 'Limited', 'Last few'];

let seed = 0;
export const newTierId = () => `cat_${Date.now()}_${(seed++ % 1000).toString(36)}`;
export const newRowId = (p = 'row') => `${p}_${Date.now().toString(36)}${(seed++ % 1000).toString(36)}`;

export const blankTier = (name = '') => ({
    id: newTierId(), name, description: '', price: '', originalPrice: '', capacity: '',
    maxPerOrder: '', minPerOrder: '', admits: '1', salesStart: '', salesEnd: '', hidden: false, badge: '', color: '',
    duration: '', includes: '', excludes: '', image: '', bookingAmount: '',
});

export const MAX_CAROUSEL = 10;
export const MAX_ITINERARY_DAYS = 30;
const listText = (v) => (Array.isArray(v) ? v.filter(Boolean).join('\n') : str(v));

const splitDate = (value) => {
    const raw = typeof value === 'string' ? value : '';
    return { date: raw.slice(0, 10), time: /T\d{2}:\d{2}/.test(raw) ? raw.slice(11, 16) : '' };
};

// A datetime-local input wants "YYYY-MM-DDTHH:MM".
const localDateTime = (v) => {
    const s = str(v);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return s.slice(0, 16);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T00:00`;
    return '';
};

export const fromEvent = (e = {}) => {
    const { date, time } = splitDate(e.date);
    const cats = Array.isArray(e.ticketCategories) ? e.ticketCategories : [];
    const info = e.info || {};
    const payments = e.payments || {};
    return {
        kind: saleKindOf(e),
        carousel: carouselOf(e),
        itinerary: itineraryOf(e).map(d => ({ id: newRowId('day'), ...d })),
        // What every traveller gets, whichever package, and what the price leaves out (one per line).
        included: includedOf(e).map(d => ({ id: newRowId('inc'), ...d })),
        places: placesOf(e).map(d => ({ id: newRowId('place'), ...d })),
        notIncluded: notIncludedOf(e).join('\n'),
        endDate: /^\d{4}-\d{2}-\d{2}/.test(str(e.endDate)) ? str(e.endDate).slice(0, 10) : '',
        balanceDueDate: /^\d{4}-\d{2}-\d{2}/.test(str(e.balanceDueDate)) ? str(e.balanceDueDate).slice(0, 10) : '',
        // A trip for one gender only ('female' | 'male'), or '' for everyone.
        onlyGender: cleanOnlyGender(e.onlyGender),
        // Newbi's fee per traveller on this trip, as typed ('0' for none). Starts at the usual one.
        platformFeePerPerson: String(saleKindOf(e) === 'trip' ? tripFeePerPerson(e) : TRIP_PLATFORM_FEE),
        // Part payment: the fee goes with the first payment ('booking') or the final one ('balance').
        platformFeeWhen: platformFeeWhen(e),
        title: str(e.title),
        category: str(e.category),
        genres: (Array.isArray(e.genres) ? e.genres : []).join(', '),
        // One 16:9 banner. Older events may have a wide hubImage next to a poster: the wide one wins.
        image: str(e.hubImage || e.image || e.poster),
        ambientColor: cleanAmbient(e.ambientColor),
        organizer: str(e.organizer),
        presenters: presentersOf(e).map(p => ({ id: newRowId('presenter'), name: p.name, logo: p.logo })),
        description: str(e.description),
        lineup: (Array.isArray(e.lineup) && e.lineup.length
            ? e.lineup
            : (Array.isArray(e.artists) ? e.artists : []).map(a => (typeof a === 'string' ? { name: a } : a))
        ).filter(a => a?.name).map(artistRow),
        // Teaser videos, the master image, photos and credits.
        media: mediaForm(e.media),
        gallery: (Array.isArray(e.gallery) ? e.gallery : []).filter(Boolean),

        date,
        time: /^\d{2}:\d{2}$/.test(str(e.time)) ? e.time : time,
        endTime: /^\d{2}:\d{2}$/.test(str(e.endTime)) ? e.endTime : '',
        doorsOpen: /^\d{2}:\d{2}$/.test(str(e.doorsOpen)) ? e.doorsOpen : '',

        location: str(e.location || e.venue),
        venueAddress: str(e.venueAddress),
        city: str(e.city),
        locationUrl: str(e.locationUrl),

        info: {
            ageLimit: str(info.ageLimit || e.ageLimit),
            languages: str(info.languages),
            seating: str(info.seating),
            venueType: str(info.venueType),
            kidFriendly: info.kidFriendly === true,
            petFriendly: info.petFriendly === true,
            accessible: info.accessible === true,
            parking: info.parking === true,
            dressCode: str(info.dressCode),
            showFacts: info.hideFacts !== true,
        },
        thingsToKnow: (Array.isArray(e.thingsToKnow) ? e.thingsToKnow : []).join('\n'),
        faqs: (Array.isArray(e.faqs) ? e.faqs : []).filter(f => f?.q).map(f => ({ id: newRowId('faq'), q: str(f.q), a: str(f.a) })),

        tiers: cats.length
            ? cats.map(c => ({
                ...c,
                id: c.id || newTierId(),
                name: str(c.name),
                description: str(c.description),
                price: numOrBlank(c.price),
                originalPrice: numOrBlank(c.originalPrice),
                capacity: numOrBlank(c.capacity),
                maxPerOrder: numOrBlank(c.maxPerOrder),
                minPerOrder: numOrBlank(c.minPerOrder),
                admits: numOrBlank(c.admits) || '1',
                salesStart: localDateTime(c.salesStart),
                salesEnd: localDateTime(c.salesEnd),
                hidden: c.hidden === true,
                badge: str(c.badge),
                color: str(c.color),
                duration: str(c.duration),
                includes: listText(c.includes),
                excludes: listText(c.excludes),
                image: str(c.image),
                bookingAmount: numOrBlank(c.bookingAmount),
            }))
            : [{ ...blankTier('General admission'), price: numOrBlank(e.basePrice) }],
        ticketCapacity: numOrBlank(e.ticketCapacity),
        maxPerOrder: numOrBlank(e.maxPerOrder),
        salesStart: localDateTime(e.salesStart),
        salesEnd: localDateTime(e.salesEnd),
        salesPaused: e.salesPaused === true,
        ticketingDescription: str(e.ticketingDescription),
        ticketingRules: str(e.ticketingRules),
        delivery: ticketDeliveryOf(e),

        venueMap: normalizeVenueMap(e.venueMap),
        showVenueMap: e.hideVenueMap !== true,

        payments: { upi: payments.upi !== false, gateway: payments.gateway === true, requireProof: payments.requireProof === true, free: payments.free === true },
        upiId: str(e.upiId || e.paymentDetails?.upiId),
        upiName: str(e.upiName),
        upiMerchant: e.upiMerchant === true,
        upiMerchantCode: str(e.upiMerchantCode),
        qrCodeUrl: str(e.qrCodeUrl),

        showOnSite: e.showOnSite !== false,
        showInApp: e.showInApp !== false,
        listed: e.listed !== false,
    };
};

export const EMPTY_SALE = (kind = 'event') => ({
    ...fromEvent({}), tiers: [blankTier('General admission')], showOnSite: true, showInApp: true,
    ...(kind === 'trip' ? tripDefaults() : {}),
});

/* What a new trip starts with: Ghumi Ghumi as the presenter, one empty package, and a booking confirmation (no QR). */
export const tripDefaults = () => ({
    kind: 'trip',
    category: 'Group trip',
    presenters: [{ id: newRowId('presenter'), name: TRIP_BRAND, logo: '' }],
    tiers: [blankTier('')],
    delivery: 'confirmation',
});

/** The tiers as stored. Ids are kept so orders stay matched; fields the map/legacy code set (mapping, coords) stay too. */
export const cleanTiers = (tiers = []) => tiers
    .filter(t => str(t.name).trim() || str(t.price).trim())
    .map(t => {
        const price = money(t.price);
        const original = moneyOrNull(t.originalPrice);
        const out = {
            ...t,
            name: str(t.name).trim(),
            description: str(t.description).trim().slice(0, 300),
            price,
            originalPrice: original !== null && original > price ? original : null,
            capacity: intOrNull(t.capacity),
            maxPerOrder: intOrNull(t.maxPerOrder) ? Math.min(MAX_PER_ORDER_CAP, intOrNull(t.maxPerOrder)) : null,
            minPerOrder: intOrNull(t.minPerOrder) > 1 ? intOrNull(t.minPerOrder) : null,
            admits: Math.max(1, Math.min(20, intOrNull(t.admits) || 1)),
            salesStart: str(t.salesStart) || null,
            salesEnd: str(t.salesEnd) || null,
            hidden: t.hidden === true,
            badge: str(t.badge).trim().slice(0, 24),
            color: /^#[0-9a-f]{3,8}$/i.test(str(t.color)) ? t.color : '',
        };
        // Package details, kept only when filled in, so event ticket types stay as they were.
        ['duration', 'includes', 'excludes', 'image', 'bookingAmount'].forEach(k => delete out[k]);
        // Pay this much now, the rest by the trip's balance date. Only when it's less than the price.
        if (moneyOrNull(t.bookingAmount) > 0 && moneyOrNull(t.bookingAmount) < price) out.bookingAmount = moneyOrNull(t.bookingAmount);
        if (str(t.duration).trim()) out.duration = str(t.duration).trim().slice(0, 40);
        if (lines(t.includes).length) out.includes = lines(t.includes).slice(0, 20).map(l => l.slice(0, 120));
        if (lines(t.excludes).length) out.excludes = lines(t.excludes).slice(0, 20).map(l => l.slice(0, 120));
        if (httpsOrBlank(t.image)) out.image = httpsOrBlank(t.image);
        return out;
    });

/** What's wrong with the form, as a list of { section, message } (empty when it can be saved). */
export const saleProblems = (form, { soldByTier = {} } = {}) => {
    const out = [];
    const add = (section, message) => out.push({ section, message });
    const trip = form.kind === 'trip';
    if (!form.title.trim()) add('show', trip ? 'Give the trip a name.' : 'Give the show a name.');
    if (!form.date) add('when', trip ? 'Add the day the trip starts.' : 'Add the date.');
    if (trip && form.endDate && form.date && form.endDate < form.date) add('when', 'The trip ends before it starts.');
    const artistIssue = trip ? '' : lineupProblem(form.lineup);
    if (artistIssue) add('lineup', artistIssue);
    const mediaIssue = trip ? '' : mediaProblem(form.media);
    if (mediaIssue) add('media', mediaIssue);
    const partPay = trip && form.tiers.some(t => Number(t.bookingAmount) > 0);
    if (partPay && !form.balanceDueDate) add('tickets', 'Add the date the balance is due by.');
    if (partPay && form.balanceDueDate && form.date && form.balanceDueDate > form.date) add('tickets', 'The balance should be due on or before the day the trip starts.');
    const fee = str(form.platformFeePerPerson).trim();
    if (trip && fee && (!(Number(fee) >= 0) || Number(fee) > MAX_PLATFORM_FEE)) add('tickets', `The platform fee must be between 0 and ${MAX_PLATFORM_FEE}.`);
    if (!form.location.trim()) add('where', trip ? 'Add where the trip goes.' : 'Add the venue (write TBA if it isn’t fixed yet).');
    if (form.locationUrl.trim() && !/^https:\/\/\S+$/i.test(form.locationUrl.trim())) add('where', 'The map link should start with https://');
    const tiers = cleanTiers(form.tiers);
    if (!tiers.length) add('tickets', trip ? 'Add at least one package.' : 'Add at least one ticket type.');
    form.tiers.forEach((t, i) => {
        const label = str(t.name).trim() || `${trip ? 'Package' : 'Ticket type'} ${i + 1}`;
        if (!str(t.name).trim() && str(t.price).trim()) add('tickets', `${label} needs a name.`);
        if (Number(t.price) < 0 || Number.isNaN(Number(t.price || 0))) add('tickets', `${label}: the price must be 0 or more.`);
        if (trip && Number(t.bookingAmount) > 0 && Number(t.bookingAmount) >= Number(t.price || 0)) add('tickets', `${label}: the amount to pay now should be less than the price.`);
        const sold = soldByTier[t.id] || 0;
        if (t.capacity !== '' && intOrNull(t.capacity) !== null && intOrNull(t.capacity) < sold) add('tickets', `${label} already has ${sold} sold, so it can’t be limited to ${t.capacity}.`);
        if (t.salesStart && t.salesEnd && t.salesStart > t.salesEnd) add('tickets', `${label}: sales end before they start.`);
        if (intOrNull(t.minPerOrder) > 1 && intOrNull(t.maxPerOrder) && intOrNull(t.minPerOrder) > intOrNull(t.maxPerOrder)) add('tickets', `${label}: the minimum per order is above the maximum.`);
    });
    if (form.salesStart && form.salesEnd && form.salesStart > form.salesEnd) add('tickets', 'Sales end before they start.');
    if (trip) (form.itinerary || []).forEach((d, i) => { if (!str(d.title).trim() && str(d.text).trim()) add('plan', `Day ${i + 1} of the plan needs a title.`); });
    form.faqs.forEach((f, i) => { if (!f.q.trim() && f.a.trim()) add('faqs', `Question ${i + 1} has an answer but no question.`); });
    return out;
};

/** The fields to save. */
export const toPayload = (form) => {
    const ticketCategories = cleanTiers(form.tiers);
    const prices = ticketCategories.map(t => t.price);
    const trip = form.kind === 'trip';
    const carousel = trip ? (form.carousel || []).map(httpsOrBlank).filter(Boolean).slice(0, MAX_CAROUSEL) : [];
    // A trip without its own banner shows its first photo on lists and cards.
    const image = form.image.trim() || carousel[0] || '';
    return {
        saleKind: trip ? 'trip' : 'event',
        carousel,
        // The plan, a day per row. Blank rows are dropped, so "Day 3" is always the third one written.
        itinerary: trip ? (form.itinerary || []).filter(d => str(d.title).trim() || str(d.text).trim()).slice(0, MAX_ITINERARY_DAYS).map(d => ({
            title: str(d.title).trim().slice(0, 80), text: str(d.text).trim().slice(0, 400), image: httpsOrBlank(d.image),
        })) : [],
        included: trip ? (form.included || []).filter(d => str(d.title).trim()).slice(0, 12).map(d => ({ title: str(d.title).trim().slice(0, 40), text: str(d.text).trim().slice(0, 160) })) : [],
        notIncluded: trip ? lines(form.notIncluded).slice(0, 15).map(l => l.slice(0, 120)) : [],
        // The places the trip goes to, each with a photo.
        places: trip ? (form.places || []).filter(d => str(d.name).trim()).slice(0, 8).map(d => ({ name: str(d.name).trim().slice(0, 40), image: httpsOrBlank(d.image) })) : [],
        endDate: trip && form.endDate >= form.date ? form.endDate : '',
        // The balance and every traveller's details are due by the end of this day.
        balanceDueDate: trip ? (form.balanceDueDate || '') : '',
        onlyGender: trip ? cleanOnlyGender(form.onlyGender) : '',
        // Left blank is no fee.
        platformFeePerPerson: trip ? Math.min(MAX_PLATFORM_FEE, Math.max(0, Number(form.platformFeePerPerson) || 0)) : null,
        platformFeeWhen: trip ? platformFeeWhen(form) : null,
        title: form.title.trim(),
        category: form.category.trim(),
        genres: form.genres.split(',').map(s => s.trim()).filter(Boolean).slice(0, 8),
        image,
        hubImage: image,
        ambientColor: cleanAmbient(form.ambientColor),
        ...presenterFields(form.presenters),
        description: form.description.trim(),
        lineup: cleanLineup(form.lineup),
        media: cleanMedia(form.media),
        gallery: form.gallery.map(httpsOrBlank).filter(Boolean).slice(0, 12),

        date: form.time ? `${form.date}T${form.time}` : form.date,
        time: form.time || '',
        endTime: form.endTime || '',
        doorsOpen: form.doorsOpen || '',

        location: form.location.trim(),
        venueAddress: form.venueAddress.trim(),
        city: form.city.trim(),
        locationUrl: form.locationUrl.trim(),

        info: {
            ageLimit: form.info.ageLimit,
            languages: form.info.languages.trim(),
            seating: form.info.seating,
            venueType: form.info.venueType,
            kidFriendly: form.info.kidFriendly,
            petFriendly: form.info.petFriendly,
            accessible: form.info.accessible,
            parking: form.info.parking,
            dressCode: form.info.dressCode.trim(),
            // The quick facts (age, duration, gates open, seating…) on the event page.
            hideFacts: !form.info.showFacts,
        },
        thingsToKnow: lines(form.thingsToKnow).slice(0, 15),
        faqs: form.faqs.filter(f => f.q.trim()).map(f => ({ q: f.q.trim().slice(0, 200), a: f.a.trim().slice(0, 1000) })),

        isTicketed: true,
        ticketMode: 'qr',
        ticketCategories,
        basePrice: prices.length ? Math.min(...prices) : 0,
        ticketCapacity: intOrNull(form.ticketCapacity),
        maxPerOrder: intOrNull(form.maxPerOrder) ? Math.min(MAX_PER_ORDER_CAP, intOrNull(form.maxPerOrder)) : null,
        salesStart: form.salesStart || null,
        salesEnd: form.salesEnd || null,
        salesPaused: Boolean(form.salesPaused),
        ticketingDescription: form.ticketingDescription.trim(),
        ticketingRules: form.ticketingRules.trim(),
        ticketDelivery: ticketDeliveryOf({ ticketDelivery: form.delivery }),

        venueMap: normalizeVenueMap(form.venueMap),
        // Off keeps the drawn map (and any old venue image) but buyers don't see it.
        hideVenueMap: !form.showVenueMap,

        payments: { upi: Boolean(form.payments.upi), gateway: Boolean(form.payments.gateway), requireProof: Boolean(form.payments.requireProof), free: Boolean(form.payments.free) },
        upiId: form.upiId.trim(),
        upiName: form.upiName.trim().slice(0, 50),
        upiMerchant: Boolean(form.upiMerchant),
        upiMerchantCode: form.upiMerchant ? form.upiMerchantCode.trim() : '',
        qrCodeUrl: form.qrCodeUrl.trim(),

        // Link only: off every list, so the two Upcoming switches are off with it.
        showOnSite: Boolean(form.listed && form.showOnSite),
        showInApp: Boolean(form.listed && form.showInApp),
        listed: Boolean(form.listed),
        updatedAt: new Date().toISOString(),
    };
};
