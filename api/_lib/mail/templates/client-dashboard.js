import { firstName, isPresent } from '../layout.js';

/**
 * To a client's people, about their dashboard (api/_lib/clientDashboard.js).
 *   data: { kind: 'invite' | 'approval' | 'report' | 'message' | 'invoice', client, name, url, items: [titles], text,
 *           logo   their logo, at the top across from ours
 *           sections: [{ label, hint }], contact: { name, phone }         invite
 *           creatives: [{ title, image, version, group, caption, due }]         approval (the first six)
 *           report: { from, to, note, main: { value, label, cost }, days: [numbers], stats: [{ label, value }], more: [sentences], files: [names] }   report
 *           invoices: [{ number, title, total, due, partPaid, dueDate, payOnline }], dueTotal }   invoice
 */
const list = (items) => (Array.isArray(items) ? items : []).filter(Boolean);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayParts = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m && MONTHS[m[2] - 1] ? { y: m[1], m: MONTHS[m[2] - 1], d: Number(m[3]) } : null; };
const dayText = (iso) => { const p = dayParts(iso); return p ? `${p.d} ${p.m} ${p.y}` : ''; };
/** 1 to 7 Dec 2026, leaving out what both ends share. */
const period = (from, to) => {
    const a = dayParts(from);
    const b = dayParts(to);
    if (!a || !b) return dayText(from) || dayText(to);
    if (from === to) return dayText(to);
    const start = a.y !== b.y ? `${a.d} ${a.m} ${a.y}` : a.m !== b.m ? `${a.d} ${a.m}` : `${a.d}`;
    return `${start} to ${dayText(to)}`;
};

const tagOf = (c) => [c.version > 1 ? `Version ${c.version}` : '', c.group, dayText(c.due) ? `approve by ${dayText(c.due)}` : ''].filter(Boolean).map((t, i) => (i ? t : t.charAt(0).toUpperCase() + t.slice(1))).join(' · ');

const KINDS = {
    invite: (d) => ({
        subject: `Your ${d.client} dashboard is ready`,
        preheader: 'Follow the work, approve it and get updates in one place.',
        title: 'Your dashboard is ready.',
        blocks: [
            { figure: { label: 'Made for', big: d.client } },
            { p: 'Everything we’re doing for you, in one place. Anything waiting on you is at the top.' },
            { title: 'What’s inside', lines: list(d.sections).filter(s => s.label !== 'Messages').map(s => [s.label, s.hint]) },
            isPresent(d.contact?.name) ? { title: 'Who to ask', rows: [[d.contact.name, d.contact.phone || 'Your contact at Newbi']] } : null,
            { note: 'Sign in with the email address this was sent to. Google sign-in works too. If you weren’t expecting this, reply and let us know.' },
        ],
        label: 'Open your dashboard',
    }),
    approval: (d) => {
        const items = list(d.items);
        const creatives = list(d.creatives);
        const one = items.length === 1;
        const more = items.length - creatives.length;
        return {
            subject: one ? `For your approval: ${items[0]}` : `${items.length || 'New'} creatives for your approval`,
            preheader: 'Approve, or tell us what to change.',
            title: one ? 'This one needs your yes.' : `${items.length || 'New'} creatives need your yes.`,
            blocks: [
                { url: d.url, pics: creatives.length ? creatives.map(c => ({ title: c.title, image: c.image, tag: tagOf(c), text: c.caption })) : items.slice(0, 6).map(title => ({ title })) },
                creatives.length && more > 0 ? { note: `And ${more} more on your dashboard.` } : null,
                { p: 'Happy with it? Approve it. If not, tell us what to change.' },
            ],
            label: 'Review and approve',
        };
    },
    report: (d) => {
        const r = d.report || {};
        const main = r.main || null;
        const when = period(r.from, r.to);
        return {
            subject: `New ads report: ${list(d.items)[0] || d.client}`,
            preheader: list(d.text)[0] || 'How your ads did, in plain words.',
            title: 'Your ads report is in.',
            blocks: [
                main ? {
                    figure: {
                        label: when, big: `${main.value} ${main.label}`, line: main.cost ? `${main.cost} each` : '',
                        bars: r.days, barsNote: 'Day by day. The best day is green.',
                    },
                } : null,
                { rows: list(r.stats).map(s => [s.label, s.value]) },
                ...list(r.more).map(p => ({ p })),
                isPresent(r.note) ? { bubble: r.note, from: 'The Newbi team' } : null,
                main ? null : { p: list(d.text).join(' ') },
                list(r.files).length ? { title: 'To download', rows: list(r.files).map(name => [name, 'On your dashboard']) } : null,
            ],
            label: 'See the full report',
        };
    },
    message: (d) => ({
        subject: `New message about ${d.client}`,
        preheader: String(d.text || '').replace(/\s+/g, ' ').slice(0, 120) || 'The Newbi team wrote to you.',
        title: 'We sent you a message.',
        blocks: [
            { bubble: String(d.text || '').slice(0, 1500), from: 'The Newbi team' },
        ],
        label: 'Reply on your dashboard',
    }),
    invoice: (d) => {
        const items = list(d.items);
        const invoices = list(d.invoices);
        const one = items.length === 1;
        const first = one ? invoices[0] : null;
        const pay = invoices.length ? invoices.some(i => i.payOnline) : true;
        return {
            subject: one ? `Invoice ${items[0]} from Newbi` : 'New invoices from Newbi',
            preheader: first?.due ? `${first.due} to pay${dayText(first.dueDate) ? ` by ${dayText(first.dueDate)}` : ''}.` : 'See what’s due and when.',
            title: one ? 'Your invoice is ready' : `${items.length} new invoices`,
            blocks: [
                first ? { document: { kind: first.title || 'Invoice', name: `${first.number}.pdf`, meta: [!first.due ? 'Paid in full' : dayText(first.dueDate) ? `Due ${dayText(first.dueDate)}` : ''], url: d.url, label: 'Open invoice' } } : null,
                first ? { rows: [['Billed to', d.client], ['Invoice total', first.partPaid ? first.total : '']], sum: first.due ? ['To pay', first.due] : ['Paid', first.total] } : null,
                !first && invoices.length ? { figure: { label: d.dueTotal ? 'To pay in all' : 'New', big: d.dueTotal || `${invoices.length} invoices` } } : null,
                !first ? { rows: (invoices.length ? invoices.slice(0, 8) : items.slice(0, 8).map(number => ({ number, due: 'See it on your dashboard' }))).map(i => [i.number, [i.due || 'Paid', i.due && dayText(i.dueDate) ? `by ${dayText(i.dueDate)}` : ''].filter(Boolean).join(' ')]) } : null,
            ],
            label: pay ? 'See and pay' : one ? 'See the invoice' : 'See the invoices',
        };
    },
};

export default (data = {}) => {
    const d = { ...data, client: data.client || 'your company' };
    const { label, ...mail } = (Object.hasOwn(KINDS, d.kind) ? KINDS[d.kind] : KINDS.invite)(d);
    return {
        sender: 'official',
        kind: 'transactional',
        look: d.kind === 'invoice' ? 'paper' : 'client',
        // The invite says the name big, so only their logo sits at the top.
        client: d.kind === 'invite' ? '' : d.client,
        logo: d.logo,
        before: isPresent(d.name) ? `Hi ${firstName(d.name)}.` : '',
        ...mail,
        cta: { label, url: d.url || '/client' },
        reason: `You have access to the ${d.client} dashboard on Newbi.`,
    };
};
