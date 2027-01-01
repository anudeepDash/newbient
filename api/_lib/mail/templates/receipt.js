/** Payout receipt. data: { company (entertainment|media|marketing), subject, headerText, messageBody, reference, receiverName, amount, date, paymentMode, verifyUrl } */
import { rupees } from './shared.js';

export default (data = {}) => ({
    sender: 'finance',
    kind: 'transactional',
    look: 'client',
    client: data.receiverName || '',
    subject: data.subject || `Payment receipt${data.reference ? ` ${data.reference}` : ''}`,
    preheader: [data.amount && `₹${data.amount}`, data.paymentMode, data.date].filter(Boolean).join(' · ') || 'Your payment receipt.',
    title: data.headerText || 'Your payment is sent.',
    blocks: [
        { figure: { label: data.amount ? 'We paid you' : 'Receipt', big: rupees(data.amount) || data.reference, line: data.date ? `on ${data.date}` : '' } },
        { html: data.messageBody },
        { rows: [['Method', data.paymentMode], ['Reference', data.reference]] },
    ],
    cta: data.verifyUrl ? { label: 'See the receipt', url: data.verifyUrl } : null,
    reason: 'Finance email from newbi.live.',
});
