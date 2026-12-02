/**
 * A staff reply to a contact-form message or enquiry (Admin → Messages).
 * data: { subject, headerText, messageHtml (from the admin editor, includes the quoted original) }
 */
export default (data = {}) => ({
    sender: 'official',
    kind: 'transactional',
    subject: data.subject || 'Re: your message to Newbi',
    eyebrow: 'Reply',
    title: data.headerText || '',
    blocks: [
        { html: data.messageHtml },
    ],
    signoff: false,
    reason: "You're getting this because you wrote to Newbi.",
});
