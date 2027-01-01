/*
 * What creator emails show of a campaign besides its title (api/_lib/mail/templates): its picture, the
 * brand's logo, what you get, the event, who's playing and what to post. Pure, shared by the server and
 * the admin's previews. Nothing here a creator can't already see on the campaign's own page.
 */
import { isCampaignCityMatch } from '../constants.js';

const str = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const dayOf = (v) => (String(v?.toDate ? v.toDate().toISOString() : v || '').match(/^\d{4}-\d{2}-\d{2}/) || [''])[0];
/* Mail apps load pictures on their own, so only full links work: not an /api address or a pasted data: image. */
const picture = (v) => (/^https:\/\/\S+$/.test(String(v || '').trim()) ? String(v).trim() : '');
const PLATFORM = { instagram: 'Instagram', youtube: 'YouTube', whatsapp: 'WhatsApp', twitter: 'X', x: 'X', linkedin: 'LinkedIn', facebook: 'Facebook', snapchat: 'Snapchat', threads: 'Threads' };

export const campaignPicture = (c) => picture(c?.image) || picture(c?.coverImage) || picture(c?.bannerImage) || picture(c?.thumbnail);

export const campaignMailData = (c = {}) => {
    const payout = Number(c.payoutPerCreator) || 0;
    return {
        image: campaignPicture(c),
        brandLogo: picture(c.brandLogo),
        payout: payout > 0 ? `₹${payout.toLocaleString('en-IN')}` : '',
        event: { name: str(c.eventName, 120), date: dayOf(c.eventDate), venue: str(c.venue, 160) },
        artists: (Array.isArray(c.lineup) ? c.lineup : []).map(a => ({ name: str(a?.name, 60), image: picture(a?.image) })).filter(a => a.name && a.image).slice(0, 4),
        posts: (Array.isArray(c.tasks) ? c.tasks : []).filter(t => str(t?.title)).slice(0, 8)
            .map(t => ({ title: str(t.title, 80), platform: PLATFORM[String(t.platform || '').toLowerCase()] || '', due: dayOf(t.deadline) })),
    };
};

const CARDS = 3;
/** Campaigns a creator in this city can apply to now, newest first, as small cards. Only ones with a picture. */
export const openCampaignCards = (campaigns, city, origin = '') => (Array.isArray(campaigns) ? campaigns : [])
    .filter(c => c?.id && c.title && String(c.status || '').toLowerCase() === 'open' && c.websiteApplyEnabled !== false && campaignPicture(c) && isCampaignCityMatch(c.targetCity, city || ''))
    .sort((a, b) => String(b.createdAt?.toDate ? b.createdAt.toDate().toISOString() : b.createdAt || '').localeCompare(String(a.createdAt?.toDate ? a.createdAt.toDate().toISOString() : a.createdAt || '')))
    .slice(0, CARDS)
    .map(c => ({ title: str(c.title, 90), tag: [str(c.brand || c.brandName, 50), str(c.reward, 60)].filter(Boolean).join(' · '), image: campaignPicture(c), url: `${origin}/c/${encodeURIComponent(c.id)}` }));
