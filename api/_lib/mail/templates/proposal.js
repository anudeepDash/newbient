/** data: { company (entertainment|media|marketing), subject, headerText, messageBody, proposalNumber, clientName, projectName, validUntil, amount, proposalUrl } */
import { rupees } from './shared.js';

export default (data = {}) => ({
    sender: 'partnerships',
    kind: 'transactional',
    look: 'paper',
    subject: data.subject || `Proposal${data.projectName ? `: ${data.projectName}` : ''} from Newbi`,
    preheader: [data.proposalNumber, data.projectName].filter(Boolean).join(' · ') || 'Your proposal is ready to review.',
    client: 'Proposal',
    title: data.headerText || 'Your proposal is ready',
    blocks: [
        { html: data.messageBody },
        { document: { kind: 'Proposal', name: data.projectName || `${data.proposalNumber || 'Proposal'}.pdf`, meta: [data.projectName ? data.proposalNumber : ''], url: data.proposalUrl, label: 'Open proposal' } },
        { rows: [['Made for', data.clientName], ['Valid until', data.validUntil]], sum: ['Value', rupees(data.amount)] },
    ],
    cta: data.proposalUrl ? { label: 'Review proposal', url: data.proposalUrl } : null,
    reason: 'Sent by newbi.live.',
});
