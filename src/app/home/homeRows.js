import { isNear } from '../../lib/cityGeo';
import { pickFeatured } from '../explore/exploreItems';
import { isConcert } from '../../lib/showListings';
import { rankForHome, rankForYou } from '../../lib/taste';
import { format } from 'date-fns';
import { canSubmitTask } from '../../lib/creator/tasks';
import { campaignStage } from '../cards';
import { bySoonest, isUpcomingPass } from '../passes/passCards';
import { passWhen } from '../passes/passParts';

/*
 * What Home's two "yours" panels list (home/Yours.jsx): your tickets with the shows
 * you're going to, and your campaigns with what's waiting on you. Pure, so it can be tested.
 */

const dayOf = (raw) => {
    const day = String(raw || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return new Date(`${day}T00:00:00`);
    const d = new Date(raw);
    return raw && !Number.isNaN(d.getTime()) ? d : null;
};
const startOf = (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate());
/* Whole days from today: 0 today (or already on, for a pass over several days), 1 tomorrow. Null without a date. */
export const daysUntil = (date, now = new Date()) => (date ? Math.max(0, Math.round((startOf(date) - startOf(now)) / 86400000)) : null);

/* Soonest first: every pass still to come, then shows you said you're going to and have no pass for. */
export const ticketRows = ({ passes = [], going = [], now = new Date() }) => {
    const mine = passes.filter(isUpcomingPass).sort(bySoonest).map(pass => ({ key: pass.ref, pass, when: dayOf(pass.event?.date), title: pass.event?.title || pass.campaignTitle }));
    const held = new Set(mine.map(r => String(r.title || '').toLowerCase()));
    const said = going.filter(item => !held.has(item.title.toLowerCase())).map(item => ({ key: item.key, show: item, when: item.when, title: item.title }));
    const time = (r) => r.when?.getTime() ?? Infinity;
    return [...mine, ...said].sort((a, b) => time(a) - time(b)).map(r => ({ ...r, days: daysUntil(r.when, now) }));
};

/*
 * One row per campaign you're in and not done with. `turn` says whose move it is:
 * 'fix' (changes asked), 'post' (something open to send), 'wait' (in review, or picked
 * and nothing open yet) or 'applied'. Your move first, nearest deadline first.
 */
const TURN = { fix: 0, post: 1, wait: 2, applied: 3 };
export const campaignRows = ({ mine = [], outreach = [] }) => {
    const rows = mine.filter(m => campaignStage(m) !== 'done').map(({ campaign, shortlisted, progress }) => {
        const open = shortlisted ? progress.items.filter(i => ['not_started', 'rejected'].includes(i.status) && canSubmitTask(i.task, i.status)) : [];
        const due = open.map(i => dayOf(i.task.deadline)).filter(Boolean).sort((a, b) => a - b)[0] || null;
        const fixes = open.filter(i => i.status === 'rejected').length;
        return {
            key: campaign.id, campaign, title: campaign.title, image: campaign.thumbnail || null, due, tasks: open.length, fixes,
            inReview: progress.submitted > 0,
            turn: !shortlisted ? 'applied' : fixes ? 'fix' : open.length ? 'post' : 'wait',
        };
    });
    const payoutLink = o => (o.needsPayout && o.hubUrl ? o.hubUrl.split('/').pop() : null);
    rows.forEach((r) => { const o = outreach.find(x => x.campaignId === r.key); if (o) r.payoutLink = payoutLink(o); });
    // Applied with an open form: the ones that aren't already here, and aren't over.
    const has = new Set(mine.map(m => m.campaign.id));
    outreach.filter(o => !has.has(o.campaignId) && !['paid', 'removed'].includes(o.status)).forEach(o => rows.push({ key: `${o.campaignId}_${o.appId}`, outreach: o, title: o.title, image: null, due: null, tasks: 0, fixes: 0, payoutLink: payoutLink(o), turn: o.status === 'applied' ? 'applied' : 'wait' }));
    return rows.sort((a, b) => TURN[a.turn] - TURN[b.turn] || (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity));
};

/* "Today · 8:00 PM", "Tue 5 Jan · 7:30 PM": no year, so the time fits on a phone. */
export const passDayLine = (event = {}, days = null, t = x => x) => {
    const line = passWhen(event)?.replace(/ \d{4}(?= ·|$)/, '');
    const near = event.lastDate ? null : days === 0 ? t('Today') : days === 1 ? t('Tomorrow') : null;
    return near && line ? [near, ...line.split(' · ').slice(1)].join(' · ') : line;
};

/*
 * The one thing Home leads with (home/Spotlight): a ticket for today or tomorrow that
 * hasn't been used, else a task sent back or due within two days, else the same from
 * Campus for a student, else everything featured (`spotlight`, from showShelves), one after
 * another; with fewer than two, the best shows for you. Null with nothing to show.
 */
export const leadFor = ({ tickets = [], campaigns = [], campus = null, ranked = [], spotlight = [], now = new Date() }) => {
    const ticket = tickets.find(r => r.pass?.status === 'issued' && r.days !== null && r.days <= 1);
    if (ticket) return { kind: 'ticket', row: ticket };
    const inDays = d => Math.round((startOf(d) - startOf(now)) / 86400000);
    const task = campaigns.filter(r => ['fix', 'post'].includes(r.turn)).map(r => ({ ...r, dueIn: r.due ? inDays(r.due) : null }))
        .find(r => r.turn === 'fix' || (r.dueIn !== null && r.dueIn <= 2));
    if (task) return { kind: 'task', row: task };
    // A student's own: sent back, or closing in the next two days (campus/campusRows.campusOnHome).
    if (campus) return { kind: 'campus', lead: campus };
    if (spotlight.length > 1) return { kind: 'show', pool: spotlight.map(item => ranked.find(r => r.item === item) || { item, reason: null }) };
    if (!ranked.length) return null;
    // Enough left over for the row below, or the lead is just the one. "Another one" goes through shows
    // sold elsewhere: the rest of ours stay in sight, at the front of the row below.
    // Ones far away don't count: with little on near you, it all stays in sight.
    const [best, ...others] = ranked;
    return { kind: 'show', pool: [best, ...(ranked.filter(r => r.here !== false).length > 5 ? others.filter(r => !r.item.ours).slice(0, 2) : [])] };
};

/* The next seven days: what you have on, what's due, and how many shows are on (`items`, already the ones near you). */
export const weekDays = ({ tickets = [], campaigns = [], items = [], now = new Date() }) => Array.from({ length: 7 }, (_, n) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
    const covers = (from, to) => Boolean(from) && startOf(from) <= date && startOf(to || from) >= date;
    return {
        key: format(date, 'yyyy-MM-dd'), date,
        mine: tickets.find(r => covers(r.when, dayOf(r.pass?.event?.lastDate) || r.show?.until)) || null,
        due: campaigns.find(r => ['fix', 'post'].includes(r.turn) && covers(r.due)) || null,
        count: items.filter(i => covers(i.when, i.until)).length,
    };
});

/*
 * Everything waiting on you, for "Your move" (home/YourMove), most pressing first:
 * money left on a trip, a task sent back, a task to send, where to pay you, travellers'
 * details, then the small things about you. `lead`: what already leads Home, left out here.
 */
export const movesFor = ({ trips = [], campaigns = [], campus = [], lead = null, needsCity = false, needsGender = false, now = new Date() }) => {
    const timed = (due) => {
        const inDays = due ? Math.round((startOf(due) - startOf(now)) / 86400000) : null;
        return { due: due || null, inDays, late: inDays !== null && inDays < 0 };
    };
    const moves = [];
    trips.forEach(({ ref, title, booking: b }) => {
        const when = timed(dayOf(b.dueDate));
        // The details come before the balance on the trip's page, so with both open it's one card about the money.
        if (b.needsPay) moves.push({ key: `pay:${ref}`, kind: 'pay', rank: when.late ? 0 : 1, title, amount: b.balance, path: `/p/${ref}`, sheet: true, ...when });
        else if (b.needsDetails) moves.push({ key: `who:${ref}`, kind: 'travellers', rank: 4, title, path: `/p/${ref}`, sheet: true, ...when });
    });
    campaigns.forEach((r) => {
        const led = lead?.kind === 'task' && lead.row.key === r.key;
        if (!led && (r.turn === 'fix' || r.turn === 'post')) moves.push({ key: r.key, kind: r.turn, rank: r.turn === 'fix' ? 2 : 3, title: r.title, count: r.tasks, path: `/c/${r.campaign.id}`, sheet: true, ...timed(r.due) });
        // The payout page has the same private link as the campaign's own page.
        const token = r.payoutLink;
        if (token) moves.push({ key: `payout:${r.key}`, kind: 'payout', rank: 3.5, title: r.title, path: `/pay/${token}`, due: null });
    });
    moves.push(...campus);
    if (needsGender) moves.push({ key: 'about', kind: 'about', rank: 6, path: '/creator?ask=gender', due: null });
    if (needsCity) moves.push({ key: 'city', kind: 'city', rank: 5, due: null });
    return moves.sort((a, b) => a.rank - b.rank || (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity));
};

export const dayText = (date) => (date ? format(date, 'EEE d MMM') : null);

/*
 * Which shows go where on Home, each once (owner, 2027-01-02).
 *   ranked    what leads and "For you": our own concert, or else one the team pinned, goes
 *             first of all; then concerts and festivals by fit, then the rest
 *   featured  the other featured ones (ours, pinned, and paid placements, which say so).
 *             Only with two or more: a row of one looks broken, so it joins the others
 *   spotlight every featured one, for the lead to go through (owner: "all featured should rotate
 *             here"), our own or pinned concert first. While it leads, the row isn't shown
 * For you and Coming up are worked out after the lead is known: rowsBelow.
 */
export const showShelves = ({ items, taste = {}, city = '', max = 6, now = Date.now() }) => {
    const nearby = i => !city || !i.city || isNear(i.city, city);
    const marked = items.filter(i => i.to && (i.ours || i.featured || i.promoted));
    const canLead = marked.filter(i => isConcert(i) && !i.promoted && i.onSale !== false);
    const first = pickFeatured(canLead.filter(i => i.ours), 1)[0] || pickFeatured(canLead.filter(i => !i.ours && nearby(i)), 1)[0] || null;
    const row = pickFeatured(marked.filter(i => i !== first), max);
    const featured = row.length > 1 ? row : [];
    const order = pickFeatured(marked, Infinity);
    // pickFeatured leaves out ones with no picture; the lead has Newbi artwork for those.
    const spotlight = [...new Set([first, ...order, ...marked].filter(Boolean))];
    const others = items.filter(i => i !== first && !featured.includes(i));
    const ranked = [
        ...(first ? rankForYou([first], { taste, city, now }) : []),
        ...rankForHome(others.filter(i => i.to), { taste, city, max: max + 3, now }),
    ].slice(0, max + 3);
    return { ranked, featured, spotlight };
};

const byDate = (a, b) => (a.when?.getTime() ?? Infinity) - (b.when?.getTime() ?? Infinity);

/*
 * The rows under the lead, both in date order (owner, 2027-01-02).
 *   forYou    what matches their taste, soonest first, then the best of the rest, soonest
 *             first. A featured show that matches is here too, even while it takes turns in
 *             the lead; one that doesn't match stays in the lead or the Featured row
 *   featured  the Featured row, without what the lead goes through
 *   comingUp  the soonest of what's left near you, with room kept for our own trips and such
 */
export const rowsBelow = ({ items, ranked, featured = [], spotlight = [], lead = null, taste = {}, city = '', max = 6, now = Date.now() }) => {
    const pool = lead?.kind === 'show' ? lead.pool.map(r => r.item) : [];
    const led = new Set(pool);
    const isMarked = i => Boolean(i.ours || i.featured || i.promoted);
    const again = i => !led.has(i) || (pool.length > 1 && isMarked(i));
    // With a ticket or a task in the lead, the one that would have led joins the row.
    const row = (lead?.kind !== 'show' && spotlight.length > 1 ? spotlight.slice(0, max) : featured).filter(i => !led.has(i));
    // Another city's show needs a strong match, unless it's featured: those are for everyone.
    const matches = rankForYou(items.filter(i => i.to && again(i)), { taste, city, max: items.length, now, anywhere: true })
        .filter(r => r.reason && (r.here || isMarked(r.item))).slice(0, max);
    const matched = new Set(matches.map(r => r.item));
    const fill = ranked.filter(r => !led.has(r.item) && !matched.has(r.item) && !row.includes(r.item)).slice(0, max - matches.length);
    const soonest = (a, b) => byDate(a.item, b.item);
    const forYou = [...matches.sort(soonest), ...fill.sort(soonest)];
    const used = new Set([...pool, ...row, ...forYou.map(r => r.item)]);
    const rest = items.filter(i => !used.has(i) && (i.ours || !city || !i.city || isNear(i.city, city))).sort(byDate);
    const kept = rest.filter(i => i.ours && !isConcert(i)).slice(0, 2);
    const comingUp = [...kept, ...rest.filter(i => !kept.includes(i)).slice(0, 4 - kept.length)].sort(byDate);
    return { forYou, featured: row, comingUp };
};
