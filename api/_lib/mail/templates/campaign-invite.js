import { excerpt, formatDate } from '../layout.js';
import { campaignTop, eventLine, hi } from './shared.js';

/**
 * A new campaign that fits the creator. `description` is the brief from the
 * admin editor (HTML); the email shows a plain-text teaser of it.
 * data: { name, campaignTitle, brand, reward, city, deadline, description, campaignUrl, and campaignMailData's
 *         image, brandLogo, payout, event, artists, posts (src/lib/outreach/campaignMail.js) }
 */
export default (data = {}) => ({
    sender: 'creators',
    kind: 'marketing',
    subject: data.brand ? `${data.brand} campaign: ${data.campaignTitle || 'applications open'}` : `New campaign: ${data.campaignTitle || 'applications open'}`,
    preheader: [data.brand, data.reward ? `Reward: ${data.reward}` : '', data.city].filter(Boolean).join(' · ') || 'Applications are open. Read the brief and apply.',
    client: 'Creators',
    before: hi(data.name),
    title: 'A new campaign is open.',
    blocks: [
        campaignTop(data, { title: data.campaignTitle || 'Applications are open', line: data.city && !/^any$/i.test(data.city) ? data.city : '' }),
        { p: excerpt(data.description, 360) },
        { title: 'What you get', rows: [['Reward', data.reward], ['Payout', data.payout]] },
        { title: 'Who’s playing', artists: data.artists || [] },
        data.posts?.length ? { title: 'What you’d post', lines: data.posts.map(p => [p.title, p.platform]) } : null,
        { title: 'Good to know', rows: [['Apply by', formatDate(data.deadline).replace(/^\w+,\s*/, '')], ['Event', data.event?.name], ['When and where', eventLine(data.event)]] },
    ],
    cta: { label: 'Read the brief', url: data.campaignUrl || '/campaigns' },
    reason: "You're getting this because you're an approved Newbi creator. You can turn off campaign emails in your settings or with the link below.",
});
