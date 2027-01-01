/*
 * Dev server only: Campus for the stand-in account (src/dev/preview.js), kept in the
 * tab. Nothing is sent or saved. The code is always 123456. Start somewhere else with
 * sessionStorage 'nb-sample-campus' = {"status":"verified"} (or pending, again, ended).
 */
import { collegeEmail, verifiedUntil } from '../lib/campus';
import { readProfile } from '../lib/campusProfile';
import { useAppStore } from '../lib/store/appStore';

const KEY = 'nb-sample-campus';
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const RIYA = { name: 'Riya Sharma', college: 'North City College', course: 'B.Com', city: 'Delhi', gradYear: new Date().getFullYear() + 2 };
const TASKS = [
    { id: 't1', kind: 'brand', by: 'Fizz Co. (sample)', title: 'Try the new lime flavour and tell us what you think', about: 'Pick one up at the campus store.', steps: ['Try it.', 'Take a photo with the can.', 'Send it here with a line on the taste.'], link: '', points: 50, extra: '', ends: inDays(6), proof: 'photo', left: 12, mine: null },
    { id: 't5', kind: 'brand', by: 'Loop Audio (sample)', ambassadors: true, title: 'Set up a listening table for an hour', about: '', steps: ['Ask your canteen for a spot.', 'Send a photo of the table.'], link: '', points: 120, extra: '', ends: inDays(11), proof: 'photo', left: null, mine: null },
    { id: 't2', kind: 'show', by: 'Nightshift (sample)', title: 'Share Nightshift in your class group', about: '', steps: ['Share the show page in one group you’re in.', 'Tell us which group and what people said.'], link: 'https://app.newbi.live/explore', points: 30, extra: 'One guestlist spot', ends: inDays(9), proof: 'text', left: null, mine: { status: 'again', note: 'Tell us which group you shared it in.' } },
    { id: 't3', kind: 'newbi', by: '', title: 'Write a guide to open mics in your city', about: '', steps: ['List at least four, with the day and how to sign up.'], link: '', points: 100, extra: '', ends: inDays(20), proof: 'link', left: 0, mine: { status: 'done', note: '' } },
    { id: 't4', kind: 'fest', by: 'Aurora (sample)', title: 'Help at the Aurora gate', about: '', steps: ['Tell us which day suits you.'], link: '', points: 80, extra: '', ends: inDays(3), proof: 'text', left: 0, mine: null },
];
const PRICES = [
    { id: 'sample-ns', title: 'Nightshift: Hip-hop Live (sample)', image: '', date: inDays(12), venue: 'The Warehouse', city: 'Delhi', platform: 'District', price: 499, was: 799, note: '', until: null, left: 40, mine: false },
    { id: 'sample-lr', title: 'Laugh Riot (sample)', image: '', date: inDays(18), venue: 'The Studio', city: 'Delhi', platform: 'BookMyShow', price: 299, was: 499, note: '', until: null, left: 0, mine: false },
];

const logo = (word, bg, ink) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" rx="40" fill="${bg}"/><text x="100" y="122" font-family="Arial" font-weight="900" font-size="64" text-anchor="middle" fill="${ink}">${word}</text></svg>`)}`;
const PROGRAMS = [
    { id: 'p1', brand: 'Fizz Co. (sample)', logo: logo('FIZZ', '#e11d48', '#fff'), about: 'A new lime drink, launching at colleges in Delhi first.', work: ['Run one tasting a month on your campus.', 'Post once a week about it.', 'Tell us what students say.'], gets: '₹2,000 a month and free cans', needs: ['whatsapp', 'course', 'year', 'instagram', 'followers', 'linkedin', 'collegeAddress', 'collegeMap', 'collegeInstagram'], followers: '5', ask: 'What would you do first?', city: 'Delhi', closes: inDays(8), starts: inDays(14), ends: inDays(104), left: 4, open: true, mine: null },
    { id: 'p2', brand: 'Loop Audio (sample)', logo: logo('loop', '#111827', '#a3e635'), about: '', work: ['Let people try the headphones.', 'Bring ten friends to the demo day.'], gets: 'A pair of headphones, yours to keep', ask: '', city: '', closes: inDays(2), starts: inDays(-10), ends: inDays(60), left: 9, open: true, mine: { status: 'picked' } },
    { id: 'p5', kind: 'internship', role: 'Social media intern', place: 'hybrid', hours: '15 hours a week', brand: 'Newbi (sample)', logo: logo('N.', '#39FF14', '#000'), about: '', work: ['Plan and post for two shows a month.', 'Reply to comments.'], gets: '₹8,000 a month', ask: '', city: 'Delhi', closes: inDays(12), starts: inDays(20), ends: inDays(110), left: 2, open: true, mine: null, followers: '', needs: ['whatsapp', 'course', 'year', 'linkedin'] },
    { id: 'p6', kind: 'crew', role: 'Gate crew', place: 'venue', hours: '', brand: 'Aurora fest (sample)', logo: logo('A', '#7c3aed', '#fff'), about: '', work: ['Scan passes at the gate.'], gets: '₹1,200 a day and entry on your day off', ask: '', city: '', closes: inDays(15), starts: inDays(30), ends: inDays(32), left: 20, open: true, mine: null, followers: '', needs: [] },
];
const BRANDS = [
    { id: 'p2', brand: PROGRAMS[1].brand, logo: PROGRAMS[1].logo, starts: PROGRAMS[1].starts, ends: PROGRAMS[1].ends, over: false },
    { id: 'p0', brand: 'Paperplane Notebooks (sample)', logo: logo('pp', '#facc15', '#111'), starts: inDays(-120), ends: inDays(-20), over: true },
];

const read = () => {
    let s;
    try { s = JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { s = {}; }
    const status = s.status || 'none';
    return { tasks: TASKS, prices: PRICES, programs: PROGRAMS, brands: status === 'none' ? [] : BRANDS, ...s, status, student: s.student || (status === 'none' ? null : { ...RIYA, until: verifiedUntil(inDays(0), RIYA.gradYear), reason: status === 'again' ? 'We couldn’t read your college’s name. Send a sharper photo.' : '' }) };
};
const save = (s) => {
    sessionStorage.setItem(KEY, JSON.stringify(s));
    const { profile } = useAppStore.getState();
    if (profile) useAppStore.setState({ profile: { ...profile, capabilities: { ...profile.capabilities, campus: s.status === 'verified' } } });
};
const pub = (s) => (s.status === 'none' ? { status: 'none' } : { ...s.student, status: s.status });
const ok = (data) => ({ ok: true, data });
const no = (error, code = 'ERROR') => ({ ok: false, code, error });

export const answer = async (action, body = {}, opts = {}) => {
    await new Promise(r => setTimeout(r, 250));
    if (action.startsWith('admin-')) return (await import('./sampleCampusAdmin.js')).adminAnswer(action, body, { programs: PROGRAMS, tasks: TASKS });
    const s = read();
    if (action === 'me') { save(s); return ok({ student: pub(s), brands: s.brands, colleges: ['North City College', 'Riverside Institute'] }); }
    if (action === 'program') { const p = s.programs.find(x => x.id === opts?.query?.id); return p ? ok({ program: p }) : no('This one isn’t here any more.', 'NOT_FOUND'); }
    if (action === 'open') return ok({ programs: s.programs.filter(p => p.open).map(p => ({ ...p, mine: null })), tasks: s.tasks.filter(t => !t.ambassadors && t.left !== 0).map(({ id, title, by, points, extra, ends }) => ({ id, title, by, points, extra, ends, city: '' })) });
    if (action === 'home') return s.status === 'verified' ? ok({ student: pub(s), tasks: s.tasks, prices: s.prices, programs: s.programs, brands: s.brands, stats: s.stats || { done: s.tasks.filter(t => t.mine?.status === 'done').length, prices: 0, applied: s.brands.length, since: new Date().toISOString() } }) : no('Verify your college first.', 'NOT_VERIFIED');
    if (action === 'email-send') {
        if (!collegeEmail(body.email).ok) return no('We can’t tell that address is from a college. Use your student ID instead.', 'NOT_COLLEGE');
        save({ ...s, waiting: body });
        return ok({ sent: true, college: body.college });
    }
    const student = (b) => ({ name: b.name, college: b.college, course: b.course, city: b.city, gradYear: b.gradYear, until: verifiedUntil(inDays(0), b.gradYear) });
    if (action === 'email-check') {
        if (body.code !== '123456') return no('That’s not the code. Check the email and try again.', 'CODE_WRONG');
        const next = { ...s, status: 'verified', student: student(s.waiting) };
        save(next);
        return ok({ student: pub(next) });
    }
    if (action === 'id-send') { const next = { ...s, status: 'pending', student: student(body) }; save(next); return ok({ student: pub(next) }); }
    if (action === 'alerts') { const next = { ...s, student: { ...s.student, alerts: body.on } }; save(next); return ok({ student: pub(next) }); }
    if (action === 'profile') {
        const r = readProfile(body.profile, body.needs);
        if (!r.ok) return { ...no('Check the ones marked in red.', 'VALIDATION'), errors: r.errors };
        const { course = '', ...profile } = r.profile;
        const next = { ...s, student: { ...s.student, course, profile } };
        save(next);
        return ok({ student: pub(next) });
    }
    if (action === 'leave') { save({ status: 'none' }); return ok({ student: { status: 'none' } }); }
    if (action === 'task-send') {
        const task = { ...s.tasks.find(t => t.id === body.id), mine: { status: 'sent', note: '' } };
        save({ ...s, tasks: s.tasks.map(t => (t.id === task.id ? task : t)) });
        return ok({ task });
    }
    if (action === 'ambassador-apply' || action === 'ambassador-leave') {
        const applying = action === 'ambassador-apply';
        const program = { ...s.programs.find(p => p.id === body.id), mine: applying ? { status: 'sent' } : null };
        const brands = applying ? s.brands : s.brands.filter(b => b.id !== body.id);
        save({ ...s, brands, programs: s.programs.map(p => (p.id === program.id ? program : p)) });
        return ok({ program, brands });
    }
    if (action === 'certificate') {
        const b = s.brands.find(x => x.id === opts?.query?.id && x.over);
        return b ? ok({ certificate: { ...b, ...(opts?.query?.kind || {}), name: s.student.name, college: s.student.college, done: 6 } }) : no('There’s no certificate here.', 'NOT_FOUND');
    }
    if (action === 'price') return ok({ code: 'SAMPLE499', price: 499, note: '', platform: 'District' });
    return no('This is a sample, so nothing is saved.', 'SAMPLE');
};
