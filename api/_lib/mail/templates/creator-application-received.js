import { hi, openNow } from './shared.js';

/**
 * Sent once when a creator applies. Replaces the two old welcome emails.
 * data: { name, status: 'approved'|'pending', passId, handle, city, cityGroupName, cityGroupUrl, verifyUrl, dashboardUrl,
 *         campaigns (openCampaignCards) }
 */
export default (data = {}) => {
    const approved = data.status === 'approved';
    const handle = data.handle ? `@${String(data.handle).replace(/^@/, '')}` : '';
    const id = data.passId ? `NWB-CR-${String(data.passId).toUpperCase().replace(/^NWB-CR-/, '')}` : '';
    return {
        sender: 'creators',
        kind: 'transactional',
        subject: approved ? 'Your Newbi creator profile is approved' : 'We received your Newbi Creators application',
        preheader: approved ? 'You can apply to brand campaigns from today.' : 'Our team reviews every profile by hand. We will email you with the result.',
        client: 'Creators',
        before: hi(data.name),
        title: approved ? 'You’re a Newbi creator.' : 'We have your application.',
        blocks: [
            { figure: { label: approved ? 'Approved' : 'In review', big: handle || data.city || 'Newbi Creators', line: handle ? data.city : '' } },
            { rows: [['Creator ID', id]] },
            { p: approved
                ? 'Brand campaigns in your city show up on your creator dashboard, where you can apply and track what you post.'
                : 'Someone on our team looks at every profile, and we will email you as soon as yours is reviewed. There is nothing else you need to do for now.' },
            data.verifyUrl ? { p: 'Please confirm this email address so campaign updates reach you:' } : null,
            data.verifyUrl ? { button: { label: 'Confirm my email', url: data.verifyUrl } } : null,
            ...openNow(data.campaigns, approved ? 'Apply to these now' : 'What’s open near you'),
            data.cityGroupUrl ? { p: `Local campaigns and meetups are also posted in the ${data.cityGroupName || data.city || 'city'} creators group on WhatsApp.` } : null,
            data.cityGroupUrl ? { button: { label: `Join the ${data.cityGroupName || 'city'} group`, url: data.cityGroupUrl } } : null,
        ],
        cta: { label: approved ? 'Open my dashboard' : 'View my application', url: data.dashboardUrl || '/creator' },
        reason: "You're getting this because you applied to Newbi Creators.",
    };
};
