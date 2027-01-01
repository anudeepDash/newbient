import { formatDate } from '../layout.js';
import { hi, top } from './shared.js';

/**
 * A creator was shortlisted for a campaign: join the group, then submit in the campaign.
 * data: { name, campaignTitle, brand, reward, deadline, groupLink, campaignUrl, message }
 */
export default (data = {}) => ({
    sender: 'creators',
    kind: 'transactional',
    subject: data.campaignTitle ? `You're shortlisted for ${data.campaignTitle}` : "You're shortlisted for a Newbi campaign",
    preheader: data.groupLink ? 'Next step: join the campaign WhatsApp group, where the brief and dates are shared.' : 'Your deliverables and dates are in the campaign.',
    client: 'Creators',
    before: hi(data.name),
    title: 'You’re shortlisted.',
    word: 'shortlisted',
    blocks: [
        { panel: { ...top(data.image, data.campaignTitle, 'top-approved'), label: data.brand, big: data.campaignTitle || 'A Newbi campaign', line: 'You’ve been picked' } },
        { bubble: data.message, from: 'The Newbi team' },
        { rows: [['What you get', data.reward], ['Deadline', formatDate(data.deadline).replace(/^\w+,\s*/, '')]] },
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
