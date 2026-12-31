/*
 * Dev server only: Campus for the stand-in account (src/dev/preview.js), kept in the
 * tab. Nothing is sent or saved. The code is always 123456. Start somewhere else with
 * sessionStorage 'nb-sample-campus' = {"status":"verified"} (or pending, again, ended).
 */
import { collegeEmail, verifiedUntil } from '../lib/campus';
import { useAppStore } from '../lib/store/appStore';

const KEY = 'nb-sample-campus';
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const RIYA = { name: 'Riya Sharma', college: 'North City College', course: 'B.Com', city: 'Delhi', gradYear: new Date().getFullYear() + 2 };
const TASKS = [
    { id: 't1', kind: 'brand', by: 'Fizz Co. (sample)', title: 'Try the new lime flavour and tell us what you think', about: 'Pick one up at the campus store.', steps: ['Try it.', 'Take a photo with the can.', 'Send it here with a line on the taste.'], link: '', points: 50, extra: '', ends: inDays(6), proof: 'photo', left: 12, mine: null },
    { id: 't2', kind: 'show', by: 'Nightshift (sample)', title: 'Share Nightshift in your class group', about: '', steps: ['Share the show page in one group you’re in.', 'Tell us which group and what people said.'], link: 'https://app.newbi.live/explore', points: 30, extra: 'One guestlist spot', ends: inDays(9), proof: 'text', left: null, mine: { status: 'again', note: 'Tell us which group you shared it in.' } },
    { id: 't3', kind: 'newbi', by: '', title: 'Write a guide to open mics in your city', about: '', steps: ['List at least four, with the day and how to sign up.'], link: '', points: 100, extra: '', ends: inDays(20), proof: 'link', left: 0, mine: { status: 'done', note: '' } },
    { id: 't4', kind: 'fest', by: 'Aurora (sample)', title: 'Help at the Aurora gate', about: '', steps: ['Tell us which day suits you.'], link: '', points: 80, extra: '', ends: inDays(3), proof: 'text', left: 0, mine: null },
];
const PRICES = [
    { id: 'sample-ns', title: 'Nightshift: Hip-hop Live (sample)', image: '', date: inDays(12), venue: 'The Warehouse', city: 'Delhi', platform: 'District', price: 499, was: 799, note: '', until: null, left: 40, mine: false },
    { id: 'sample-lr', title: 'Laugh Riot (sample)', image: '', date: inDays(18), venue: 'The Studio', city: 'Delhi', platform: 'BookMyShow', price: 299, was: 499, note: '', until: null, left: 0, mine: false },
];

const read = () => {
    let s;
    try { s = JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { s = {}; }
    const status = s.status || 'none';
    return { tasks: TASKS, prices: PRICES, ...s, status, student: s.student || (status === 'none' ? null : { ...RIYA, until: verifiedUntil(inDays(0), RIYA.gradYear), reason: status === 'again' ? 'We couldn’t read your college’s name. Send a sharper photo.' : '' }) };
};
const save = (s) => {
    sessionStorage.setItem(KEY, JSON.stringify(s));
    const { profile } = useAppStore.getState();
    if (profile) useAppStore.setState({ profile: { ...profile, capabilities: { ...profile.capabilities, campus: s.status === 'verified' } } });
};
const pub = (s) => (s.status === 'none' ? { status: 'none' } : { ...s.student, status: s.status });
const ok = (data) => ({ ok: true, data });
const no = (error, code = 'ERROR') => ({ ok: false, code, error });

export const answer = async (action, body = {}) => {
    await new Promise(r => setTimeout(r, 250));
    const s = read();
    if (action === 'me') { save(s); return ok({ student: pub(s), colleges: ['North City College', 'Riverside Institute'] }); }
    if (action === 'home') return s.status === 'verified' ? ok({ student: pub(s), tasks: s.tasks, prices: s.prices }) : no('Verify your college first.', 'NOT_VERIFIED');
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
    if (action === 'leave') { save({ status: 'none' }); return ok({ student: { status: 'none' } }); }
    if (action === 'task-send') {
        const task = { ...s.tasks.find(t => t.id === body.id), mine: { status: 'sent', note: '' } };
        save({ ...s, tasks: s.tasks.map(t => (t.id === task.id ? task : t)) });
        return ok({ task });
    }
    if (action === 'price') return ok({ code: 'SAMPLE499', price: 499, note: '', platform: 'District' });
    if (action === 'admin-list') return ok(s.admin || ADMIN);
    if (action === 'admin-id') return no('Sample students have no photo.');
    return no('This is a sample, so nothing is saved.', 'SAMPLE');
};

const ADMIN = {
    today: inDays(0),
    pending: [{ uid: 's1', status: 'pending', ...RIYA, method: 'id', askedAt: new Date().toISOString(), hasId: true }],
    students: [{ uid: 's2', status: 'verified', ...RIYA, name: 'Kabir Rao', college: 'Riverside Institute', until: inDays(300), method: 'email', verifiedAt: new Date().toISOString() }],
    tasks: TASKS.map((t, i) => ({ ...t, status: ['live', 'live', 'closed', 'draft'][i], taken: 4, done: 2, places: 16, city: i ? '' : 'Delhi' })),
    entries: [{ id: 'e1', task: 't2', uid: 's2', title: TASKS[1].title, name: 'Kabir Rao', college: 'Riverside Institute', points: 30, proof: { text: 'Shared it in the CSE batch group, nine people asked for the link.' }, at: new Date().toISOString() }],
    domains: { 'northcity.in': 'North City College' },
};
