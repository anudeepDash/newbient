import { renderEmailTemplate } from './emailTemplates';
import { queueCampaign } from './mailApi';
import { useStore } from './store';
import { openCampaignCards } from './outreach/campaignMail';

/**
 * The creator-group invite email (server template creator-group-invite), as
 * the admin previews it and as it goes out. `name` is the {{first_name}}
 * merge tag when sending; the campaign queue fills it in per creator.
 * `messageHtml` is the admin editor's HTML; the layout sanitises it.
 */
export const renderCreatorGroupInvite = ({ name = '{{first_name}}', city = '', groupUrl = '', messageHtml = '', otherGroups = [] } = {}) => (
    renderEmailTemplate('creator-group-invite', { name, city, groupUrl, messageHtml, otherGroups, campaigns: openCampaignCards(useStore.getState().campaigns, city, 'https://app.newbi.live') })
);

/**
 * Emails the creator WhatsApp-group invite to a list of creators
 * through the server queue (sent in batches, so the tab can close).
 * Resolves { success, queued, sentCount, campaignId, failed }.
 */
export const queueCreatorGroupsBroadcast = async (recipientList, {
    city = 'Bengaluru',
    groupUrl = 'https://chat.whatsapp.com/K6MtDAOlZ7s7AUtOFHxduU?mode=gi_t',
    customSubject = '',
    customMessage = '',
    availableGroups = [],
} = {}) => {
    try {
        const email = renderCreatorGroupInvite({ city, groupUrl, messageHtml: customMessage, otherGroups: availableGroups });
        const res = await queueCampaign({
            recipients: recipientList,
            subject: customSubject.trim() || email.subject,
            html: email.html,
            accountType: 'creators',
            fromName: 'Newbi Creators',
            fromEmail: 'creators@newbi.live',
            meta: { category: 'CREATORS', recipientType: `creator-groups:${city || 'all'}` },
        });
        return { success: true, queued: res.queued, sent: res.queued, sentCount: res.queued, failed: 0, campaignId: res.campaignId };
    } catch (error) {
        console.error('Failed to queue the creator groups email:', error);
        return { success: false, error: error.message || 'Broadcast failed', sent: 0, sentCount: 0, failed: recipientList?.length || 0 };
    }
};
