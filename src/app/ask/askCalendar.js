import { format } from 'date-fns';
import { minutesOf } from './shortlist';

/*
 * A plan, or one show, as a calendar file (.ics) that Apple, Google and Outlook calendars
 * all open. Times are India's, whichever zone the phone is in. A show with no start time
 * goes in as an all-day entry. Pure, so it can be tested.
 */
const esc = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const pad = (n) => String(n).padStart(2, '0');

export const icsOf = (things = [], { now = new Date(), origin = 'https://app.newbi.live' } = {}) => {
    const events = things.filter(x => x?.when).map((thing) => {
        const day = format(thing.when, 'yyyyMMdd');
        const mins = minutesOf(thing.timeLabel);
        const at = (m) => `${pad(Math.floor(m / 60) % 24)}${pad(m % 60)}00`;
        const next = format(new Date(thing.when.getFullYear(), thing.when.getMonth(), thing.when.getDate() + 1), 'yyyyMMdd');
        const end = mins === null ? null : mins + 180;
        return [
            'BEGIN:VEVENT',
            `UID:${esc(thing.key)}@newbi.live`,
            `DTSTAMP:${now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
            ...(mins === null
                ? [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`]
                : [`DTSTART;TZID=Asia/Kolkata:${day}T${at(mins)}`, `DTEND;TZID=Asia/Kolkata:${end >= 1440 ? next : day}T${at(end)}`]),
            `SUMMARY:${esc(thing.title)}`,
            `LOCATION:${esc([thing.venue, thing.heldIn || thing.city].filter(Boolean).filter((x, i, all) => all.indexOf(x) === i).join(', '))}`,
            `DESCRIPTION:${esc(`Found on Newbi. ${origin}${thing.to || ''}`)}`,
            'END:VEVENT',
        ].join('\r\n');
    });
    if (!events.length) return '';
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//newbi.live//Ask Newbi//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
};

export const icsHref = (things, opts) => {
    const ics = icsOf(things, opts);
    return ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : '';
};
