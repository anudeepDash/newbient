/**
 * To a client's people, about their dashboard (api/_lib/clientDashboard.js).
 *   data: { kind: 'invite' | 'approval' | 'report' | 'message' | 'invoice', client, url, items: [titles], text }
 */
const list = (items) => (items || []).filter(Boolean).slice(0, 8);

const KINDS = {
    invite: (d) => ({
        subject: `Your ${d.client} dashboard is ready`,
        preheader: 'Follow the work, approve it and pay invoices in one place.',
        title: 'Your dashboard is ready',
        blocks: [
            { p: `The Newbi team has set up a dashboard for ${d.client}. It has everything we are doing for you, and anything waiting on you is at the top.` },
            { p: 'Sign in with this email address. Google sign-in works too.' },
            { note: 'If you weren’t expecting this, reply and let us know.' },
        ],
        label: 'Open your dashboard',
    }),
    approval: (d) => ({
        subject: list(d.items).length === 1 ? `For your approval: ${d.items[0]}` : `${d.items?.length || 'New'} creatives for your approval`,
        preheader: 'Approve them or ask for changes.',
        title: 'Ready for your approval',
        blocks: [{ p: `New work for ${d.client} is waiting for your approval:` }, { list: list(d.items) }],
        label: 'Review and approve',
    }),
    report: (d) => ({
        subject: `New ads report: ${d.items?.[0] || d.client}`,
        preheader: 'How your ads did, in plain words.',
        title: 'Your ads report is in',
        blocks: list(d.text).length ? [{ list: list(d.text) }] : [{ p: `A new ads report for ${d.client} is on your dashboard.` }],
        label: 'See the full report',
    }),
    message: (d) => ({
        subject: `New message about ${d.client}`,
        preheader: 'The Newbi team wrote to you.',
        title: 'New message from Newbi',
        blocks: [{ p: String(d.text || '').slice(0, 1500) }],
        label: 'Reply on your dashboard',
    }),
    invoice: (d) => ({
        subject: list(d.items).length === 1 ? `Invoice ${d.items[0]} from Newbi` : 'New invoices from Newbi',
        preheader: 'See it and pay online.',
        title: 'You have a new invoice',
        blocks: [{ p: `Added to the ${d.client} dashboard:` }, { list: list(d.items).map(n => `Invoice ${n}`) }],
        label: 'See and pay',
    }),
};

export default (data = {}) => {
    const d = { ...data, client: data.client || 'your company' };
    const { label, ...mail } = (KINDS[d.kind] || KINDS.invite)(d);
    return {
        sender: 'official',
        kind: 'transactional',
        eyebrow: d.client,
        ...mail,
        cta: { label, url: d.url || '/client' },
        reason: `You have access to the ${d.client} dashboard on Newbi.`,
    };
};
