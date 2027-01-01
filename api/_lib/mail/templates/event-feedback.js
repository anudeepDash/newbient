import { hi } from './shared.js';

/** The day after an event, to people who were there (api/_lib/eventFeedback.js). They answer by replying. data: { name, eventName, image } */
export default (data = {}) => ({
    sender: 'tickets',
    kind: 'marketing',
    subject: `How was ${data.eventName || 'the event'}?`,
    preheader: 'Reply and tell us. A line is enough.',
    before: hi(data.name),
    title: 'How was it?',
    blocks: [
        { figure: { image: data.image, alt: data.eventName, label: 'You were at', big: data.eventName || 'the event' } },
        { title: 'Just reply to this email', lines: [['What was good?', 'The music, the crowd, the venue, anything.'], ['What should we fix?', 'Entry, queues, sound, food. Be honest.']] },
        { note: 'Your reply goes straight to our team.' },
    ],
    reason: "You're getting this because you were at an event booked with Newbi. We ask once per event.",
});
