import { formatDate } from '../layout.js';
import { hi } from './shared.js';

/** data: { name, when, ip, device, loginUrl } */
export default (data = {}) => ({
    sender: 'security',
    kind: 'transactional',
    subject: 'You were signed out of all devices',
    preheader: 'Every device signed in to your Newbi account has been logged out.',
    before: hi(data.name),
    title: 'You’re signed out everywhere.',
    word: 'signed out',
    blocks: [
        { panel: { art: 'top-key', label: 'Logged out', big: 'Every device', line: formatDate(data.when || new Date().toISOString(), { withTime: true }) } },
        { rows: [['Done from', data.device], ['IP address', data.ip]] },
        { p: 'If you did this, there’s nothing else to do. If you didn’t, reset your password straight away.' },
    ],
    cta: { label: 'Sign in again', url: data.loginUrl || '/' },
    reason: 'Security email from Newbi. We send these even if you unsubscribed from updates.',
});
