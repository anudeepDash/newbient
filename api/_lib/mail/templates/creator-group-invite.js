import { esc, isPresent, safeUrl } from '../layout.js';
import { hi } from './shared.js';

/**
 * An invite to a city's Newbi creator group on WhatsApp. Sent in bulk from the
 * admin (Add city creators, Broadcast groups) through the campaign queue, so
 * `name` is usually the {{first_name}} merge tag.
 * data: { name, city, groupUrl, message (plain text) or messageHtml (from the admin editor), either replacing
 *        the intro line, otherGroups: [{ city, groupUrl }] }
 */
export default (data = {}, ctx = {}) => {
    const city = String(data.city || '').trim();
    const where = city || 'your city';
    const others = (Array.isArray(data.otherGroups) ? data.otherGroups : [])
        .filter(g => g && isPresent(g.city) && g.groupUrl && g.isActive !== false && String(g.city).trim().toLowerCase() !== city.toLowerCase())
        .map(g => ({ city: String(g.city).trim(), url: safeUrl(g.groupUrl, ctx.origin) }))
        .filter(g => g.url);
    return {
        sender: 'creators',
        kind: 'marketing',
        subject: city ? `Your invite to the Newbi ${city} creator group` : 'Your invite to the Newbi creator group',
        preheader: `Paid brand campaigns, guestlist passes and meetups in ${where}, shared in the group first.`,
        client: 'Creators',
        before: hi(data.name),
        title: city ? `Join the ${city} creator group.` : 'Join your city’s creator group.',
        word: 'group',
        blocks: [
            { panel: { art: 'top-group', label: 'Newbi creators in', big: city || 'Your city', line: 'On WhatsApp' } },
            isPresent(data.messageHtml) ? { html: data.messageHtml } : { p: isPresent(data.message) ? data.message : `Here’s your invite to the Newbi ${city ? `${city} ` : ''}creator group on WhatsApp.` },
            {
                title: 'What gets shared there first',
                lines: [['Paid brand campaigns', `For creators in ${where}.`], ['Guestlist passes', 'For shows near you.'], ['Creator meetups', 'And you can reach the Newbi team directly.']],
            },
            { note: 'It’s free to join, and you can leave the group any time.' },
            others.length ? { html: `<p style="margin:0">Not in ${esc(where)}? Join your city’s group instead: ${others.map(g => `<a href="${esc(g.url)}" target="_blank">${esc(g.city)}</a>`).join(' · ')}</p>` } : null,
        ],
        cta: { label: city ? `Join the ${city} group` : 'Join the WhatsApp group', url: data.groupUrl },
        reason: `You're getting this because you're a Newbi creator${city ? ` in ${city}` : ''}.`,
    };
};
