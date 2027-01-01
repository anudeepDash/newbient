import { hi } from './shared.js';

/** data: { name, method, last4 } */
export default (data = {}) => ({
    sender: 'finance',
    kind: 'transactional',
    subject: 'We got your payment details',
    preheader: "Your payment details are with our finance team for review.",
    before: hi(data.name),
    title: 'We have your payment details.',
    word: 'payment details',
    blocks: [
        { panel: { art: 'top-payout', label: data.last4 ? 'Account ending' : 'Paying you by', big: data.last4 || data.method || 'Details saved', line: data.last4 ? data.method : '' } },
        { p: 'Our finance team will check them before any payout goes out.' },
        { note: 'If you didn’t submit this, reply to this email straight away.' },
    ],
    reason: "You're getting this because payment details were submitted to Newbi with this email address.",
});
