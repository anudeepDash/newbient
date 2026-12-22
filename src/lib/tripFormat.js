/*
 * The Ghumi Ghumi trip format: a plain-text sheet with everything the trip
 * builder asks for, to fill in once (by hand, or by giving it to an assistant
 * with the brochure) and paste into the builder, which fills every step.
 *
 * Headings in capitals start a section; inside one, lines are "Label: value".
 * Anything left blank or deleted is simply skipped. Photos aren't part of it:
 * they're added in the builder.
 *
 *   parseTripFormat(text, { today }) → { patch, dates, read, unread }
 *     patch   fields for the builder's form (only what the text gave)
 *     dates   the trip's other departure dates ['YYYY-MM-DD']
 *     read    what was understood, as short labels (for "Filled: …")
 *     unread  lines that weren't understood (shown so nothing is lost silently)
 */

export const TRIP_FORMAT = `GHUMI GHUMI TRIP
(Fill in what you know. Leave a line blank or delete it to skip it. Photos are added in the builder.)

TRIP
Name:
One-liner:
Leaves from:
Going to:
Leaves on:
Back on:
More dates:
Kind:
Who can book:
Places:

INCLUDED
(One per line, as "What: a line about it")
Travel:
Stay:
Food:

NOT INCLUDED
(One per line)

PLAN
(One line per day, as "Day 1: Title | What happens")
Day 1:
Day 2:

PACKAGES
(One per line, as "Name | price per person | pay now | spots | what's different")

BEFORE YOU GO
Pickup point:
Report by:
Leaves at:
Maps link:
Due date:
Age limit:
Carry:
Terms:

FAQ
Q:
A:
`;

export const TRIP_FORMAT_EXAMPLE = `GHUMI GHUMI TRIP

TRIP
Name: Manali × Kasol
One-liner: 4 days of snow, adventures and bonfire nights, straight from Delhi. Bring the gang or make a new one.
Leaves from: Delhi
Going to: Manali and Kasol
Leaves on: 2 Jan 2027
Back on: 5 Jan 2027
More dates: 16 Jan 2027, 30 Jan 2027
Kind: Group trip
Who can book: Everyone
Places: Manali, Kasol

INCLUDED
Travel: Delhi → Manali → Kasol → Delhi, all rides covered
Stay: Cosy mountain stays, rooms sorted
Food: Meals on the trip, sorted
Bonfire party: Music, fire and a sky full of stars
Adventures: A full day of thrills in the snow
Sightseeing: Manali local + chill time in Kasol

NOT INCLUDED
Lunch on travel days
Personal shopping

PLAN
Day 1: Delhi → the hills | Evening departure from Delhi. Overnight ride up into the mountains, playlist on.
Day 2: Hello, Manali | Reach Manali and roam the town: local sightseeing, cafés and snowy views.
Day 3: Adventure day | A full day of snow adventures, then the bonfire party under the stars.
Day 4: Kasol → home | Chill by the Parvati river in Kasol, then the ride back to Delhi.

PACKAGES
Triple sharing | 9999 | 2000 | 18 | Three to a room
Double sharing | 11499 | 2000 | 10 | Two to a room

BEFORE YOU GO
Pickup point: Kashmere Gate ISBT, gate 3
Report by: 6:30 PM
Leaves at: 7:00 PM
Due date: 5 days before
Age limit: 18+
Carry: A government photo ID; Warm layers, gloves and a cap; One backpack per person
Terms: The booking amount is not refundable; The plan can change with the weather

FAQ
Q: Can I come alone?
A: Yes. Most people do, and leave with a gang.
`;

/*
 * What to give Claude (or any assistant) along with the trip's details: a brochure, an itinerary, a
 * WhatsApp message, rough notes. It answers with the format filled in, ready to paste into the builder.
 */
export const TRIP_FORMAT_PROMPT = `I'm setting up a group trip for Ghumi Ghumi India in our trip builder. Fill in the format below from the trip details I give you, so I can paste your answer straight into the builder.

Rules:
- Reply with ONLY the filled-in format, inside one code block. No notes before or after it.
- Keep every heading (TRIP, INCLUDED, NOT INCLUDED, PLAN, PACKAGES, BEFORE YOU GO, FAQ) and every label exactly as written.
- Use only what's in my details. If something isn't there, leave that line blank. Never make up prices, spots, dates, times or the pickup point.
- Dates as "2 Jan 2027". Times as "6:30 PM". Money as plain numbers, no ₹ or commas.
- One-liner: one or two short sentences in the trip's own voice.
- INCLUDED: one line each, as "What: a short line about it".
- PLAN: one line per day, as "Day 1: Title | What happens", in order.
- PACKAGES: one line each, as "Name | price per person | pay now | spots | what's different". Leave a part empty if I didn't give it, but keep the | marks.
- Carry and Terms: several items on one line, separated by ";".
- Due date: a date, or "5 days before".
- Who can book: "Everyone", "Women only" (a girls' trip) or "Men only".
- After the code block, on a new line, list anything a bookable trip still needs that I didn't give you (for example the price or the pickup point), as "Still needed: …".

The format:

${TRIP_FORMAT}
My trip details:
`;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n) => String(n).padStart(2, '0');
const valid = (y, m, d) => {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : '';
};

/** "2 Jan 2027", "2 January", "02/01/2027" (day first), "2027-01-02" → 'YYYY-MM-DD', or ''. No year: the next time that day comes. */
export const readDate = (raw, today = new Date().toISOString().slice(0, 10)) => {
    const s = String(raw || '').trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*[,\s]+/, '');
    if (!s) return '';
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return valid(+m[1], +m[2], +m[3]);
    const nextYear = (mo, d) => {
        const y = +today.slice(0, 4);
        const here = valid(y, mo, d);
        return here && here >= today ? here : valid(y + 1, mo, d);
    };
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/);
    if (m) return m[3] ? valid(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]) : nextYear(+m[2], +m[1]);
    m = s.match(/^(\d{1,2})\s+([a-z]{3,9})\.?,?(?:\s+(\d{4}))?$/) || (s.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?(?:\s+(\d{4}))?$/) || []).map((v, i, a) => (i === 1 ? a[2] : i === 2 ? a[1] : v));
    if (m && m.length) {
        const mo = MONTHS.indexOf(String(m[2]).slice(0, 3)) + 1;
        if (!mo) return '';
        return m[3] ? valid(+m[3], mo, +m[1]) : nextYear(mo, +m[1]);
    }
    return '';
};

/** "6:30 PM", "7pm", "18:30" → 'HH:MM', or ''. */
export const readTime = (raw) => {
    const m = String(raw || '').trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/);
    if (!m) return '';
    let h = +m[1];
    const min = +(m[2] || 0);
    if (m[3] === 'pm' && h < 12) h += 12;
    if (m[3] === 'am' && h === 12) h = 0;
    return h < 24 && min < 60 ? `${pad(h)}:${pad(min)}` : '';
};

const amount = (raw) => {
    const n = String(raw || '').replace(/[₹,\s]|rs\.?|inr|\/-/gi, '').match(/\d+(?:\.\d+)?/);
    return n ? String(Number(n[0])) : '';
};
const list = (raw) => String(raw || '').split(/\s*;\s*|\n/).map(s => s.trim()).filter(Boolean);
const shift = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

const SECTIONS = { trip: 'trip', included: 'included', 'what’s included': 'included', "what's included": 'included', 'not included': 'not', plan: 'plan', 'the plan': 'plan', itinerary: 'plan', packages: 'packages', 'before you go': 'before', faq: 'faq', faqs: 'faq' };
let seq = 0;
const id = (p) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

export const parseTripFormat = (text, { today = new Date().toISOString().slice(0, 10) } = {}) => {
    const patch = {};
    const info = {};
    const dates = [];
    const read = [];
    const unread = [];
    const included = [];
    const notIncluded = [];
    const plan = [];
    const packages = [];
    const faqs = [];
    let dueRule = null;
    let section = '';

    // An assistant's reply as it comes: the format is inside a code block, sometimes with bold labels,
    // bullets, and a "Still needed" note after it. Only the block is read when there is one.
    const fenced = String(text || '').match(/```[a-z]*\n([\s\S]*?)```/i);
    const source = (fenced ? fenced[1] : String(text || '')).replace(/\r/g, '');
    source.split('\n').forEach((line) => {
        const raw = line.trim().replace(/\*\*/g, '').replace(/^#{1,6}\s+/, '').replace(/^[-•]\s+(?=[^|]*:)/, '').trim();
        if (!raw || /^`{3}/.test(raw) || /^\(.*\)$/.test(raw) || /^ghumi ghumi trip$/i.test(raw) || /^still needed\s*:/i.test(raw)) return;
        const heading = SECTIONS[raw.replace(/[:#*\s]+$/g, '').replace(/^[#*\s]+/, '').toLowerCase()];
        if (heading) { section = heading; return; }
        const kv = raw.match(/^([^:|]{1,40}):\s*(.*)$/);
        const key = kv ? kv[1].trim().toLowerCase() : '';
        const val = kv ? kv[2].trim() : '';

        if (section === 'not') { notIncluded.push(raw.replace(/^[-•*]\s*/, '')); return; }
        if (section === 'included') {
            if (kv) { if (val || !/^(travel|stay|food)$/.test(key)) included.push({ id: id('inc'), title: kv[1].trim(), text: val }); }
            else included.push({ id: id('inc'), title: raw.replace(/^[-•*]\s*/, ''), text: '' });
            return;
        }
        if (section === 'plan') {
            const body = (kv && /^day\s*\d+$/.test(key) ? val : raw).trim();
            if (!body) return;
            const [title, ...rest] = body.split('|');
            plan.push({ id: id('day'), title: title.trim(), text: rest.join('|').trim(), image: '' });
            return;
        }
        if (section === 'packages') {
            const parts = raw.replace(/^[-•*]\s*/, '').split('|').map(s => s.trim());
            if (parts.length < 2 || !parts[0]) { unread.push(raw); return; }
            packages.push({ name: parts[0], price: amount(parts[1]), bookingAmount: amount(parts[2]), capacity: amount(parts[3]), description: parts.slice(4).join(' | ') });
            return;
        }
        if (section === 'faq') {
            if (key === 'q' && val) faqs.push({ id: id('faq'), q: val, a: '' });
            else if (key === 'a' && val && faqs.length) faqs[faqs.length - 1].a = val;
            else if (val || !kv) unread.push(raw);
            return;
        }
        if (!kv) { unread.push(raw); return; }
        if (!val) return; // left blank: skipped
        const date = () => { const d = readDate(val, today); if (!d) unread.push(raw); return d; };
        const time = () => { const t = readTime(val); if (!t) unread.push(raw); return t; };
        switch (key) {
            case 'name': case 'trip name': patch.title = val; break;
            case 'one-liner': case 'one liner': case 'about': patch.description = val; break;
            case 'leaves from': case 'from': patch.city = val; break;
            case 'going to': case 'to': case 'destination': patch.location = val; break;
            case 'leaves on': case 'starts on': case 'start date': { const d = date(); if (d) patch.date = d; break; }
            case 'back on': case 'ends on': case 'end date': { const d = date(); if (d) patch.endDate = d; break; }
            case 'more dates': case 'other dates': list(val.replace(/,(?=\s*\d{1,2}\s+[a-z]|\s*\d{1,2}[/.-]|\s*\d{4}-)/gi, ';')).forEach((v) => { const d = readDate(v, today); if (d) dates.push(d); else unread.push(`More dates: ${v}`); }); break;
            case 'kind': patch.category = val; break;
            case 'who can book': case 'only for': {
                if (/\b(women|woman|girls?|female|ladies)\b/i.test(val)) patch.onlyGender = 'female';
                else if (/\b(men|man|boys?|male|guys)\b/i.test(val)) patch.onlyGender = 'male';
                else if (/\b(everyone|anyone|all|both|mixed)\b/i.test(val)) patch.onlyGender = '';
                else unread.push(raw);
                break;
            }
            case 'places': patch.places = val.split(/\s*,\s*|\s*;\s*/).filter(Boolean).slice(0, 8).map(name => ({ id: id('place'), name, image: '' })); break;
            case 'pickup point': case 'pickup': patch.venueAddress = val; break;
            case 'report by': case 'reporting time': { const t = time(); if (t) patch.doorsOpen = t; break; }
            case 'leaves at': case 'departure time': { const t = time(); if (t) patch.time = t; break; }
            case 'maps link': case 'map': if (/^https:\/\/\S+$/i.test(val)) patch.locationUrl = val; else unread.push(raw); break;
            case 'due date': case 'balance due': {
                const rule = val.match(/^(\d{1,2})\s*days?\s*before/i);
                if (rule) dueRule = +rule[1];
                else { const d = date(); if (d) patch.balanceDueDate = d; }
                break;
            }
            case 'age limit': case 'age': info.ageLimit = /all/i.test(val) ? 'All ages' : (val.match(/\d{2}/) ? `${val.match(/\d{2}/)[0]}+` : ''); break;
            case 'carry': case 'things to carry': case 'things to know': patch.thingsToKnow = list(val).join('\n'); break;
            case 'terms': case 'cancellation': patch.ticketingRules = list(val).join('\n'); break;
            default: unread.push(raw);
        }
    });

    if (dueRule !== null && patch.date) patch.balanceDueDate = shift(patch.date, -dueRule);
    else if (dueRule !== null) unread.push(`Due date: ${dueRule} days before (add "Leaves on" for this to work)`);
    if (included.length) patch.included = included.slice(0, 12);
    if (notIncluded.length) patch.notIncluded = notIncluded.join('\n');
    if (plan.length) patch.itinerary = plan.slice(0, 30);
    if (packages.length) patch.packages = packages;
    if (faqs.length) patch.faqs = faqs;
    if (Object.keys(info).length && info.ageLimit) patch.info = info;

    const say = (cond, label) => { if (cond) read.push(label); };
    say(patch.title, 'name');
    say(patch.date, 'dates');
    say(patch.city || patch.location, 'route');
    say(dates.length, `${dates.length} more ${dates.length === 1 ? 'date' : 'dates'}`);
    say(patch.onlyGender, patch.onlyGender === 'female' ? 'women only' : 'men only');
    say(patch.places, `${patch.places?.length} ${patch.places?.length === 1 ? 'place' : 'places'}`);
    say(patch.included, `${included.length} included`);
    say(patch.itinerary, `${plan.length}-day plan`);
    say(patch.packages, `${packages.length} ${packages.length === 1 ? 'package' : 'packages'}`);
    say(patch.venueAddress || patch.doorsOpen || patch.time, 'pickup and timings');
    say(patch.balanceDueDate, 'due date');
    say(patch.thingsToKnow || patch.ticketingRules, 'things to know and terms');
    say(patch.faqs, `${faqs.length} ${faqs.length === 1 ? 'question' : 'questions'}`);
    return { patch, dates: [...new Set(dates)].filter(d => d !== patch.date), read, unread };
};
