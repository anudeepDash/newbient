import { format } from 'date-fns';
import { canSubmitTask } from '../../lib/creator/tasks';
import { campaignStage } from '../cards';
import { bySoonest, isUpcomingPass } from '../passes/passCards';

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
    // Applied with an open form: the ones that aren't already here, and aren't over.
    const has = new Set(mine.map(m => m.campaign.id));
    outreach.filter(o => !has.has(o.campaignId) && !['paid', 'removed'].includes(o.status)).forEach(o => rows.push({ key: `${o.campaignId}_${o.appId}`, outreach: o, title: o.title, image: null, due: null, tasks: 0, fixes: 0, turn: o.status === 'applied' ? 'applied' : 'wait' }));
    return rows.sort((a, b) => TURN[a.turn] - TURN[b.turn] || (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity));
};

export const dayText = (date) => (date ? format(date, 'EEE d MMM') : null);
