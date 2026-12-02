import { renderEmailTemplate } from '../../../lib/emailTemplates';
import { sizedJpeg } from '../../../lib/image';

/*
 * The weekly newsletter email (Weekly by Concert Zone): the shared email
 * layout's weekly-newsletter template. The studio, its preview and "retry
 * failed" all build the same email here.
 */

const trimDescription = (text, limit = 160) => {
    if (!text) return '';
    const cleanText = String(text).replace(/<[^>]*>?/gm, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    return cleanText.length > limit ? `${cleanText.substring(0, limit).replace(/\s+\S*$/, '')}…` : cleanText;
};

const postUrl = (post) => `https://newbi.live/concertzone/${post.category?.toLowerCase().replace(' ', '-')}/${post.slug}`;

export const defaultNewsletterSummary = (selectedPosts = []) => (selectedPosts[0]?.title
    ? `Featuring ${selectedPosts[0].title}`
    : 'The week in music and live shows');

/** The data the weekly-newsletter template expects. selectedPosts: published posts, the first is the featured story. */
export const newsletterData = ({ selectedPosts = [], editorialText = '', commercialContent = '', summary = '' }) => ({
    summary: (summary || '').trim() || defaultNewsletterSummary(selectedPosts),
    editorialHtml: editorialText,
    sponsorHtml: commercialContent,
    posts: selectedPosts.map((post, i) => ({
        title: post.title,
        tag: post.category || (i === 0 ? 'Feature' : 'Highlight'),
        text: i === 0 ? trimDescription(post.shortDescription || post.content || 'The latest from Concert Zone.', 160) : '',
        image: i === 0 ? sizedJpeg(post.coverImage, 1280) : '',
        thumb: i === 0 ? '' : sizedJpeg(post.coverImage, 200),
        url: postUrl(post),
    })),
});

/** The finished email html. `theme` and `isPreview` are no longer used: the email follows the reader's light or dark mode. */
export const buildNewsletterHtml = (opts = {}) => renderEmailTemplate('weekly-newsletter', newsletterData(opts)).html;
