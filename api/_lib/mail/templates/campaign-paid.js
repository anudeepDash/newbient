import { hi, rupees } from './shared.js';

/** A creator was marked paid for a campaign. data: { name, campaignTitle, brand, amount, reference, campaignUrl } */
export default (data = {}) => {
    const amount = Number(data.amount) > 0 ? rupees(data.amount) : '';
    return {
        sender: 'creators',
        kind: 'transactional',
        client: 'Creators',
        subject: `${amount || 'Payment'} sent for ${data.campaignTitle || 'your campaign'}`,
        preheader: 'Your payout is on its way.',
        before: hi(data.name),
        title: 'You’ve been paid.',
        blocks: [
            { figure: { label: 'Sent to you', big: amount || 'Payment sent', line: data.campaignTitle || '' } },
            { rows: [['Campaign', data.campaignTitle], ['Brand', data.brand], ['Reference', data.reference]] },
            { p: 'If it hasn’t reached you in a day or two, reply to this email. Thanks for creating with Newbi.' },
        ],
        cta: data.campaignUrl ? { label: 'Open the campaign', url: data.campaignUrl } : null,
        reason: "You're getting this because you worked on a Newbi campaign.",
    };
};
