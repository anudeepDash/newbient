import { artistRow, cleanInstagram, cleanSpotify } from '../../../lib/artists.js';
import {
    countOf, freeText, mergeRows, readDate, readDateTime, readLines, readNumber, readTime, readYesNo, splitItems, splitRow,
} from '../../../lib/formatText.js';
import { AGE_LIMITS, blankTier, newRowId } from './saleModel.js';

/*
 * The ticket sale format: everything the editor asks for about a show as plain
 * text, filled in by hand or by Claude and pasted into "Fill from a format".
 * The trip version is src/lib/tripFormat.js. Pictures, the venue map, payments
 * and where it's listed aren't part of it.
 *
 *   parseSaleFormat(text, { today }) → { patch, read, unread }
 *   applySaleFormat(form, patch, { editing }) → the form with it filled in
 */

export const SALE_FORMAT = `NEWBI TICKET SALE
(Fill in what you know. Leave a line blank or delete it to skip it. Pictures are added in the editor.)

SHOW
Name:
Kind:
Genres:
Presented by:

ABOUT
(A few lines about the show)

WHEN
Date:
Starts:
Ends:
Doors open:

WHERE
Venue:
Address:
City:
Maps link:

LINE-UP
(One per line, as "Name | role | Instagram | Spotify link | a line about them")

TICKETS
(One per line, as "Name | price | how many | what's included | people per ticket | old price")

SALES
Total tickets:
Max per order:
Sales start:
Sales end:
Buyers get:
Note above tickets:

GOOD TO KNOW
Age limit:
Languages:
Seating:
Indoor or outdoor:
Dress code:
Kid friendly:
Pet friendly:
Wheelchair access:
Parking:
Things to know:

TERMS
(One per line)

FAQ
Q:
A:
`;

export const SALE_FORMAT_EXAMPLE = `NEWBI TICKET SALE

SHOW
Name: Neon Nights Bengaluru
Kind: Concert
Genres: Techno, House
Presented by: Newbi Entertainment

ABOUT
One night, two stages and a sunrise set.

Bring your loudest friends. We'll bring the lights.

WHEN
Date: 16 Jan 2027
Starts: 7:00 PM
Ends: 11:30 PM
Doors open: 6:00 PM

WHERE
Venue: Jayamahal Palace
Address: Jayamahal Road, Bengaluru
City: Bengaluru
Maps link:

LINE-UP
Asha Rao | Headliner | @asharao.live | | Melodic techno from Bengaluru.
Kabir Sen | DJ | @kabirsen | | Opens the night with house.

TICKETS
Early bird | 799 | 100 | Entry for one | 1 | 999
General admission | 999 | 500 | Entry for one | 1 |
Couple pass | 1799 | 100 | Entry for two | 2 | 1998

SALES
Total tickets: 700
Max per order: 6
Sales start: 28 Dec 2026, 10:00 AM
Sales end: 16 Jan 2027, 6:00 PM
Buyers get: QR ticket
Note above tickets: Early bird ends when it sells out.

GOOD TO KNOW
Age limit: 18+
Languages: English, Hindi
Seating: Standing
Indoor or outdoor: Outdoor
Dress code: Neon
Kid friendly: No
Pet friendly: No
Wheelchair access: Yes
Parking: Yes
Things to know: Carry a government photo ID; No outside food or drinks

TERMS
Tickets can't be refunded once booked.
Entry is at the venue's discretion.

FAQ
Q: Can I come in late?
A: Yes, until 10 PM.
`;

export const SALE_FORMAT_PROMPT = `I'm setting up a ticket sale for a show on Newbi. Fill in the format below from the details I give you, so I can paste your answer straight into our editor.

Rules:
- Reply with ONLY the filled-in format, inside one code block. No notes inside it.
- Keep every heading (SHOW, ABOUT, WHEN, WHERE, LINE-UP, TICKETS, SALES, GOOD TO KNOW, TERMS, FAQ) and every label exactly as written.
- Use only what's in my details. If something isn't there, leave it blank. Never make up prices, ticket numbers, dates, times, artists, handles or links.
- Dates as "2 Jan 2027". Times as "6:30 PM". Sales start and end as "2 Jan 2027, 10:00 AM". Money as plain numbers, no ₹ or commas; 0 only if my details say it's free.
- ABOUT: two to five short sentences in the show's own voice, plain text.
- LINE-UP: one line each, as "Name | role | Instagram | Spotify link | a line about them". TICKETS: one line each, as "Name | price | how many | what's included | people per ticket | old price". Leave a part empty if I didn't give it, but keep the | marks.
- Buyers get: "QR ticket", "Confirmation" or "Guestlist".
- Age limit: ${AGE_LIMITS.filter(Boolean).map(a => `"${a}"`).join(', ')}. Seating: "Standing", "Seated" or "Standing and seated". Indoor or outdoor: "Indoor", "Outdoor" or "Indoor and outdoor". The four after Dress code: "Yes" or "No".
- Things to know: several items on one line, separated by ";".
- After the code block, on a new line, list anything a ticket sale still needs that I didn't give you (for example the date, the venue or a price), as "Still needed: …".

The format:

${SALE_FORMAT}
My show's details:
`;

const HEADINGS = {
    show: 'show', 'the show': 'show', about: 'about', when: 'when', where: 'where', 'line-up': 'lineup', lineup: 'lineup', 'line up': 'lineup',
    tickets: 'tickets', sales: 'sales', 'good to know': 'know', terms: 'terms', faq: 'faq', faqs: 'faq',
};

const oneOf = (pairs) => (val) => (pairs.find(([re]) => re.test(val)) || [])[1] || '';
const readDelivery = oneOf([[/guest\s*-?list/i, 'guestlist'], [/confirm/i, 'confirmation'], [/\bqr\b/i, 'qr']]);
const readSeating = oneOf([[/mixed|both|stand.*seat|seat.*stand/i, 'mixed'], [/stand/i, 'standing'], [/seat/i, 'seated']]);
const readVenueType = oneOf([[/both|indoor.*outdoor|outdoor.*indoor/i, 'both'], [/indoor/i, 'indoor'], [/outdoor|open.?air/i, 'outdoor']]);
const readAge = (val) => {
    if (/\ball\b|everyone|no limit/i.test(val)) return 'All ages';
    const n = val.match(/\d+/);
    return n && AGE_LIMITS.includes(`${n[0]}+`) ? `${n[0]}+` : '';
};

export const parseSaleFormat = (text, { today = new Date().toISOString().slice(0, 10) } = {}) => {
    const patch = {};
    const info = {};
    const lineup = [];
    const tickets = [];
    const terms = [];
    const faqs = [];
    const unread = [];

    const put = (to, key) => (v) => { to[key] = v; };
    const as = (reader, then) => (val) => { const v = reader(val); if (v === '' || v === null) return false; then(v); return true; };
    const plain = (v) => v;
    // label → reads the value; false when it can't.
    const labels = {
        name: as(plain, put(patch, 'title')),
        kind: as(plain, put(patch, 'category')),
        genres: as(plain, put(patch, 'genres')),
        'presented by': as(v => v.split(/\s*[,;×]\s*/).filter(Boolean).slice(0, 4), put(patch, 'presenters')),
        date: as(v => readDate(v, today), put(patch, 'date')),
        starts: as(readTime, put(patch, 'time')),
        ends: as(readTime, put(patch, 'endTime')),
        'doors open': as(readTime, put(patch, 'doorsOpen')),
        venue: as(plain, put(patch, 'location')),
        address: as(plain, put(patch, 'venueAddress')),
        city: as(plain, put(patch, 'city')),
        'maps link': as(v => (/^https:\/\/\S+$/i.test(v) ? v : ''), put(patch, 'locationUrl')),
        'total tickets': as(readNumber, put(patch, 'ticketCapacity')),
        'max per order': as(readNumber, put(patch, 'maxPerOrder')),
        'sales start': as(v => readDateTime(v, today), put(patch, 'salesStart')),
        'sales end': as(v => readDateTime(v, today, { end: true }), put(patch, 'salesEnd')),
        'buyers get': as(readDelivery, put(patch, 'delivery')),
        'note above tickets': as(plain, put(patch, 'ticketingDescription')),
        'age limit': as(readAge, put(info, 'ageLimit')),
        languages: as(plain, put(info, 'languages')),
        seating: as(readSeating, put(info, 'seating')),
        'indoor or outdoor': as(readVenueType, put(info, 'venueType')),
        'dress code': as(plain, put(info, 'dressCode')),
        'kid friendly': as(readYesNo, put(info, 'kidFriendly')),
        'pet friendly': as(readYesNo, put(info, 'petFriendly')),
        'wheelchair access': as(readYesNo, put(info, 'accessible')),
        parking: as(readYesNo, put(info, 'parking')),
        'things to know': as(v => splitItems(v).join('\n'), put(patch, 'thingsToKnow')),
    };

    const lines = readLines(text, { format: SALE_FORMAT, title: 'NEWBI TICKET SALE', headings: HEADINGS, free: ['about'] });
    lines.forEach(({ section, raw, key, val, kv }) => {
        if (section === 'about') return;
        if (section === 'terms') { terms.push(raw.replace(/^[-•*]\s*/, '')); return; }
        if (section === 'lineup') {
            const [name, role = '', instagram = '', spotify = '', ...bio] = splitRow(raw);
            if (!name) { if (raw.replace(/\|/g, '').trim()) unread.push(raw); return; }
            if (spotify && !cleanSpotify(spotify)) unread.push(`${name}: Spotify link “${spotify}”`);
            lineup.push({ name, role, instagram: cleanInstagram(instagram), spotify: cleanSpotify(spotify), bio: bio.join(' | ') });
            return;
        }
        if (section === 'tickets') {
            const parts = splitRow(raw);
            const [name, price = '', capacity = '', description = '', admits = '', original = ''] = parts;
            if (parts.length < 2 || !name) { if (raw.replace(/\|/g, '').trim()) unread.push(raw); return; }
            const number = (v, what) => { const n = readNumber(v); if (v && !n && !/^(no limit|unlimited|-|—)$/i.test(v)) unread.push(`${name}: ${what} “${v}”`); return n; };
            tickets.push({
                name, price: number(price, 'price'), capacity: number(capacity, 'how many'), description,
                admits: number(admits, 'people per ticket'), originalPrice: number(original, 'old price'),
            });
            return;
        }
        if (section === 'faq') {
            if (key === 'q') { if (val) faqs.push({ id: newRowId('faq'), q: val, a: '' }); }
            else if (key === 'a') { if (val && faqs.length) faqs[faqs.length - 1].a = val; else if (val) unread.push(raw); }
            else unread.push(raw);
            return;
        }
        if (kv && !val) return; // left blank: skipped
        if (!kv || !Object.hasOwn(labels, key) || !labels[key](val)) unread.push(raw);
    });

    const about = freeText(lines, 'about').replace(/\*\*/g, '');
    if (about) patch.description = about;
    if (lineup.length) patch.lineup = lineup;
    if (tickets.length) patch.tickets = tickets;
    if (terms.length) patch.ticketingRules = terms.join('\n');
    if (faqs.length) patch.faqs = faqs;
    if (Object.keys(info).length) patch.info = info;

    const read = [
        patch.title && 'name',
        patch.description && 'about',
        (patch.category || patch.genres) && 'kind and genres',
        patch.presenters && 'presented by',
        (patch.date || patch.time || patch.endTime || patch.doorsOpen) && 'date and time',
        (patch.location || patch.venueAddress || patch.city || patch.locationUrl) && 'venue',
        patch.lineup && countOf(lineup.length, 'artist'),
        patch.tickets && countOf(tickets.length, 'ticket type'),
        (patch.ticketCapacity || patch.maxPerOrder || patch.salesStart || patch.salesEnd || patch.delivery || patch.ticketingDescription) && 'sale settings',
        (patch.info || patch.thingsToKnow) && 'good to know',
        patch.ticketingRules && 'terms',
        patch.faqs && countOf(faqs.length, 'question'),
    ].filter(Boolean);
    return { patch, read, unread };
};

/** Only what the format gave changes. `editing`: a saved sale, so its other ticket types and artists stay. */
export const applySaleFormat = (form, patch, { editing = false } = {}) => {
    const { tickets, lineup, presenters, info, ...rest } = patch;
    return {
        ...form,
        ...rest,
        ...(info ? { info: { ...form.info, ...info } } : {}),
        // A presenter already there keeps its logo.
        ...(presenters ? { presenters: mergeRows(form.presenters, presenters.map(name => ({ name })), { make: (r) => ({ id: newRowId('presenter'), logo: '', ...r }) }) } : {}),
        ...(lineup ? { lineup: mergeRows(form.lineup, lineup, { make: artistRow, keepRest: editing }) } : {}),
        ...(tickets ? { tiers: mergeRows(form.tiers, tickets, { make: (r) => ({ ...blankTier(), ...r }), keepRest: editing }) } : {}),
    };
};
