/*
 * What the top of Home says (drawn by Headline.jsx): hello with your first name, then one
 * short line whose last words are the green sticker. Something real comes first (your ticket
 * in the next few days, or work waiting on you); otherwise a line for the time and day,
 * which changes daily and stays put while you use the app.
 *
 *   greetingFor({ name: 'Anudeep', nextPass, tasks, signedIn: true })
 *   → { hello: 'Evening', name: 'Anudeep', title: 'Rooftop Sessions is in', word: '5 days.', about: 'pass' }
 */

import { t } from '../../i18n';

// [the line, its sticker]
const LINES = {
    morning: [['Fresh day, fresh', 'shows.'], ['Coffee, then the', 'guestlist.'], ['Plan tonight', 'before lunch.']],
    afternoon: [['The best plans start', 'now.'], ['Your evening needs a', 'plan.'], ['Halfway there. What’s', 'tonight?']],
    evening: [['The night’s', 'young.'], ['Doors open', 'soon.'], ['Tonight could be a', 'story.']],
    night: [['Plan the weekend', 'before bed.'], ['Best nights are planned', 'at midnight.']],
    weekend: [['Weekend mode:', 'on.'], ['It’s the weekend. Go', 'out.']],
    sunday: [['Slow Sunday? Plan the', 'next one.'], ['Rest today. Next week,', 'loud.']],
};

const partOfDay = (h) => (h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 22 ? 'evening' : 'night');
// Short for the headline; the full one for people who aren't signed in.
const HELLO = { morning: ['Morning', 'Good morning'], afternoon: ['Afternoon', 'Good afternoon'], evening: ['Evening', 'Good evening'], night: ['Up late', 'Up late'] };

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

export function greetingFor({ name = '', nextPass = null, signedIn = false, tasks = 0, now = new Date() } = {}) {
    const part = partOfDay(now.getHours());
    if (!signedIn) return { hello: t(HELLO[part][1]), name: '', line: t('Concerts, campaigns and the community, in one place.') };
    const hello = t(HELLO[part][0]);

    // Something real beats a nice line: a ticket for today or tomorrow, then work waiting on you, then a ticket this week.
    const todo = tasks > 0 ? { hello, name, title: tasks === 1 ? t('1 task to') : t('{n} tasks to', { n: tasks }), word: t('send.'), about: 'tasks' } : null;
    if (nextPass?.when instanceof Date && !Number.isNaN(nextPass.when.getTime())) {
        const n = daysUntil(nextPass.when, now);
        if (n >= 0 && n <= (todo ? 1 : 7) && nextPass.title) {
            const show = shortTitle(nextPass.title);
            return {
                hello, name, about: 'pass',
                title: n < 2 ? t('{show} is', { show }) : t('{show} is in', { show }),
                word: n === 0 ? t('today.') : n === 1 ? t('tomorrow.') : t('{n} days.', { n }),
            };
        }
    }
    if (todo) return todo;

    const day = now.getDay();
    const pool = day === 0 ? LINES.sunday : (day === 5 && part !== 'morning') || day === 6 ? LINES.weekend : LINES[part];
    // Changes daily (and with the part of the day), stays the same while you're here.
    const seed = dayOfYear(now) * 4 + ['morning', 'afternoon', 'evening', 'night'].indexOf(part);
    const [title, word] = pool[seed % pool.length];
    return { hello, name, title: t(title), word: t(word), about: 'shows' };
}
