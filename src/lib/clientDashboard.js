/*
 * Client dashboards: one place where a client follows the work Newbi does for them,
 * approves it and pays for it. Shared by the server (api/_lib/clientDashboard.js),
 * the client's page (src/pages/Client) and the admin (/admin/clients). Pure
 * functions only, and no browser-only imports.
 *
 *   client_workspaces/{id}
 *       name, type, sections, logo, intro, status ('active' | 'paused'), contact { name, phone, email }
 *       emails: [lowercased], people: [{ email, name, phone (WhatsApp, optional), approve, billing, addedAt, addedBy }], seen: { key: ISO }
 *       campaignIds, eventIds, invoiceIds, proposalIds, agreementIds: what is shared with them
 *       work: [{ id, title, status, due, note }], drives: [{ id, title, url, note }]
 *       settlements: [{ id, date, amount, reference, note }] (ticket money paid over to them)
 *   client_workspaces/{id}/creatives/{id}   graphics and videos with versions, approval and comments
 *   client_workspaces/{id}/reports/{id}     ad reports (adReports.js)
 *   client_workspaces/{id}/messages/{id}    the conversation with the team
 *
 * Browsers never read or write these (firestore.rules has no rule for them, so they
 * are denied): every call goes through the server, which checks the person each time.
 */
import { computeAvailability, isIssuedOrder, isTrip, orderItems, SOLD_STATUSES } from './ticketing.js';
import { round2, rupees } from './adReports.js';

export * from './adReports.js';

export const CLIENT_MAX_PEOPLE = 20;

/** Every section a dashboard can have, in no particular order. `always` ones can't be switched off. */
export const CLIENT_SECTIONS = {
    tickets: { label: 'Ticket sales', hint: 'Live sales, money and check-ins for their events' },
    ads: { label: 'Ads', hint: 'Ad reports in plain words' },
    creators: { label: 'Creators', hint: 'Who is working for them, and their posts' },
    creatives: { label: 'Creatives', hint: 'Graphics and videos to approve and download' },
    files: { label: 'Files', hint: 'Google Drive folders and links' },
    invoices: { label: 'Invoices', hint: 'See and pay invoices' },
    documents: { label: 'Documents', hint: 'Proposals and contracts to sign' },
    messages: { label: 'Messages', hint: 'Talk to the team', always: true },
};

/** Each kind of client: the sections they start with, in the order they matter to them. */
export const CLIENT_TYPES = {
    ticketing: {
        label: 'Ticketing', hint: 'Event organisers: sales come first',
        sections: ['tickets', 'ads', 'creatives', 'invoices', 'documents', 'messages'],
    },
    creators: {
        label: 'Creator campaign', hint: 'Brands working with creators',
        sections: ['creators', 'creatives', 'ads', 'invoices', 'documents', 'messages'],
    },
    ads: {
        label: 'Ads', hint: 'Brands we run ads for',
        sections: ['ads', 'creatives', 'invoices', 'documents', 'messages'],
    },
    media: {
        label: 'Content & media', hint: 'Shoots, edits and design work',
        sections: ['creatives', 'files', 'invoices', 'documents', 'messages'],
    },
    full: {
        label: 'Full service', hint: 'Everything in one place',
        sections: ['tickets', 'ads', 'creators', 'creatives', 'files', 'invoices', 'documents', 'messages'],
    },
};
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));
export const clientType = (type) => (has(CLIENT_TYPES, type) ? type : 'full');
export const cleanSections = (list) => (Array.isArray(list) ? list : []).filter(s => has(CLIENT_SECTIONS, s));

/** The sections a workspace shows, in its type's order; extra ones the team added come before the money ones. */
export const sectionsOf = (workspace) => {
    const base = CLIENT_TYPES[clientType(workspace?.type)].sections;
    const chosen = Array.isArray(workspace?.sections) ? cleanSections(workspace.sections) : base;
    const on = new Set([...chosen, ...Object.keys(CLIENT_SECTIONS).filter(s => CLIENT_SECTIONS[s].always)]);
    const tail = ['invoices', 'documents', 'messages'];
    const order = [
        ...base.filter(s => !tail.includes(s)),
        ...Object.keys(CLIENT_SECTIONS).filter(s => !base.includes(s) && !tail.includes(s)),
        ...tail,
    ];
    return order.filter(s => on.has(s));
};

export const WORK_STATUSES = {
    doing: { label: 'In progress', tone: 'blue' },
    next: { label: 'Up next', tone: 'gray' },
    done: { label: 'Done', tone: 'green' },
};

export const CREATIVE_STATUSES = {
    review: { label: 'Needs your approval', team: 'With the client', tone: 'amber' },
    changes: { label: 'Changes asked', team: 'Changes asked', tone: 'rose' },
    approved: { label: 'Approved', team: 'Approved', tone: 'green' },
};

export const latestVersion = (creative) => {
    const list = Array.isArray(creative?.versions) ? creative.versions : [];
    return list[list.length - 1] || null;
};

export const creativeKind = (type, name = '') => {
    const t = String(type || '').toLowerCase();
    const n = String(name || '').toLowerCase();
    if (t.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|svg)$/.test(n)) return 'image';
    if (t.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/.test(n)) return 'video';
    if (t === 'application/pdf' || /\.pdf$/.test(n)) return 'pdf';
    return 'file';
};

export const httpsLink = (v) => (/^https:\/\/[^\s"'<>]+$/i.test(String(v ?? '').trim()) ? String(v).trim().slice(0, 2000) : '');

/** The id of a Google Drive folder from its link, or ''. */
export const driveFolderId = (url) => {
    try {
        const u = new URL(String(url || ''));
        if (u.protocol !== 'https:' || u.hostname !== 'drive.google.com') return '';
        return (u.pathname.match(/\/folders\/([\w-]{10,})/) || [])[1] || '';
    } catch {
        return '';
    }
};

/* ── Ticket sales ── */

const istDay = (v) => {
    const ms = typeof v?.toMillis === 'function' ? v.toMillis() : (typeof v?.seconds === 'number' ? v.seconds * 1000 : Date.parse(v || ''));
    return Number.isFinite(ms) ? new Date(ms + 330 * 60000).toISOString().slice(0, 10) : '';
};

/** One event's sales as its organiser sees them. Counts and money only: never a buyer's name, phone or email. */
export const ticketSummary = (event, orders, now = new Date()) => {
    const availability = computeAvailability(event, orders, now);
    const tiers = Object.values(availability.tiers).map(t => ({
        name: String(t.name || 'Ticket'), price: Number(t.price) || 0, sold: t.sold, capacity: t.capacity, revenue: t.revenue, checkedIn: t.checkedIn,
    }));
    const days = new Map();
    let revenue = 0;
    let free = 0;
    let bookings = 0;
    (orders || []).filter(o => SOLD_STATUSES.includes(o.status)).forEach(o => {
        const count = orderItems(o).reduce((a, it) => a + it.count, 0) || 1;
        const amount = Number(o.totalAmount) || 0;
        revenue += amount;
        // Free tickets and coupons over 99% off are issued, not sold.
        if (!isTrip(event) && isIssuedOrder(o)) { free += count; return; }
        bookings += 1;
        const day = istDay(o.createdAt);
        if (!day) return;
        const cur = days.get(day) || { date: day, tickets: 0, amount: 0 };
        cur.tickets += count;
        cur.amount = round2(cur.amount + amount);
        days.set(day, cur);
    });
    const today = istDay(now.toISOString());
    const capacity = availability.total.capacity ?? (tiers.length && tiers.every(t => t.capacity !== null) ? tiers.reduce((a, t) => a + t.capacity, 0) : null);
    return {
        id: String(event?.id || ''),
        title: String(event?.title || 'Event'),
        date: String(event?.date || ''),
        venue: String(event?.location || event?.venue || ''),
        image: String(event?.image || event?.poster || ''),
        capacity,
        sold: availability.total.sold,
        waiting: Math.max(0, availability.total.held - availability.total.sold - availability.total.issued),
        free,
        bookings,
        revenue: round2(revenue),
        checkedIn: tiers.reduce((a, t) => a + t.checkedIn, 0),
        soldToday: days.get(today)?.tickets || 0,
        tiers,
        days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
};

/** Days with no sales filled in with zero, so a chart's time axis is honest. At most the last `max` days. */
export const fillDays = (days, key, max = 30) => {
    if (!days?.length) return [];
    const byDate = new Map(days.map(d => [d.date, d]));
    const last = Date.parse(`${days[days.length - 1].date}T00:00:00Z`);
    const first = Math.max(Date.parse(`${days[0].date}T00:00:00Z`), last - (max - 1) * 86400000);
    const out = [];
    for (let t = first; t <= last; t += 86400000) {
        const date = new Date(t).toISOString().slice(0, 10);
        out.push({ date, value: Number(byDate.get(date)?.[key]) || 0 });
    }
    return out;
};

/**
 * The client's menu: at most five places. Each holds one or more sections, whose addresses stay as they are,
 * so links in emails keep working.
 */
const MENU = [
    { id: 'results', label: 'Results', sections: ['tickets', 'ads'] },
    { id: 'work', label: 'Work', sections: ['creatives', 'creators', 'files'] },
    { id: 'billing', label: 'Billing', sections: ['invoices', 'documents'] },
    { id: 'chat', label: 'Chat', sections: ['messages'] },
];
/** → [{ id, label, sections }], only the places this client has. */
export const clientMenu = (sections) => MENU
    .map(m => ({ ...m, sections: (sections || []).filter(s => m.sections.includes(s)) }))
    .filter(m => m.sections.length);

/* ── What happened lately ── */

/** The newest things on the dashboard: [{ id, kind, title, hint, at, section, open }], newest first. */
export const clientUpdates = (view, max = 6) => {
    const out = [];
    const add = (kind, id, title, hint, at, section, open = '') => { if (at) out.push({ id: `${kind}-${id}`, kind, title, hint, at: String(at), section, open }); };
    (view?.reports || []).forEach(r => add('ads', r.id, 'New ads report', r.title, r.createdAt, 'ads', `report=${r.id}`));
    (view?.creatives || []).forEach(c => {
        const n = latestVersion(c)?.n || 1;
        const title = c.status === 'approved' ? 'Creative approved' : c.status === 'changes' ? 'You asked for changes' : n > 1 ? `Version ${n} added` : 'New creative';
        add('creatives', c.id, title, c.title, c.updatedAt, 'creatives', `open=${c.id}`);
    });
    (view?.invoices || []).forEach(i => add('billing', i.id, `Invoice ${i.number}`, i.due > 0 ? `${rupees(i.due)} to pay` : 'Paid', i.issued, 'invoices'));
    (view?.documents || []).forEach(d => add(d.kind === 'agreement' ? 'sign' : 'proposal', d.id, d.kind === 'agreement' ? 'Contract' : 'Proposal', d.title, d.date, 'documents'));
    const last = [...(view?.messages || [])].reverse().find(m => m.from === 'team');
    if (last) add('chat', last.id, 'Message from Newbi', last.text, last.at, 'messages');
    return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, max);
};

/* ── What needs the client ── */

/** The things waiting on the client, most pressing first: [{ id, kind, title, hint, section, urgent }]. */
export const clientTodos = (view) => {
    const out = [];
    const me = view?.me || {};
    (view?.invoices || []).filter(i => i.due > 0 && i.state !== 'verifying').forEach(i => out.push({
        id: `invoice-${i.id}`, kind: 'invoice', title: `Pay ${rupees(i.due)}`, hint: `Invoice ${i.number}${i.state === 'overdue' ? ' is overdue' : ''}`, section: 'invoices', urgent: i.state === 'overdue',
    }));
    (view?.documents || []).filter(d => d.needsYou).forEach(d => out.push({
        id: `doc-${d.id}`, kind: d.kind === 'agreement' ? 'contract' : 'proposal', title: d.kind === 'agreement' ? 'Sign the contract' : 'Reply to the proposal', hint: d.title, section: 'documents', urgent: false,
    }));
    if (me.approve) {
        const waiting = (view?.creatives || []).filter(c => c.status === 'review');
        if (waiting.length) out.push({ id: 'creatives', kind: 'creative', title: `Approve ${waiting.length} ${waiting.length === 1 ? 'creative' : 'creatives'}`, hint: waiting.slice(0, 2).map(c => c.title).join(', ') + (waiting.length > 2 ? ` and ${waiting.length - 2} more` : ''), section: 'creatives', urgent: false });
        (view?.campaigns || []).filter(c => c.open).forEach(c => {
            const n = c.creators.reduce((a, p) => a + Object.values(p.work).filter(w => w.status === 'submitted').length, 0);
            if (n) out.push({ id: `posts-${c.id}`, kind: 'post', title: `Review ${n} creator ${n === 1 ? 'post' : 'posts'}`, hint: c.title, section: 'creators', urgent: false });
        });
    }
    return out.sort((a, b) => Number(b.urgent) - Number(a.urgent));
};
