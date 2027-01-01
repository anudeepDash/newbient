/**
 * Invoice email (staff writes the message). data: { subject, headerText, messageBody (editor html),
 * invoiceNumber, clientName, amount, balance, dueDate, invoiceUrl }
 */
import { rupees } from './shared.js';

export default (data = {}) => ({
    sender: 'finance',
    kind: 'transactional',
    look: 'paper',
    subject: data.subject || `Invoice ${data.invoiceNumber || ''} from Newbi`.replace(/\s+/g, ' ').trim(),
    preheader: [data.invoiceNumber && `Invoice ${data.invoiceNumber}`, data.amount && `₹${data.amount}`, data.dueDate && `due ${data.dueDate}`].filter(Boolean).join(' · '),
    client: 'Invoice',
    title: data.headerText || 'Your invoice is ready',
    blocks: [
        { html: data.messageBody },
        { document: { kind: 'Invoice', name: `${data.invoiceNumber || 'Invoice'}.pdf`, meta: [data.dueDate ? `Due ${data.dueDate}` : ''], url: data.invoiceUrl, label: 'Open invoice' } },
        // Nothing paid yet: the total is what's left, so it's shown once.
        { rows: [['Billed to', data.clientName], ['Invoice total', data.balance && data.balance !== data.amount ? rupees(data.amount) : '']], sum: ['To pay', rupees(data.balance || data.amount)] },
    ],
    cta: data.invoiceUrl ? { label: 'View and pay invoice', url: data.invoiceUrl } : null,
    reason: 'Billing email from newbi.live.',
});
