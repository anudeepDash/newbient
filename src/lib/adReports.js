/*
 * Ad reports on a client's dashboard: reading an export from Meta Ads Manager or Google
 * Ads, adding it up, and saying what happened in words. Used through clientDashboard.js.
 * Pure functions only, and no browser-only imports (the server cleans reports with these).
 *
 *   client_workspaces/{id}/reports/{id}
 *       title, platform, from, to, resultLabel, reach, note, next, link
 *       rows: [{ date, campaign, kind, spend, impressions, reach, clicks, results, value }]   kind: what `results` counts, when the export says
 *       breakdowns: { ad, adset, age, gender, placement, device, region: [{ name, spend, impressions, clicks, results, value }] }
 *       extras: { videoViews, landingViews, … }
 *       files: [{ id, url, name, type, size }]   the finished report, for the client to download
 */

/* ── Numbers in words ── */

export const rupees = (n) => {
    const v = Number(n) || 0;
    return `₹${v.toLocaleString('en-IN', Math.abs(v) < 100 && !Number.isInteger(v) ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;
};
/** 1,24,000 → "1.24 lakh"; small numbers stay exact. */
export const countWords = (n) => {
    const v = Number(n) || 0;
    const short = (x) => x.toLocaleString('en-IN', { maximumFractionDigits: x < 10 ? 2 : 1 });
    if (v >= 1e7) return `${short(v / 1e7)} crore`;
    if (v >= 1e5) return `${short(v / 1e5)} lakh`;
    return Math.round(v).toLocaleString('en-IN');
};
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dayShort = (iso) => { const [, m, d] = String(iso).split('-').map(Number); return m && d ? `${d} ${MONTHS[m - 1].replace(/^./, c => c.toUpperCase())}` : ''; };

/* ── The shape ── */

export const AD_PLATFORMS = { meta: 'Instagram & Facebook', google: 'Google', youtube: 'YouTube', snapchat: 'Snapchat', linkedin: 'LinkedIn', other: 'Ads' };
const SUMS = ['spend', 'impressions', 'clicks', 'results', 'value'];
const NUMBERS = [...SUMS, 'reach'];
export const MAX_AD_ROWS = 1000;
const MAX_FILE_ROWS = 50000;
const MAX_GROUP = 40;

/** The ways a report can be split, besides campaign and day. */
export const AD_BREAKDOWNS = {
    ad: { label: 'Ads', one: 'ad' },
    adset: { label: 'Ad sets', one: 'ad set' },
    age: { label: 'Age', one: 'age group' },
    gender: { label: 'Gender', one: 'gender' },
    placement: { label: 'Where they saw it', one: 'place' },
    device: { label: 'Device', one: 'device' },
    region: { label: 'City or state', one: 'place' },
};
/** Other things people did, when the export has them. */
export const AD_EXTRAS = {
    videoViews: 'video plays', engagements: 'likes, comments and shares', profileVisits: 'profile visits', follows: 'new followers',
    landingViews: 'website visits', carts: 'added to cart', checkouts: 'started checkout', messages: 'chats started',
};

export const cleanAdRows = (rows) => (Array.isArray(rows) ? rows : []).slice(0, MAX_AD_ROWS).map(r => {
    const out = {
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(r?.date || '')) ? r.date : '',
        campaign: String(r?.campaign || '').trim().slice(0, 160),
        kind: String(r?.kind || '').trim().slice(0, 40),
    };
    NUMBERS.forEach(k => { out[k] = Math.max(0, round2(r?.[k])); });
    return out;
}).filter(r => NUMBERS.some(k => r[k] > 0));

export const cleanBreakdowns = (v) => Object.fromEntries(Object.keys(AD_BREAKDOWNS).map(key => [key, (Array.isArray(v?.[key]) ? v[key] : []).slice(0, MAX_GROUP).map(r => ({
    name: String(r?.name || '').trim().slice(0, 160), ...Object.fromEntries(SUMS.map(k => [k, Math.max(0, round2(r?.[k]))])),
})).filter(r => r.name && SUMS.some(k => r[k] > 0))]).filter(([, list]) => list.length));

export const cleanExtras = (v) => Object.fromEntries(Object.keys(AD_EXTRAS).map(k => [k, Math.max(0, Math.round(Number(v?.[k]) || 0))]).filter(([, n]) => n > 0));

/* ── Adding up ── */

/**
 * When campaigns had different goals (leads here, website visits there), their results can't be added up: this is
 * each kind on its own, [{ kind, results, spend, campaigns, cost }], most money first. [] when there is one kind.
 */
export const adGoals = (report) => {
    const goals = new Map();
    (report?.rows || []).forEach(r => {
        if (!r.kind) return;
        const g = goals.get(r.kind) || { kind: r.kind, results: 0, spend: 0, names: new Set() };
        g.results += Number(r.results) || 0;
        g.spend += Number(r.spend) || 0;
        g.names.add(r.campaign);
        goals.set(r.kind, g);
    });
    const list = [...goals.values()].filter(g => g.results > 0);
    return list.length < 2 ? [] : list.map(({ names, ...g }) => ({ ...g, spend: round2(g.spend), campaigns: names.size, cost: round2(g.spend / g.results) })).sort((a, b) => b.spend - a.spend);
};

/**
 * A report's totals. Reach is people, so it can't be added up across days or
 * campaigns (the same person would count twice): it is only known when the team
 * typed it in or the report is a single row. `value` is the sales the ads brought.
 */
export const adTotals = (report) => {
    const rows = report?.rows || [];
    const sum = (k) => round2(rows.reduce((a, r) => a + (Number(r[k]) || 0), 0));
    const t = { spend: sum('spend'), impressions: sum('impressions'), clicks: sum('clicks'), results: adGoals(report).length ? 0 : sum('results'), value: sum('value') };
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
        const cur = map.get(id) || { [key]: id, kind: '', spend: 0, impressions: 0, clicks: 0, results: 0, value: 0 };
        SUMS.forEach(k => { cur[k] = round2(cur[k] + (Number(r[k]) || 0)); });
        cur.kind = cur.kind || r.kind || '';
        map.set(id, cur);
    });
    return [...map.values()];
};
export const adsByDay = (report) => groupRows(report?.rows, 'date').sort((a, b) => a.date.localeCompare(b.date));
export const adsByCampaign = (report) => groupRows(report?.rows, 'campaign').sort((a, b) => b.spend - a.spend);
export const hasAdNumbers = (report) => Boolean(report?.rows?.length);

const DAY = 86400000;
const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
export const reportDays = (report) => Math.round((ms(report?.to) - ms(report?.from)) / DAY) + 1 || 0;

/**
 * One number over some days ([{ date, [key] }], sorted), quiet days as zero; weeks when there are too many days to read.
 * `from` and `to` can widen it. → { unit: 'day' | 'week', points: [{ date, end, value }] }
 */
export const daySeries = (days, key, { from, to, maxDays = 45 } = {}) => {
    if (!days?.length) return { unit: 'day', points: [] };
    const first = Math.min(ms(days[0].date), ms(from) || Infinity);
    const last = Math.max(ms(days[days.length - 1].date), ms(to) || 0);
    const byDate = new Map(days.map(d => [d.date, d[key] || 0]));
    const step = (last - first) / DAY + 1 > maxDays ? 7 : 1;
    const points = [];
    for (let t = first; t <= last; t += step * DAY) {
        const end = Math.min(t + (step - 1) * DAY, last);
        let value = 0;
        for (let d = t; d <= end; d += DAY) value += byDate.get(isoOf(d)) || 0;
        points.push({ date: isoOf(t), end: isoOf(end), value: round2(value) });
    }
    return { unit: step === 7 ? 'week' : 'day', points };
};
export const adSeries = (report, key, maxDays = 45) => daySeries(adsByDay(report), key, { from: report?.from, to: report?.to, maxDays });

/* ── In words ── */

/**
 * Campaign names as a client reads them: without the account's own shorthand. "Brand | Sale - Video | SD: 03-12-2026"
 * → { name: 'Sale - Video', started: '2026-12-03' }. What most names start with (the brand) is left out.
 */
export const campaignNames = (names) => {
    const split = (n) => String(n).split(/\s*\|\s*/).filter(Boolean);
    const firsts = names.map(n => split(n)[0]);
    const brand = names.length > 2 ? firsts.find(f => firsts.filter(x => x === f).length > names.length / 2) : '';
    return new Map(names.map(n => {
        let started = '';
        const parts = split(n).filter((part, i, all) => {
            const d = part.match(/^(?:sd|start(?: date)?)\s*[:-]\s*(.+)$/i);
            if (d && cellDate(d[1])) { started = cellDate(d[1]); return false; }
            return !(i === 0 && part === brand && all.length > 1);
        });
        return [n, { name: parts.join(', ') || n, started }];
    }));
};

export const resultWord = (report, n = 2) => {
    const w = String(report?.resultLabel || 'results').trim().toLowerCase() || 'results';
    return Number(n) === 1 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w;
};
/* A result that is only another name for a click or a view would say the same thing twice. */
const resultsAreNew = (report, t) => t.results > 0 && t.results !== t.clicks && t.results !== t.impressions && t.results !== t.reach;

/** The whole report in one sentence. */
export const adHeadline = (report) => {
    const t = adTotals(report);
    const seen = t.reach ? `${countWords(t.reach)} people saw your ads` : t.impressions ? `Your ads were shown ${countWords(t.impressions)} times` : '';
    const got = resultsAreNew(report, t) ? `they brought ${countWords(t.results)} ${resultWord(report, t.results)}`
        : t.clicks ? `they were clicked ${countWords(t.clicks)} ${t.clicks === 1 ? 'time' : 'times'}` : '';
    if (seen && got) return `${seen}, and ${got}.`;
    if (seen) return `${seen}.`;
    return got ? `Your ads ran, and ${got}.` : (t.spend ? `${rupees(t.spend)} went into your ads.` : '');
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
    adGoals(report).forEach(g => out.push(`${countWords(g.results)} ${g.kind}, at ${rupees(g.cost)} each.`));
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
    .filter(r => r.id !== report?.id && hasAdNumbers(r) && r.platform === report?.platform && String(r.to || '') < String(report?.to || ''))
    .sort((a, b) => String(b.to).localeCompare(String(a.to)))[0] || null;

/**
 * Change against the report before, in %: { spend, reach, impressions, clicks, results, value, costPerClick, costPerResult }.
 * Totals only when both cover about as many days; results only when both count the same thing.
 */
export const compareAds = (report, previous) => {
    if (!hasAdNumbers(report) || !hasAdNumbers(previous)) return {};
    const t = adTotals(report);
    const b = adTotals(previous);
    const [x, y] = [reportDays(report), reportDays(previous)];
    const sameLength = x > 0 && y > 0 && Math.abs(x - y) <= Math.max(1, Math.min(x, y) * 0.1);
    const sameResult = resultWord(report) === resultWord(previous);
    const keys = [...(sameLength ? ['spend', 'reach', 'impressions', 'clicks', 'value', ...(sameResult ? ['results'] : [])] : []), 'costPerClick', ...(sameResult ? ['costPerResult'] : [])];
    return Object.fromEntries(keys.filter(k => t[k] > 0 && b[k] > 0).map(k => [k, Math.round(((t[k] - b[k]) / b[k]) * 100)]));
};

/** From seeing an ad to doing something: [{ key, label, value }], each step smaller than the one before. */
export const adFunnel = (report) => {
    const t = adTotals(report);
    const x = report?.extras || {};
    const steps = [
        { key: 'impressions', label: 'Times shown', value: t.impressions },
        { key: 'clicks', label: 'Clicks', value: t.clicks },
        { key: 'landingViews', label: 'Website visits', value: x.landingViews },
        { key: 'carts', label: 'Added to cart', value: x.carts },
        { key: 'checkouts', label: 'Started checkout', value: x.checkouts },
        { key: 'results', label: resultWord(report).replace(/^./, c => c.toUpperCase()), value: resultsAreNew(report, t) ? t.results : 0 },
    ];
    const out = [];
    steps.filter(s => s.value > 0).forEach(s => { if (!out.length || s.value < out[out.length - 1].value) out.push(s); });
    return out.length > 1 ? out : [];
};

/** What is worth counting in this report: results when there are enough to compare, otherwise clicks. */
export const adMetric = (report) => {
    const t = adTotals(report);
    if (t.results > 0) return { key: 'results', word: resultWord(report), one: resultWord(report, 1), total: t.results, cost: t.costPerResult };
    return { key: 'clicks', word: 'clicks', one: 'click', total: t.clicks, cost: t.costPerClick };
};

const UNKNOWN = /^(unknown|other|others|undetermined|uncategori[sz]ed|not set|\(not set\))$/i;
/** What stood out, each as a title and a sentence: [{ id, title, text }]. Says nothing when the numbers are too small to mean anything. */
export const adHighlights = (report) => {
    const out = [];
    const m = adMetric(report);
    if (m.total < 10) return out;
    const least = Math.max(5, m.total * 0.05);
    const cheapest = (list) => {
        const fit = list.filter(r => r[m.key] >= least && r.spend > 0).map(r => ({ ...r, cost: r.spend / r[m.key] })).sort((a, b) => a.cost - b.cost);
        return list.length > 1 && fit[0] && m.cost && fit[0].cost <= m.cost * 0.9 ? fit[0] : null;
    };
    const say = (r) => `${countWords(r[m.key])} ${m.word} at ${rupees(round2(r.cost))} each. The average was ${rupees(m.cost)}.`;
    const ad = cheapest(report.breakdowns?.ad || []);
    const campaigns = adsByCampaign(report);
    const campaign = cheapest(campaigns);
    if (ad) out.push({ id: 'ad', title: `${m.key === 'clicks' ? 'Cheapest clicks' : 'Best ad'}: ${ad.name}`, text: say(ad) });
    if (campaign) out.push({ id: 'campaign', title: `${m.key === 'clicks' ? 'Cheapest clicks' : 'Best campaign'}: ${campaignNames(campaigns.map(c => c.campaign)).get(campaign.campaign).name}`, text: say(campaign) });
    const top = (key) => {
        const list = report.breakdowns?.[key] || [];
        const sum = list.reduce((a, r) => a + r[m.key], 0);
        const best = [...list].filter(r => !UNKNOWN.test(r.name)).sort((a, b) => b[m.key] - a[m.key])[0];
        const share = best && sum ? Math.round((best[m.key] / sum) * 100) : 0;
        return list.length > 1 && best[m.key] >= least ? { name: best.name, share } : null;
    };
    const age = top('age');
    const place = top('placement');
    const region = top('region');
    if (age) out.push({ id: 'age', title: `Ages ${age.name} responded most`, text: `${age.share}% of ${m.word} came from them.` });
    if (place) out.push({ id: 'placement', title: `${place.name} did the most`, text: `${place.share}% of ${m.word} came from there.` });
    if (region) out.push({ id: 'region', title: `Strongest in ${region.name}`, text: `${region.share}% of ${m.word} came from there.` });
    const days = adsByDay(report);
    const best = days.length >= 5 ? [...days].sort((a, b) => b[m.key] - a[m.key])[0] : null;
    if (best?.[m.key] >= 3) out.push({ id: 'day', title: `Best day: ${dayShort(best.date)}`, text: `${countWords(best[m.key])} ${best[m.key] === 1 ? m.one : m.word} in one day.` });
    return out.slice(0, 4);
};

/* ── Reading an export ── */

/* Each field's possible headings, the best first: an export often has several. */
const AD_COLUMNS = {
    campaign: [/^campaign( name)?$/],
    adset: [/^(ad ?set|ad ?group)( name)?$/],
    ad: [/^ad( name)?$/],
    day: [/^day$/, /^date$/],
    start: [/^reporting starts$/],
    end: [/^reporting ends$/],
    spend: [/^amount spent.*$/, /^(spend|cost|total spent?)$/],
    impressions: [/^impressions$/, /^impr\.?$/, /^views$/],
    reach: [/^(reach|accounts cent(er|re) accounts reached|unique users)$/],
    clicks: [/^link clicks$/, /^clicks$/, /^clicks \(all\)$/, /^interactions$/],
    results: [/^results$/, /^(website )?purchases$/, /^leads$/, /^conversions$/],
    value: [/^(purchases? conversion value|website purchases conversion value|conv\. value|conversion value|revenue|total conversion value)$/],
    resultType: [/^result (type|indicator)$/],
    currency: [/^currency( code)?$/],
    age: [/^age( range)?$/],
    gender: [/^gender$/],
    placement: [/^(platform|publisher platform)$/, /^placement$/, /^network( \(with search partners\))?$/],
    device: [/^(impression device|device platform|device)$/],
    region: [/^city$/, /^region$/, /^(state|location|user location)$/],
    videoViews: [/^3-second video plays$/, /^(video plays|video views|trueview views)$/, /^thruplays$/],
    engagements: [/^post engagements?$/],
    profileVisits: [/^instagram profile visits$/],
    follows: [/^(instagram follows|follows or likes)$/],
    landingViews: [/^(website )?landing page views$/],
    carts: [/^(website )?adds to cart$/],
    checkouts: [/^(website )?checkouts initiated$/],
    messages: [/^messaging conversations started$/],
};
const DIMENSIONS = ['day', ...Object.keys(AD_BREAKDOWNS)];

const mapOf = (row) => {
    const map = {};
    const names = row.map(c => c.toLowerCase());
    Object.entries(AD_COLUMNS).forEach(([key, list]) => {
        for (const re of list) {
            const i = names.findIndex(n => re.test(n));
            if (i >= 0) { map[key] = i; return; }
        }
    });
    return map;
};

const cellNumber = (v) => {
    const n = Number(String(v ?? '').replace(/[₹,\s]|INR|Rs\.?/gi, ''));
    return Number.isFinite(n) ? n : 0;
};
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
    // A date range line has commas too ("December 1, 2026 - December 7, 2026"), so look for a heading we know.
    const known = lines.slice(0, 15).findIndex(l => ['\t', ',', ';'].some(s => Object.keys(mapOf(l.split(s).map(c => c.replace(/^"|"$/g, '').trim()))).length >= 2));
    const head = known >= 0 ? known : lines.slice(0, 15).findIndex(l => columns(l) >= 3);
    return lines.slice(Math.max(0, head)).join('\n');
};

/** The days in Google's title lines ("1 December 2026 - 7 December 2026") → { from, to }, or {}. */
export const adsTitleDates = (lines) => {
    for (const line of (lines || []).slice(0, 15)) {
        const parts = String(line ?? '').replace(/^[\uFEFF"\s]+|["\s,;]+$/g, '').split(/\s+[-–]\s+/);
        const [from, to] = parts.length === 2 ? parts.map(cellDate) : [];
        if (from && to && from <= to) return { from, to };
    }
    return {};
};

/* Ads Manager's own names for results, in words. */
const RESULT_NAMES = [
    [/purchase/, 'purchases'], [/lead/, 'leads'], [/landing_page/, 'website visits'], [/messaging|conversation_started/, 'chats'], [/link_click/, 'link clicks'],
    [/thruplay|video/, 'video views'], [/app_install|mobile_app_install/, 'app installs'], [/registration/, 'sign-ups'], [/initiate_?checkout|checkouts?_initiated/, 'checkouts started'], [/add_to_cart/, 'added to cart'], [/view_content/, 'page views'], [/profile_visit/, 'profile visits'],
    [/post_engagement|page_engagement|post_interaction/, 'likes, comments and shares'], [/^reach$/, 'people reached'], [/impressions/, 'views'],
];
const resultName = (type) => {
    const s = String(type || '').toLowerCase().replace(/[\s-]+/g, '_');
    const hit = RESULT_NAMES.find(([re]) => re.test(s));
    if (hit) return hit[1];
    const plain = s.replace(/^actions:|offsite_conversion\.fb_pixel_|onsite_conversion\./g, '').replace(/_/g, ' ').trim();
    return /^[a-z ]{3,40}$/.test(plain) ? plain : '';
};

const PLACE_NAMES = { audience_network: 'Other apps', 'audience network': 'Other apps', threads: 'Threads', messenger: 'Messenger' };
const niceName = (key, v) => {
    if (['ad', 'adset', 'region', 'age'].includes(key)) return v;
    const s = PLACE_NAMES[v.toLowerCase()] || v.replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
};

/* Subtotals among the rows ("All", or an empty cell, where others name a day or an age) would count the same money twice. */
const withoutSubtotals = (rows, dims) => {
    if (!dims.length) return rows;
    const open = (r) => dims.filter(d => !r[d]);
    const near = (a, b) => Math.abs(a - b) <= Math.max(1, b * 0.02);
    const full = new Map();
    rows.filter(r => !open(r).length).forEach(r => { if (!full.has(r.campaign)) full.set(r.campaign, []); full.get(r.campaign).push(r); });
    return rows.filter(r => {
        const blank = open(r);
        if (!blank.length) return true;
        let spend = 0;
        let shown = 0;
        let parts = 0;
        for (const x of full.get(r.campaign) || []) {
            if (dims.some(d => r[d] && x[d] !== r[d])) continue;
            parts += 1; spend += x.spend; shown += x.impressions;
        }
        return !(parts > 0 && near(spend, r.spend) && near(shown, r.impressions));
    });
};

/**
 * A table from an ads export → { rows, breakdowns, extras, from, to, reach, resultLabel, mixed, google, columns } or { error }.
 * Heading rows above the table (Google adds two) and "Total" rows are skipped; a total row's reach is kept, as it is
 * the only true one. Rows are added up by campaign and day, and once more for each breakdown the file has.
 * `mixed`: the kinds of result, when the file counts more than one.
 */
export const readAdsTable = (table) => {
    const rows = (table || []).map(r => r.map(c => String(c ?? '').replace(/^\uFEFF/, '').trim()));
    let head = -1;
    let map = {};
    rows.slice(0, 15).forEach((row, i) => {
        const m = mapOf(row);
        if (Object.keys(m).length > Object.keys(map).length) { map = m; head = i; }
    });
    if (head < 0 || (map.spend === undefined && map.impressions === undefined)) {
        return { error: 'We couldn’t find the columns. Export a report with the campaign name, amount spent and impressions.' };
    }
    if (rows.length - head > MAX_FILE_ROWS) return { error: `The file has more than ${MAX_FILE_ROWS.toLocaleString('en-IN')} rows. Export it for fewer days.` };
    const at = (row, k) => (map[k] === undefined ? '' : row[map[k]] ?? '');
    const title = adsTitleDates(rows.slice(0, head).map(r => r.filter(Boolean).join(', ')));
    const headings = rows[head].map(c => c.toLowerCase());
    let currency = (headings[map.spend] || '').match(/\(([a-z]{3})\)/)?.[1]?.toUpperCase() || '';
    let totalReach = 0;
    let from = '';
    let to = '';
    const named = ['campaign', 'adset', 'ad'].filter(k => map[k] !== undefined);
    const types = new Set();
    let read = [];
    rows.slice(head + 1).forEach(row => {
        const name = named.map(k => at(row, k)).find(Boolean) || '';
        const isTotal = row.some(c => /^total\s*(:|$|[-–])/i.test(c)) || (named.length > 0 && !name);
        if (isTotal) { totalReach = Math.max(totalReach, cellNumber(at(row, 'reach'))); return; }
        currency = currency || (/^[a-z]{3}$/i.test(at(row, 'currency')) ? at(row, 'currency').toUpperCase() : '');
        const day = cellDate(at(row, 'day'));
        const start = day || cellDate(at(row, 'start'));
        const end = day || cellDate(at(row, 'end')) || start;
        if (start && (!from || start < from)) from = start;
        if (end && end > to) to = end;
        const r = { campaign: name, start, end, resultType: resultName(at(row, 'resultType')) };
        NUMBERS.forEach(k => { r[k] = Math.max(0, cellNumber(at(row, k))); });
        Object.keys(AD_EXTRAS).forEach(k => { r[k] = Math.max(0, cellNumber(at(row, k))); });
        // A row that covers several days isn't one day of the chart.
        r.day = start && start === end ? start : '';
        Object.keys(AD_BREAKDOWNS).forEach(k => { const v = at(row, k); r[k] = /^(all|--)?$/i.test(v) ? '' : niceName(k, v).slice(0, 160); });
        if (r.results > 0 && r.resultType) types.add(r.resultType);
        read.push(r);
    });
    if (currency && currency !== 'INR') return { error: `The money in this file is in ${currency}, and reports show rupees. Export it in INR, or type the numbers.` };
    read = withoutSubtotals(read, DIMENSIONS.filter(d => read.some(r => r[d])));

    const group = (keyOf, make) => {
        const groups = new Map();
        read.forEach(r => {
            const id = keyOf(r);
            if (!id) return;
            const cur = groups.get(id) || { ...make(r), ...Object.fromEntries(NUMBERS.map(k => [k, 0])), n: 0 };
            SUMS.forEach(k => { cur[k] += r[k]; });
            // People can't be added up: only one line's own number is true.
            cur.n += 1;
            cur.reach = cur.n === 1 ? r.reach : 0;
            groups.set(id, cur);
        });
        return [...groups.values()];
    };
    const byDay = group(r => `${r.day}|${r.campaign}|${r.resultType}`, r => ({ date: r.day, campaign: r.campaign, kind: r.resultType }));
    if (byDay.length > MAX_AD_ROWS) return { error: `The file has more than ${MAX_AD_ROWS.toLocaleString('en-IN')} campaigns and days. Export it for fewer days.` };
    const clean = cleanAdRows(byDay);
    if (!clean.length) return { error: 'The file has no numbers in it.' };
    const breakdowns = cleanBreakdowns(Object.fromEntries(Object.keys(AD_BREAKDOWNS).filter(k => map[k] !== undefined)
        // With no campaign column the ad sets or ads already are the campaigns.
        .filter(k => named[0] !== k)
        .map(k => [k, group(r => r[k], r => ({ name: r[k] })).sort((a, b) => b.spend - a.spend || b.impressions - a.impressions)])));
    const heading = headings[map.results] || '';
    return {
        rows: clean, breakdowns, from: from || title.from || '', to: to || title.to || '', reach: totalReach,
        extras: cleanExtras(Object.fromEntries(Object.keys(AD_EXTRAS).map(k => [k, read.reduce((a, r) => a + r[k], 0)]))),
        resultLabel: types.size === 1 ? [...types][0] : (/purchase|lead|conversion/.test(heading) ? heading.replace(/^website /, '') : ''),
        mixed: types.size > 1 ? [...types] : [],
        google: headings.some(h => /^impr\.?$/.test(h)),
        columns: Object.keys(map),
    };
};
