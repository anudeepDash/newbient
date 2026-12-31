/*
 * One message about Campus for one student: what to lead with and how to say it.
 * Pure, shared by the sender (api/_lib/campusNews.js) and its tests.
 * The copy follows the rules at the top of api/_lib/notify.js: say what it is, name it, no hype.
 */
import { programWords } from './campusRoles.js';

const ORDER = ['closing', 'ending', 'brand', 'price', 'task', 'show', 'again'];
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const niceDay = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/* { top, same, rest, keys }: the thing to name, how many of its kind, how many others. Null with nothing to say. */
export const newsFor = (items = []) => {
    const sorted = [...items].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)
        || String(a.closes || a.ends || '').localeCompare(String(b.closes || b.ends || '')) || (b.points || 0) - (a.points || 0));
    const top = sorted[0];
    if (!top) return null;
    // Several new tasks are said together ("3 new tasks"); anything else names the first.
    const same = top.kind === 'task' ? sorted.filter(i => i.kind === 'task').length : 1;
    return { top, same, rest: sorted.length - same, keys: sorted.map(i => i.key) };
};

export const newsMessage = ({ top, same, rest }, { today }) => {
    const points = top.points > 0 ? `${top.points} NB points` : '';
    const words = programWords({ kind: top.pkind, role: top.role, brand: top.title });
    const says = {
        closing: () => ({ title: `${top.closes <= today ? 'Last day' : 'Closes tomorrow'}: ${words.last}`, body: top.gets || 'Apply in Campus.', link: `/campus?brand=${top.id}` }),
        ending: () => ({ title: top.ends <= today ? 'This task ends today' : 'This task ends tomorrow', body: [top.title, points].filter(Boolean).join(' · '), link: `/campus?task=${top.id}` }),
        brand: () => ({ title: words.wants, body: [top.gets, `apply by ${niceDay(top.closes)}`].filter(Boolean).join(' · '), link: `/campus?brand=${top.id}` }),
        price: () => ({ title: `Student price: ${top.title}`, body: [rupees(top.price), top.was > top.price ? `usually ${rupees(top.was)}` : '', top.city].filter(Boolean).join(' · '), link: `/shows/${top.id}` }),
        task: () => (same > 1
            ? { title: `${same} new tasks in Campus`, body: [top.title, points].filter(Boolean).join(' · '), link: '/campus' }
            : { title: 'New task in Campus', body: [top.title, points].filter(Boolean).join(' · '), link: `/campus?task=${top.id}` }),
        show: () => ({ title: `For students: ${top.title}`, body: top.city ? `In ${top.city}. See it in the app.` : 'See it in the app.', link: `/shows/${top.id}` }),
        again: () => ({ title: 'Time to verify again soon', body: `Your student status lasts until ${niceDay(top.until)}.`, link: '/campus' }),
    }[top.kind]();
    return { ...says, more: rest > 0 ? (rest === 1 ? 'And 1 more thing in Campus.' : `And ${rest} more things in Campus.`) : '' };
};
