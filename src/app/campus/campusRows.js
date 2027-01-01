import { isConcert } from '../../lib/showListings';
import { programWords } from '../../lib/campusRoles';
import { isNear } from '../../lib/cityGeo';

/*
 * What the Campus page puts first, and what fills it (CampusPage.jsx). Pure, so it can be tested.
 * The rule is Home's: one lead, the thing that matters most now; nothing shows twice.
 */

const DAY_MS = 86400000;
/* Today in India, as the server counts days. */
export const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
export const daysTo = (day, today) => (day ? Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS) : null);

/* Still something for the student to do: not sent (or sent back), and with a place left. */
const isOpen = (task) => (task.mine ? task.mine.status === 'again' : task.left !== 0);

/* Sent back first, then what ends soonest; between two on the same day, the brand you're with, then more points. */
export const openTasks = (tasks = []) => tasks.filter(isOpen).sort((a, b) => (b.mine?.status === 'again') - (a.mine?.status === 'again')
    || a.ends.localeCompare(b.ends) || Boolean(b.ambassadors) - Boolean(a.ambassadors) || (b.points || 0) - (a.points || 0));

/*
 * The one big thing: a task sent back, a task about to end, a certificate that's just
 * ready, your brand's task, a brand taking applications, any other task, a student
 * price, else a show listed for students. Null when there's none of that: Your move is first.
 */
export const campusLead = ({ tasks = [], programs = [], brands = [], prices = [], shows = [], today }) => {
    const open = openTasks(tasks);
    const again = open.find(x => x.mine?.status === 'again');
    if (again) return { kind: 'task', why: 'again', task: again };
    const ending = open.find(x => daysTo(x.ends, today) <= 2);
    if (ending) return { kind: 'task', why: 'ending', task: ending, days: daysTo(ending.ends, today) };
    const done = brands.find(b => b.over && daysTo(b.ends, today) >= -7);
    if (done) return { kind: 'certificate', brand: done };
    const mine = open.find(x => x.ambassadors);
    if (mine) return { kind: 'task', why: 'brand', task: mine };
    const program = programs.filter(p => p.open && !p.mine).sort((a, b) => a.closes.localeCompare(b.closes))[0];
    if (program) return { kind: 'program', program };
    if (open.length) return { kind: 'task', why: 'open', task: [...open].sort((a, b) => (b.points || 0) - (a.points || 0) || a.ends.localeCompare(b.ends))[0] };
    const price = prices.find(p => !p.mine && p.left !== 0);
    if (price) return { kind: 'price', price };
    return shows.length ? { kind: 'show', show: shows[0] } : null;
};

/*
 * The cards under the lead: every other open task, then things that are always there
 * to do, enough of them that the row is never short.
 */
export const campusMoves = ({ tasks = [], lead = null, isCreator = false }) => {
    const rest = openTasks(tasks).filter(x => !(lead?.kind === 'task' && lead.task.id === x.id)).slice(0, 8);
    const always = [!isCreator && 'creator', 'share', 'fest'].filter(Boolean);
    return [...rest.map(task => ({ key: task.id, kind: 'task', task })), ...always.slice(0, Math.max(2, 5 - rest.length)).map(kind => ({ key: kind, kind }))];
};

/* Before verifying: every open programme, theirs first when we know a city, and tasks they could do from there. */
export const openHere = ({ programs = [], tasks = [], city = '' }) => {
    const near = (x) => !city || !x.city || isNear(x.city, city);
    return { programs: [...programs].sort((a, b) => near(b) - near(a) || a.closes.localeCompare(b.closes)), tasks: tasks.filter(near).map(x => ({ ...x, mine: null, left: null })) };
};

/*
 * Campus on Home, for a verified student: the little that matters there, the rest stays in
 * Campus. `lead` only when it can't wait: something sent back, or closing within two days.
 * `moves` are for Home's "Your move": tasks (their brand's first), then a brand to apply to.
 */
export const campusOnHome = ({ tasks = [], programs = [], brands = [], today }) => {
    const top = campusLead({ tasks, brands, today });
    const closing = programs.filter(p => p.open && !p.mine && daysTo(p.closes, today) <= 1).sort((a, b) => a.closes.localeCompare(b.closes))[0];
    const lead = top?.kind === 'task' && ['again', 'ending'].includes(top.why) ? top : closing ? { kind: 'program', program: closing } : top?.kind === 'certificate' ? top : null;
    const open = openTasks(tasks).filter(x => !(lead?.kind === 'task' && lead.task.id === x.id));
    const next = programs.filter(p => p.open && !p.mine && !(lead?.kind === 'program' && lead.program.id === p.id)).sort((a, b) => a.closes.localeCompare(b.closes))[0];
    return {
        lead,
        moves: [
            ...[...open].sort((a, b) => Boolean(b.ambassadors) - Boolean(a.ambassadors)).slice(0, 2).map(task => ({ key: `campus:${task.id}`, kind: 'campusTask', rank: 4.2, title: task.title, points: task.points, extra: task.extra, day: task.ends, path: `/campus?task=${task.id}`, due: null })),
            ...(next ? [{ key: `campus:${next.id}`, kind: 'campusBrand', rank: 4.4, title: programWords(next).title, gets: next.gets, day: next.closes, path: `/campus?brand=${next.id}`, due: null }] : []),
        ],
    };
};

/*
 * Only shows listed for students: ones the team marked "Show on Campus", and ones with a
 * student price (`priced`: ids already shown with theirs). Never the general list; that's Explore.
 * `items` are Home's, soonest first; concerts and festivals lead, then near their city.
 */
export const studentShows = ({ items = [], city = '', priced = [] }) => {
    const has = new Set(priced.map(id => `listing:${id}`));
    const listed = items.filter(i => i.campus && i.to && i.onSale !== false && !has.has(i.key));
    const near = (i) => !city || !i.city || isNear(i.city, city);
    const order = (i) => (isConcert(i) ? 0 : 4) + (i.ours ? 0 : 2) + (near(i) ? 0 : 1);
    return [...listed].sort((a, b) => order(a) - order(b));
};
