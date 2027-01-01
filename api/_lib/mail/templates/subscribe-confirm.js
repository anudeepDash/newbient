/**
 * Double opt-in for someone who unsubscribed and signs up again.
 * data: { confirmUrl }
 */
export default (data = {}) => ({
    sender: 'official',
    kind: 'transactional',
    subject: 'Confirm your Newbi subscription',
    preheader: 'One tap to start getting our emails again.',
    before: 'Good to have you back.',
    title: 'Want our emails again?',
    word: 'emails',
    blocks: [
        { panel: { art: 'top-mail', big: 'One tap and you’re on', line: 'Nothing changes until you confirm' } },
        { p: 'You unsubscribed from our emails before, so we need you to confirm before we send you updates again.' },
        { note: 'If you didn’t sign up, ignore this email and nothing will change.' },
    ],
    cta: { label: 'Yes, subscribe me', url: data.confirmUrl },
    reason: 'You asked to subscribe to Newbi emails.',
});
