import { hi } from './shared.js';

/** Contact-form auto-reply. data: { name, message } */
export default (data = {}) => ({
    sender: 'support',
    kind: 'transactional',
    look: 'client',
    subject: 'We got your message',
    preheader: "Thanks for getting in touch. We'll reply soon.",
    before: hi(data.name),
    title: 'We got your message.',
    blocks: [
        { bubble: data.message ? String(data.message).slice(0, 1200) : '', from: 'What you sent us' },
        { p: 'Someone from the team will get back to you, usually within one working day.' },
        { note: 'Need to add something? Just reply to this email.' },
    ],
    reason: "You're getting this because you sent us a message on newbi.live.",
});
