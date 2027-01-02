import { shortDays } from '../../lib/planStops';
import { clock } from '../tickets/eventDetails';

/* A plan in one line: "Sat 9 Jan" and "Dinner, Nightshift, Afterparty". */
export const whenOf = (stops) => shortDays(stops.map(s => s.date));
export const namesOf = (stops) => stops.map(s => s.title).join(', ');

/* "19:45" → ['7:45', 'PM'], or [null, null] when there's no time yet. */
export const timeOf = (time) => {
    const m = clock(time).match(/^(\d{1,2}:\d{2})\s*([AP]M)$/);
    return m ? [m[1], m[2]] : [null, null];
};

/* What goes in the chat above the link. Only the day: the page has the rest, and can change. */
export const inviteText = (t, plan) => {
    const when = whenOf(plan.stops);
    return [when ? t('Here’s the plan for {when}. Are you in?', { when }) : t('Here’s the plan. Are you in?'), ...plan.stops.map((s) => {
        const [at, ap] = timeOf(s.time);
        return [at && `${at} ${ap}`, s.title].filter(Boolean).join(' · ');
    })].join('\n');
};
