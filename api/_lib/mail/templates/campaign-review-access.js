/**
 * To a brand's POC, when the team gives them access to review one campaign
 * (api/_lib/campaignPocs.js, poc-access-add).
 *   data: { campaignTitle, brand, reviewUrl, addedBy }
 */
export default (data = {}) => {
    const title = data.campaignTitle || 'your campaign';
    return {
        sender: 'official',
        kind: 'transactional',
        subject: `You can now review “${title}” on Newbi`,
        preheader: 'Shortlist creators and approve their posts, from one link.',
        eyebrow: 'Campaign review',
        title: `Review ${title}`,
        blocks: [
            { p: `The Newbi team has given you access to ${data.brand ? `${data.brand}’s campaign ` : ''}“${title}”. From the link below you can:` },
            { list: ['Shortlist the creators who applied', 'Approve their reels and other posts, or ask for changes'] },
            { p: 'Sign in with this email address. Google sign-in works too.' },
            { note: 'Your access ends when the campaign is closed. If you weren’t expecting this, reply and let us know.' },
        ],
        cta: { label: 'Open the campaign', url: data.reviewUrl || '/admin/review' },
        reason: 'You were given access to review a Newbi campaign.',
    };
};
