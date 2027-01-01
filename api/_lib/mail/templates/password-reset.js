import { hi } from './shared.js';

/** data: { name, resetUrl } */
export default (data = {}) => ({
    sender: 'security',
    kind: 'transactional',
    subject: 'Reset your Newbi password',
    preheader: 'Use this link to choose a new password. It expires soon.',
    before: hi(data.name),
    title: 'Choose a new password.',
    word: 'password',
    blocks: [
        { panel: { art: 'top-key', big: 'Your link works once', line: 'Use it now, it expires soon' } },
        { p: 'We got a request to reset the password for your Newbi account. Tap the button to choose a new one.' },
        { note: 'If you didn’t ask for this, you can ignore this email. Your password won’t change.' },
    ],
    cta: { label: 'Choose a new password', url: data.resetUrl },
    reason: 'Security email from Newbi. We send these even if you unsubscribed from updates.',
});
