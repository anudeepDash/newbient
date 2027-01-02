import { format } from 'date-fns';

/*
 * An answer Ask Newbi can draw: { layout, lead, word, text, cards, next, by }.
 *
 *   localAnswer     the app's own answer, from the short list alone. It is what people
 *                   get when the AI is off, busy or used up for the day, so the chat never
 *                   fails; and for questions about their own things it is the only answer,
 *                   because those never leave the phone.
 *   completeAnswer  the AI's choice (keys and a few words) turned into the same shape, with
 *                   every fact taken from the app's own data.
 * cards: [{ thing, why, me }]. why: a few words on how it fits the question. me: the personal
 * reason ({ tag, why } from lib/taste), shown beside the person's face tile.
 * Pure (t is passed in), so it can be tested.
 */

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const MOOD_NAMES = { loud: 'Loud', chill: 'Easy', dance: 'Dance floors', funny: 'Laughs', date: 'Date nights', family: 'Family days out' };

/* A few words on why a thing answers the question, from facts alone; null when there's nothing worth saying. */
export const factWhy = (t, { thing, match = {} }, ask) => {
    if (thing.kind === 'campaign') return thing.reward ? t('You get {reward}', { reward: thing.reward }) : null;
    if (thing.kind === 'task' || thing.kind === 'program') return thing.gets || null;
    if (thing.kind === 'price') return thing.was ? t('{price} for students, usually {was}', { price: rupees(thing.price), was: rupees(thing.was) }) : t('A student price');
    const act = (match.words || []).find(w => (thing.lineup || []).some(a => String(a).toLowerCase().includes(w)));
    if (act) return t('{name} is on the bill', { name: (thing.lineup || []).find(a => String(a).toLowerCase().includes(act)) });
    if (match.free || (ask?.free && thing.free)) return t('Free entry');
    if (match.budget && thing.free) return t('Free, so well inside your budget');
    if (match.budget && ask?.budget && thing.price) {
        const under = ask.budget - thing.price;
        return under >= 50 ? t('{amount} under your budget', { amount: rupees(under) }) : t('Just inside your budget');
    }
    if (match.type) return t('{type}, like you asked', { type: match.type });
    if (thing.kind === 'trips') return thing.priceLabel || null;
    if (thing.kind === 'guestlist') return t('Free with your name on the list');
    if (thing.kind === 'giveaway') return t('Free to enter');
    if (thing.ours) return t('Booked right here on Newbi');
    if (thing.featured) return t('Picked by the Newbi team');
    return null;
};

/* The headline and the line under it when the app answers by itself. */
export const headline = (t, ask, short, count) => {
    const where = ask.city || null;
    const days = ask.rangeWords;
    const kinds = ask.kinds || [];
    if (!count) {
        if (kinds.includes('campaign')) return { lead: t('No campaigns'), word: t('open right now'), text: t('Nothing is open to you at the moment. New ones show up on Home and in Creator first, and I’ll flag them here.') };
        if (kinds.includes('campus')) return { lead: t('Nothing on campus'), word: t('right now'), text: t('No open tasks, brands or student prices at the moment. Campus has the full list when new ones land.') };
        if (kinds.includes('trips')) return { lead: t('No trips'), word: t('open right now'), text: t('There’s no group trip taking bookings at the moment.') };
        return { lead: t('Nothing for'), word: t('that yet'), text: t('I couldn’t find anything listed that fits. Try another day, a bigger budget or a nearby city.') };
    }
    const n = count === 1 ? t('One that fits.') : t('{n} that fit, the best match first.', { n: count });
    if (short.relaxed === 'city') return { lead: where ? t('Not in {city},', { city: where }) : t('Not near you,'), word: t('but close'), text: t('Nothing matched there{days}. These are the closest in other cities.', { days: days ? ` ${days}` : '' }) };
    if (short.relaxed === 'days') return { lead: days ? t('Nothing {days},', { days }) : t('Nothing then,'), word: t('but soon'), text: t('Nothing matched on those days. These are the next ones that fit.') };
    if (short.relaxed === 'all') return { lead: t('The closest'), word: t('I found'), text: t('Nothing matched all of that, so here’s what’s on.') };
    if (kinds.includes('campaign')) return { lead: count === 1 ? t('One open') : t('{n} open', { n: count }), word: t('for you'), text: t('Best fit first: your city, your followers and what you post.') };
    if (kinds.includes('trips')) return { lead: t('Trips you can'), word: t('book now'), text: n };
    if (kinds.includes('guestlist')) return { lead: t('Guestlists'), word: t('open now'), text: n };
    if (kinds.includes('giveaway')) return { lead: t('Giveaways'), word: t('open now'), text: n };
    if (kinds.includes('campus')) return { lead: t('On campus'), word: t('for you'), text: n };
    const what = ask.moods[0] ? t(MOOD_NAMES[ask.moods[0]]) : ask.types[0] || null;
    // A follow-up is named for what it changed ("only Saturday?"), not for what it kept.
    if (ask.follow && days) return { lead: what || t('What’s on'), word: days, text: n };
    if (ask.budget) return { lead: what ? t('{what}, and under', { what }) : t('Under'), word: rupees(ask.budget), text: n };
    if (ask.free) return { lead: what ? t('{what}, and', { what }) : t('Free'), word: what ? t('free') : (days || t('near you')), text: n };
    if (days) return { lead: what ? `${what}` : t('What’s on'), word: days, text: n };
    if (where) return { lead: what ? t('{what} in', { what }) : t('On in'), word: where, text: n };
    if (what) return { lead: what, word: t('near you'), text: n };
    return { lead: t('Picked'), word: t('for you'), text: n };
};

/* Up to `max` for a plan: in the order they happen, no two at the same time, at most two a day. */
export const planPicks = (entries, max = 4) => {
    const dated = entries.filter(e => e.thing.when && ['shows', 'guestlist', 'giveaway', 'price'].includes(e.thing.kind));
    const perDay = new Map();
    const out = [];
    for (const e of dated) {
        const day = format(e.thing.when, 'yyyy-MM-dd');
        const had = perDay.get(day) || [];
        if (had.length >= 2 || had.some(x => (x.thing.timeLabel || '') === (e.thing.timeLabel || ''))) continue;
        perDay.set(day, [...had, e]);
        out.push(e);
        if (out.length >= max) break;
    }
    return out.sort(byTime);
};

const minutes = (label) => {
    const m = String(label || '').match(/(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m/i);
    if (!m) return null;
    return ((Number(m[1]) % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(m[2] || 0);
};
const byTime = (a, b) => (a.thing.when?.getTime() ?? Infinity) - (b.thing.when?.getTime() ?? Infinity) || (minutes(a.thing.timeLabel) ?? 0) - (minutes(b.thing.timeLabel) ?? 0);

/*
 * A plan's cards as days of stops, with what it costs:
 * { days: [{ key, date, stops: [{ card, time, ap, gap }] }], bill: [{ key, title, amount, label }], total, open }
 * gap: whole hours to the next stop on the same day. open: how many have no price to add.
 */
export const planOf = (t, cards) => {
    const sorted = [...cards].sort(byTime);
    const days = [];
    sorted.forEach((card) => {
        const key = card.thing.when ? format(card.thing.when, 'yyyy-MM-dd') : 'open';
        let day = days.find(d => d.key === key);
        if (!day) { day = { key, date: card.thing.when || null, stops: [] }; days.push(day); }
        const m = String(card.thing.timeLabel || '').match(/^(\d{1,2}(?::\d{2})?)\s*([AP]M)$/i);
        day.stops.push({ card, time: m ? (m[1].includes(':') ? m[1] : `${m[1]}:00`) : null, ap: m ? m[2].toUpperCase() : null, at: minutes(card.thing.timeLabel) });
    });
    days.forEach(day => day.stops.forEach((stop, i) => {
        const next = day.stops[i + 1];
        const hours = next && stop.at !== null && next.at !== null ? Math.round((next.at - stop.at) / 60) : 0;
        stop.gap = hours >= 2 ? t('{n} hours to the next one', { n: hours }) : null;
    }));
    const bill = sorted.map(({ thing }) => ({ key: thing.key, title: thing.title, amount: thing.free ? 0 : Number(thing.price) || null, label: thing.free ? t('Free') : thing.price ? rupees(thing.price) : t('See prices') }));
    return { days, bill, total: bill.reduce((sum, b) => sum + (b.amount || 0), 0), open: bill.filter(b => b.amount === null).length };
};

/* Two things side by side: the rows worth comparing, [{ label, a, b, best }] (best: 'a' | 'b' | null). */
export const versusOf = (t, [a, b]) => {
    const rows = [];
    const add = (label, x, y, best = null) => { if (x || y) rows.push({ label, a: x || '–', b: y || '–', best }); };
    const day = (thing) => (thing.when ? format(thing.when, 'EEE d MMM') : null);
    if (day(a.thing) !== day(b.thing)) add(t('When'), day(a.thing), day(b.thing));
    add(t('Starts'), a.thing.timeLabel, b.thing.timeLabel);
    add(t('Where'), a.thing.venue || a.thing.city, b.thing.venue || b.thing.city);
    const cost = (thing) => (thing.free ? 0 : Number(thing.price) || null);
    const [ca, cb] = [cost(a.thing), cost(b.thing)];
    const label = (c) => (c === 0 ? t('Free') : c ? rupees(c) : null);
    add(t('From'), label(ca), label(cb), ca !== null && cb !== null && ca !== cb ? (ca < cb ? 'a' : 'b') : null);
    if ((a.thing.genre || a.thing.category) !== (b.thing.genre || b.thing.category)) add(t('Kind'), a.thing.genre || a.thing.category, b.thing.genre || b.thing.category);
    add(t('Good for'), a.why, b.why);
    return rows;
};

const nextFor = (t, ask, layout, count) => {
    const out = [];
    if (ask.kinds?.includes('campaign')) return [t('What’s pending for me?'), t('How do I get paid?')];
    if (ask.kinds?.includes('campus')) return [t('How do I earn more points?'), t('Cheap shows for students')];
    // A plan is usually for more than one: the way to take friends along.
    if (layout === 'plan') out.push(t('How do squads work?'));
    if (layout !== 'plan' && count >= 2) out.push(ask.rangeWords === 'this weekend' ? t('Plan my weekend') : t('Plan a night out'));
    if (layout !== 'compare' && count >= 2) out.push(t('Compare the top two'));
    if (!ask.free && out.length < 2) out.push(t('Only free ones'));
    if (out.length < 2) out.push(t('What’s on this weekend'));
    return out.slice(0, 2);
};

const cardOf = (t, entry, ask, why = '') => ({ thing: entry.thing, why: why || factWhy(t, entry, ask) || '', me: entry.reason || null });

export const localAnswer = (t, { ask, short }) => {
    if (ask.about !== 'find') return { layout: ask.about, lead: '', word: '', text: '', cards: [], next: [], by: 'app' };
    const found = short.list.slice(0, short.answers);
    let layout = 'picks';
    let entries = found.slice(0, 6);
    if (ask.compare && found.length >= 2) { layout = 'compare'; entries = found.slice(0, 2); }
    else if (ask.plan) {
        const stops = planPicks(found);
        if (stops.length >= 2) { layout = 'plan'; entries = stops; }
    }
    // In a plan the stops speak for themselves: a line under each would say the same thing three times.
    const cards = entries.map(e => (layout === 'plan' ? { ...cardOf(t, e, ask), why: '' } : cardOf(t, e, ask)));
    const head = layout === 'plan'
        ? { lead: ask.rangeWords === 'this weekend' || !ask.rangeWords ? t('Your weekend') : t('Your plan'), word: ask.city ? t('in {city}', { city: ask.city }) : (ask.rangeWords || t('sorted')), text: t('In the order they happen, with what it adds up to.') }
        : layout === 'compare'
            ? { lead: t('Two to'), word: t('choose from'), text: t('Side by side, so it’s easy to pick.') }
            : headline(t, ask, short, cards.length);
    return { layout, ...head, cards, next: nextFor(t, ask, layout, cards.length), by: 'app' };
};

/* The AI's answer with every fact filled in from the short list. Null when nothing it chose is on it. */
export const completeAnswer = (t, ai, { ask, short }) => {
    if (!ai || typeof ai !== 'object') return null;
    const byKey = new Map(short.list.map(e => [e.thing.key, e]));
    let cards = (ai.picks || []).map(p => (byKey.has(p.key) ? cardOf(t, byKey.get(p.key), ask, String(p.why || '').trim()) : null)).filter(Boolean);
    let layout = ai.layout || 'picks';
    if (layout === 'compare' && cards.length !== 2) layout = 'picks';
    if (layout === 'plan' && cards.filter(c => c.thing.when).length < 2) layout = 'picks';
    if (layout === 'picks' && !cards.length) layout = 'none';
    // In a plan only the AI's own words go under a stop.
    if (layout === 'plan') cards = cards.map((c, i) => ({ ...c, why: String(ai.picks.filter(p => byKey.has(p.key))[i]?.why || '').trim() }));
    if (layout === 'none' && !ai.text) return null;
    const next = (ai.next || []).map(x => String(x).trim()).filter(Boolean).slice(0, 2);
    return { layout, lead: ai.lead || '', word: ai.word || '', text: ai.text || '', cards: ['brief', 'knows', 'none'].includes(layout) ? [] : cards, next: next.length ? next : nextFor(t, ask, layout, cards.length), by: 'ai' };
};

/* What the AI is told of an earlier turn, so "only Saturday?" makes sense: the question, the line it answered with, what it showed. */
export const earlierOf = (turns = []) => turns.filter(x => x.answer && x.answer.by).slice(-3).map(x => ({
    q: x.q,
    a: [x.answer.lead, x.answer.word].filter(Boolean).join(' ') || x.answer.text || '',
    keys: (x.answer.cards || []).map(c => c.thing.key),
}));
