import { hi, openNow } from './shared.js';

/** data: { name, dashboardUrl, cityGroupName, cityGroupUrl, campaigns (openCampaignCards) } */
export default (data = {}) => ({
    sender: 'creators',
    kind: 'transactional',
    subject: 'Your Newbi creator profile is approved',
    preheader: 'You can apply to brand campaigns from today. Here is how it works.',
    client: 'Creators',
    before: hi(data.name),
    title: 'You’re a Newbi creator.',
    blocks: [
        { p: 'Your profile is approved. You can apply to campaigns from today.' },
        ...openNow(data.campaigns, 'Apply to these now'),
        { title: 'How campaigns work', numbered: true, lines: [
            ['Apply', 'Brand campaigns in your city show up on your dashboard. Open one, read the brief and apply.'],
            ['Get shortlisted', 'We pick creators for each campaign with the brand. If you are picked, we tell you by email and in the app.'],
            ['Post and submit', 'Share your content, then submit the link in the campaign.'],
        ] },
        data.cityGroupUrl ? { p: `Local campaigns and guestlist passes are also posted in the ${data.cityGroupName || 'city'} creators group on WhatsApp.` } : null,
        data.cityGroupUrl ? { button: { label: `Join the ${data.cityGroupName || 'city'} group`, url: data.cityGroupUrl } } : null,
    ],
    cta: { label: 'Open my dashboard', url: data.dashboardUrl || '/creator' },
    reason: "You're getting this because you applied to Newbi Creators.",
});
