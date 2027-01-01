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
 *   client_workspaces/{id}/reports/{id}     ad reports
 *   client_workspaces/{id}/messages/{id}    the conversation with the team
 *
 * Browsers never read or write these (firestore.rules has no rule for them, so they
 * are denied): every call goes through the server, which checks the person each time.
 */
import { computeAvailability, isIssuedOrder, isTrip, orderItems, SOLD_STATUSES } from './ticketing.js';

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

/* ── Numbers in words ── */

export const rupees = (n) => {
    const v = Number(n) || 0;
    return `₹${v.toLocaleString('en-IN', { maximumFractionDigits: Math.abs(v) < 100 && !Number.isInteger(v) ? 2 : 0 })}`;
};
/** 1,24,000 → "1.24 lakh"; small numbers stay exact. */
export const countWords = (n) => {
    const v = Number(n) || 0;
    const short = (x) => x.toLocaleString('en-IN', { maximumFractionDigits: x < 10 ? 2 : 1 });
    if (v >= 1e7) return `${short(v / 1e7)} crore`;
    if (v >= 1e5) return `${short(v / 1e5)} lakh`;
    return Math.round(v).toLocaleString('en-IN');
};

/* ── Ad reports ── */

export const AD_PLATFORMS = { meta: 'Instagram & Facebook', google: 'Google', youtube: 'YouTube', snapchat: 'Snapchat', linkedin: 'LinkedIn', other: 'Ads' };
const NUMBERS = ['spend', 'impressions', 'reach', 'clicks', 'results', 'value'];
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const MAX_AD_ROWS = 1000;

export const cleanAdRows = (rows) => (Array.isArray(rows) ? rows : []).slice(0, MAX_AD_ROWS).map(r => {
    const out = {
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(r?.date || '')) ? r.date : '',
        campaign: String(r?.campaign || '').trim().slice(0, 160),
    };
    NUMBERS.forEach(k => { out[k] = Math.max(0, round2(r?.[k])); });
    return out;
}).filter(r => NUMBERS.some(k => r[k] > 0));

/**
 * A report's totals. Reach is people, so it can't be added up across days or
 * campaigns (the same person would count twice): it is only known when the team
 * typed it in or the report is a single row. `value` is the sales the ads brought.
 */
export const adTotals = (report) => {
    const rows = report?.rows || [];
    const sum = (k) => round2(rows.reduce((a, r) => a + (Number(r[k]) || 0), 0));
    const t = { spend: sum('spend'), impressions: sum('impressions'), clicks: sum('clicks'), results: sum('results'), value: sum('value') };
    t.reach = Number(report?.reach) > 0 ? Number(report.reach) : (rows.length === 1 ? Number(rows[0].reach) || 0 : 0);
    t.costPerClick = t.clicks > 0 ? round2(t.spend / t.clicks) : null;
    t.costPerResult = t.results > 0 ? round2(t.spend / t.results) : null;
    t.returnPerRupee = t.value > 0 && t.spend > 0 ? round2(t.value / t.spend) : null;
    return t;
};

const groupRows = (rows, key) => {
    const map = new Map();
    (rows || []).forEach(r => {
        const id = r[key];
        if (!id) return;
        const cur = map.get(id) || { [key]: id, spend: 0, impressions: 0, clicks: 0, results: 0, value: 0 };
        ['spend', 'impressions', 'clicks', 'results', 'value'].forEach(k => { cur[k] = round2(cur[k] + (Number(r[k]) || 0)); });
        map.set(id, cur);
    });
    return [...map.values()];
};
export const adsByDay = (report) => groupRows(report?.rows, 'date').sort((a, b) => a.date.localeCompare(b.date));
export const adsByCampaign = (report) => groupRows(report?.rows, 'campaign').sort((a, b) => b.spend - a.spend);

export const resultWord = (report, n = 2) => {
    const w = String(report?.resultLabel || 'results').trim().toLowerCase() || 'results';
    return Number(n) === 1 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w;
};

/**
 * What happened, as short sentences anyone can follow. `previous` is the report before it on the same platform.
 * `brief` leaves out what the big numbers already say: only what came back, and how it compares.
 */
export const explainAds = (report, previous = null, { brief = false } = {}) => {
    const t = adTotals(report);
    let out = [];
    if (t.spend) out.push(`We spent ${rupees(t.spend)} on ads.`);
    if (t.impressions) {
        out.push(t.reach
            ? `About ${countWords(t.reach)} people saw them, ${round2(t.impressions / t.reach).toLocaleString('en-IN', { maximumFractionDigits: 1 })} times each on average.`
            : `They were shown ${countWords(t.impressions)} times.`);
    }
    if (t.clicks) {
        const oneIn = t.impressions > t.clicks ? ` That is 1 in every ${Math.round(t.impressions / t.clicks).toLocaleString('en-IN')} times an ad was shown.` : '';
        out.push(`${countWords(t.clicks)} ${t.clicks === 1 ? 'click' : 'clicks'}, at ${rupees(t.costPerClick)} each.${oneIn}`);
    }
    if (t.results) out.push(`${countWords(t.results)} ${resultWord(report, t.results)}, at ${rupees(t.costPerResult)} each.`);
    if (brief) out = [];
    if (t.returnPerRupee) out.push(`The ads brought in ${rupees(t.value)} in sales: ${rupees(t.returnPerRupee)} for every ₹1 spent.`);
    // Only like for like: the same platform counting the same kind of result.
    if (previous && resultWord(previous) === resultWord(report)) {
        const before = adTotals(previous);
        const metric = t.costPerResult && before.costPerResult ? ['costPerResult', resultWord(report, 1)] : (!t.results && !before.results && t.costPerClick && before.costPerClick ? ['costPerClick', 'click'] : null);
        if (metric) {
            const change = Math.round(((t[metric[0]] - before[metric[0]]) / before[metric[0]]) * 100);
            if (change <= -3) out.push(`Each ${metric[1]} cost ${Math.abs(change)}% less than in the last report.`);
            else if (change >= 3) out.push(`Each ${metric[1]} cost ${change}% more than in the last report.`);
            else out.push(`Each ${metric[1]} cost about the same as in the last report.`);
        }
    }
    return out;
};

/** The report before this one on the same platform (reports sorted newest first or not). */
export const previousReport = (reports, report) => (reports || [])
    .filter(r => r.id !== report?.id && r.platform === report?.platform && String(r.to || '') < String(report?.to || ''))
    .sort((a, b) => String(b.to).localeCompare(String(a.to)))[0] || null;

/* Reading an export from Meta Ads Manager or Google Ads. */
const AD_COLUMNS = [
    ['campaign', /^(campaign( name)?|ad ?set name|ad name)$/],
    ['date', /^(day|date|reporting starts)$/],
    ['end', /^reporting ends$/],
    ['spend', /^(amount spent.*|spend|cost|total spent?)$/],
    ['impressions', /^(impressions|impr\.?|views)$/],
    ['reach', /^(reach|accounts cent(er|re) accounts reached|unique users)$/],
    ['clicks', /^(link clicks|clicks|clicks \(all\)|interactions)$/],
    ['results', /^(results|conversions|purchases|leads|website purchases)$/],
    ['value', /^(purchases? conversion value|website purchases conversion value|conv\. value|conversion value|revenue|total conversion value)$/],
    ['resultType', /^(result (type|indicator))$/],
];
const cellNumber = (v) => {
    const n = Number(String(v ?? '').replace(/[₹,\s]|INR|Rs\.?/gi, ''));
    return Number.isFinite(n) ? n : 0;
};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n) => String(n).padStart(2, '0');
const validDay = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : '');
export const cellDate = (v) => {
    const s = String(v ?? '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return validDay(m[1], Number(m[2]), Number(m[3]));
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // day first, unless that can't be a date
    if (m) return Number(m[2]) > 12 ? validDay(m[3], Number(m[1]), Number(m[2])) : validDay(m[3], Number(m[2]), Number(m[1]));
    m = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i);
    if (m) return validDay(m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[1]));
    m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i);
    if (m) return validDay(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]));
    // Excel keeps dates as a day count.
    if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Math.round((Math.floor(Number(s)) - 25569) * 86400000)).toISOString().slice(0, 10);
    return '';
};

/** An export's text from its table on: Google puts title lines first, which would hide what separates the columns. */
export const adsTableText = (text) => {
    const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r\n?|\n/);
    const columns = (l) => Math.max(...['\t', ',', ';'].map(s => l.split(s).length));
    const head = lines.slice(0, 15).findIndex(l => columns(l) >= 3);
    return lines.slice(Math.max(0, head)).join('\n');
};

/**
 * A table from an ads export → { rows, from, to, reach, columns } or { error }.
 * Heading rows above the table (Google adds two) and "Total" rows are skipped;
 * a total row's reach is kept, as it is the only true one.
 */
export const readAdsTable = (table) => {
    const rows = (table || []).map(r => r.map(c => String(c ?? '').replace(/^\uFEFF/, '').trim()));
    const mapOf = (row) => {
        const map = {};
        row.forEach((cell, i) => {
            const name = cell.toLowerCase();
            const hit = AD_COLUMNS.find(([, re]) => re.test(name));
            if (!hit) return;
            // The more exact column wins when an export has both.
            const better = name === 'link clicks' || name === 'results' || name === 'campaign name' || name === 'campaign' || name === 'day';
            if (map[hit[0]] === undefined || better) map[hit[0]] = i;
        });
        return map;
    };
    let head = -1;
    let map = {};
    rows.slice(0, 15).forEach((row, i) => {
        const m = mapOf(row);
        if (Object.keys(m).length > Object.keys(map).length) { map = m; head = i; }
    });
    if (head < 0 || (map.spend === undefined && map.impressions === undefined)) {
        return { error: 'We couldn’t find the columns. Export a report with the campaign name, amount spent and impressions.' };
    }
    const at = (row, k) => (map[k] === undefined ? '' : row[map[k]] ?? '');
    let totalReach = 0;
    let from = '';
    let to = '';
    let resultType = '';
    const out = [];
    rows.slice(head + 1).forEach(row => {
        const name = at(row, 'campaign');
        const isTotal = row.some(c => /^total\s*(:|$|[-–])/i.test(c)) || (map.campaign !== undefined && !name);
        if (isTotal) { totalReach = Math.max(totalReach, cellNumber(at(row, 'reach'))); return; }
        const start = cellDate(at(row, 'date'));
        const end = cellDate(at(row, 'end')) || start;
        if (start && (!from || start < from)) from = start;
        if (end && end > to) to = end;
        resultType = resultType || at(row, 'resultType');
        out.push({
            // A row that covers several days isn't one day of the chart.
            date: start && start === end ? start : '',
            campaign: name,
            spend: cellNumber(at(row, 'spend')), impressions: cellNumber(at(row, 'impressions')), reach: cellNumber(at(row, 'reach')),
            clicks: cellNumber(at(row, 'clicks')), results: cellNumber(at(row, 'results')), value: cellNumber(at(row, 'value')),
        });
    });
    const clean = cleanAdRows(out);
    if (!clean.length) return { error: 'The file has no numbers in it.' };
    if (out.length > MAX_AD_ROWS) return { error: `The file has more than ${MAX_AD_ROWS.toLocaleString('en-IN')} rows. Export it by campaign and day, or for fewer days.` };
    return { rows: clean, from, to, reach: totalReach, resultType, columns: Object.keys(map) };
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
