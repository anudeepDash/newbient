import { hi, top } from './shared.js';

const COPY = {
    approved: { subject: 'Submission approved', title: 'Your submission is approved.', word: 'approved', art: 'top-approved', line: 'is approved. There is nothing else to do for this one.', mark: 'Approved' },
    rejected: { subject: 'Submission not approved', title: 'This one wasn’t approved.', art: 'top-changes', line: "wasn't approved. The reason from the team is below.", mark: 'Not approved' },
    changes: { subject: 'Changes requested', title: 'A few changes, please.', word: 'changes', art: 'top-changes', line: 'needs a few changes before we can approve it. The notes from the team are below.', mark: 'Needs changes' },
};

/** data: { name, campaignTitle, taskTitle, status: 'approved'|'rejected'|'changes', feedback, campaignUrl, image } */
export default (data = {}) => {
    const copy = COPY[data.status] || COPY.changes;
    const what = data.taskTitle ? `Your submission for "${data.taskTitle}"` : 'Your submission';
    return {
        sender: 'creators',
        kind: 'transactional',
        subject: `${copy.subject}${data.campaignTitle ? `: ${data.campaignTitle}` : ''}`,
        preheader: `${what} ${copy.line}`,
        client: 'Creators',
        before: hi(data.name),
        title: copy.title,
        word: copy.word,
        blocks: [
            { panel: { ...top(data.image, data.campaignTitle, copy.art), label: data.campaignTitle, big: data.taskTitle || 'Your submission', line: copy.mark } },
            data.feedback ? { bubble: data.feedback, from: 'The Newbi team' } : null,
            data.status === 'approved' ? { p: 'There’s nothing else to do for this one.' } : null,
            data.status === 'changes' ? { p: 'Make the changes, then resubmit from the same deliverable in the campaign.' } : null,
        ],
        cta: { label: 'Open campaign', url: data.campaignUrl || '/creator-dashboard' },
        reason: "You're getting this because you're part of a Newbi creator campaign.",
    };
};
