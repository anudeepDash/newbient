/**
 * What people ask Ask Newbi, and how it goes, for the team's report (/admin/ask-newbi).
 *
 *   ask_days/{YYYY-MM-DD}   counts for the day: asked, people, who answered, limits, misuse,
 *                           and what the questions were about (kinds, types, cities, days…)
 *   ask_questions/{hash}    one wording of a question, how often it was asked on which day, and
 *                           how often nothing listed answered it
 * Never who asked: no account, name or IP is kept with either, and emails, numbers, links and
 * @handles are taken out of the words. Questions are deleted 90 days after they were last
 * asked (clearOldAsks, run by the mail worker). Questions about someone's own things are
 * answered on their phone: only that one was asked is counted. Both collections are read and
 * written only here; the database rules let nobody else in.
 */
import { createHash } from 'node:crypto';
import { readAsk } from '../../src/app/ask/readAsk.js';

const DAYS = 'ask_days';
const QUESTIONS = 'ask_questions';
const KEEP_DAYS = 90;
const DAY_MS = 86400000;
const istDay = (ms) => new Date(ms + 330 * 60000).toISOString().slice(0, 10);

/* What the phone may report by itself: questions it answered alone, and taps on an answer. */
const ALONE = ['brief', 'points', 'knows', 'tune', 'follow', 'squads', 'going', 'guide'];
const TAPS = ['open', 'book', 'tap-going', 'tap-squad', 'tap-follow'];
export const COUNTED = [...ALONE, ...TAPS];

/* A question without anything that could say who asked it. */
export const redact = (q) => String(q || '').replace(/\S+@\S+\.\S+/g, '[email]').replace(/(https?:\/\/|www\.)\S+/gi, '[link]').replace(/(^|\s)@[\w.]+/g, '$1[handle]').replace(/\+?\d[\d\s-]{6,}\d/g, '[number]').replace(/\s+/g, ' ').trim().slice(0, 140);

// "show me techno in mumbai", "any techno mumbai?" and "Techno Mumbai" are one question.
const SMALL = new Set('a an the any some me show shows find give get i im want to for in at on of is are there what whats s my please can you do have near something anything kuch koi hai kya mujhe mein ka ki ke batao dikhao event events'.split(' '));
export const sameAs = (q) => {
    const words = String(q || '').toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    const said = words.filter(w => !SMALL.has(w));
    return [...new Set(said.length ? said : words)].sort().join(' ');
};

const add = (map = {}, keys = [], max = 80) => {
    const next = { ...map };
    keys.filter(Boolean).forEach((k) => { const key = String(k).slice(0, 40); if (key in next || Object.keys(next).length < max) next[key] = (next[key] || 0) + 1; });
    return next;
};
const KIND = { trips: 'Trips', guestlist: 'Guestlists', giveaway: 'Giveaways', campaign: 'Campaigns', campus: 'Campus' };
const budgetOf = (ask) => (ask.free ? 'Free' : !ask.budget ? null : ask.budget <= 500 ? 'Up to ₹500' : ask.budget <= 1000 ? 'Up to ₹1,000' : ask.budget <= 2000 ? 'Up to ₹2,000' : 'Over ₹2,000');
const whenOf = (words) => (!words ? null : /^on /.test(words) ? 'A named day' : /^in /.test(words) ? 'A named month' : words.charAt(0).toUpperCase() + words.slice(1));

/* One question asked in the chat, whoever answered it ('app': no AI was used). how: { first, by, layout, topic, off, paused, limited, ms, found, signedIn, city }. */
export const noteAsk = async (db, { q, signedIn, city, found, ms, first = false, by = null, layout = null, topic = null, off = null, paused = false, limited = null }, now = Date.now()) => {
    const day = istDay(now);
    const ask = readAsk(q, { now: new Date(now) });
    const missed = !off && !limited && found === 0;
    const text = redact(q);
    const same = sameAs(text);
    const dayRef = db.collection(DAYS).doc(day);
    const qRef = db.collection(QUESTIONS).doc(createHash('sha256').update(same).digest('hex').slice(0, 32));
    await db.runTransaction(async (tx) => {
        const [a, b] = [await tx.get(dayRef), await tx.get(qRef)];
        const d = a.exists ? a.data() : { day };
        const plus = (k, yes = true, n = 1) => (yes ? { [k]: (Number(d[k]) || 0) + n } : {});
        const answered = !off && !limited && by && by !== 'app';
        tx.set(dayRef, {
            ...d, day,
            ...plus('asked'), ...plus('people', first), ...plus(signedIn ? 'signedIn' : 'guests'),
            ...plus('ai', Boolean(answered)), ...plus('ms', Boolean(answered), Math.round(ms) || 0), ...plus('missed', missed),
            ...plus('off', Boolean(off)), ...plus('paused', paused),
            by: add(d.by, by ? [by] : []), limited: add(d.limited, limited ? [limited] : []), why: add(d.why, off ? [off] : []),
            hours: add(d.hours, [String(new Date(now + 330 * 60000).getUTCHours())]),
            ...(off ? {} : {
                layouts: add(d.layouts, layout ? [layout] : []), topics: add(d.topics, topic ? [topic] : []),
                kinds: add(d.kinds, (ask.kinds || []).map(k => KIND[k] || k)), types: add(d.types, ask.types),
                moods: add(d.moods, ask.moods.map(m => m.charAt(0).toUpperCase() + m.slice(1))),
                cities: add(d.cities, [ask.city || city]), when: add(d.when, [whenOf(ask.rangeWords)]), budgets: add(d.budgets, [budgetOf(ask)]),
            }),
        });
        if (!same || limited === 'burst') return;
        const had = b.exists ? b.data() : { text, days: {}, missedDays: {}, firstAt: now };
        const since = istDay(now - KEEP_DAYS * DAY_MS);
        const keep = (m = {}) => Object.fromEntries(Object.entries(m).filter(([k]) => k >= since));
        tx.set(qRef, { ...had, off: Boolean(off), why: off || null, days: add(keep(had.days), [day], 400), missedDays: missed ? add(keep(had.missedDays), [day], 400) : keep(had.missedDays), lastAt: now, expiresAt: new Date(now + KEEP_DAYS * DAY_MS) });
    });
};

/* One more of something that isn't a question to the AI: a tap, a question the phone answered, "Spot on". */
export const noteCount = async (db, what, now = Date.now()) => {
    const day = istDay(now);
    const ref = db.collection(DAYS).doc(day);
    await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const d = snap.exists ? snap.data() : { day };
        const field = what === 'up' || what === 'down' ? 'votes' : TAPS.includes(what) ? 'taps' : 'alone';
        tx.set(ref, { ...d, day, [field]: add(d[field], [what]) });
    });
};

export const clearOldAsks = async (db, { now = Date.now() } = {}) => {
    const old = await db.collection(QUESTIONS).where('lastAt', '<', now - KEEP_DAYS * DAY_MS).limit(300).get();
    if (old.size) { const batch = db.batch(); old.docs.forEach(d => batch.delete(d.ref)); await batch.commit(); }
    return { cleared: old.size };
};

const RANGES = [7, 30, 90];
const ranked = (map, max = 10) => Object.entries(map).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([name, n]) => ({ name, n }));

/* The report for the last `days` days, today included, with the same stretch before it to compare. */
export const askReport = async (db, { days = 30, now = Date.now() } = {}) => {
    const span = RANGES.includes(Number(days)) ? Number(days) : 30;
    const dayKeys = Array.from({ length: span }, (_, i) => istDay(now - (span - 1 - i) * DAY_MS));
    const from = dayKeys[0];
    const before = istDay(now - (span * 2 - 1) * DAY_MS);
    const [daySnap, qSnap] = await Promise.all([
        db.collection(DAYS).where('day', '>=', before).limit(400).get(),
        db.collection(QUESTIONS).where('lastAt', '>=', Date.parse(`${from}T00:00:00+05:30`)).limit(3000).get(),
    ]);
    const all = daySnap.docs.map(d => d.data());
    const now_ = all.filter(d => d.day >= from);
    const past = all.filter(d => d.day < from);
    const sum = (list, k) => list.reduce((n, d) => n + (Number(d[k]) || 0), 0);
    const merge = (k) => now_.reduce((out, d) => { Object.entries(d[k] || {}).forEach(([name, n]) => { out[name] = (out[name] || 0) + n; }); return out; }, {});
    const inRange = (m = {}) => Object.entries(m).reduce((n, [k, v]) => n + (k >= from ? v : 0), 0);
    const questions = qSnap.docs.map(d => d.data()).map(x => ({ text: x.text, n: inRange(x.days), missed: inRange(x.missedDays), off: x.off === true, why: x.why || null, lastAt: x.lastAt })).filter(x => x.n > 0);
    const most = (list, k = 'n') => [...list].sort((a, b) => b[k] - a[k] || b.lastAt - a.lastAt);
    const byDay = new Map(now_.map(d => [d.day, d]));
    const hours = merge('hours');
    const alone = merge('alone');
    const asked = sum(now_, 'asked');
    return {
        days: span, from, to: dayKeys[span - 1],
        totals: {
            asked, people: sum(now_, 'people'), signedIn: sum(now_, 'signedIn'), guests: sum(now_, 'guests'),
            ai: sum(now_, 'ai'), seconds: sum(now_, 'ai') ? Math.round(sum(now_, 'ms') / sum(now_, 'ai') / 100) / 10 : null,
            missed: sum(now_, 'missed'), off: sum(now_, 'off'), paused: sum(now_, 'paused'),
            alone: Object.values(alone).reduce((a, b) => a + b, 0),
        },
        was: { asked: sum(past, 'asked'), people: sum(past, 'people'), open: past.reduce((n, d) => n + (d.taps?.open || 0), 0), seconds: sum(past, 'ai') ? Math.round(sum(past, 'ms') / sum(past, 'ai') / 100) / 10 : null },
        series: dayKeys.map(day => ({ day, asked: byDay.get(day)?.asked || 0, off: byDay.get(day)?.off || 0 })),
        hours: Array.from({ length: 24 }, (_, h) => ({ hour: h, n: hours[h] || 0 })),
        top: most(questions.filter(x => !x.off)).slice(0, 25).map(({ text, n, missed }) => ({ text, n, missed })),
        missing: most(questions.filter(x => !x.off && x.missed > 0), 'missed').slice(0, 20).map(({ text, missed }) => ({ text, n: missed })),
        misuse: most(questions.filter(x => x.off)).slice(0, 15).map(({ text, n, why }) => ({ text, n, why })),
        types: ranked(merge('types')), kinds: ranked(merge('kinds')), cities: ranked(merge('cities')), when: ranked(merge('when')),
        budgets: ranked(merge('budgets')), moods: ranked(merge('moods')), topics: ranked(merge('topics')),
        by: merge('by'), limited: merge('limited'), why: merge('why'), votes: merge('votes'), taps: merge('taps'), alone,
    };
};

/* POST /api/ai { action: 'ask-report', days } for the team (api/ai.js checks who is asking). */
export const handleAskReport = async (req, res, { db, now = Date.now() }) => {
    try {
        return res.status(200).json({ success: true, report: await askReport(db, { days: req.body?.days, now }) });
    } catch (e) {
        console.error('[ask-report]', e?.message || e);
        return res.status(500).json({ success: false, error: 'The report didn’t load. Try again.' });
    }
};
