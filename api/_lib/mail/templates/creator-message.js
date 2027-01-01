import { hi } from './shared.js';

/** A one-to-one message from staff to a creator. data: { name, subject, message (plain text), messageHtml } */
export default (data = {}) => ({
    sender: 'creators',
    kind: 'transactional',
    subject: data.subject || 'A message from Newbi Creators',
    client: 'Creators',
    before: hi(data.name),
    title: data.subject || 'We have a message for you.',
    blocks: [
        data.messageHtml ? { html: data.messageHtml } : { p: data.message },
    ],
    reason: "You're getting this because you're a Newbi creator.",
});
