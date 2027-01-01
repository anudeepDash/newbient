import { hi, top } from './shared.js';

/**
 * A pass for another day of the show was sent by mistake and is cancelled (passes.js reentry-void):
 * e.g. only Season Pass holders get in on Day 2, but a one-day ticket holder was sent a Day 2 pass.
 * data: { name, eventName, day, change (the message the team wrote, or the default), ref, passUrl, image }
 */
export default (data = {}) => {
    const event = data.eventName || 'the event';
    const day = data.day || '';
    return {
        sender: 'tickets',
        kind: 'transactional',
        subject: `Your ${day ? `${day} ` : ''}pass for ${event} is not valid`,
        preheader: `The ${day ? `${day} ` : ''}pass we sent you was sent by mistake. Please don't come to the gate with it.`,
        before: hi(data.name),
        title: `Your ${day ? `${day} ` : ''}pass isn’t valid.`,
        blocks: [
            { panel: { ...top(data.image, event, 'top-void'), label: 'Please don’t use this pass', big: data.eventName || 'Your event', line: day, code: data.ref, codeLabel: 'Pass code' } },
            { p: data.change || `The ${day ? `${day} ` : ''}pass we sent you for ${event} was sent by mistake and is not valid. Your ticket was for an earlier day only.` },
            { note: `It won't be accepted at the gate${day ? ` on ${day}` : ''}. ${day ? `Only Season Pass holders can enter on ${day}.` : ''} We're sorry for the confusion.` },
        ],
        reason: "You're getting this because you booked or registered with Newbi.",
    };
};
