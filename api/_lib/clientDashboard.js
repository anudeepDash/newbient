/**
 * Client dashboards: what a client sees, approves and pays, and the team's side of
 * it. The data shape and rules are in src/lib/clientDashboard.js. Served by
 * api/creator-join.js (the project is at Vercel's function limit), all POST:
 *
 * Anyone with the link, before signing in:
 *   client-door            { id }                                  the name and logo for the sign-in page, nothing else
 * The client, signed in with an email the team added (verified, or Google):
 *   client-list            {}                                      the dashboards they can open
 *   client-view            { id }                                  everything on one
 *   client-decide          { id, creativeId, version, decision, note }   approve a creative or ask for changes
 *   client-comment         { id, creativeId, text }
 *   client-message         { id, text }
 *   client-review-posts    { id, campaignId, reviews }             approve creator posts (as campaignPocs.js)
 * The team (CLIENT_WORK_ROLES; managers and finance for some parts, see roles.js):
 *   client-admin-list      {}
 *   client-admin-get       { id }                                  settings, people, creatives, reports, messages
 *   client-admin-options   {}                                      what can be shared: campaigns, events, invoices…
 *   client-admin-create    { name, type }
 *   client-admin-save      { id, patch, tell }
 *   client-admin-delete    { id }
 *   client-admin-people    { id, op: add | update | remove, email, name, phone, approve, billing }
 *   client-admin-creative  { id, op: add | version | edit | delete, … }
 *   client-admin-report    { id, op: save | delete, report, tell }
 * client-view, client-comment and client-message also work for the team (a preview, and their replies).
 *
 * Paying an invoice, signing a contract and answering a proposal stay in sharedDocs.js.
 * Every call checks the person against the dashboard again, so removing someone or
 * pausing it takes effect on their next click.
 */
import crypto from 'node:crypto';
import { getDb, nowIso, SITE_URL } from './db.js';
import { sendTransactional } from './mail/send.js';
import { textClient } from './clientWhatsApp.js';
import { toE164 } from './whatsapp.js';
import { staffRoleOf } from './mailing.js';
import { invoiceDue } from './sharedDocs.js';
import { loadCreators, loadAppRecords, reviewPosts } from './campaignPocs.js';
import { pocEmail, isPocEmail, pocAccessOpen, buildPocView, campaignStatusKey } from '../../src/lib/campaignPoc.js';
import { CLIENT_WORK_ROLES, CLIENT_MANAGER_ROLES, FINANCE_ROLES } from '../../src/constants/roles.js';
import { invoiceState, invoiceAmounts, invoiceTotal } from '../../src/lib/invoicing.js';
import { proposalState, proposalValue, PROPOSAL_STATE_LABEL, PROPOSAL_STATUS } from '../../src/lib/proposals.js';
import { contractState, contractTitle, contractParty, contractValue, CONTRACT_STATE_LABEL, CONTRACT_STATUS } from '../../src/lib/contracts.js';
import { isTrip } from '../../src/lib/ticketing.js';
import { eventOrders, hasSeatLimit, issuedLines } from './eventSeats.js';
import {
    cleanSections, CLIENT_MAX_PEOPLE, WORK_STATUSES, AD_PLATFORMS, clientType, CLIENT_TYPES, sectionsOf, latestVersion, creativeKind,
    httpsLink, cleanAdRows, cleanBreakdowns, cleanExtras, hasAdNumbers, adGoals, ticketSummary, explainAds, adTotals, adsByDay, resultWord, rupees, countWords, CLIENT_SECTIONS,
} from '../../src/lib/clientDashboard.js';

export const CLIENT_ACTIONS = new Set([
    'client-door',
    'client-list', 'client-view', 'client-decide', 'client-comment', 'client-message', 'client-review-posts',
    'client-admin-list', 'client-admin-get', 'client-admin-options', 'client-admin-create', 'client-admin-save', 'client-admin-delete',
    'client-admin-people', 'client-admin-creative', 'client-admin-report',
]);

const COLLECTION = 'client_workspaces';
const TEAM_NAME = 'Newbi team';

class ClientError extends Error {
    constructor(status, code, message, field = null) { super(message); Object.assign(this, { status, code, field }); }
}
const bad = (message, field) => new ClientError(400, 'bad_request', message, field);

const str = (v, max = 300) => String(v ?? '').trim().slice(0, max);
const idOk = (v) => /^[\w-]{1,128}$/.test(String(v || ''));
const ids = (v, max = 100) => Array.from(new Set((Array.isArray(v) ? v : []).map(String).filter(idOk))).slice(0, max);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
const iso = (v) => {
    const ms = typeof v?.toMillis === 'function' ? v.toMillis() : (typeof v?.seconds === 'number' ? v.seconds * 1000 : Date.parse(v || ''));
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};
const newId = () => crypto.randomBytes(9).toString('hex');
const seenKey = (email) => Buffer.from(email).toString('hex');
const dashboardUrl = (id, section = '') => `${SITE_URL}/client/${id}${section ? `/${section}` : ''}`;

/* The email is theirs: verified, or vouched for by Google (same rule as firestore.rules). */
const trustedEmail = (token) => {
    const email = pocEmail(token?.email);
    return email && (token.email_verified === true || token.firebase?.sign_in_provider === 'google.com') ? email : '';
};

/* ── Who is asking ── */

const callerOf = async (db, token) => {
    if (!token) throw new ClientError(401, 'signed_out', 'Please sign in to continue.');
    const email = trustedEmail(token);
    if (!email) throw new ClientError(403, 'unverified', 'Verify your email address (or sign in with Google), then try again.');
    const role = await staffRoleOf(token, db);
    return { email, role, team: CLIENT_WORK_ROLES.includes(role), manager: CLIENT_MANAGER_ROLES.includes(role), finance: FINANCE_ROLES.includes(role) };
};

const refOf = (db, id) => {
    if (!idOk(id)) throw bad('Missing dashboard.');
    return db.collection(COLLECTION).doc(String(id));
};

/** The dashboard and what this person may do on it. `clientOnly`: something only the client does, not the team. */
const open = async (db, caller, id, { clientOnly = false } = {}) => {
    const ref = refOf(db, id);
    const snap = await ref.get();
    const w = snap.exists ? snap.data() : null;
    const person = (w?.people || []).find(p => pocEmail(p.email) === caller.email) || null;
    if (!w || (!person && !caller.team)) throw new ClientError(403, 'no_access', 'You don’t have access to this dashboard. Ask the Newbi team if you think you should.');
    if (person && !caller.team && w.status === 'paused') throw new ClientError(403, 'paused', 'This dashboard is closed for now. Ask the Newbi team if you need it.');
    if (clientOnly && !person) throw new ClientError(403, 'preview', 'This is a preview. Only the client can do this.');
    const me = person
        ? { email: caller.email, name: person.name || '', approve: person.approve !== false, billing: person.billing !== false, preview: false }
        : { email: caller.email, name: '', approve: true, billing: caller.finance, preview: true };
    return { ref, w: { id: ref.id, ...w }, me };
};

const requireTeam = (caller) => { if (!caller.team) throw new ClientError(403, 'no_access', 'Only the Newbi team can do this.'); };
const requireManager = (caller) => { if (!caller.manager) throw new ClientError(403, 'no_access', 'Only founders, super admins and developers can do this.'); };

/* ── What the client sees ── */

const getMany = async (db, collection, list) => {
    const wanted = ids(list);
    if (!wanted.length) return [];
    return (await db.getAll(...wanted.map(id => db.collection(collection).doc(id)))).filter(s => s.exists).map(s => ({ ...s.data(), id: s.id }));
};
const listOf = async (ref, name) => (await ref.collection(name).get()).docs.map(d => ({ ...d.data(), id: d.id }));

// Reading every order of a big show on each visit is slow and costs reads: keep the counts for a minute.
const salesCache = new Map();
export const clearSalesCache = () => salesCache.clear();
const salesOf = async (db, event) => {
    const hit = salesCache.get(event.id);
    if (hit && hit.until > Date.now()) return hit.value;
    // Tickets sent from campaigns and on ticket sheets take seats too, so what's left matches Ticket sales.
    const [orders, issued] = await Promise.all([eventOrders(db, event.id), hasSeatLimit(event) ? issuedLines(db, event.id) : []]);
    const value = ticketSummary(event, orders, new Date(), issued);
    if (salesCache.size > 200) salesCache.clear();
    salesCache.set(event.id, { value, until: Date.now() + 60000 });
    return value;
};

/* Selected creators and their posts. Applicants who weren't picked, test posts and contact details stay out. */
const campaignView = async (db, campaign, email) => {
    const records = await loadAppRecords(db, campaign.id);
    const [creators, poc] = await Promise.all([loadCreators(db, campaign.id, campaign, records), db.collection('campaign_pocs').doc(campaign.id).get()]);
    const view = buildPocView(campaign.id, campaign, creators, records);
    return {
        id: campaign.id,
        title: view.campaign.title,
        image: view.campaign.thumbnail,
        status: view.campaign.status,
        open: pocAccessOpen(campaign),
        // They were also given the campaign's own review page, where applicants are picked.
        canPick: pocAccessOpen(campaign) && Boolean(poc.exists && (poc.data().emails || []).map(pocEmail).includes(email)),
        applied: view.entries.filter(e => e.applied).length,
        tasks: view.campaign.tasks.map(t => ({ id: t.id, title: t.title, platform: t.platform, deadline: t.deadline })),
        creators: view.entries
            .map(e => ({ ...e, work: Object.fromEntries(Object.entries(e.work).filter(([, w]) => !w.test)) }))
            .filter(e => e.shortlisted || Object.keys(e.work).length)
            .map(e => ({ key: e.key, name: e.name, instagram: e.instagram, followers: e.followers, city: e.city, niches: e.niches, photo: e.photo, work: e.work }))
            .sort((a, b) => b.followers - a.followers),
    };
};

const invoiceView = (inv) => {
    const total = Array.isArray(inv.items) && inv.items.length ? invoiceAmounts(inv).total : invoiceTotal(inv);
    const due = invoiceDue(inv);
    return {
        id: inv.id,
        number: str(inv.invoiceNumber || inv.id, 60),
        title: str(inv.campaignName || inv.projectName || inv.items?.[0]?.description || inv.items?.[0]?.name, 160),
        issued: str(inv.issueDate || inv.invoiceDate, 10),
        dueDate: str(inv.dueDate, 10),
        total,
        due,
        paid: Math.max(0, Math.round((total - due) * 100) / 100),
        state: invoiceState(inv),
        payOnline: inv.onlinePayment !== false,
    };
};

const documentViews = (proposals, agreements) => [
    ...agreements.filter(a => a.status !== CONTRACT_STATUS.DRAFT).map(a => ({
        id: a.id, kind: 'agreement', title: str(contractTitle(a) || contractParty(a) || 'Contract', 160), number: str(a.agreementNumber, 60),
        value: contractValue(a), date: iso(a.createdAt), ...CONTRACT_STATE_LABEL[contractState(a)], needsYou: a.status !== CONTRACT_STATUS.EXECUTED, url: `/agreement/${a.id}`,
    })),
    ...proposals.filter(p => p.status !== PROPOSAL_STATUS.DRAFT).map(p => {
        const state = proposalState(p);
        return {
            id: p.id, kind: 'proposal', title: str(p.campaignName || p.proposalTitle || p.clientName || 'Proposal', 160), number: str(p.proposalNumber, 60),
            value: proposalValue(p), date: iso(p.createdAt), ...PROPOSAL_STATE_LABEL[state], needsYou: ['sent', 'viewed'].includes(state), url: `/proposal/${p.id}`,
        };
    }),
];

const personLabel = (w, email) => {
    const p = (w.people || []).find(x => pocEmail(x.email) === email);
    return p?.name || email;
};

/* Comments and messages name the client's people; the team is always "Newbi team". */
const sayView = (m) => ({ id: str(m.id, 40), from: m.from === 'client' ? 'client' : 'team', name: m.from === 'client' ? str(m.name, 160) : TEAM_NAME, text: str(m.text, 4000), at: m.at || null });

const creativeView = (c) => ({
    id: c.id,
    title: str(c.title, 160),
    group: str(c.group, 80),
    caption: str(c.caption, 3000),
    due: str(c.due, 10),
    status: ['approved', 'changes'].includes(c.status) ? c.status : 'review',
    decidedAt: c.decidedAt || null,
    decidedBy: str(c.decidedBy, 160),
    updatedAt: c.updatedAt || c.createdAt || null,
    versions: (c.versions || []).map(v => ({ n: v.n, url: httpsLink(v.url), preview: httpsLink(v.preview), name: str(v.name, 160), kind: v.kind, size: Number(v.size) || 0, at: v.at || null })),
    comments: (c.comments || []).map(sayView),
});

const reportView = (r) => ({
    id: r.id, title: str(r.title, 160), platform: r.platform, from: r.from || '', to: r.to || '', resultLabel: str(r.resultLabel, 40),
    reach: Number(r.reach) || 0, note: str(r.note, 3000), next: str(r.next, 3000), link: httpsLink(r.link), rows: r.rows || [], createdAt: r.createdAt || null,
    breakdowns: r.breakdowns || {}, extras: r.extras || {},
    files: (r.files || []).map(f => ({ id: str(f.id, 40), url: httpsLink(f.url), name: str(f.name, 160), type: str(f.type, 100), size: Number(f.size) || 0 })),
});
const MAX_REPORT_FILES = 5;
const cleanReportFiles = (v) => (Array.isArray(v) ? v : []).slice(0, MAX_REPORT_FILES).map(f => {
    const url = httpsLink(f?.url);
    if (!url) throw bad('A report file didn’t upload. Remove it and add it again.', 'files');
    return { id: idOk(f.id) ? String(f.id).slice(0, 40) : newId(), url, name: str(f.name, 160) || 'Report', type: str(f.type, 100), size: Math.max(0, Number(f.size) || 0) };
});

const newestFirst = (key) => (a, b) => String(b[key] || '').localeCompare(String(a[key] || ''));

const buildView = async (db, { ref, w, me }) => {
    const sections = sectionsOf(w).filter(s => me.billing || !['invoices', 'documents'].includes(s));
    const has = (s) => sections.includes(s);
    const none = Promise.resolve([]);
    const [events, reports, campaigns, creatives, invoices, proposals, agreements, messages] = await Promise.all([
        has('tickets') ? getMany(db, 'upcoming_events', w.eventIds) : none,
        has('ads') ? listOf(ref, 'reports') : none,
        has('creators') ? getMany(db, 'campaigns', w.campaignIds) : none,
        has('creatives') ? listOf(ref, 'creatives') : none,
        has('invoices') ? getMany(db, 'invoices', w.invoiceIds) : none,
        has('documents') ? getMany(db, 'proposals', w.proposalIds) : none,
        has('documents') ? getMany(db, 'agreements', w.agreementIds) : none,
        listOf(ref, 'messages'),
    ]);
    const [tickets, camps] = await Promise.all([
        Promise.all(events.map(e => salesOf(db, e))),
        Promise.all(campaigns.map(c => campaignView(db, c, me.email))),
    ]);
    return {
        id: w.id,
        name: str(w.name, 120),
        type: clientType(w.type),
        logo: httpsLink(w.logo),
        intro: str(w.intro, 600),
        contact: { name: str(w.contact?.name, 80), phone: str(w.contact?.phone, 20), email: str(w.contact?.email, 200) },
        sections,
        me,
        work: w.work || [],
        tickets: tickets.sort((a, b) => a.date.localeCompare(b.date)),
        // Money paid over from ticket sales is for the people who see billing.
        settlements: me.billing && has('tickets') ? [...(w.settlements || [])].sort(newestFirst('date')) : [],
        reports: reports.map(reportView).sort(newestFirst('to')),
        campaigns: camps,
        creatives: creatives.map(creativeView).sort(newestFirst('updatedAt')),
        drives: has('files') ? (w.drives || []) : [],
        invoices: invoices.map(invoiceView).sort(newestFirst('issued')),
        documents: documentViews(proposals, agreements).sort(newestFirst('date')),
        messages: messages.map(sayView).sort((a, b) => String(a.at).localeCompare(String(b.at))),
    };
};

/* ── Telling people ── */

const tellTeam = async (db, w, title, content, section = '') => {
    try {
        const snap = await db.collection('admins').where('role', 'in', CLIENT_WORK_ROLES).get();
        const uids = [...new Set(snap.docs.map(d => d.data().uid).filter(Boolean))];
        await Promise.all(uids.map(uid => db.collection('notifications').add({
            userId: uid, type: 'message', title, content: str(content, 300), link: `/admin/clients/${w.id}${section ? `?tab=${section}` : ''}`, image: '', isRead: false, createdAt: nowIso(),
        })));
    } catch (err) {
        console.warn('[client-dashboard] team notice failed:', err.message);
    }
};

/* What the emails show, besides words (mail/templates/client-dashboard.js). Nothing here the dashboard itself doesn't show them. */
const creativeMail = (c) => {
    const v = latestVersion(c);
    const image = httpsLink(v?.preview) || (v?.kind === 'image' && !/\.svg(\?|$)/i.test(v.url) ? httpsLink(v.url) : '');
    return { title: str(c.title, 160), image, version: Number(v?.n) || 1, group: str(c.group, 80), caption: str(c.caption, 400), due: str(c.due, 10) };
};
const invoiceMail = (inv) => {
    const { number, title, total, due, dueDate, payOnline } = invoiceView(inv);
    return { number, title, total: rupees(total), due: due > 0 ? rupees(due) : '', partPaid: due > 0 && due < total, dueDate, payOnline: payOnline && due > 0 };
};
const MAIL_BARS = 31;
const reportMail = (report) => {
    const t = adTotals(report);
    const key = ['results', 'clicks', 'impressions'].find(k => t[k] > 0) || '';
    const main = {
        results: { value: countWords(t.results), label: resultWord(report, t.results), cost: t.costPerResult ? rupees(t.costPerResult) : '' },
        clicks: { value: countWords(t.clicks), label: t.clicks === 1 ? 'click' : 'clicks', cost: t.costPerClick ? rupees(t.costPerClick) : '' },
        impressions: { value: countWords(t.impressions), label: 'views', cost: '' },
    }[key] || null;
    const days = adsByDay(report).map(d => d[key] || 0);
    return {
        from: report.from, to: report.to, note: str(report.note, 1200), main, files: report.files.map(f => f.name),
        days: days.length <= MAIL_BARS ? days : [],
        stats: [
            { label: 'Spent', value: t.spend ? rupees(t.spend) : '' },
            { label: 'People reached', value: t.reach ? countWords(t.reach) : '' },
            { label: 'Times shown', value: t.impressions && key !== 'impressions' && !t.reach ? countWords(t.impressions) : '' },
            ...adGoals(report).filter(g => g.kind !== 'link clicks').map(g => ({ label: g.kind.charAt(0).toUpperCase() + g.kind.slice(1), value: `${countWords(g.results)} (${rupees(g.cost)} each)` })),
            { label: 'Clicks', value: t.clicks && key !== 'clicks' ? countWords(t.clicks) : '' },
        ].filter(s => s.value),
        more: explainAds(report, null, { brief: true }),
    };
};
const inviteMail = (w, person) => ({
    sections: sectionsOf(w).filter(s => person.billing !== false || !['invoices', 'documents'].includes(s)).map(s => ({ label: CLIENT_SECTIONS[s].label, hint: CLIENT_SECTIONS[s].hint })),
    contact: { name: str(w.contact?.name, 80), phone: str(w.contact?.phone, 20) },
});

/** Emails the client's people, and messages those with a number on WhatsApp. → how many emails went out. `only`: 'approve' or 'billing' people. */
const tellClient = async (deps, w, data, { only = null, section = '', key }) => {
    if (w.status === 'paused') return 0;
    const people = (w.people || []).filter(p => !only || p[only] !== false);
    const texted = deps.text?.(w, people, data, { section });
    const sent = await Promise.all(people.map(p => deps.mail(p.email, { client: w.name, logo: httpsLink(w.logo), name: str(p.name, 80), url: dashboardUrl(w.id, section), ...data }, {
        idempotencyKey: `client_${w.id}_${key}_${p.email}`, ref: { collection: COLLECTION, id: w.id },
    }).catch(err => { console.warn('[client-dashboard] email:', err.message); return null; })));
    await texted;
    return sent.filter(r => r?.ok).length;
};

/* ── The client's actions ── */

const list = async ({ db, caller }) => {
    const snap = await db.collection(COLLECTION).where('emails', 'array-contains', caller.email).get();
    return {
        email: caller.email,
        team: caller.team,
        clients: snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(w => w.status !== 'paused')
            .map(w => ({ id: w.id, name: str(w.name, 120), logo: httpsLink(w.logo), type: clientType(w.type) })).sort((a, b) => a.name.localeCompare(b.name)),
    };
};

const view = async ({ db, body, caller, now }) => {
    const o = await open(db, caller, body.id);
    const key = seenKey(caller.email);
    // When they last opened it, for the team. At most every ten minutes.
    if (!o.me.preview && Date.parse(o.w.seen?.[key] || 0) < Date.now() - 600000) await o.ref.update({ [`seen.${key}`]: now }).catch(() => {});
    return { view: await buildView(db, o) };
};

const comment = (text, extra) => ({ id: newId(), text, ...extra });

const decide = async ({ db, body, caller, now }) => {
    const o = await open(db, caller, body.id, { clientOnly: true });
    if (!o.me.approve) throw new ClientError(403, 'no_approve', 'You can look at creatives, but someone else approves them.');
    const decision = str(body.decision, 20);
    const note = str(body.note, 2000);
    if (!['approved', 'changes'].includes(decision)) throw bad('Approve it or ask for changes.');
    if (decision === 'changes' && !note) throw bad('Say what should change.', 'note');
    if (!idOk(body.creativeId)) throw bad('Missing creative.');
    const ref = o.ref.collection('creatives').doc(String(body.creativeId));
    const name = personLabel(o.w, caller.email);
    const next = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new ClientError(404, 'gone', 'This creative was removed.');
        const c = snap.data();
        // They must be deciding on what they are looking at.
        if (Number(body.version) !== latestVersion(c)?.n) throw new ClientError(409, 'new_version', 'A newer version was just added. Have a look at it first.');
        const text = decision === 'approved' ? (note || 'Approved') : note;
        const updates = {
            status: decision, decidedAt: now, decidedBy: name, decidedVersion: latestVersion(c).n, updatedAt: now,
            comments: [...(c.comments || []), comment(text, { from: 'client', name, email: caller.email, at: now })].slice(-200),
        };
        tx.update(ref, updates);
        return { ...c, ...updates, id: ref.id };
    });
    await tellTeam(db, o.w, decision === 'approved' ? `${o.w.name} approved a creative` : `${o.w.name} asked for changes`, `${next.title}${note ? `: ${note}` : ''}`, 'creatives');
    return { creative: creativeView(next) };
};

const addComment = async ({ db, body, caller, now }) => {
    const o = await open(db, caller, body.id);
    const text = str(body.text, 2000);
    if (!text) throw bad('Write something first.', 'text');
    if (!idOk(body.creativeId)) throw bad('Missing creative.');
    const ref = o.ref.collection('creatives').doc(String(body.creativeId));
    const client = !o.me.preview;
    const name = client ? personLabel(o.w, caller.email) : TEAM_NAME;
    const next = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new ClientError(404, 'gone', 'This creative was removed.');
        const comments = [...(snap.data().comments || []), comment(text, { from: client ? 'client' : 'team', name, email: caller.email, at: now })].slice(-200);
        tx.update(ref, { comments });
        return { ...snap.data(), comments, id: ref.id };
    });
    if (client) await tellTeam(db, o.w, `${o.w.name} commented`, `${next.title}: ${text}`, 'creatives');
    return { creative: creativeView(next) };
};

const addMessage = async ({ db, body, caller, now, deps }) => {
    const o = await open(db, caller, body.id);
    const text = str(body.text, 4000);
    if (!text) throw bad('Write a message first.', 'text');
    const client = !o.me.preview;
    const data = { from: client ? 'client' : 'team', name: client ? personLabel(o.w, caller.email) : TEAM_NAME, email: caller.email, text, at: now };
    const ref = await o.ref.collection('messages').add(data);
    await o.ref.update({ lastMessage: { from: data.from, at: now } });
    let emailed = 0;
    if (client) await tellTeam(db, o.w, `Message from ${o.w.name}`, text, 'messages');
    else emailed = await tellClient(deps, o.w, { kind: 'message', text }, { section: 'messages', key: ref.id });
    return { message: sayView({ id: ref.id, ...data }), emailed };
};

/* Approving creator posts: the campaign's own review, once this dashboard says they may. */
const reviewCreatorPosts = async ({ db, body, caller, req, res, token, deps }) => {
    const o = await open(db, caller, body.id, { clientOnly: true });
    const access = async (_db, _token, campaignId) => {
        if (!o.me.approve || !sectionsOf(o.w).includes('creators') || !ids(o.w.campaignIds).includes(campaignId)) return { status: 403, code: 'no_access', error: 'You can’t approve posts for this campaign.' };
        const snap = await db.collection('campaigns').doc(campaignId).get();
        if (!snap.exists || !pocAccessOpen(snap.data())) return { status: 403, code: 'closed', error: 'This campaign is closed, so its posts can’t be changed any more.' };
        return { campaign: snap.data(), email: caller.email };
    };
    await reviewPosts(req, res, { db, token }, access, deps.review);
    return null; // it answered
};

/* ── The team ── */

const adminList = async ({ db, caller }) => {
    requireTeam(caller);
    const snap = await db.collection(COLLECTION).get();
    const clients = await Promise.all(snap.docs.map(async d => {
        const w = d.data();
        const creatives = await d.ref.collection('creatives').get();
        const count = (s) => creatives.docs.filter(c => (c.data().status || 'review') === s).length;
        return {
            id: d.id, name: w.name, type: clientType(w.type), logo: w.logo || '', status: w.status || 'active', people: (w.people || []).length,
            waiting: count('review'), changes: count('changes'), unanswered: w.lastMessage?.from === 'client', lastSeen: Object.values(w.seen || {}).sort().pop() || null, createdAt: w.createdAt || null,
        };
    }));
    return { clients: clients.sort((a, b) => String(a.name).localeCompare(String(b.name))) };
};

const adminView = (w, caller) => {
    const seen = w.seen || {};
    const out = { ...w, type: clientType(w.type), sections: sectionsOf(w), people: (w.people || []).map(p => ({ ...p, lastSeen: seen[seenKey(pocEmail(p.email))] || null })) };
    delete out.seen;
    // Invoices and payouts are for finance, here as in the rest of the admin.
    if (!caller.finance) { delete out.invoiceIds; delete out.settlements; }
    return out;
};

const adminGet = async ({ db, body, caller }) => {
    requireTeam(caller);
    const { ref, w } = await open(db, caller, body.id);
    const [creatives, reports, messages] = await Promise.all([listOf(ref, 'creatives'), listOf(ref, 'reports'), listOf(ref, 'messages')]);
    return {
        client: adminView(w, caller),
        can: { manage: caller.manager, finance: caller.finance },
        creatives: creatives.map(creativeView).sort(newestFirst('updatedAt')),
        reports: reports.map(reportView).sort(newestFirst('to')),
        messages: messages.map(sayView).sort((a, b) => String(a.at).localeCompare(String(b.at))),
    };
};

const adminOptions = async ({ db, caller }) => {
    requireTeam(caller);
    const all = async (name) => (await db.collection(name).get()).docs.map(d => ({ ...d.data(), id: d.id }));
    const [campaigns, events, proposals, agreements, invoices] = await Promise.all([
        all('campaigns'), all('upcoming_events'), all('proposals'), all('agreements'), caller.finance ? all('invoices') : [],
    ]);
    const option = (id, title, hint, at, match = '') => ({ id, title: str(title, 160) || 'Untitled', hint: str(hint, 200), at: iso(at) || '', match: str(match, 200).toLowerCase() });
    const recent = (rows) => rows.sort(newestFirst('at'));
    const money = (n) => (n ? `₹${Number(n).toLocaleString('en-IN')}` : '');
    const join = (...parts) => parts.filter(Boolean).join(' · ');
    return {
        campaigns: recent(campaigns.map(c => option(c.id, c.title, join(c.brand || c.brandName, campaignStatusKey(c)), c.createdAt, c.brand || c.brandName))),
        events: recent(events.filter(e => !isTrip(e)).map(e => option(e.id, e.title, join(str(e.date, 10), e.location || e.venue), e.date, e.organizer))),
        proposals: recent(proposals.filter(p => p.status !== PROPOSAL_STATUS.DRAFT).map(p => option(p.id, p.campaignName || p.proposalTitle || p.clientName, join(p.proposalNumber, p.clientName, money(proposalValue(p))), p.createdAt, p.clientName))),
        agreements: recent(agreements.filter(a => a.status !== CONTRACT_STATUS.DRAFT).map(a => option(a.id, contractTitle(a), join(contractParty(a), CONTRACT_STATE_LABEL[contractState(a)].label), a.createdAt, contractParty(a)))),
        invoices: recent(invoices.map(i => option(i.id, `${i.invoiceNumber || i.id}`, join(i.clientName, money(invoiceTotal(i)), i.status), i.createdAt || i.issueDate, i.clientName))),
    };
};

const adminCreate = async ({ db, body, caller, now }) => {
    requireManager(caller);
    const name = str(body.name, 120);
    if (!name) throw bad('Enter the client’s name.', 'name');
    const type = clientType(body.type);
    const ref = await db.collection(COLLECTION).add({
        name, type, sections: CLIENT_TYPES[type].sections, logo: httpsLink(body.logo), intro: '', status: 'active', contact: {}, emails: [], people: [], seen: {},
        campaignIds: [], eventIds: [], invoiceIds: [], proposalIds: [], agreementIds: [], work: [], drives: [], settlements: [],
        createdAt: now, createdBy: caller.email, updatedAt: now,
    });
    return { id: ref.id };
};

const cleanWork = (v) => (Array.isArray(v) ? v : []).slice(0, 100).map(x => ({
    id: idOk(x?.id) ? String(x.id) : newId(), title: str(x?.title, 160), status: Object.hasOwn(WORK_STATUSES, String(x?.status)) ? x.status : 'next', due: day(x?.due), note: str(x?.note, 400),
})).filter(x => x.title);
const cleanDrives = (v) => (Array.isArray(v) ? v : []).slice(0, 50).map(x => {
    const url = httpsLink(x?.url);
    if (!url) throw bad('Every file link must start with https://', 'drives');
    return { id: idOk(x?.id) ? String(x.id) : newId(), title: str(x?.title, 120) || 'Files', url, note: str(x?.note, 300) };
});
const cleanSettlements = (v) => (Array.isArray(v) ? v : []).slice(0, 200).map(x => ({
    id: idOk(x?.id) ? String(x.id) : newId(), date: day(x?.date), amount: Math.max(0, Math.round((Number(x?.amount) || 0) * 100) / 100), reference: str(x?.reference, 80), note: str(x?.note, 200),
})).filter(x => x.amount > 0 && x.date);

// Who may change each setting: 'work' (any work role), 'manage' or 'finance'.
const PATCH = {
    name: ['manage', (v) => { const n = str(v, 120); if (!n) throw bad('Enter the client’s name.', 'name'); return n; }],
    type: ['manage', clientType],
    sections: ['manage', cleanSections],
    logo: ['manage', httpsLink],
    intro: ['work', (v) => str(v, 600)],
    status: ['manage', (v) => (v === 'paused' ? 'paused' : 'active')],
    contact: ['work', (v) => ({ name: str(v?.name, 80), phone: str(v?.phone, 20), email: str(v?.email, 200) })],
    campaignIds: ['manage', ids], eventIds: ['manage', ids], proposalIds: ['manage', ids], agreementIds: ['manage', ids],
    invoiceIds: ['finance', (v) => ids(v, 300)],
    settlements: ['finance', cleanSettlements],
    work: ['work', cleanWork],
    drives: ['work', cleanDrives],
};

const adminSave = async ({ db, body, caller, now, deps }) => {
    requireTeam(caller);
    const { ref, w } = await open(db, caller, body.id);
    const updates = {};
    Object.entries(body.patch && typeof body.patch === 'object' ? body.patch : {}).forEach(([key, value]) => {
        const rule = Object.hasOwn(PATCH, key) ? PATCH[key] : null;
        if (!rule) throw bad(`Unknown setting: ${str(key, 40)}`);
        if (rule[0] === 'manage') requireManager(caller);
        if (rule[0] === 'finance' && !caller.finance) throw new ClientError(403, 'no_access', 'Only founders and developers can change invoices and payouts.');
        updates[key] = rule[1](value);
    });
    if (!Object.keys(updates).length) throw bad('Nothing to save.');
    await ref.update({ ...updates, updatedAt: now });
    const next = { ...w, ...updates };
    let emailed = null;
    if (body.tell && updates.invoiceIds) {
        const added = updates.invoiceIds.filter(id => !(w.invoiceIds || []).includes(id));
        const invoices = await getMany(db, 'invoices', added);
        const owed = invoices.reduce((sum, i) => sum + Math.max(0, invoiceDue(i)), 0);
        if (invoices.length) emailed = await tellClient(deps, next, { kind: 'invoice', due: invoices.reduce((sum, i) => sum + invoiceDue(i), 0), items: invoices.map(i => i.invoiceNumber || i.id), invoices: invoices.map(invoiceMail), dueTotal: owed > 0 ? rupees(owed) : '' }, { only: 'billing', section: 'invoices', key: `inv_${added.join('-').slice(0, 120)}` });
    }
    return { client: adminView(next, caller), emailed };
};

const adminDelete = async ({ db, body, caller }) => {
    requireManager(caller);
    const { ref } = await open(db, caller, body.id);
    for (const name of ['creatives', 'reports', 'messages']) {
        const snap = await ref.collection(name).get();
        for (let i = 0; i < snap.docs.length; i += 400) {
            const batch = db.batch();
            snap.docs.slice(i, i + 400).forEach(d => batch.delete(d.ref));
            await batch.commit();
        }
    }
    await ref.delete();
    return {};
};

const adminPeople = async ({ db, body, caller, now, deps }) => {
    requireManager(caller);
    const email = pocEmail(body.email);
    const op = str(body.op, 10);
    if (!['add', 'update', 'remove'].includes(op)) throw bad('Unknown change.');
    if (!isPocEmail(email)) throw bad('Enter a valid email address.', 'email');
    if (op === 'add' && await staffRoleOf({ uid: `client-check:${email}`, email }, db)) throw bad('This person is on the Newbi team, so they can already open it.', 'email');
    const phone = body.phone === undefined ? undefined : toE164(str(body.phone, 30)) || '';
    if (phone === '' && str(body.phone, 30)) throw bad('Enter a valid WhatsApp number, or leave it empty.', 'phone');
    const ref = refOf(db, body.id);
    const { w, added } = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new ClientError(404, 'gone', 'This dashboard was deleted.');
        const data = snap.data();
        const people = data.people || [];
        const known = people.find(p => pocEmail(p.email) === email);
        if (op === 'update' && !known) throw new ClientError(404, 'gone', 'They no longer have access.');
        if (op === 'add' && !known && people.length >= CLIENT_MAX_PEOPLE) throw bad(`A dashboard can have up to ${CLIENT_MAX_PEOPLE} people.`, 'email');
        const entry = {
            ...(known || { email, addedAt: now, addedBy: caller.email }),
            name: body.name === undefined ? (known?.name || '') : str(body.name, 80),
            phone: phone === undefined ? (known?.phone || '') : phone,
            approve: body.approve === undefined ? known?.approve !== false : body.approve === true,
            billing: body.billing === undefined ? known?.billing !== false : body.billing === true,
        };
        const next = op === 'remove' ? people.filter(p => p !== known) : (known ? people.map(p => (p === known ? entry : p)) : [...people, entry]);
        const updates = { people: next, emails: next.map(p => pocEmail(p.email)), updatedAt: now };
        tx.update(ref, updates);
        return { w: { id: ref.id, ...data, ...updates }, added: op === 'add' && !known ? entry : null };
    });
    let emailed = null;
    if (added) emailed = await tellClient(deps, { ...w, people: w.people.filter(p => p.email === email) }, { kind: 'invite', ...inviteMail(w, added) }, { key: `invite_${now}` });
    return { client: adminView(w, caller), emailed };
};

const cleanVersion = (f, n, now, caller) => {
    const url = httpsLink(f?.url);
    if (!url) throw bad('Upload a file or paste a link that starts with https://', 'url');
    return {
        n, url, preview: httpsLink(f.preview), name: str(f.name, 160), kind: f.link ? 'link' : creativeKind(f.type, f.name), size: Math.max(0, Number(f.size) || 0), at: now, by: caller.email,
    };
};

const adminCreative = async ({ db, body, caller, now, deps }) => {
    requireTeam(caller);
    const { ref, w } = await open(db, caller, body.id);
    const op = str(body.op, 10);
    const col = ref.collection('creatives');
    const tell = (items, creatives, key) => (body.tell ? tellClient(deps, w, { kind: 'approval', items, creatives: creatives.slice(0, 6).map(creativeMail) }, { only: 'approve', section: 'creatives', key }) : null);

    if (op === 'add') {
        const files = (Array.isArray(body.files) ? body.files : []).slice(0, 30);
        if (!files.length) throw bad('Add at least one file.');
        const docs = files.map((f, i) => ({
            title: str(f.title, 160) || str(f.name, 160).replace(/\.[a-z0-9]{2,5}$/i, '') || `Creative ${i + 1}`,
            group: str(body.group, 80), caption: str(body.caption, 3000), due: day(body.due), status: 'review',
            versions: [cleanVersion(f, 1, now, caller)], comments: [], createdAt: now, createdBy: caller.email, updatedAt: now,
        }));
        const refs = docs.map(() => col.doc());
        const batch = db.batch();
        docs.forEach((d, i) => batch.set(refs[i], d));
        await batch.commit();
        const emailed = await tell(docs.map(d => d.title), docs, `cr_${refs[0].id}`);
        return { creatives: docs.map((d, i) => creativeView({ ...d, id: refs[i].id })), emailed };
    }

    if (!idOk(body.creativeId)) throw bad('Missing creative.');
    const cref = col.doc(String(body.creativeId));
    if (op === 'delete') { await cref.delete(); return {}; }
    if (!['version', 'edit'].includes(op)) throw bad('Unknown change.');
    const next = await db.runTransaction(async (tx) => {
        const snap = await tx.get(cref);
        if (!snap.exists) throw new ClientError(404, 'gone', 'This creative was removed.');
        const c = snap.data();
        // A new version always goes back to the client.
        const updates = op === 'version'
            ? { versions: [...(c.versions || []), cleanVersion(body.file, (latestVersion(c)?.n || 0) + 1, now, caller)], status: 'review', decidedAt: null, decidedBy: '' }
            : {
                ...(body.title !== undefined ? { title: str(body.title, 160) || c.title } : {}),
                ...(body.group !== undefined ? { group: str(body.group, 80) } : {}),
                ...(body.caption !== undefined ? { caption: str(body.caption, 3000) } : {}),
                ...(body.due !== undefined ? { due: day(body.due) } : {}),
            };
        updates.updatedAt = now;
        tx.update(cref, updates);
        return { ...c, ...updates, id: cref.id };
    });
    const emailed = op === 'version' ? await tell([`${next.title} (version ${latestVersion(next).n})`], [next], `cr_${cref.id}_v${latestVersion(next).n}`) : null;
    return { creative: creativeView(next), emailed };
};

const adminReport = async ({ db, body, caller, now, deps }) => {
    requireTeam(caller);
    const { ref, w } = await open(db, caller, body.id);
    const col = ref.collection('reports');
    const r = body.report || {};
    if (body.op === 'delete') {
        if (!idOk(r.id)) throw bad('Missing report.');
        await col.doc(String(r.id)).delete();
        return {};
    }
    const rows = cleanAdRows(r.rows);
    const files = cleanReportFiles(r.files);
    // A finished report on its own is enough: the client downloads it.
    if (!rows.length && !files.length) throw bad('Add the numbers or a report file first.', 'rows');
    const from = day(r.from);
    const to = day(r.to);
    if (!from || !to || from > to) throw bad('Choose the days this report covers.', 'from');
    const platform = Object.hasOwn(AD_PLATFORMS, r.platform) ? r.platform : 'other';
    const data = {
        title: str(r.title, 160) || `${AD_PLATFORMS[platform]} ads`, platform, from, to, rows, resultLabel: str(r.resultLabel, 40),
        reach: Math.max(0, Math.round(Number(r.reach) || 0)), note: str(r.note, 3000), next: str(r.next, 3000), link: httpsLink(r.link), updatedAt: now,
        breakdowns: rows.length ? cleanBreakdowns(r.breakdowns) : {}, extras: rows.length ? cleanExtras(r.extras) : {}, files,
    };
    const rref = idOk(r.id) ? col.doc(String(r.id)) : col.doc();
    const old = await rref.get();
    if (idOk(r.id) && !old.exists) throw new ClientError(404, 'gone', 'This report was removed.');
    await rref.set({ ...data, createdAt: old.exists ? old.data().createdAt : now, createdBy: old.exists ? old.data().createdBy : caller.email });
    const report = reportView({ ...data, id: rref.id, createdAt: old.exists ? old.data().createdAt : now });
    const emailed = body.tell ? await tellClient(deps, w, { kind: 'report', items: [data.title], text: hasAdNumbers(report) ? explainAds(report) : ['Your report is ready to read and download.'], report: reportMail(report) }, { section: 'ads', key: `rep_${rref.id}_${now}` }) : null;
    return { report, emailed };
};

/* The sign-in page's greeting. A wrong link and a closed dashboard get the same answer, so it says nothing about either. */
const door = async (db, id) => {
    const snap = await refOf(db, id).get();
    const w = snap.exists ? snap.data() : null;
    return { client: w && w.status !== 'paused' && str(w.name, 120) ? { name: str(w.name, 120), logo: httpsLink(w.logo) } : null };
};

const HANDLERS = {
    'client-list': list, 'client-view': view, 'client-decide': decide, 'client-comment': addComment, 'client-message': addMessage, 'client-review-posts': reviewCreatorPosts,
    'client-admin-list': adminList, 'client-admin-get': adminGet, 'client-admin-options': adminOptions, 'client-admin-create': adminCreate, 'client-admin-save': adminSave,
    'client-admin-delete': adminDelete, 'client-admin-people': adminPeople, 'client-admin-creative': adminCreative, 'client-admin-report': adminReport,
};

const DEFAULT_DEPS = { mail: (to, data, opts) => sendTransactional('client-dashboard', to, data, opts), text: textClient };

export const handleClientAction = async (action, req, res, { decodedToken, db = getDb(), deps = DEFAULT_DEPS }) => {
    try {
        if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        res.setHeader('Cache-Control', 'private, no-store');
        if (action === 'client-door') return res.status(200).json({ success: true, ...(await door(db, body.id)) });
        const caller = await callerOf(db, decodedToken);
        const result = await HANDLERS[action]({ db, body, caller, req, res, token: decodedToken, deps, now: nowIso() });
        return result === null ? undefined : res.status(200).json({ success: true, ...result });
    } catch (err) {
        if (err instanceof ClientError) return res.status(err.status).json({ success: false, code: err.code, error: err.message, field: err.field });
        console.error(`[client-dashboard] ${action}:`, err);
        return res.status(500).json({ success: false, code: 'server', error: 'Something went wrong. Please try again.' });
    }
};
