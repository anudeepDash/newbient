/*
 * What the top of Home says (drawn by Headline.jsx): hello for the time of day with your first
 * name, then a line for this day and hour whose last words are the green sticker. The line
 * changes with the day and the part of the day, and stays put while you use the app.
 * Something real (your ticket in the next few days, or work waiting on you) goes under it as
 * `note`, so it never takes the greeting's place.
 *
 *   greetingFor({ name: 'Anudeep', city: 'Bengaluru', nextPass, tasks, signedIn: true })
 *   → { hello: 'Good evening', name: 'Anudeep', title: 'The night’s', word: 'young.',
 *       note: { text: 'Rooftop Sessions is in 5 days', about: 'pass' } }
 */

import { t } from '../../i18n';

// [the line, its sticker]. By the time of day, any day.
const LINES = {
    morning: [['Fresh day, fresh', 'shows.'], ['Coffee first, then the', 'guestlist.'], ['Plan tonight', 'before lunch.'], ['Something good is on', 'this week.']],
    afternoon: [['The best plans start', 'now.'], ['Your evening needs a', 'plan.'], ['Halfway there. What’s', 'tonight?'], ['Look forward to', 'something.']],
    evening: [['The night’s', 'young.'], ['Doors open', 'soon.'], ['Tonight could be a', 'story.'], ['Good music, good', 'people.']],
    night: [['Plan the weekend', 'before bed.'], ['Best nights are planned', 'at midnight.'], ['Tomorrow’s plan,', 'sorted tonight.']],
};
// And the day's own, by weekday (Sunday first), morning to evening. Late at night it's LINES.night.
const DAYS = [
    { morning: ['Slow Sunday?', 'Good.'], afternoon: ['Sunday’s for planning the', 'next one.'], evening: ['Rest today. Next week,', 'loud.'] },
    { morning: ['New week, new', 'plans.'], afternoon: ['Monday’s better with a', 'plan.'], evening: ['Monday’s done. What’s', 'next?'] },
    { morning: ['Tuesday needs a', 'plan.'], afternoon: ['Not long to the', 'weekend.'], evening: ['Nobody said Tuesday’s', 'quiet.'] },
    { morning: ['Midweek. Time to', 'plan.'], afternoon: ['Halfway to the', 'weekend.'], evening: ['Midweek nights', 'count too.'] },
    { morning: ['Nearly', 'Friday.'], afternoon: ['Sort the weekend', 'today.'], evening: ['Thursday’s the new', 'Friday.'] },
    { morning: ['It’s finally', 'Friday.'], afternoon: ['Almost', 'weekend.'], evening: ['Friday night starts', 'now.'] },
    { morning: ['Saturday. No', 'alarms.'], afternoon: ['Saturday’s wide', 'open.'], evening: ['Saturday night.', 'Go out.'] },
];

const partOfDay = (h) => (h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 22 ? 'evening' : 'night');
const HELLO = { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Up late' };

/* A show's name, short enough for a headline: no brackets or "Live in Delhi" tail, cut at a word. */
export const shortTitle = (title = '', max = 30) => {
    const plain = String(title).replace(/\s*[([].*$/, '').split(/\s+[|–—-]\s+|:\s+/)[0].trim() || String(title).trim();
    if (plain.length <= max) return plain;
    const cut = plain.slice(0, max).replace(/\s+\S*$/, '');
    return `${cut.replace(/[\s,&]+$/, '')}…`;
};

const dayOfYear = (d) => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
const daysUntil = (when, now) => {
    const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const b = new Date(when.getFullYear(), when.getMonth(), when.getDate());
    return Math.round((b - a) / 86400000);
};

/* What's coming up for you: a ticket for today or tomorrow, then work waiting on you, then a ticket this week. */
const noteFor = (nextPass, tasks, now) => {
    const todo = tasks > 0 ? { text: tasks === 1 ? t('1 task to send') : t('{n} tasks to send', { n: tasks }), about: 'tasks' } : null;
    if (!nextPass?.title || !(nextPass.when instanceof Date) || Number.isNaN(nextPass.when.getTime())) return todo;
    const n = daysUntil(nextPass.when, now);
    if (n < 0 || n > (todo ? 1 : 7)) return todo;
    const show = shortTitle(nextPass.title);
    return { text: n === 0 ? t('{show} is today', { show }) : n === 1 ? t('{show} is tomorrow', { show }) : t('{show} is in {n} days', { show, n }), about: 'pass' };
};

export function greetingFor({ name = '', city = '', nextPass = null, signedIn = false, tasks = 0, now = new Date() } = {}) {
    const part = partOfDay(now.getHours());
    const hello = now.getMonth() === 0 && now.getDate() === 1 ? t('Happy New Year') : t(HELLO[part]);
    if (!signedIn) return { hello, name: '', line: t('Concerts, campaigns and the community, in one place.') };

    // The day's own line most days; every third day one for the hour, or your city.
    const day = dayOfYear(now);
    const own = DAYS[now.getDay()][part];
    const hour = city && own ? [...LINES[part], ['What’s on in', `${city}?`]] : LINES[part];
    const step = (own ? Math.floor(day / 3) : day) + Object.keys(HELLO).indexOf(part);
    const [title, word] = own && day % 3 ? own : hour[step % hour.length];
    return { hello, name, title: t(title), word: t(word), note: noteFor(nextPass, tasks, now) };
}
