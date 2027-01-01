import { hi } from './shared.js';

/** data: { name, reason, reapplyUrl } */
export default (data = {}) => ({
    sender: 'creators',
    kind: 'transactional',
    subject: 'Update on your Newbi Creators application',
    preheader: "We can't approve your profile right now. Here's why, and how to apply again.",
    client: 'Creators',
    before: hi(data.name),
    title: 'Your profile isn’t approved yet.',
    blocks: [
        { p: 'Thank you for applying to Newbi Creators. We’ve looked at your profile and can’t approve it right now.' },
        { bubble: data.reason, from: 'The Newbi team' },
        { p: 'Most of the time this comes down to audience size or how recently you have posted. You can update your profile and apply again whenever you like, and we will review it fresh.' },
    ],
    cta: data.reapplyUrl ? { label: 'Update my profile', url: data.reapplyUrl } : null,
    reason: "You're getting this because you applied to Newbi Creators.",
});
