/**
 * What verified students hear about from Campus (in the app and as a push), beyond
 * answers to what they sent themselves (campus.js, straight away).
 *
 * One rule keeps people from switching it off: at most one a day each. The thing that
 * matters most is named and the rest is counted ("and 2 more in Campus"). Most pressing
 * first (src/lib/campusNews.js):
 *   last day to apply to a brand · a task ending by tomorrow · a brand looking for
 *   ambassadors · a new student price · new tasks · a show for students · time to verify again
 *
 * Runs with the mail worker's hourly sweep, between 10 in the morning and 8 in the evening
 * in India. Each thing is told once per person, and never something they've already done or
 * could see the day they joined. campus_students/{uid}.news remembers: { day, told }.
 * `alerts: false` on the same record (their switch on the Campus page) turns it all off.
 */
import { createHash } from 'node:crypto';
import { getDb, istDate, nowIso } from './db.js';
import { isNear } from '../../src/lib/cityGeo.js';
import { programOpen, programOver, studentPriceOn } from '../../src/lib/campus.js';
import { newsFor, newsMessage } from '../../src/lib/campusNews.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const FROM = 10;
const TO = 20;
/* Left alone this long after it's published, so five tasks put up one after another are one message, and a mistake can be fixed. */
const SETTLE_MS = 30 * 60 * 1000;
const FRESH_MS = 3 * DAY_MS;
const TOLD_MAX = 200;
const AT_ONCE = 20;

const istHour = (now) => new Date(now + 330 * 60 * 1000).getUTCHours();
const near = (city, s) => !city || !s.city || isNear(city, s.city);

/* Everything that could be worth telling someone today, before looking at who. */
const gather = async (db, { now, today, tomorrow }) => {
    const [tasks, programs, shows] = await Promise.all([
        db.collection('campus_tasks').where('status', '==', 'live').limit(200).get(),
        db.collection('campus_programs').where('status', '==', 'live').limit(100).get(),
        db.collection('show_listings').where('status', '==', 'live').limit(2000).get(),
    ]);
    const at = (d) => Date.parse(d.liveAt || d.updatedAt || '') || 0;
    const settled = (d) => now - at(d) >= SETTLE_MS;
    const fresh = (d) => now - at(d) <= FRESH_MS;
    const running = new Map(programs.docs.map(d => [d.id, { id: d.id, ...d.data() }]).filter(([, p]) => !programOver(p, today)));
    const out = [];
    for (const d of tasks.docs) {
        const t = d.data();
        if (t.ends < today || !settled(t) || (t.places && (t.taken || 0) >= t.places) || (t.program && !running.has(t.program))) continue;
        const item = { id: d.id, title: t.title, points: t.points || 0, city: t.city, program: t.program || '', ends: t.ends, at: at(t), doneIn: 'tasks' };
        if (t.ends <= tomorrow) out.push({ ...item, kind: 'ending', key: `ending:${d.id}` });
        // A brand's own ambassadors were told the moment it went up (campus.js).
        else if (fresh(t) && !t.program) out.push({ ...item, kind: 'task', key: `task:${d.id}` });
    }
    for (const p of running.values()) {
        if (!programOpen(p, today) || !settled(p)) continue;
        const item = { id: p.id, title: p.brand, role: p.role || '', pkind: p.kind || '', gets: p.gets, city: p.city, closes: p.closes, at: at(p), doneIn: 'programs' };
        if (p.closes <= tomorrow) out.push({ ...item, kind: 'closing', key: `closing:${p.id}` });
        else if (fresh(p)) out.push({ ...item, kind: 'brand', key: `brand:${p.id}` });
    }
    for (const d of shows.docs) {
        const l = d.data();
        if ((l.endDate || l.date) < today || l.soldOut || !settled(l) || !fresh(l)) continue;
        const item = { id: d.id, title: l.title, city: l.national ? '' : l.city, at: at(l), doneIn: '' };
        if (studentPriceOn(l.student, l, today)) out.push({ ...item, kind: 'price', price: l.student.price, was: l.priceFrom || null, key: `price:${d.id}` });
        else if (l.campus === true) out.push({ ...item, kind: 'show', key: `show:${d.id}` });
    }
    return out;
};

/* Who has already sent each task or applied to each brand. */
const doneBy = async (db, items) => {
    const sets = new Map();
    await Promise.all(items.filter(i => i.doneIn).map(async (i) => {
        const snap = i.doneIn === 'tasks'
            ? await db.collection('campus_entries').where('task', '==', i.id).get()
            : await db.collection('campus_ambassadors').where('program', '==', i.id).get();
        sets.set(i.key, new Set(snap.docs.map(d => d.data()).filter(x => x.status !== 'again').map(x => x.uid)));
    }));
    return sets;
};
/* A brand's task is only for its ambassadors. */
const ambassadorsOf = async (db, items) => {
    const sets = new Map();
    await Promise.all([...new Set(items.map(i => i.program).filter(Boolean))].map(async (id) => {
        const snap = await db.collection('campus_ambassadors').where('program', '==', id).get();
        sets.set(id, new Set(snap.docs.map(d => d.data()).filter(a => a.status === 'picked').map(a => a.uid)));
    }));
    return sets;
};

const defaultTell = async (...a) => (await import('./notify.js')).notify(...a);

export const runCampusNews = async (db = getDb(), { now = Date.now(), deadline = Date.now() + 8000, tell = defaultTell, ringTeam = null } = {}) => {
    const hour = istHour(now);
    if (hour < FROM || hour >= TO) return { told: 0, skipped: 'hours' };
    const today = istDate(new Date(now));
    const tomorrow = istDate(new Date(now + DAY_MS));
    const soon = istDate(new Date(now + 14 * DAY_MS));
    const marker = db.collection('campus_config').doc('news');
    const last = (await marker.get()).data() || {};

    if (last.teamDay !== today && ringTeam) {
        await nudgeTeam(db, { now, ringTeam }).catch(e => console.warn('[campus] team not nudged:', e.message));
        await marker.set({ teamDay: today }, { merge: true });
    }

    const items = await gather(db, { now, today, tomorrow });
    // Nothing changed since everyone was last gone through today: don't read every student again.
    const seen = createHash('sha256').update(JSON.stringify([today, items.map(i => i.key).sort()])).digest('hex').slice(0, 24);
    if (last.seen === seen) return { told: 0, skipped: 'same' };

    const [done, picked, students] = await Promise.all([doneBy(db, items), ambassadorsOf(db, items), db.collection('campus_students').where('status', '==', 'verified').limit(5000).get()]);
    const people = students.docs.filter((d) => { const s = d.data(); return s.until >= today && s.alerts !== false && s.news?.day !== today; });
    let told = 0;
    let finished = true;
    for (let i = 0; i < people.length; i += AT_ONCE) {
        if (Date.now() > deadline) { finished = false; break; }
        await Promise.all(people.slice(i, i + AT_ONCE).map(async (d) => {
            const s = d.data();
            const had = new Set(s.news?.told || []);
            const joined = Date.parse(s.verifiedAt || '') || 0;
            const mine = items.filter(x => !had.has(x.key) && near(x.city, s) && !done.get(x.key)?.has(d.id)
                && (!x.program || picked.get(x.program)?.has(d.id))
                // New since they joined; a deadline counts from the next day on.
                && (['ending', 'closing'].includes(x.kind) ? now - joined > DAY_MS / 2 : x.at > joined));
            if (s.until <= soon && !had.has(`again:${s.until}`)) mine.push({ kind: 'again', key: `again:${s.until}`, until: s.until });
            const news = newsFor(mine);
            if (!news) return;
            // Claimed first, so two runs at once can't both send, and only while they're still a student here.
            const claimed = await db.runTransaction(async (tx) => {
                const cur = (await tx.get(d.ref)).data();
                if (!cur || cur.status !== 'verified' || cur.alerts === false || cur.news?.day === today) return false;
                tx.update(d.ref, { news: { day: today, at: nowIso(), told: [...(cur.news?.told || []), ...news.keys].slice(-TOLD_MAX) } });
                return true;
            }).catch(() => false);
            if (!claimed) return;
            await tell('campus-news', d.id, newsMessage(news, { today })).then(() => { told += 1; }, e => console.warn('[campus] news not told:', e.message));
        }));
    }
    if (finished) await marker.set({ seen, at: nowIso() }, { merge: true });
    return { told, items: items.length, finished };
};

/* Once a day, one line in the team's bell when something has waited more than a day to be checked. */
const nudgeTeam = async (db, { now, ringTeam }) => {
    const [ids, entries, asks] = await Promise.all([
        db.collection('campus_students').where('status', '==', 'pending').limit(300).get(),
        db.collection('campus_entries').where('status', '==', 'sent').limit(300).get(),
        db.collection('campus_ambassadors').where('status', '==', 'sent').limit(300).get(),
    ]);
    const waiting = [...ids.docs.map(d => d.data().askedAt), ...entries.docs.map(d => d.data().at), ...asks.docs.map(d => d.data().at)].filter(at => now - Date.parse(at || '') > DAY_MS).length;
    if (waiting) await ringTeam(db, waiting === 1 ? 'Someone has waited a day in Campus' : `${waiting} people have waited a day in Campus`, 'IDs, tasks and applications to check');
};
