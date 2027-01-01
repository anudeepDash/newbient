/** data: { company (entertainment|media|marketing), subject, headerText, messageBody, agreementNumber, secondPartyName, projectName, effectiveDate, agreementUrl } */
export default (data = {}) => ({
    sender: 'legal',
    kind: 'transactional',
    look: 'client',
    client: data.secondPartyName || '',
    subject: data.subject || `Agreement${data.agreementNumber ? ` ${data.agreementNumber}` : ''} ready for review`,
    preheader: [data.agreementNumber, data.projectName].filter(Boolean).join(' · ') || 'Your agreement is ready to review and sign.',
    title: data.headerText || 'Your agreement is ready.',
    blocks: [
        { figure: { label: 'Agreement', big: data.projectName || data.agreementNumber || 'Ready to sign', line: data.effectiveDate ? `Effective ${data.effectiveDate}` : '' } },
        { html: data.messageBody },
        { rows: [['Agreement number', data.agreementNumber]] },
    ],
    cta: data.agreementUrl ? { label: 'Review and sign', url: data.agreementUrl } : null,
    reason: 'Sent by newbi.live.',
});
