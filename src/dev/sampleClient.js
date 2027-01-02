/*
 * Dev server only: client dashboards for the stand-in account (src/dev/preview.js), on both sides:
 * /client/sample and /admin/clients/sample. Made-up, kept in the page's memory: nothing is sent or
 * saved, and a reload starts again. /client/empty is a brand new dashboard.
 */
import { AD_PLATFORMS, CLIENT_TYPES, readAdsTable, ticketSummary } from '../lib/clientDashboard';
import { parseDelimited } from '../lib/outreach/importSheet';

const iso = (n) => new Date(Date.now() + n * 86400000).toISOString();
const day = (n) => iso(n).slice(0, 10);
const art = (title, a, b, ratio = [800, 1000]) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${ratio[0]}" height="${ratio[1]}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="78%" cy="24%" r="${ratio[0] / 4}" fill="#fff" opacity=".18"/><text x="60" y="${ratio[1] - 110}" font-family="Arial" font-size="84" font-weight="800" fill="#fff">${title}</text><text x="62" y="${ratio[1] - 56}" font-family="Arial" font-size="32" fill="#fff" opacity=".8">Sample artwork</text></svg>`)}`;

/** An Ads Manager export, as the file itself: by day, ad, age and platform. `spendUp` shifts the whole thing. */
export const sampleExport = (from, days, scale = 1) => {
    const ads = [['Winter sale', 'Saxophone reel', 1.5], ['Winter sale', 'Poster carousel', 0.8], ['New in store', 'Founder video', 1.1]];
    const cells = [['18-24', 'instagram', 0.32, 1.1], ['25-34', 'instagram', 0.4, 1.35], ['35-44', 'facebook', 0.18, 0.7], ['45-54', 'facebook', 0.1, 0.4]];
    const lines = ['Campaign name,Ad name,Age,Platform,Day,Reach,Impressions,Amount spent (INR),Link clicks,Results,Result indicator,Purchases conversion value,Website landing page views,Website adds to cart,Post engagements'];
    for (let d = 0; d < days; d += 1) {
        const wave = 1 + 0.45 * Math.sin((d / 7) * 2 * Math.PI) + d * 0.02;
        ads.forEach(([campaign, ad, good], a) => cells.forEach(([age, platform, share, keen], c) => {
            const spend = 620 * scale * share * wave * (1 + ((d * 7 + a * 3 + c) % 5) / 10);
            const shown = Math.round(spend * 11.4);
            const clicks = Math.round(shown * 0.014 * good * keen);
            const sales = Math.round(clicks * 0.055 * good * keen);
            lines.push([campaign, ad, age, platform, day(from + d), Math.round(shown * 0.8), shown, spend.toFixed(2), clicks, sales, 'actions:offsite_conversion.fb_pixel_purchase', sales * 890, Math.round(clicks * 0.72), Math.round(clicks * 0.16), Math.round(clicks * 2.1)].join(','));
        }));
    }
    return lines.join('\n');
};
const report = (id, title, from, days, scale, reach, extra = {}) => {
    const r = readAdsTable(parseDelimited(sampleExport(from, days, scale)));
    return { id, title, platform: 'meta', resultLabel: r.resultLabel, note: '', next: '', link: '', files: [], ...r, reach, createdAt: iso(from + days), ...extra };
};
const pdf = { id: 'f1', url: 'data:application/pdf;base64,JVBERi0xLjQKJSVFT0Y=', name: 'December ads report.pdf', type: 'application/pdf', size: 2411724 };

const creative = (id, title, status, a, b, age, extra = {}) => ({
    id, title, group: 'Winter sale', caption: '', due: '', status, decidedAt: status === 'approved' ? iso(age) : null, decidedBy: status === 'approved' ? 'Priya' : '', updatedAt: iso(age),
    versions: [{ n: 1, url: art(title, a, b), preview: art(title, a, b), name: `${id}.svg`, kind: 'image', size: 840000, at: iso(age) }], comments: [], ...extra,
});
const person = (key, name, followers, city, work) => ({ key, name, instagram: key, followers, city, niches: [], photo: '', work });

/* Made-up orders as they are saved, so the samples go through the same counting as real ones. `back`: the sale's last day, in days ago. */
const sampleOrders = (days, back, kinds, scale = 1) => Array.from({ length: days }, (_, d) => Array.from({ length: Math.round((7 + 5 * Math.sin(d / 2) + d / 3) * scale) }, (_x, i) => {
    const [id, price] = kinds[(d * 3 + i) % kinds.length];
    const n = [2, 1, 2, 4, 2, 6, 1, 3][(d + i * 5) % 8];
    const free = (d + i) % 29 === 0;
    return { status: back > 1 && (d + i) % 6 ? 'attended' : 'confirmed', totalAmount: free ? 0 : price * n, items: [{ id, name: id, count: n, price }], createdAt: `${day(d - days - back + 1)}T${String([14, 15, 9, 13, 16, 6, 12, 19][(d + i * 3) % 8]).padStart(2, '0')}:10:00Z` };
})).flat();

const build = () => {
    return {
        id: 'sample', name: 'Paperplane (sample)', type: 'full', logo: art('P', '#0f766e', '#22c55e', [300, 300]), intro: 'Everything we’re doing for the winter launch, in one place.',
        contact: { name: 'Sample Manager', phone: '+91 90000 00000', email: 'hello@example.com' }, sections: CLIENT_TYPES.full.sections,
        me: { email: 'priya@example.com', name: 'Priya Sample', approve: true, billing: true, preview: false },
        work: [
            { id: 'w1', title: 'Teaser video edit', status: 'doing', due: day(3), note: 'First cut is ready, colour next.' }, { id: 'w2', title: 'Creator shortlist, Bengaluru', status: 'doing', due: day(6), note: '' },
            { id: 'w3', title: 'January ads plan', status: 'next', due: day(12), note: '' }, { id: 'w4', title: 'Launch poster', status: 'done', due: '', note: '' }, { id: 'w5', title: 'Store shoot', status: 'done', due: '', note: '' },
        ],
        tickets: [
            ticketSummary({ id: 'e1', title: 'Rooftop Sessions', date: day(16), location: 'Sample Terrace, Bengaluru', image: art('Rooftop', '#f97316', '#be185d', [1600, 900]), ticketCategories: [{ id: 'g', name: 'General', price: 799, capacity: 1000 }, { id: 'f', name: 'Front row', price: 1999, capacity: 180 }, { id: 'b', name: 'Balcony table for friends', price: 1299, capacity: 140 }] }, sampleOrders(24, 1, [['g', 799], ['g', 799], ['f', 1999], ['g', 799], ['b', 1299]])),
            ticketSummary({ id: 'e2', title: 'Open Mic', date: day(-40), location: 'Sample Cafe', ticketCategories: [{ id: 'e', name: 'Entry', price: 200 }] }, sampleOrders(12, 41, [['e', 200]], 0.5)),
        ],
        settlements: [{ id: 's1', date: day(-20), amount: 17200, reference: 'SAMPLE-1', note: '' }],
        reports: [
            report('r3', 'December ads', -32, 30, 1.2, 412000, { note: 'The saxophone reel did better than anything we have run for you. People watched to the end and then bought.', next: 'Put more behind the saxophone reel.\nStop the poster carousel.\nTry a second video with the founder.', files: [pdf] }),
            report('r2', 'November ads', -62, 30, 1.0, 388000), report('r1', 'October ads', -92, 30, 0.8, 301000),
        ],
        campaigns: [{
            id: 'c1', title: 'Winter creators', image: '', status: 'Open', open: true, canPick: true, applied: 46, tasks: [{ id: 't1', title: 'Reel' }, { id: 't2', title: 'Story' }],
            creators: [person('sample.riya', 'Riya S', 184000, 'Bengaluru', { t1: { status: 'approved', contentLink: 'https://example.com/1' } }), person('sample.dev', 'Dev P', 92000, 'Delhi', { t1: { status: 'submitted', contentLink: 'https://example.com/2' } }), person('sample.zoya', 'Zoya K', 51000, 'Hyderabad', {}), person('sample.joel', 'Joel M', 23000, 'Mumbai', { t2: { status: 'approved', contentLink: 'https://example.com/3' } })],
        }],
        creatives: [
            creative('cr1', 'Launch poster', 'review', '#7c3aed', '#ec4899', -0.3, { due: day(2), caption: 'Winter is for paper.\nFind us in store from Friday.' }), creative('cr2', 'Story frame', 'review', '#0ea5e9', '#1e3a8a', -0.5),
            creative('cr3', 'Store banner', 'changes', '#f59e0b', '#b91c1c', -2), creative('cr4', 'Carousel 1', 'approved', '#10b981', '#065f46', -4), creative('cr5', 'Carousel 2', 'approved', '#334155', '#0f172a', -5), creative('cr6', 'Gift card', 'approved', '#f43f5e', '#7c2d12', -9),
        ],
        drives: [{ id: 'd1', title: 'Store shoot, December', url: 'https://drive.google.com/drive/folders/sample-folder', note: '86 photos' }],
        invoices: [
            { id: 'i1', number: 'NB-SAMPLE-12', title: 'December retainer', issued: day(-6), dueDate: day(4), total: 85000, due: 85000, paid: 0, state: 'pending', payOnline: true },
            { id: 'i0', number: 'NB-SAMPLE-09', title: 'November retainer', issued: day(-36), dueDate: day(-26), total: 85000, due: 0, paid: 85000, state: 'paid', payOnline: true },
        ],
        documents: [{ id: 'a1', kind: 'agreement', title: 'Winter campaign contract', number: 'AG-1', value: 255000, date: iso(-50), label: 'Signed', tone: 'green', needsYou: false, url: '/agreement/sample' }],
        messages: [{ id: 'm1', from: 'team', name: 'Newbi team', text: 'The December report is up. The reel did really well.', at: iso(-1) }, { id: 'm2', from: 'client', name: 'Priya', text: 'Saw it, lovely. Let’s do more like that.', at: iso(-0.8) }],
    };
};

let db = null;
const empty = () => ({ ...build(), id: 'empty', name: 'New brand (sample)', logo: '', intro: '', work: [], tickets: [], settlements: [], reports: [], campaigns: [], creatives: [], drives: [], invoices: [], documents: [], messages: [], contact: { name: '', phone: '', email: '' } });
const ok = (data = {}) => ({ ok: true, data: structuredClone(data) });
const no = (error) => ({ ok: false, status: 400, code: 'sample', error, field: null });

export const answer = (action, body) => {
    db = db || { sample: build(), empty: empty() };
    window.__sampleExport = sampleExport;
    const v = db[body.id] || db.sample;
    if (action === 'client-list') return ok({ email: v.me.email, team: false, clients: Object.values(db).map(({ id, name, logo, type }) => ({ id, name, logo, type })) });
    if (action === 'client-door') return ok({ client: { name: v.name, logo: v.logo } });
    if (action === 'client-view') return ok({ view: { ...v, me: { ...v.me, preview: window.location.pathname.startsWith('/admin') } } });
    if (action === 'client-message') { v.messages.push({ id: `m${Date.now()}`, from: 'client', name: 'Priya', text: body.text, at: iso(0) }); return ok({}); }
    if (action === 'client-decide' || action === 'client-comment') {
        const c = v.creatives.find(x => x.id === body.creativeId);
        if (body.decision) Object.assign(c, { status: body.decision, decidedAt: iso(0), decidedBy: 'Priya' });
        if (body.note || body.text) c.comments.push({ id: `c${Date.now()}`, from: 'client', name: 'Priya', text: body.note || body.text, at: iso(0) });
        return ok({ creative: c });
    }
    const client = { ...v, status: 'active', people: [{ email: v.me.email, name: v.me.name, approve: true, billing: true }], campaignIds: ['c1'], eventIds: ['e1'], invoiceIds: ['i1'], proposalIds: [], agreementIds: [] };
    if (action === 'client-admin-list') return ok({ clients: Object.values(db).map(x => ({ id: x.id, name: x.name, type: x.type, logo: x.logo, status: 'active', people: 1, waiting: x.creatives.filter(c => c.status === 'review').length, changes: x.creatives.filter(c => c.status === 'changes').length, unanswered: false, lastSeen: iso(-1) })) });
    if (action === 'client-admin-get') return ok({ client, can: { manage: true, finance: true }, creatives: v.creatives, reports: v.reports, messages: v.messages });
    if (action === 'client-admin-options') return ok({ campaigns: [], events: [], proposals: [], agreements: [], invoices: [] });
    if (action === 'client-admin-save') { Object.assign(v, body.patch); return ok({ client: { ...client, ...body.patch } }); }
    if (action === 'client-admin-report') {
        const r = body.report;
        v.reports = v.reports.filter(x => x.id !== r.id);
        if (body.op === 'delete') return ok({});
        if (!r.rows?.length && !r.files?.length) return no('Add the numbers or a report file first.');
        const saved = { breakdowns: {}, extras: {}, files: [], ...r, title: r.title || `${AD_PLATFORMS[r.platform]} ads`, id: r.id || `r${Date.now()}`, createdAt: r.createdAt || iso(0) };
        v.reports = [saved, ...v.reports].sort((a, b) => b.to.localeCompare(a.to));
        return ok({ report: saved });
    }
    if (action === 'client-admin-creative' && body.op === 'add') {
        v.creatives = [...body.files.map((f, i) => creative(`n${Date.now()}${i}`, f.title || f.name || 'New creative', 'review', '#1f2937', '#10b981', 0, { group: body.group, caption: body.caption, due: body.due })), ...v.creatives];
        return ok({ emailed: body.tell });
    }
    return no('This is a sample client, so this is switched off here.');
};
