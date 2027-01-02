/*
 * The Ask Newbi report in plain words (pages/Admin/AskNewbiReport), worked out from its
 * counts (api/_lib/askReport.js). Pure, so it can be tested.
 */
const num = (n) => (Number(n) || 0).toLocaleString('en-IN');
const total = (list = []) => list.reduce((n, x) => n + x.n, 0);
const pct = (n, of) => (of > 0 ? Math.round((n / of) * 100) : 0);
const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
export const hourName = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

/* Questions about Newbi, the ones it had something for, and that as a share of a hundred. */
export const askFound = (r) => {
    const about = Math.max(0, r.totals.asked - r.totals.off);
    const found = Math.max(0, about - r.totals.missed);
    return { about, found, share: pct(found, about) };
};

export const askHeadline = (r) => {
    const { about, share } = askFound(r);
    if (!about) return 'No questions about Newbi in this stretch yet.';
    const asked = `People asked ${plural(about, 'question', 'questions')}`;
    return share >= 99 ? `${asked}, and Newbi had something for nearly all of them.` : `${asked}. Newbi had something for ${share}% of them.`;
};

/* More or less than the stretch before, in percent; undefined with nothing to compare. */
export const askChange = (now, was) => (was > 0 ? Math.round(((now - was) / was) * 100) : undefined);

/* From asking to doing something about it. */
export const askSteps = (r) => {
    const { about, found } = askFound(r);
    const t = r.taps || {};
    const did = (t.book || 0) + (t['tap-going'] || 0) + (t['tap-squad'] || 0) + (t['tap-follow'] || 0);
    const steps = [{ key: 'asked', label: 'Asked', value: about }, { key: 'found', label: 'Found something', value: found }, { key: 'open', label: 'Opened a card', value: t.open || 0 }, { key: 'did', label: 'Booked, going, squad or follow', value: did }];
    return steps.map((s, i) => {
        const before = steps[i - 1]?.value;
        if (!i) return { ...s, hint: 'The start' };
        if (!before || !s.value) return { ...s, hint: 'None yet' };
        const oneIn = before / s.value;
        return { ...s, hint: i === 1 ? `${pct(s.value, before)}% of questions` : oneIn < 0.95 ? `${(s.value / before).toFixed(1)} for each` : oneIn < 1.95 ? `${pct(s.value, before)}% of those` : `1 in every ${num(Math.round(oneIn))}` };
    });
};

/* Questions over time: by day, and by week when there are too many days to read. → { unit, points: [{ date, end, value }] } */
export const askSeries = (r) => {
    if (r.series.length <= 31) return { unit: 'day', points: r.series.map(s => ({ date: s.day, value: s.asked })) };
    const weeks = [];
    for (let end = r.series.length; end > 0; end -= 7) {
        const days = r.series.slice(Math.max(0, end - 7), end);
        weeks.unshift({ date: days[0].day, end: days[days.length - 1].day, value: days.reduce((n, d) => n + d.asked, 0) });
    }
    return { unit: 'week', points: weeks };
};

const WHEN = { 'This weekend': 'The weekend is what they plan for', 'Next weekend': 'They plan a week ahead', Tonight: 'They want something tonight', Today: 'They want something today', Tomorrow: 'They’re planning for tomorrow' };
const BUDGET = { Free: 'Free comes up the most', 'Up to ₹500': '₹500 is the usual budget', 'Up to ₹1,000': '₹1,000 is the usual budget', 'Up to ₹2,000': '₹2,000 is the usual budget', 'Over ₹2,000': 'They’re ready to spend over ₹2,000' };

/* Up to four things worth knowing. Only said when there is enough behind them. */
export const askHighlights = (r, least = 5) => {
    const out = [];
    const { about } = askFound(r);
    const [city, type, when, budget] = [r.cities[0], r.types[0], r.when[0], r.budgets[0]];
    if (type?.n >= least) out.push({ id: 'type', title: `${type.name} is what they want most`, text: `${plural(type.n, 'question', 'questions')}${r.types[1] ? `, then ${r.types[1].name} with ${num(r.types[1].n)}` : ''}.` });
    if (city?.n >= least) out.push({ id: 'city', title: `${city.name} asks the most`, text: `${pct(city.n, about)}% of questions${r.cities[1] ? `, then ${r.cities[1].name} with ${pct(r.cities[1].n, about)}%` : ''}.` });
    if (when?.n >= least) out.push({ id: 'when', title: WHEN[when.name] || `${when.name} comes up the most`, text: `${pct(when.n, total(r.when))}% of questions that named a day said so.` });
    const hours = r.hours.map((h, i) => ({ h: h.hour, n: h.n + (r.hours[(i + 1) % 24]?.n || 0) + (r.hours[(i + 2) % 24]?.n || 0) })).sort((a, b) => b.n - a.n)[0];
    if (hours?.n >= least) out.push({ id: 'hour', title: `Busiest from ${hourName(hours.h)} to ${hourName((hours.h + 3) % 24)}`, text: `${pct(hours.n, total(r.hours))}% of questions come in those three hours.` });
    if (budget?.n >= least) out.push({ id: 'budget', title: BUDGET[budget.name] || budget.name, text: `${pct(budget.n, total(r.budgets))}% of people who gave a budget.` });
    return out.slice(0, 4);
};
