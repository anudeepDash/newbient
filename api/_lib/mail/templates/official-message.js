/**
 * A mailing campaign written in Admin → Mailing, to any audience. Rendered in
 * the browser and sent through the campaign queue, which fills merge tags and
 * the unsubscribe link per person.
 * data: { subject, headerText, messageHtml, category, heroImage, ctaText, ctaUrl, preheader }
 */
export default (data = {}) => ({
    sender: 'official',
    kind: 'marketing',
    subject: data.subject || data.headerText || 'News from newbi.live',
    preheader: data.preheader || '',
    eyebrow: data.category || '',
    title: data.headerText || '',
    hero: data.heroImage ? { url: data.heroImage, alt: data.headerText || '' } : null,
    blocks: [
        { html: data.messageHtml },
    ],
    cta: data.ctaText && data.ctaUrl ? { label: data.ctaText, url: data.ctaUrl } : null,
    signoff: false,
    reason: data.reason || '',
});
