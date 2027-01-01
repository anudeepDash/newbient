/**
 * A client dashboard's messages on WhatsApp, beside the email (tellClient in clientDashboard.js).
 *
 * Only to the people on a dashboard whose number the team has added (people[].phone), who agreed to it, and never to
 * a number that replied STOP. Each template (scripts/submit-wa-templates.mjs) switches on once Meta approves it;
 * until then, and for anyone without a number, the email carries it. Nothing here the email doesn't say too.
 */
import { getDb } from './db.js';
import { firstName } from './mail/layout.js';
import { saidStop } from './outreachThreads.js';
import { isTemplateLive, isWhatsAppConfigured, loadApprovedTemplates, sendTemplate, toE164 } from './whatsapp.js';

const short = (s, n) => {
    const v = String(s || '').replace(/\s+/g, ' ').trim();
    return v.length > n ? `${v.slice(0, n - 1).trimEnd()}…` : v;
};
/* "Launch reel", "Launch reel and 2 more" */
const named = (items, n = 80) => {
    const all = (items || []).filter(Boolean);
    return all.length > 1 ? `${short(all[0], n)} and ${all.length - 1} more` : short(all[0], n);
};

/* kind (as the email's) → the template, and what goes in it after the first name and the account. */
const KINDS = {
    invite: ['client_dashboard_ready', (d, p) => [p.email]],
    approval: ['client_approval_needed', (d) => [named(d.items) || 'New work']],
    report: ['client_report_ready', (d) => [named(d.items) || 'Ads report', short((Array.isArray(d.text) ? d.text : [d.text])[0], 200) || 'See the dashboard']],
    message: ['client_message', (d) => [short(d.text, 400) || 'See the dashboard']],
    invoice: ['client_invoice_ready', (d) => [named(d.items) || 'New invoice', Number(d.due || 0).toLocaleString('en-IN')]],
};

/** → how many went out. `people` are the ones the email goes to. Never throws. */
export const textClient = async (w, people, data, { section = '', db = getDb() } = {}) => {
    try {
        const kind = Object.hasOwn(KINDS, data.kind) ? KINDS[data.kind] : null;
        const reach = people.map(p => ({ ...p, phone: toE164(p.phone) })).filter(p => p.phone);
        // An invoice that's already paid has nothing to ask for.
        if (!kind || !reach.length || !isWhatsAppConfigured() || (data.kind === 'invoice' && !(data.due > 0))) return 0;
        await loadApprovedTemplates();
        const [template, rest] = kind;
        if (!isTemplateLive(template)) return 0;
        const sent = await Promise.all(reach.map(async (p) => {
            if (await saidStop(db, p.phone)) return null;
            return sendTemplate({
                to: p.phone, template, event: `client-${data.kind}`,
                bodyParams: [firstName(p.name), short(w.name, 80), ...rest(data, p)],
                buttons: [{ index: 0, param: `${w.id}${section ? `/${section}` : ''}` }],
                // Invoices are for finance, so they stay out of the team's shared Inbox.
                inbox: data.kind === 'invoice' ? null : { name: p.name || null },
            });
        }));
        return sent.filter(r => r?.ok).length;
    } catch (err) {
        console.warn('[client-dashboard] whatsapp:', err.message);
        return 0;
    }
};
