import { campaignTop, hi } from './shared.js';

const COPY = {
    approved: { subject: 'Submission approved', title: 'Your submission is approved.', line: 'is approved. There is nothing else to do for this one.', mark: 'Approved' },
    rejected: { subject: 'Submission not approved', title: 'This one wasn’t approved.', line: "wasn't approved. The reason from the team is below.", mark: 'Not approved' },
    changes: { subject: 'Changes requested', title: 'A few changes, please.', line: 'needs a few changes before we can approve it. The notes from the team are below.', mark: 'Needs changes' },
};

/** data: { name, campaignTitle, taskTitle, status: 'approved'|'rejected'|'changes', feedback, campaignUrl, image, brandLogo } */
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
        blocks: [
            campaignTop(data, { title: data.taskTitle || 'Your submission', brand: data.campaignTitle, line: copy.mark }),
            data.feedback ? { bubble: data.feedback, from: 'The Newbi team' } : null,
            data.status === 'approved' ? { p: 'There’s nothing else to do for this one.' } : null,
            data.status === 'changes' ? { p: 'Make the changes, then resubmit from the same deliverable in the campaign.' } : null,
        ],
        cta: { label: 'Open campaign', url: data.campaignUrl || '/creator-dashboard' },
        reason: "You're getting this because you're part of a Newbi creator campaign.",
    };
};
