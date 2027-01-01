import { formatDate } from '../layout.js';
import { hi } from './shared.js';

/** data: { name, giveawayName, endsAt, giveawayUrl, prize } */
export default (data = {}) => ({
    sender: 'noreply',
    kind: 'transactional',
    subject: `You're entered: ${data.giveawayName || 'Newbi giveaway'}`,
    preheader: data.endsAt ? `Your entry is confirmed. Winners are picked after ${formatDate(data.endsAt)}.` : 'Your entry is confirmed.',
    before: hi(data.name),
    title: 'You’re entered.',
    word: 'entered',
    blocks: [
        { panel: { art: 'top-gift', label: data.prize ? data.giveawayName : 'You’re entered in', big: data.prize || data.giveawayName || 'Newbi giveaway', line: data.endsAt ? `Closes ${formatDate(data.endsAt, { withTime: true })}` : '' } },
        { p: 'We pick winners after it closes and contact them by email. Friends who enter through your link move you up the leaderboard.' },
    ],
    cta: data.giveawayUrl ? { label: 'View giveaway', url: data.giveawayUrl } : null,
    reason: "You're getting this because you entered a Newbi giveaway.",
});
