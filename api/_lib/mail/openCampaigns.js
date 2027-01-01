import { openCampaignCards } from '../../../src/lib/outreach/campaignMail.js';

const APP_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://app.newbi.live').replace(/\/+$/, '');

/** Up to three campaigns open in this city, for a creator email. An email never fails or waits long because of it. */
export const openCampaigns = async (db, city) => {
    try {
        const snap = await db.collection('campaigns').where('status', '==', 'Open').limit(200).get();
        return openCampaignCards(snap.docs.map(d => ({ id: d.id, ...d.data() })), city, APP_ORIGIN);
    } catch (err) {
        console.warn('[MAIL] open campaigns not added:', err.message);
        return [];
    }
};
