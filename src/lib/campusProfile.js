/*
 * What a student can keep on their student record beyond verifying: how to reach them,
 * their pages, their college and what they've done. Filled in once, on the Campus page or
 * while applying, and every application after that uses it (api/_lib/campus.js).
 * Pure: shared by the app, the admin and the server.
 */
export const STUDY_YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year', 'Postgraduate'];
/* `from` is how a brand asks for that many or more. */
export const FOLLOWERS = [
    { id: '0', label: 'Below 5,000', from: '' },
    { id: '5', label: '5,000 to 10,000', from: '5,000+' },
    { id: '10', label: '10,000 to 25,000', from: '10,000+' },
    { id: '25', label: '25,000 to 50,000', from: '25,000+' },
    { id: '50', label: '50,000 or more', from: '50,000+' },
];
export const followersLabel = (id) => FOLLOWERS.find(f => f.id === id)?.label || '';
export const followersFrom = (id) => FOLLOWERS.find(f => f.id === id)?.from || '';
/* Whether they said they have as many as a programme asks for. Their own word: nobody is turned away by it. */
export const enoughFollowers = (has, wants) => !wants || Number(has || 0) >= Number(wants);

/* `need`: a programme can require it. The rest is always up to them. */
export const PROFILE_FIELDS = [
    { id: 'whatsapp', label: 'WhatsApp number', group: 'you', need: true },
    { id: 'course', label: 'Course', group: 'you', need: true },
    { id: 'year', label: 'Year of study', group: 'you', need: true },
    { id: 'instagram', label: 'Instagram', group: 'pages', need: true },
    { id: 'followers', label: 'Instagram followers', group: 'pages', need: true },
    { id: 'linkedin', label: 'LinkedIn', group: 'pages', need: true },
    { id: 'youtube', label: 'YouTube', group: 'pages' },
    { id: 'collegeAddress', label: 'College address', group: 'college', need: true },
    // Not asked any more: the address finds it on the map (mapOf). Kept for those who gave one.
    { id: 'collegeMap', label: 'College on Google Maps', group: 'college', past: true },
    { id: 'collegeInstagram', label: 'College’s Instagram', group: 'college', need: true },
    { id: 'clubs', label: 'Clubs, societies or fest teams', group: 'done' },
    { id: 'experience', label: 'What you’ve done before', group: 'done' },
];
export const NEEDS = PROFILE_FIELDS.filter(f => f.need).map(f => f.id);
/* What students see, in order. */
export const ASKED = PROFILE_FIELDS.filter(f => !f.past);
export const labelOf = (id) => PROFILE_FIELDS.find(f => f.id === id)?.label || id;

const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const words = (v, max) => String(v ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

/* A name on Instagram, from a name, an @name or a link. '' when it can't be one. */
export const instagramName = (v) => {
    const s = line(v, 200).replace(/^(https?:\/\/)?(www\.|m\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
    return /^[\w.]{1,30}$/.test(s) && !/^(p|reel|reels|stories|explore)$/i.test(s) ? s : '';
};
/* +91… for an Indian number typed any usual way; another country's needs its +. */
export const phoneNumber = (v) => {
    const s = String(v ?? '').trim();
    const d = s.replace(/\D/g, '').replace(/^0+/, '');
    if (s.startsWith('+') && !s.startsWith('+91')) return d.length >= 8 && d.length <= 15 ? `+${d}` : '';
    const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d;
    return /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : '';
};
/* A link to one of `hosts`, with https put on. */
const linkTo = (v, ok) => {
    const s = line(v, 500);
    if (!s || /\s/.test(s)) return '';
    try {
        const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
        u.protocol = 'https:';
        return ok(u.hostname.toLowerCase().replace(/^(www|m)\./, ''), u.pathname) ? u.toString() : '';
    } catch { return ''; }
};
/*
 * The part that never changes stands in front of the box ("@", "linkedin.com/in/"), so they type
 * only their own name and it always makes a working link. A whole link pasted in is cut down to it.
 */
const IN = /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]+).*$/i;
const TUBE = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/@([^/?#\s]+).*$/i;
const at = (v) => String(v ?? '').trim().replace(/^(https?:\/\/)?(www\.|m\.)?instagram\.com\/([^/?#\s]+).*$/i, '$3').replace(/^@+/, '');
const plainName = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
export const PREFIX = {
    whatsapp: { text: '+91', cut: v => String(v ?? '').replace(/^\s*\+91[\s-]*/, '') },
    instagram: { text: '@', cut: at },
    linkedin: { text: 'linkedin.com/in/', cut: v => plainName(String(v ?? '').trim().replace(IN, '$1')).replace(/^\/+|\/+$/g, '') },
    youtube: { text: 'youtube.com/@', cut: v => plainName(String(v ?? '').trim().replace(TUBE, '$1')).replace(/^@+/, '') },
    collegeInstagram: { text: '@', cut: at },
};
/* A link of another kind, or another country's number, is shown whole, without the part in front. */
export const prefixFor = (id, v) => (PREFIX[id] && !/^\s*(https?:|\+)/i.test(String(v ?? '')) ? PREFIX[id].text : '');
export const cutDown = (id, v) => (PREFIX[id] ? PREFIX[id].cut(v) : v);

const linkedin = (v) => {
    const name = PREFIX.linkedin.cut(v);
    if (/^[\p{L}\p{M}\p{N}_-]{3,100}$/u.test(name)) return `https://www.linkedin.com/in/${encodeURIComponent(name)}`;
    return linkTo(v, (h, p) => /(^|\.)linkedin\.com$/.test(h) && /^\/pub\/[^/]+/.test(p));
};
const youtube = (v) => {
    const name = PREFIX.youtube.cut(v);
    if (/^[\p{L}\p{M}\p{N}_.·-]{3,60}$/u.test(name)) return `https://www.youtube.com/@${encodeURIComponent(name)}`;
    return linkTo(v, (h, p) => (h === 'youtube.com' && p.length > 1) || h === 'youtu.be');
};
const maps = (v) => linkTo(v, (h, p) => h === 'maps.app.goo.gl' || (h === 'goo.gl' && p.startsWith('/maps')) || h === 'g.co' || /^maps\.google\.[a-z.]{2,6}$/.test(h) || (/^google\.[a-z.]{2,6}$/.test(h) && p.startsWith('/maps')) || h === 'share.google');

const READ = {
    whatsapp: [phoneNumber, 'Enter a 10-digit WhatsApp number.'],
    course: [v => line(v, 80), ''],
    year: [v => (STUDY_YEARS.includes(v) ? v : ''), 'Pick your year.'],
    instagram: [instagramName, 'That doesn’t look like an Instagram name.'],
    followers: [v => (FOLLOWERS.some(f => f.id === String(v)) ? String(v) : ''), 'Pick the closest one.'],
    linkedin: [linkedin, 'That doesn’t look like a LinkedIn name. Open your profile and copy its link here.'],
    youtube: [youtube, 'That doesn’t look like a channel. Copy its link here.'],
    collegeAddress: [v => line(v, 300), ''],
    collegeMap: [maps, 'Paste the link from Google Maps: open your college there, tap Share, copy it.'],
    collegeInstagram: [instagramName, 'That doesn’t look like an Instagram name.'],
    clubs: [v => words(v, 300), ''],
    experience: [v => words(v, 800), ''],
};

/* Cleaned, with what's wrong under each field's name. Something left empty isn't wrong; `needs` says what can't be. */
export const readProfile = (b = {}, needs = []) => {
    const profile = {};
    const errors = {};
    for (const { id, label } of PROFILE_FIELDS) {
        const typed = String(b[id] ?? '').trim();
        const [read, wrong] = READ[id];
        const value = typed ? read(b[id]) : '';
        if (typed && !value) errors[id] = wrong || `Check ${label}.`;
        else if (value) profile[id] = value;
        else if (needs.includes(id) && NEEDS.includes(id)) errors[id] = { year: 'Pick your year.', followers: 'Pick the closest one.' }[id] || 'Add this one.';
    }
    return { profile, errors, ok: !Object.keys(errors).length };
};
/* Only what can still be required: an old programme may list something no longer asked. */
export const missingFrom = (profile, needs = []) => needs.filter(id => NEEDS.includes(id) && !profile?.[id]);
/* Where an answer leads: the profile itself. '' when there's nowhere to go, or it isn't right yet. */
export const profileLink = (id, v) => {
    const value = v ? readProfile({ [id]: v }).profile[id] : '';
    if (!value) return '';
    if (id === 'instagram' || id === 'collegeInstagram') return `https://www.instagram.com/${encodeURIComponent(value)}/`;
    return id === 'linkedin' || id === 'youtube' ? value : '';
};
/* Where a college is: the link they gave, or a search for it. */
export const mapOf = (profile, college = '') => profile?.collegeMap || (profile?.collegeAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([college, profile.collegeAddress].filter(Boolean).join(', '))}` : '');
