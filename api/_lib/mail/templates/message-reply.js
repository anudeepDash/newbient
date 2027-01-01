/**
 * A staff reply to a contact-form message or enquiry (Admin → Messages).
 * data: { subject, headerText, messageHtml (from the admin editor, includes the quoted original) }
 */
export default (data = {}) => ({
    sender: 'official',
    kind: 'transactional',
    look: 'client',
    subject: data.subject || 'Re: your message to Newbi',
    title: data.headerText || '',
    blocks: [
        { html: data.messageHtml },
    ],
    reason: "You're getting this because you wrote to Newbi.",
});
