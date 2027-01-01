import { hi } from './shared.js';

/** data: { name, giveawayName, prize, giveawayUrl } */
export default (data = {}) => ({
    sender: 'noreply',
    kind: 'transactional',
    subject: `You won: ${data.prize || data.giveawayName || 'Newbi giveaway'}`,
    preheader: `You’re a winner in ${data.giveawayName || 'a Newbi giveaway'}.`,
    before: hi(data.name),
    title: 'You won.',
    blocks: [
        { figure: { label: data.prize ? data.giveawayName : 'You’re a winner in', big: data.prize || data.giveawayName || 'Newbi giveaway' } },
        { p: 'Open the giveaway for the details. The Newbi team will contact you about getting your prize.' },
        { note: 'We never ask winners for money, a password or an OTP.' },
    ],
    cta: data.giveawayUrl ? { label: 'Open the giveaway', url: data.giveawayUrl } : null,
    reason: "You're getting this because you entered a Newbi giveaway.",
});
