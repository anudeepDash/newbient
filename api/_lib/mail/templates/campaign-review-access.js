/**
 * To a brand's POC, when the team gives them access to review one campaign
 * (api/_lib/campaignPocs.js, poc-access-add).
 *   data: { campaignTitle, brand, reviewUrl, addedBy }
 */
export default (data = {}) => {
    const title = data.campaignTitle || 'Your campaign';
    return {
        sender: 'official',
        kind: 'transactional',
        look: 'client',
        client: data.brand || '',
        subject: `You can now review “${title}” on Newbi`,
        preheader: 'Shortlist creators and approve their posts, from one link.',
        before: 'You’re in.',
        title: 'Pick your creators.',
        blocks: [
            { figure: { label: 'Campaign', big: title } },
            {
                title: 'What you can do',
                lines: [['Shortlist creators', 'See who applied and choose the ones you like.'], ['Approve posts', 'Watch their reels and posts, then approve them or ask for changes.']],
            },
            { note: 'Sign in with the email address this was sent to. Google sign-in works too. Your access ends when the campaign is closed.' },
        ],
        cta: { label: 'Open the campaign', url: data.reviewUrl || '/admin/review' },
        reason: 'You were given access to review a Newbi campaign. If you weren’t expecting this, reply and let us know.',
    };
};
