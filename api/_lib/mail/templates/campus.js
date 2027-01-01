import { formatDate, isPresent } from '../layout.js';
import { programWords } from '../../../../src/lib/campusRoles.js';
import { hi } from './shared.js';

/*
 * Newbi Campus, to a student's account address: answers about their ID, tasks and applications
 * (api/_lib/campus.js, events in api/_lib/notify.js). The code for a college address is campus-code.js.
 * The bright look is theirs alone. A "not this time" and the daily news stay in the app.
 */
const day = (d) => (isPresent(d) ? formatDate(`${String(d).slice(0, 10)}T12:00:00Z`).replace(/^\w+,\s*/, '').replace(',', '') : '');
const app = (ctx, path) => `${String(ctx.appOrigin || '').replace(/\/+$/, '')}${path}`;
const points = (n) => (Number(n) > 0 ? `${Number(n).toLocaleString('en-IN')} NB points` : '');
const campus = (data, mail) => ({
    sender: 'campus', kind: 'transactional', look: 'poster', client: 'Campus', before: hi(data.name),
    reason: 'You’re getting this because you use Newbi Campus.', ...mail,
});
const taskUrl = (data, ctx) => app(ctx, data.task ? `/campus?task=${encodeURIComponent(data.task)}` : '/campus');

/** data: { name, college } */
export const campusIdReceived = (data = {}, ctx = {}) => campus(data, {
    subject: 'We have your student ID',
    preheader: 'Our team is checking it. We’ll tell you as soon as it’s done.',
    title: 'We’re checking your ID.', word: 'ID',
    blocks: [
        { panel: { art: 'top-campus', label: 'Checking', big: data.college || 'Your college', line: 'Someone on our team looks at every ID' } },
        { title: 'What happens now', numbered: true, lines: [['We check it', 'You’ll hear from us by email and in the app.'], ['We delete the photo', 'As soon as it’s checked, and after 14 days at most.'], ['Campus opens', 'Student prices, tasks and programmes.']] },
    ],
    cta: { label: 'Look around Campus', url: app(ctx, '/campus') },
});

/** data: { name, college, until } */
export const campusVerified = (data = {}, ctx = {}) => campus(data, {
    subject: 'You’re verified on Newbi Campus',
    preheader: 'Your Campus tab is open.',
    title: 'You’re verified.', word: 'verified',
    blocks: [
        { panel: { art: 'top-campus', label: 'Verified student', big: data.college || 'Your college', line: day(data.until) ? `Until ${day(data.until)}` : '' } },
        { title: 'Start with these', lines: [['Your Newbi ID', 'Show it where a student price asks for one.'], ['Student prices', 'Pay less on shows that have one.'], ['Tasks', 'Do them for NB points and badges.'], ['Programmes', 'Be a brand ambassador, an intern or event crew.']] },
    ],
    cta: { label: 'Open Campus', url: app(ctx, '/campus') },
});

/** data: { name, reason } */
export const campusAgain = (data = {}, ctx = {}) => campus(data, {
    subject: 'About your student ID',
    preheader: data.reason || 'We couldn’t verify you with this one. Please send it again.',
    title: 'Send your ID again.', word: 'again',
    blocks: [
        { panel: { art: 'top-changes', big: 'One more try', line: 'It only takes a photo' } },
        { bubble: data.reason, from: 'The Campus team' },
        { title: 'For a good photo', lines: [['Show the whole card', 'Your name, photo and college should be easy to read.'], ['Use good light', 'No glare, and nothing covering it.']] },
    ],
    cta: { label: 'Send it again', url: app(ctx, '/campus') },
});

/** data: { name, title, points, badge, task } */
export const campusTaskDone = (data = {}, ctx = {}) => campus(data, {
    subject: points(data.points) ? `+${points(data.points)}: ${data.title || 'task approved'}` : `Approved: ${data.title || 'your task'}`,
    preheader: data.badge ? `Your task is approved, and you have a new badge: ${data.badge}.` : 'Your task is approved.',
    title: 'Your task is approved.', word: 'approved',
    blocks: [
        { panel: { art: 'top-approved', label: data.title, big: points(data.points) ? `+${Number(data.points).toLocaleString('en-IN')}` : 'Done', line: points(data.points) ? 'NB points, added to your account' : '' } },
        data.badge ? { rows: [['New badge', data.badge]] } : null,
    ],
    cta: data.badge ? { label: 'See your badges', url: app(ctx, '/campus/badges') } : { label: 'Find another task', url: app(ctx, '/campus') },
});

/** data: { name, title, note, task } */
export const campusTaskAgain = (data = {}, ctx = {}) => campus(data, {
    subject: `Send it again: ${data.title || 'your task'}`,
    preheader: data.note || 'It needs a small change before we can approve it.',
    title: 'Almost there.', word: 'there',
    blocks: [
        { panel: { art: 'top-changes', label: 'Needs a change', big: data.title || 'Your task' } },
        { bubble: data.note, from: 'The Campus team' },
        { p: 'Fix this and send it again from the same task.' },
    ],
    cta: { label: 'Fix it', url: taskUrl(data, ctx) },
});

/** data: { name, brand, kind, role, logo, gets, closes, program } */
export const campusApplied = (data = {}, ctx = {}) => {
    const w = programWords(data);
    return campus(data, {
        subject: `We have your application: ${w.last}`,
        preheader: 'The team reads every one. You’ll hear from us either way.',
        title: 'Your application is in.', word: 'in',
        blocks: [
            { panel: { art: 'top-applied', logo: data.logo, label: w.tag === 'Ambassador' ? 'You applied to be' : 'You applied for', big: w.is } },
            { rows: [['What you’d get', data.gets], ['Applications close', day(data.closes)]] },
            { p: 'The team reads every application. We’ll tell you in the app, and by email if you’re picked.' },
        ],
        cta: { label: 'See your application', url: app(ctx, data.program ? `/campus?brand=${encodeURIComponent(data.program)}` : '/campus') },
    });
};

/** data: { name, brand, kind, role, logo, gets, starts, ends, note } */
export const campusPicked = (data = {}, ctx = {}) => {
    const w = programWords(data);
    return campus(data, {
        subject: w.tag === 'Ambassador' ? `You’re ${w.is}` : `You’re in: ${w.is}`,
        preheader: 'You’ve been picked. See what’s first in Campus.',
        title: 'You’ve been picked.', word: 'picked',
        blocks: [
            { panel: { art: 'top-picked', logo: data.logo, label: w.tag === 'Ambassador' ? 'You’re' : 'You’re in', big: w.is } },
            { bubble: data.note, from: 'The Campus team' },
            { rows: [['Starts', day(data.starts)], ['Ends', day(data.ends)], ['What you get', data.gets]] },
            { title: 'What changes now', lines: [['Your Newbi ID', `${data.brand || 'The brand'}’s logo sits beside your name.`], ['Your tasks', 'Theirs show up in Campus, just for the people picked.'], ['A certificate', 'Yours when it ends, if you stay till the last day.']] },
        ],
        cta: { label: 'See what’s first', url: app(ctx, '/campus') },
    });
};

/** data: { name, brand, kind, role, note } */
export const campusRoleEnded = (data = {}, ctx = {}) => {
    const w = programWords(data);
    return campus(data, {
        subject: `About your role: ${w.last}`,
        preheader: data.note || 'Your place on this programme has ended.',
        title: 'Your role has ended.',
        blocks: [
            { figure: { label: 'No longer', big: w.is } },
            { bubble: data.note, from: 'The Campus team' },
            { p: 'The points and badges you earned stay yours, and other programmes are open to you in Campus.' },
        ],
        cta: { label: 'See what’s open', url: app(ctx, '/campus') },
    });
};

/** data: { name, brand, logo, title, points, ends, task } */
export const campusNewTask = (data = {}, ctx = {}) => campus(data, {
    subject: `New from ${data.brand || 'Campus'}: ${data.title || 'a task for you'}`,
    preheader: [points(data.points), day(data.ends) ? `ends ${day(data.ends)}` : ''].filter(Boolean).join(' · ') || 'A new task, just for the people picked.',
    title: 'A new task for you.', word: 'task',
    blocks: [
        { panel: { art: 'top-task', logo: data.logo, label: data.brand, big: data.title || 'New task' } },
        { rows: [['You earn', points(data.points)], ['Ends', day(data.ends)]] },
    ],
    cta: { label: 'See the task', url: taskUrl(data, ctx) },
});

/** data: { name, brand, kind, role, logo, ends, program } */
export const campusCertificate = (data = {}, ctx = {}) => {
    const w = programWords(data);
    return campus(data, {
        subject: `Your certificate is ready: ${w.last}`,
        preheader: 'Download it, or add it to your LinkedIn.',
        title: 'Your certificate is ready.', word: 'certificate',
        blocks: [
            { panel: { art: 'top-certificate', logo: data.logo, label: w.tag === 'Ambassador' ? 'Thank you for being' : 'Thank you for your work', big: w.is, line: day(data.ends) ? `Finished ${day(data.ends)}` : '' } },
            { p: 'You stayed till the end, and this is yours to keep. Download it as a PDF or a picture, and add it to your CV or LinkedIn.' },
        ],
        cta: { label: 'Get your certificate', url: app(ctx, data.program ? `/campus/certificate/${encodeURIComponent(data.program)}` : '/campus') },
    });
};
