import { formatDate } from '../layout.js';

/**
 * Newbi Weekly (Admin → Newsletter studio). Rendered in the browser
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
        subject: data.subject || (lead ? `This week: ${lead.title}` : 'This week on Newbi'),
        preheader: data.summary || (lead ? `Featuring ${lead.title}` : 'The week in music and live shows.'),
        client: formatDate(data.date || new Date()).replace(/^\w+,\s*/, ''),
        title: data.summary || 'This week on Newbi',
        blocks: [
            data.editorialHtml ? { heading: 'From the editor' } : null,
            data.editorialHtml ? { html: data.editorialHtml } : null,
            lead ? { story: { title: lead.title, tag: lead.tag, text: lead.text, image: lead.image, url: lead.url, label: 'Read the story' } } : null,
            rest.length ? { heading: 'Also this week' } : null,
            ...rest.map(p => ({ story: { title: p.title, tag: p.tag, image: p.thumb || p.image, url: p.url, label: 'Read', compact: true } })),
            data.sponsorHtml ? { heading: 'Sponsored' } : null,
            data.sponsorHtml ? { html: data.sponsorHtml } : null,
            { note: 'Got feedback, or a story you want us to cover? Reply to this email or write to weekly@newbi.live.' },
        ],
        reason: "You're getting this because you subscribed to Newbi Weekly.",
    };
};
