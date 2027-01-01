/** data: { clientName, invoiceNumber, invoiceUrl } */
export default (data = {}) => ({
    sender: 'finance',
    kind: 'transactional',
    look: 'client',
    client: data.clientName || '',
    subject: `Payment confirmed: invoice ${data.invoiceNumber || ''}`.trim(),
    preheader: 'Your payment is verified and the invoice is marked paid.',
    title: 'Your payment is confirmed.',
    blocks: [
        { figure: { label: data.invoiceNumber ? `Invoice ${data.invoiceNumber}` : 'Your invoice', big: 'Paid' } },
        { p: 'Our finance team has checked your payment and marked the invoice paid. There’s nothing else to do.' },
    ],
    cta: data.invoiceUrl ? { label: 'View invoice', url: data.invoiceUrl } : null,
    reason: 'Billing email from Newbi.',
});
