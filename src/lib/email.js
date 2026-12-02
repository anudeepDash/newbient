import { DEFAULT_CREATOR_GROUPS } from './constants';

/*
 * The city WhatsApp-group lookup for creators. Emails are no longer built
 * here: every email uses the shared layout (api/_lib/mail/layout.js) and its
 * templates (api/_lib/mail/templates), rendered on the server or, for the
 * admin's bulk mail and previews, through lib/emailTemplates.js.
 */

/**
 * Resolves the official WhatsApp Community Group for a given creator city.
 */
export const resolveCityWhatsAppGroup = (city = '', customUrl = '', availableGroups = null) => {
    if (customUrl) {
        return {
            id: 'custom_group',
            city: city || 'Local',
            platform: 'WhatsApp',
            title: `${city || 'Community'} Creators Group`,
            groupUrl: customUrl,
            description: 'Official city hub for brand campaigns, concert access & creator meetups.'
        };
    }
    const clean = String(city || '').trim().toLowerCase();

    // Check if availableGroups or store groups have a match
    const groupsList = Array.isArray(availableGroups) && availableGroups.length > 0 
        ? availableGroups 
        : DEFAULT_CREATOR_GROUPS;

    const dynamicMatch = groupsList.find(g => (g.city || '').toLowerCase().trim() === clean) ||
        groupsList.find(g => {
            const gc = (g.city || '').toLowerCase().trim();
            return clean.includes(gc) || gc.includes(clean);
        });

    if (dynamicMatch) return dynamicMatch;

    if (!clean || clean === 'pan-india' || clean === 'all') {
        return DEFAULT_CREATOR_GROUPS[0];
    }

    if (clean.includes('bengaluru') || clean.includes('bangalore')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'bengaluru') || DEFAULT_CREATOR_GROUPS[0];
    }
    if (clean.includes('hyderabad') || clean.includes('secunderabad')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'hyderabad') || DEFAULT_CREATOR_GROUPS[1];
    }
    if (clean.includes('chandigarh') || clean.includes('mohali') || clean.includes('panchkula') || clean.includes('tricity')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'chandigarh') || DEFAULT_CREATOR_GROUPS[2];
    }
    if (clean.includes('mumbai') || clean.includes('bombay') || clean.includes('navi mumbai') || clean.includes('thane')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'mumbai') || DEFAULT_CREATOR_GROUPS[3];
    }
    if (clean.includes('pune') || clean.includes('poona')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'pune') || DEFAULT_CREATOR_GROUPS[4];
    }
    if (clean.includes('kolkata') || clean.includes('calcutta')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'kolkata') || DEFAULT_CREATOR_GROUPS[5];
    }
    if (clean.includes('kochi') || clean.includes('cochin') || clean.includes('kerala') || clean.includes('ernakulam')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'kochi') || DEFAULT_CREATOR_GROUPS[6];
    }
    if (clean.includes('delhi') || clean.includes('ncr') || clean.includes('noida') || clean.includes('gurugram') || clean.includes('gurgaon') || clean.includes('ghaziabad') || clean.includes('faridabad')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'delhi') || DEFAULT_CREATOR_GROUPS[7];
    }
    if (clean.includes('bhubaneswar') || clean.includes('bhubaneshwar') || clean.includes('cuttack') || clean.includes('odisha') || clean.includes('orissa')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase().includes('bhubaneswar')) || DEFAULT_CREATOR_GROUPS[8];
    }
    if (clean.includes('vizag') || clean.includes('visakhapatnam') || clean.includes('andhra')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase().includes('vizag')) || DEFAULT_CREATOR_GROUPS[9];
    }
    if (clean.includes('surat')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'surat') || DEFAULT_CREATOR_GROUPS[10];
    }
    if (clean.includes('ahmedabad')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'ahmedabad') || DEFAULT_CREATOR_GROUPS[11];
    }
    if (clean.includes('jaipur')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'jaipur') || DEFAULT_CREATOR_GROUPS[12];
    }
    if (clean.includes('chennai') || clean.includes('madras')) {
        return DEFAULT_CREATOR_GROUPS.find(g => g.city.toLowerCase() === 'chennai') || DEFAULT_CREATOR_GROUPS[13];
    }

    const partial = DEFAULT_CREATOR_GROUPS.find(g => clean.includes(g.city.toLowerCase()) || g.city.toLowerCase().includes(clean));
    return partial || DEFAULT_CREATOR_GROUPS[0];
};

