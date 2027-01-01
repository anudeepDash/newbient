import { format } from 'date-fns';

/* Whether a pass can still get someone in. Used by the opened pass to switch its QR code off. */

const HOUR = 3600 * 1000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const localDay = (d) => format(d, 'yyyy-MM-dd');

// The days of a pass for every day of a show, in order, or [] for a one-day pass.
const passDays = (pass) => (Array.isArray(pass?.days) ? pass.days.map(d => String(d).slice(0, 10)).filter(d => DAY_RE.test(d)).sort() : []);

/*
 * Scanned at the gate. A pass for several days is scanned once a day, so a copy
 * saved on the phone yesterday must not hide today's QR code.
 */
export const passIsUsed = (pass, now = new Date()) => {
    if (pass?.status !== 'checked_in') return false;
    const days = passDays(pass);
    if (days.length < 2 || !pass.checkedInAt) return true;
    const at = new Date(pass.checkedInAt);
    return Number.isNaN(at.getTime()) || localDay(at) === localDay(now);
};

/* The next day a used several-day pass gets in, like "Sun 20 Dec", or null. */
export const nextPassDay = (pass, now = new Date()) => {
    const next = passDays(pass).find(d => d > localDay(now));
    return next ? format(new Date(`${next}T00:00:00`), 'EEE d MMM') : null;
};

/* Nothing left to show at a gate: cancelled, used up, or the show is over. */
export const passIsDone = (pass) => pass?.status === 'revoked' || passIsOver(pass) || (passIsUsed(pass) && !nextPassDay(pass));

/*
 * The show is well and truly over. Hiding a QR code too early would lock someone
 * out, so this waits until noon after the last day, and longer when the pass
 * doesn't say when its last day is (a trip, or a pass sent again for "Day 2").
 */
export const passIsOver = (pass, now = new Date()) => {
    const event = pass?.event || {};
    const last = passDays(pass).at(-1) || event.lastDate;
    const day = String(last || event.date || '').slice(0, 10);
    if (!DAY_RE.test(day)) return false;
    const end = new Date(`${day}T23:59:59`).getTime();
    if (Number.isNaN(end)) return false;
    const grace = last ? 12 : pass.entryLabel || event.trip ? 7 * 24 : 48;
    return now.getTime() > end + grace * HOUR;
};
