/**
 * The Thursday "This weekend" note on WhatsApp: up to three shows for each
 * person, near their city and to their taste. Only people who asked for it in
 * the app get it (users/{uid}.showPicks.note), on a number they've verified,
 * and never someone who replied STOP or turned WhatsApp off.
 *
 *   POST ?action=weekend-note-preview { exclude: [key] }
 *     → { weekend, shows: [{ key, title, when, where, price, people }], counts, cities, sample, live, rate }
 *   POST ?action=weekend-note-send    { exclude: [key], expect }
 *     → { queued, skipped }
 *
 * It never sends by itself: someone on the team looks at the preview and presses
 * Send. One note per person per weekend (the queue job's id), whatever is
 * pressed twice. The queue keeps to the number's rate limit and daily cap.
 *
 * Honest by rule: only shows that match what the person picked; when nothing
 * does, they get nothing that week. A paid placement goes only to people it
 * matches, and says "Promoted".
 */
import { getDb, istDate, nowIso, APP_URL } from './db.js';
import { ShowError } from './showListings.js';
import { headerImageUrl, imageHeaderFor, isTemplateLive, isWhatsAppConfigured, loadApprovedTemplates, toE164 } from './whatsapp.js';
import { enqueueJob, kickWorker, rateStatus, runQueue } from './outreachQueue.js';
import { contactIdFor } from './outreachThreads.js';
import { firstName } from './mail/layout.js';
import { STOP_PAYLOAD } from '../../src/lib/outreach/whatsappTemplate.js';
import { TASTES, lastDay, typesIn } from '../../src/lib/showListings.js';
import { cityLabelOf, isNear } from '../../src/lib/cityGeo.js';
import { eventIsFree, eventSaleState, eventTiers, isTrip } from '../../src/lib/ticketing.js';

export const WEEKEND_NOTE_ACTIONS = new Set(['weekend-note-preview', 'weekend-note-send']);
const MAX_SHOWS = 3;

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// ── what people picked ───────────────────────────────────────────────────────

const optedOut = async (db, phone) => {
    if (!phone) return false;
    const c = await db.collection('creator_contacts').doc(contactIdFor(phone)).get();
    return Boolean(c.exists && c.data().whatsappOptOut?.at);
};
const numberOf = (u) => (u.phoneVerified || u.isPhoneVerified ? toE164(u.phone || u.phoneNumber) : null);

export const readPicks = async (db, uid) => {
    const snap = await db.collection('users').doc(uid).get();
    const u = snap.exists ? snap.data() : {};
    const p = u.showPicks || {};
    const phone = numberOf(u);
    return { picks: { city: p.city || str(u.city, 60), types: p.types || [], note: p.note === true, saved: Boolean(p.at) }, phone: phone ? `••${phone.slice(-4)}` : null, stopped: await optedOut(db, phone) };
};

export const savePicks = async (db, uid, body) => {
    const ref = db.collection('users').doc(uid);
    const snap = await ref.get();
    const u = snap.exists ? snap.data() : {};
    const city = cityLabelOf(str(body.city, 60));
    if (!city) throw new ShowError('VALIDATION', 'Pick your city.');
    const types = [...new Set(Array.isArray(body.types) ? body.types : [])].filter(t => TASTES.includes(t));
    const note = body.note === true;
    if (note && !numberOf(u)) throw new ShowError('PHONE', 'Verify your WhatsApp number first.');
    const now = nowIso();
    const before = u.showPicks || {};
    await ref.set({ showPicks: {
        city, types, note, at: now,
        // When they asked for the note, and when they stopped: the record of their choice.
        noteOnAt: note ? (before.note ? before.noteOnAt || now : now) : before.noteOnAt || null,
        noteOffAt: !note && before.note ? now : before.noteOffAt || null,
    } }, { merge: true });
    return readPicks(db, uid);
};

// ── this weekend's shows ─────────────────────────────────────────────────────

/* From today up to Sunday (in India). On a Sunday that is just today. */
export const weekendOf = (today = istDate()) => {
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
    return { from: today, to: addDays(today, (7 - dow) % 7) };
};

const niceDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
const priceOf = (free, from) => (free ? 'free entry' : from ? `from ₹${Number(from).toLocaleString('en-IN')}` : '');
const dayOf = (v) => (typeof v?.toDate === 'function' ? v.toDate().toISOString() : String(v || '')).slice(0, 10);

export const weekendShows = async (db, { from, to }) => {
    const [listed, events] = await Promise.all([
        db.collection('show_listings').where('status', '==', 'live').limit(2000).get(),
        db.collection('upcoming_events').where('isTicketed', '==', true).get(),
    ]);
    const shows = [];
    listed.docs.forEach((d) => {
        const l = d.data();
        if (l.soldOut || l.link === 'broken' || !l.date || l.date > to || lastDay(l) < from) return;
        const first = l.date < from ? from : l.date;
        shows.push({ key: `show:${d.id}`, title: str(l.title, 80), date: first, venue: str(l.venue, 50), city: l.city || '', national: l.national === true, types: [l.type, ...typesIn(l.title)].filter(Boolean), price: priceOf(l.free, l.priceFrom), image: l.image || '', promoted: l.promoted === true, pinned: l.pinned === true, going: l.going || 0 });
    });
    events.docs.forEach((d) => {
        const e = { id: d.id, ...d.data() };
        const date = dayOf(e.date);
        if (!date || date < from || date > to || e.listed === false || e.showInApp === false || e.isHidden === true || e.hidden === true || e.isActive === false || ['draft', 'archived'].includes(e.status)) return;
        if (eventSaleState(e).state !== 'open') return;
        const prices = eventTiers(e).filter(t => !t.hidden && t.price > 0).map(t => t.price);
        shows.push({
            key: `event:${d.id}`, title: str(e.title, 80), date, venue: str(e.location || e.venue, 50), city: str(e.city, 60), national: false,
            types: isTrip(e) ? ['Group trips'] : typesIn([e.title, e.category, e.performanceType, ...(Array.isArray(e.genres) ? e.genres : [])].join(' ')),
            price: priceOf(eventIsFree(e), prices.length ? Math.min(...prices) : null), image: e.hubImage || e.image || '', promoted: e.promoted === true, pinned: e.isPinned === true, going: 0,
        });
    });
    return shows.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
};

/* Up to three for one person: near them, of a type they picked (any type when they picked none). Paid first, then ours, then most going. */
export const pickFor = (picks, shows) => shows
    .filter(s => (s.national || isNear(s.city, picks.city)) && (!picks.types?.length || s.types.some(t => picks.types.includes(t))))
    .sort((a, b) => Number(b.promoted) - Number(a.promoted) || Number(b.pinned) - Number(a.pinned) || b.going - a.going || a.date.localeCompare(b.date))
    .slice(0, MAX_SHOWS)
    .sort((a, b) => a.date.localeCompare(b.date));

export const lineFor = (s) => short([`${s.title}${s.promoted ? ' (Promoted)' : ''}`, niceDay(s.date), s.venue, s.price].filter(Boolean).join(', '), 160);
export const noteJobId = (sunday, phone) => `weekendnote_${sunday}_${phone.replace(/\D/g, '')}`;

const audience = async (db) => {
    const [users, stops] = await Promise.all([
        db.collection('users').where('showPicks.note', '==', true).get(),
        db.collection('creator_contacts').where('whatsappOptOut.at', '>', '').select().get(),
    ]);
    const stopped = new Set(stops.docs.map(d => d.id));
    const counts = { asked: users.size, noNumber: 0, off: 0, stopped: 0 };
    const byPhone = new Map();
    users.docs.forEach((d) => {
        const u = d.data();
        if (u.mergedInto || u.isBlocked) return;
        const phone = numberOf(u);
        if (!phone) { counts.noNumber += 1; return; }
        if (u.channelPrefs?.whatsapp === false) { counts.off += 1; return; }
        if (stopped.has(contactIdFor(phone))) { counts.stopped += 1; return; }
        if (!byPhone.has(phone)) byPhone.set(phone, { phone, name: str(u.name || (u.displayName === 'Member' ? '' : u.displayName), 60), picks: u.showPicks });
    });
    return { people: [...byPhone.values()], counts };
};

const alreadySent = async (db, sunday, people) => {
    const out = new Set();
    for (let i = 0; i < people.length; i += 100) {
        const part = people.slice(i, i + 100);
        const snaps = await db.getAll(...part.map(p => db.collection('outreach_queue').doc(noteJobId(sunday, p.phone))));
        snaps.forEach((s, k) => { if (s.exists && ['queued', 'sending', 'sent'].includes(s.data().status)) out.add(part[k].phone); });
    }
    return out;
};

const plan = async (db, exclude = []) => {
    const weekend = weekendOf();
    const all = await weekendShows(db, weekend);
    const off = new Set((Array.isArray(exclude) ? exclude : []).map(String));
    const use = all.filter(s => !off.has(s.key));
    const { people, counts } = await audience(db);
    const sent = await alreadySent(db, weekend.to, people);
    counts.already = sent.size;
    counts.nothing = 0;
    const notes = [];
    people.forEach((p) => {
        if (sent.has(p.phone)) return;
        const shows = pickFor(p.picks || {}, use);
        if (!shows.length) { counts.nothing += 1; return; }
        notes.push({ ...p, shows });
    });
    return { weekend, all, off, notes, counts };
};

const templateFor = (n) => `weekend_note_${n}`;
const messageFor = (note) => ({ template: templateFor(note.shows.length), bodyParams: [firstName(note.name), cityLabelOf(note.picks.city), ...note.shows.map(lineFor)] });
const live = () => Object.fromEntries([1, 2, 3].map(n => [n, isWhatsAppConfigured() && isTemplateLive(templateFor(n))]));

const preview = async (db, body) => {
    const { weekend, all, off, notes, counts } = await plan(db, body.exclude);
    const cities = new Map();
    notes.forEach((n) => { const c = cityLabelOf(n.picks.city); cities.set(c, (cities.get(c) || 0) + 1); });
    // A sample that shows the most: whoever gets the most shows. No name, so the screen isn't a list of people.
    const best = [...notes].sort((a, b) => b.shows.length - a.shows.length)[0];
    return {
        weekend,
        shows: all.map(s => ({ key: s.key, title: s.title, when: niceDay(s.date), where: [s.venue, s.city].filter(Boolean).join(', '), price: s.price, promoted: s.promoted, off: off.has(s.key), people: notes.filter(n => n.shows.some(x => x.key === s.key)).length })),
        people: notes.length,
        counts,
        cities: [...cities].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        sample: best ? { city: cityLabelOf(best.picks.city), types: best.picks.types || [], lines: best.shows.map(lineFor) } : null,
        live: live(),
        rate: await rateStatus(db),
    };
};

const sendNotes = async (db, body, actor) => {
    if (!isWhatsAppConfigured()) throw new ShowError('OFF', 'The WhatsApp API isn’t set up yet.', 409);
    const { weekend, notes } = await plan(db, body.exclude);
    if (!notes.length) throw new ShowError('NOBODY', 'There’s nobody to send to right now.', 409);
    const ready = live();
    const need = [...new Set(notes.map(n => n.shows.length))].filter(n => !ready[n]);
    if (need.length) throw new ShowError('TEMPLATE', `Meta hasn’t approved ${need.map(templateFor).join(' and ')} yet. Submit it from WhatsApp → Templates.`, 409);
    // The list moved a lot since they looked at it: show them again rather than send something they didn't see.
    const expect = Number(body.expect);
    if (Number.isFinite(expect) && Math.abs(notes.length - expect) > Math.max(5, expect * 0.1)) throw new ShowError('CHANGED', `This now goes to ${notes.length} people, not ${expect}. Check it again and send.`, 409);

    let queued = 0;
    for (const note of notes) {
        const { template, bodyParams } = messageFor(note);
        const picture = note.shows.find(s => headerImageUrl(s.image))?.image || null;
        const id = await enqueueJob(db, {
            id: noteJobId(weekend.to, note.phone),
            kind: 'template',
            createdBy: actor?.actorEmail || 'Newbi team',
            data: {
                phone: note.phone, name: note.name || null, template, language: null, header: imageHeaderFor(template, picture), bodyParams,
                buttons: [{ index: 2, payload: STOP_PAYLOAD }],
                lastDay: weekend.to, // not sent after Sunday
                text: `Weekend note: ${note.shows.map(s => s.title).join(', ')}`,
            },
        });
        if (id) queued += 1;
    }
    await db.collection('weekend_notes').doc(weekend.to).set({ weekend, lastSentAt: nowIso(), by: actor?.actorEmail || null, queued }, { merge: true }).catch(() => {});
    if (queued && !(await kickWorker({ headers: { host: new URL(APP_URL).host } }, 0).catch(() => false))) await runQueue({ db, deadline: Date.now() + 15_000 }).catch(() => null);
    return { queued, rate: await rateStatus(db) };
};

export const handleWeekendNoteAction = async (action, req, res, { db = getDb(), actor } = {}) => {
    await loadApprovedTemplates();
    try {
        const out = action === 'weekend-note-send' ? await sendNotes(db, req.body || {}, actor) : await preview(db, req.body || {});
        return res.status(200).json({ success: true, ...out });
    } catch (e) {
        if (e instanceof ShowError) return res.status(e.status).json({ success: false, code: e.code, error: e.message });
        throw e;
    }
};
