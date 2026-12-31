/*
 * Newbi Campus rules shared by the app, the admin and the server (api/_lib/campus.js).
 * Pure: no Firebase, so it's safe in any bundle.
 */

/* Who set the task. A brand's task asks for posts about it to be marked as an ad. */
export const TASK_KINDS = { newbi: 'Newbi', show: 'Show', brand: 'Brand', fest: 'Fest' };

/* What a student sends to show it's done. */
export const PROOFS = {
    photo: { label: 'A photo or screenshot', ask: 'Add a photo or screenshot' },
    link: { label: 'A link', ask: 'Paste the link' },
    text: { label: 'A few words', ask: 'Tell us how it went' },
};

export const MAX_TASK_POINTS = 500;
export const ID_KEEP_DAYS = 14;

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/* "St. Stephen's College" and "st stephens college" are one college. */
export const collegeKey = (name) => clean(name, 120).toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

export const emailDomain = (email) => {
    const m = /^[^\s@<>()[\]\\,;:"]+@((?:[a-z0-9-]+\.)+[a-z]{2,})$/i.exec(String(email || '').trim());
    return m ? m[1].toLowerCase() : '';
};

/*
 * Whether an address is one only a college gives out. `known` is the team's own
 * list, { 'christuniversity.in': 'Christ University' }; a department's address
 * (cs.christuniversity.in) counts too. Beyond that, endings that are reserved for
 * colleges: .edu, .ac.in, .edu.in and the same in other countries.
 */
export const collegeEmail = (email, known = {}) => {
    const domain = emailDomain(email);
    if (!domain) return { ok: false, domain: '', college: '' };
    const listed = Object.keys(known).find(d => domain === d || domain.endsWith(`.${d}`));
    if (listed) return { ok: true, domain, college: known[listed] || '' };
    return { ok: /^(?:[a-z0-9-]+\.)+(?:edu|ac|edu\.[a-z]{2}|ac\.[a-z]{2})$/.test(domain), domain, college: '' };
};

/* The last year someone finishing in `year` is still a student: through that July. */
export const lastDayOfCollege = (year) => `${year}-07-31`;
export const gradYears = (today) => {
    const y = Number(today.slice(0, 4));
    const first = lastDayOfCollege(y) >= today ? y : y + 1;
    return Array.from({ length: 7 }, (_, i) => first + i);
};

/* Checked again each year, and never past the end of college. */
export const verifiedUntil = (today, gradYear) => {
    const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
    const end = lastDayOfCollege(gradYear);
    return end < nextYear ? end : nextYear;
};

/* The student's own details: cleaned, with what's wrong under each field's name. */
export const readStudent = (b = {}, today) => {
    const details = { name: clean(b.name, 80), college: clean(b.college, 120), course: clean(b.course, 80), city: clean(b.city, 60), gradYear: Number(b.gradYear) || 0 };
    const errors = {};
    if (details.name.length < 2) errors.name = 'Add your name.';
    if (collegeKey(details.college).length < 3) errors.college = 'Add your college’s full name.';
    if (!details.city) errors.city = 'Add your city.';
    if (!gradYears(today).includes(details.gradYear)) errors.gradYear = 'Pick the year you finish.';
    return { details, errors, ok: !Object.keys(errors).length };
};

const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
const whole = (v, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
const link = (v) => { const s = clean(v, 500); return /^https:\/\/[^\s]+\.[^\s]+$/i.test(s) ? s : ''; };

export const readTask = (b = {}) => ({
    title: clean(b.title, 90),
    kind: TASK_KINDS[b.kind] ? b.kind : 'newbi',
    by: clean(b.by, 60),
    about: String(b.about ?? '').trim().slice(0, 800),
    steps: (Array.isArray(b.steps) ? b.steps : String(b.steps || '').split('\n')).map(s => clean(s, 200)).filter(Boolean).slice(0, 10),
    link: link(b.link),
    points: whole(b.points, MAX_TASK_POINTS),
    extra: clean(b.extra, 80),
    city: clean(b.city, 60),
    ends: day(b.ends),
    places: whole(b.places, 100000) || null,
    proof: PROOFS[b.proof] ? b.proof : 'photo',
});

export const missingFromTask = (t, today) => [
    !t.title && 'a title',
    !t.steps?.length && 'what to do',
    !t.points && !t.extra && 'what they get',
    !t.ends && 'a last day',
    t.ends && t.ends < today && 'a last day that hasn’t passed',
    t.kind !== 'newbi' && !t.by && 'who it’s for',
].filter(Boolean);

/* A student price on a show sold elsewhere, agreed with its organiser. null when it isn't filled in. */
export const readStudentPrice = (b) => {
    if (!b) return null;
    const p = { price: whole(b.price, 1000000), code: clean(b.code, 40), note: clean(b.note, 160), until: day(b.until), places: whole(b.places, 100000) || null };
    return p.price && p.code ? p : null;
};
export const studentPriceOn = (p, show, today) => Boolean(p?.price && p.code && !show.soldOut && (!p.until || p.until >= today) && (show.endDate || show.date) >= today);
