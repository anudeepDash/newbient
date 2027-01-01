import { hi } from './shared.js';

/** Account created. data: { name } */
export default (data = {}, ctx = {}) => ({
    sender: 'noreply',
    kind: 'transactional',
    subject: 'Welcome to Newbi',
    preheader: 'Your account is ready. Your passes, guestlists and campaigns will all show up in it.',
    before: hi(data.name),
    title: 'You’re in.',
    word: 'in',
    blocks: [
        { panel: { art: 'top-welcome', big: 'Your account is ready', line: 'Everything you sign up for shows up in it' } },
        {
            title: 'What you’ll find there',
            lines: [
                ['Passes and guestlists', 'Your way in, kept in one place.'],
                ['Creator campaigns', 'Apply, see what to post and send it in.'],
                ['Giveaways', 'Your entries and when they close.'],
            ],
        },
        { note: 'You’re getting this because an account was created with this email address. If that wasn’t you, reply and we’ll sort it out.' },
    ],
    cta: { label: 'Open Newbi', url: ctx.appOrigin || '/' },
    reason: 'Account email from Newbi.',
});
