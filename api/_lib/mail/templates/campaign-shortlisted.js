import { formatDate } from '../layout.js';
import { campaignTop, eventLine, hi } from './shared.js';

/**
 * A creator was shortlisted for a campaign: join the group, then submit in the campaign.
 * data: { name, campaignTitle, brand, reward, deadline, groupLink, campaignUrl, message, and campaignMailData's
 *         image, brandLogo, payout, event, artists, posts (src/lib/outreach/campaignMail.js) }
 */
export default (data = {}) => ({
    sender: 'creators',
    kind: 'transactional',
    subject: data.campaignTitle ? `You're shortlisted for ${data.campaignTitle}` : "You're shortlisted for a Newbi campaign",
    preheader: data.groupLink ? 'Next step: join the campaign WhatsApp group, where the brief and dates are shared.' : 'Your deliverables and dates are in the campaign.',
    client: 'Creators',
    before: hi(data.name),
    title: 'You’re shortlisted.',
    blocks: [
        campaignTop(data, { title: data.campaignTitle || 'A Newbi campaign', line: eventLine(data.event) }),
        { bubble: data.message, from: 'The Newbi team' },
        { rows: [['Reward', data.reward], ['Payout', data.payout], ['Deadline', formatDate(data.deadline).replace(/^\w+,\s*/, '')]] },
        data.posts?.length ? { title: 'What to post', numbered: true, lines: data.posts.map(p => [p.title, [p.platform, p.due ? `due ${formatDate(p.due).replace(/,\s*\d{4}$/, '')}` : ''].filter(Boolean).join(', ') || 'Details in the app']) } : null,
        { title: 'Who’s playing', artists: data.artists || [] },
        {
            title: 'What happens next',
            numbered: true,
            lines: [
                data.groupLink ? ['Join the WhatsApp group', 'The brief, dates and any changes are shared there.'] : null,
                ['Open the campaign', 'See exactly what to post in the Newbi app.'],
                ['Post, then submit the link', 'Do it for each deliverable in the campaign. We review every submission.'],
            ],
        },
        data.groupLink ? { button: { label: 'Join the WhatsApp group', url: data.groupLink } } : null,
    ],
    cta: { label: 'Open campaign', url: data.campaignUrl || '/creator' },
    reason: "You're getting this because you applied to a Newbi creator campaign.",
});
