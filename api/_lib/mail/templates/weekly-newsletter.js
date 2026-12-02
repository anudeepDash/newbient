import { formatDate } from '../layout.js';

/**
 * Weekly by Concert Zone (Admin → Newsletter studio). Rendered in the browser
 * and sent through the campaign queue from weekly@newbi.live.
 * data: { subject, summary, editorialHtml, sponsorHtml, date,
 *         posts: [{ title, tag, text, image, thumb, url }] (the first is the featured story) }
 */
export default (data = {}) => {
    const posts = (Array.isArray(data.posts) ? data.posts : []).filter(p => p && p.title);
    const [lead, ...rest] = posts;
    return {
        sender: 'weekly',
        kind: 'marketing',
        brand: 'weekly',
        subject: data.subject || (lead ? `This week: ${lead.title}` : 'This week on Concert Zone'),
        preheader: data.summary || (lead ? `Featuring ${lead.title}` : 'The week in music and live shows.'),
        eyebrow: formatDate(data.date || new Date()).replace(/^\w+,\s*/, ''),
        title: data.summary || 'This week on Concert Zone',
        blocks: [
            data.editorialHtml ? { section: 'From the editor' } : null,
            data.editorialHtml ? { html: data.editorialHtml } : null,
            lead ? { section: 'Featured story' } : null,
            lead ? { story: { title: lead.title, tag: lead.tag, text: lead.text, image: lead.image, url: lead.url, label: 'Read the story' } } : null,
            rest.length ? { section: 'This week' } : null,
            ...rest.map(p => ({ story: { title: p.title, tag: p.tag, image: p.thumb || p.image, url: p.url, label: 'Read', compact: true } })),
            data.sponsorHtml ? { divider: true } : null,
            data.sponsorHtml ? { section: 'Sponsored' } : null,
            data.sponsorHtml ? { html: data.sponsorHtml } : null,
            { note: 'Got feedback, or a story you want us to cover? Reply to this email or write to weekly@newbi.live.' },
        ],
        signoffName: 'Weekly by Concert Zone',
        reason: "You're getting this because you subscribed to Weekly by Concert Zone.",
    };
};
