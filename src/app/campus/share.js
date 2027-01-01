import { programWords } from '../../lib/campusRoles';
import { t } from '../../i18n';
import { shareLink } from '../community/communityParts';
import { APP_ORIGIN } from '../host';
import { niceDay } from './parts';

/*
 * Sending one thing on Campus to a friend: the phone's share sheet, or a copied link. Each
 * link works for anyone: a programme's public page, and a task on Campus, which someone who
 * hasn't verified their college can read about first (LockedTask.jsx).
 */

/* A brand's own ambassadors' tasks are only theirs; a full or finished one has nothing to send. */
export const canShareTask = (x) => Boolean(x && !x.ambassadors && (x.left === null || x.left === undefined || x.left > 0));

const line = (...parts) => parts.filter(Boolean).join(' · ');

export const taskShare = (x) => ({
    title: x.title,
    text: `${line(x.title, x.points > 0 ? t('+{n} NB points', { n: x.points }) : '', x.extra, t('ends {date}', { date: niceDay(x.ends) }))}\n`,
    url: `${APP_ORIGIN}/campus?task=${encodeURIComponent(x.id)}`,
});

export const programShare = (p) => ({
    title: programWords(p).title,
    text: `${line(programWords(p).title, p.gets, t('apply by {date}', { date: niceDay(p.closes) }))}\n`,
    url: `${APP_ORIGIN}/campus/apply/${encodeURIComponent(p.id)}`,
});

export const shareTask = (x) => shareLink(taskShare(x));
export const shareProgram = (p) => shareLink(programShare(p));
