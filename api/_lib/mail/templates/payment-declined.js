/** data: { clientName, invoiceNumber, invoiceUrl } */
export default (data = {}) => ({
    sender: 'finance',
    kind: 'transactional',
    look: 'client',
    client: data.clientName || '',
    subject: `Payment update: invoice ${data.invoiceNumber || ''}`.trim(),
    preheader: "We couldn't verify your payment yet.",
    title: 'We couldn’t find your payment.',
    blocks: [
        { figure: { label: data.invoiceNumber ? `Invoice ${data.invoiceNumber}` : 'Your invoice', big: 'Not paid yet' } },
        { p: 'We couldn’t match the payment you reported with our records, so the invoice is still unpaid.' },
        { p: 'If you have already paid, reply to this email with the transaction details and we will sort it out quickly. You can also pay from the invoice page.' },
    ],
    cta: data.invoiceUrl ? { label: 'View invoice', url: data.invoiceUrl } : null,
    reason: 'Billing email from Newbi.',
});
