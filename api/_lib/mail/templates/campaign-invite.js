import { excerpt, formatDate } from '../layout.js';
import { hi, top } from './shared.js';

/**
 * A new campaign that fits the creator. `description` is the brief from the
 * admin editor (HTML); the email shows a plain-text teaser of it.
 * data: { name, campaignTitle, brand, reward, city, deadline, description, campaignUrl, image }
 */
export default (data = {}) => ({
    sender: 'creators',
    kind: 'marketing',
    subject: data.brand ? `${data.brand} campaign: ${data.campaignTitle || 'applications open'}` : `New campaign: ${data.campaignTitle || 'applications open'}`,
    preheader: [data.brand, data.reward ? `Reward: ${data.reward}` : '', data.city].filter(Boolean).join(' · ') || 'Applications are open. Read the brief and apply.',
    client: 'Creators',
    before: hi(data.name),
    title: 'A new campaign is open.',
    word: 'campaign',
    blocks: [
        { panel: { ...top(data.image, data.campaignTitle, 'top-creators'), label: data.brand, big: data.campaignTitle || 'Applications are open', line: data.city } },
        { rows: [['What you get', data.reward], ['Apply by', formatDate(data.deadline).replace(/^\w+,\s*/, '')]] },
        { p: excerpt(data.description, 360) },
    ],
    cta: { label: 'Read the brief', url: data.campaignUrl || '/campaigns' },
    reason: "You're getting this because you're an approved Newbi creator. You can turn off campaign emails in your settings or with the link below.",
});
