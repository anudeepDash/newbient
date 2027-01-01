/**
 * "How was it?": one email the day after an event, to people who were checked in with a ticket or a guestlist place.
 * They answer by replying. Run by the mail worker's hourly sweep (api/mail.js), between 10 and 8 in India.
 *
 * Not to creators on a campaign (campaignFeedback.js asks them), trips, or anyone who turned event emails off.
 * A show over several days asks after its last one. passes/{ref}.feedbackAskedFor remembers it, and the email's own
 * key keeps someone with two passes to one.
 */
import { createHash } from 'node:crypto';
import { getDb, istDate } from './db.js';
import { notify } from './notify.js';

const DAY_MS = 86_400_000;
const FROM = 10;
const TO = 20;
const MAX_PER_RUN = 400;
const AT_ONCE = 5;
const SOURCES = new Set(['order', 'guestlist']);
const istHour = (now) => Number(new Date(now).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }));
const dayOf = (v) => String(v || '').slice(0, 10);

export const runEventFeedback = async ({ db = getDb(), now = Date.now(), deadline = Date.now() + 8000, send = notify } = {}) => {
    if (istHour(now) < FROM || istHour(now) >= TO) return { sent: 0, skipped: 'hours' };
    const day = istDate(new Date(now - DAY_MS));
    const passes = db.collection('passes');
    const [single, multi] = await Promise.all([
        passes.where('event.date', '>=', day).where('event.date', '<', `${day}~`).limit(MAX_PER_RUN).get(),
        passes.where('event.lastDate', '==', day).limit(MAX_PER_RUN).get(),
    ]);
    const due = [...new Map([...single.docs, ...multi.docs].map(d => [d.id, d])).values()].filter((d) => {
        const p = d.data();
        return p.status === 'checked_in' && SOURCES.has(p.source) && p.holderEmail && !p.event?.trip
            && dayOf(p.event?.lastDate || p.event?.date) === day && p.feedbackAskedFor !== day;
    });
    let sent = 0;
    for (let i = 0; i < due.length && Date.now() < deadline; i += AT_ONCE) {
        await Promise.all(due.slice(i, i + AT_ONCE).map(async (d) => {
            const p = d.data();
            const who = createHash('sha256').update(`${p.eventId || p.sourceId}:${String(p.holderEmail).toLowerCase()}`).digest('hex').slice(0, 24);
            await d.ref.update({ feedbackAskedFor: day });
            const out = await send('event-feedback', p.holderUid || null, { name: p.holderName, eventName: p.event?.title, image: p.event?.image }, {
                to: { email: p.holderEmail, name: p.holderName }, idempotencyKey: `how_${day}_${who}`,
            });
            if (out?.email?.status === 'sent') sent += 1;
        }).map(job => job.catch(err => console.warn('[EVENT FEEDBACK]', err.message))));
    }
    return { sent };
};
