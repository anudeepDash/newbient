/**
 * Ticketing → an event → Promote on WhatsApp: tell people about a show that's on sale.
 * Two Marketing templates, each with the event's picture, a "Get tickets" button
 * (app.newbi.live/tickets/<id>) and Stop updates:
 *
 *   event_new_listing   "a new show is coming to <city>": event, when, where, price
 *   event_ticket_offer  the team's own line (an offer, a code, "last few left"), event, when, where
 *
 *   POST ?action=event-promo-audience { eventId, area?: { cities: [], states: [] } }
 *     → { event, area, region: { state, nearby, states }, people: [{ key, name, phone, city, state, sources: ['user'|'creator'|'buyer'], told: { listing, offer } }],
 *         skipped: { whatsappOff, optedOut, noNumber }, live: { listing, offer }, rate }
 *     People in the area (default: the event's city) with a verified WhatsApp number: app accounts,
 *     registered creators, and anyone who bought a ticket to an earlier show there. The area can be
 *     whole states (the event's, nearby ones) and more cities (src/lib/indiaRegions.js). Numbers that
 *     replied STOP, and people who turned WhatsApp off in the app, aren't listed.
 *   POST ?action=event-promo-send { eventId, area?, kind: 'listing'|'offer', note?, keys: [key], extra: [{ phone, name }], again? }
 *     → { queued, skipped: { already, noNumber, optedOut, whatsappOff, notListed } }
 *     keys: people from the audience the team ticked. extra: other numbers the team typed or pasted.
 *
 * Sending is always the team's choice, never automatic. One message per person per event per template
 * (the queue job id), so a second press doesn't message anyone twice unless the team asks (`again`).
 * The queue keeps to the number's rate limit and daily cap (api/_lib/outreachQueue.js), so a big city
 * goes out over a few days on its own.
 */
import { APP_URL } from './db.js';
import { headerImageUrl, imageHeaderFor, isTemplateLive, isWhatsAppConfigured, loadApprovedTemplates, toE164 } from './whatsapp.js';
import { enqueueJob, kickWorker, rateStatus, runQueue } from './outreachQueue.js';
import { contactIdFor } from './outreachThreads.js';
import { firstName, formatDate } from './mail/layout.js';
import { isCampaignCityMatch } from '../../src/lib/constants.js';
import { cleanArea, inArea, nearbyStates, stateOfCity, STATE_NAMES } from '../../src/lib/indiaRegions.js';
import { STOP_PAYLOAD } from '../../src/lib/outreach/whatsappTemplate.js';
import { eventTiers, eventSaleState, isTrip, SOLD_STATUSES } from '../../src/lib/ticketing.js';

export const EVENT_PROMO_ACTIONS = new Set(['event-promo-audience', 'event-promo-send']);
export const PROMO_TEMPLATES = { listing: 'event_new_listing', offer: 'event_ticket_offer' };
/* A Ghumi Ghumi India trip (saleKind 'trip') has its own two messages; they're live once Meta approves them. */
export const TRIP_PROMO_TEMPLATES = { listing: 'trip_new_listing', offer: 'trip_offer' };
export const promoTemplatesFor = (event) => (isTrip(event) ? TRIP_PROMO_TEMPLATES : PROMO_TEMPLATES);

const MAX_SEND = 2000;
const MAX_EXTRA = 500;
const send = (res, status, body) => res.status(status).json(body);
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const oneLine = (v, max) => str(v, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const OUT = new Set(['rejected', 'suspended', 'blocked', 'deleted']);

const short = (s, n) => {
    const v = String(s || '').trim();
    return v.length > n ? `${v.slice(0, n - 1).trimEnd()}…` : v;
};

/* One job per person per event per template. */
export const promoJobId = (kind, eventId, phone) => `evpromo_${kind}_${eventId}_${String(phone || '').replace(/\D/g, '')}`.slice(0, 140);

/* What the messages say about the show. */
export const promoFacts = (event) => {
    const prices = eventTiers(event).filter(t => !t.hidden).map(t => Number(t.price) || 0);
    const free = event?.payments?.free === true || (prices.length > 0 && prices.every(p => p === 0));
    const from = prices.filter(p => p > 0);
    if (isTrip(event)) {
        const start = String(event.date || '').slice(0, 10);
        const end = String(event.endDate || '').slice(0, 10) > start ? String(event.endDate).slice(0, 10) : '';
        const dest = str(event.location || event.venue, 80);
        const city = str(event.city, 40);
        return {
            trip: true,
            title: short(event.title || 'A new trip', 80),
            city: short(city || 'your city', 40),
            when: short(end ? `${formatDate(start).replace(/,?\s\d{4}$/, '')} – ${formatDate(end)}` : formatDate(event.date) || 'Dates to be announced', 60),
            where: short(dest && city ? `${dest} · leaves from ${city}` : dest || 'Destination to be announced', 100),
            price: free ? 'Free, book your spot' : from.length ? `From ₹${Math.min(...from).toLocaleString('en-IN')} per person` : 'Booking now',
        };
    }
    const when = [formatDate(event.date), str(event.time, 40)].filter(Boolean).join(', ') || 'Date to be announced';
    const where = [str(event.location || event.venue, 80), str(event.city, 40)].filter(Boolean).join(', ') || 'Venue to be announced';
    return {
        title: short(event.title || 'A new show', 80),
        city: short(event.city || 'your city', 40),
        when: short(when, 60),
        where: short(where, 100),
        price: free ? 'Free entry, book your spot' : from.length ? `From ₹${Math.min(...from).toLocaleString('en-IN')}` : 'On sale now',
    };
};

/* The template's variables, in order. */
export const promoParams = (kind, event, name, note = '') => {
    const f = promoFacts(event);
    return kind === 'offer'
        ? [firstName(name), f.title, oneLine(note, 300) || (f.trip ? 'Spots are filling up.' : 'Tickets are selling fast.'), f.when, f.where]
        : [firstName(name), f.city, f.title, f.when, f.where, f.price];
};

const loadEvent = async (db, eventId) => {
    if (!eventId || eventId.length > 128 || eventId.includes('/')) return null;
    const snap = await db.collection('upcoming_events').doc(eventId).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
};

/* Everyone in the event's city we may message: app accounts, creators and earlier buyers, one row per number. */
const cityAudience = async (db, event, rawArea = null) => {
    const city = str(event.city, 80);
    const area = cleanArea(rawArea, city);
    const inCity = (c) => Boolean(c && inArea(area, c, (a, b) => Boolean(a) && isCampaignCityMatch(a, b)));
    const [usersSnap, creatorsSnap, eventsSnap, optSnap] = await Promise.all([
        db.collection('users').select('name', 'displayName', 'phone', 'phoneNumber', 'phoneVerified', 'isPhoneVerified', 'city', 'channelPrefs').get(),
        db.collection('creators').select('name', 'displayName', 'phone', 'whatsapp', 'isPhoneVerified', 'city', 'profileStatus', 'deletedAt', 'channelPrefs', 'uid').get(),
        db.collection('upcoming_events').select('city').get(),
        db.collection('creator_contacts').where('whatsappOptOut.at', '>', '').select().get().catch(() => ({ docs: [] })),
    ]);
    const optedOut = new Set(optSnap.docs.map(d => d.id));
    const eventCity = new Map(eventsSnap.docs.map(d => [d.id, d.data().city || '']));
    const cityEvents = eventsSnap.docs.filter(d => d.id !== event.id && inCity(d.data().city)).map(d => d.id);
    const orders = [];
    for (let i = 0; i < cityEvents.length; i += 30) {
        const snap = await db.collection('ticket_orders').where('eventId', 'in', cityEvents.slice(i, i + 30))
            .select('customerName', 'customerPhone', 'status', 'userId', 'eventId').get().catch(() => ({ docs: [] }));
        orders.push(...snap.docs.map(d => d.data()).filter(o => SOLD_STATUSES.includes(String(o.status))));
    }

    const byPhone = new Map();
    const skipped = { whatsappOff: 0, optedOut: 0 };
    const offUids = new Set();
    const add = (phone, { name, city: personCity, source, off = false, uid = null }) => {
        if (!phone) return;
        if (off) { if (uid) offUids.add(uid); skipped.whatsappOff += byPhone.has(phone) ? 0 : 1; byPhone.delete(phone); return; }
        if (uid && offUids.has(uid)) return;
        if (optedOut.has(contactIdFor(phone))) { skipped.optedOut += byPhone.has(phone) ? 0 : 1; return; }
        const cur = byPhone.get(phone);
        if (cur) {
            if (!cur.sources.includes(source)) cur.sources.push(source);
            if (!cur.name && name) cur.name = name;
            return;
        }
        byPhone.set(phone, { key: phone.slice(1), phone, name: str(name, 80), city: str(personCity, 60), state: stateOfCity(personCity) || '', sources: [source] });
    };

    usersSnap.docs.forEach((d) => {
        const u = d.data();
        if (!inCity(u.city)) return;
        const phone = toE164(u.phone || u.phoneNumber);
        if (!phone || !(u.phoneVerified || u.isPhoneVerified)) return;
        add(phone, { name: u.name || (u.displayName === 'Member' ? '' : u.displayName), city: u.city, source: 'user', off: u.channelPrefs?.whatsapp === false, uid: d.id });
    });
    creatorsSnap.docs.forEach((d) => {
        const c = d.data();
        if (!inCity(c.city) || OUT.has(String(c.profileStatus || '').toLowerCase()) || c.deletedAt) return;
        const phone = c.isPhoneVerified ? toE164(c.whatsapp || c.phone) : null;
        add(phone, { name: c.displayName || c.name, city: c.city, source: 'creator', off: c.channelPrefs?.whatsapp === false, uid: c.uid || d.id });
    });
    // Buyers gave their number for an earlier show in this city (and get a Stop button on every message).
    orders.forEach((o) => {
        if (o.userId && offUids.has(o.userId)) return;
        add(toE164(o.customerPhone), { name: o.customerName, city: eventCity.get(o.eventId) || city, source: 'buyer', uid: o.userId || null });
    });
    return { people: [...byPhone.values()], skipped, optedOut, area };
};

/* Which of these numbers already got each message for this event. */
const toldState = async (db, eventId, phones) => {
    const out = new Map();
    for (const kind of Object.keys(PROMO_TEMPLATES)) {
        const ids = phones.map(p => promoJobId(kind, eventId, p));
        for (let i = 0; i < ids.length; i += 100) {
            const snaps = await db.getAll(...ids.slice(i, i + 100).map(id => db.collection('outreach_queue').doc(id))).catch(() => []);
            snaps.forEach((s, k) => {
                if (!s.exists) return;
                const status = s.data().status === 'sending' ? 'queued' : s.data().status;
                if (!['queued', 'sent', 'failed'].includes(status)) return;
                const phone = phones[i + k];
                out.set(phone, { ...(out.get(phone) || {}), [kind]: status });
            });
        }
    }
    return out;
};

const handleAudience = async (req, res, { db }) => {
    const event = await loadEvent(db, str(req.body?.eventId, 128));
    if (!event) return send(res, 404, { success: false, error: 'Event not found.' });
    if (!str(event.city)) return send(res, 409, { success: false, error: 'Add the event’s city first (Ticket sales → The show → Where).' });
    const { people, skipped, area } = await cityAudience(db, event, req.body?.area);
    const told = await toldState(db, event.id, people.map(p => p.phone));
    const state = stateOfCity(event.city);
    people.forEach((p) => { p.told = told.get(p.phone) || {}; });
    people.sort((a, b) => a.name.localeCompare(b.name));
    return send(res, 200, {
        success: true,
        event: { id: event.id, title: event.title || '', city: event.city || '', sale: eventSaleState(event).state, facts: promoFacts(event) },
        area,
        region: { state: state || '', nearby: state ? nearbyStates(state) : [], states: STATE_NAMES },
        people,
        skipped,
        templates: promoTemplatesFor(event),
        live: { listing: isWhatsAppConfigured() && isTemplateLive(promoTemplatesFor(event).listing), offer: isWhatsAppConfigured() && isTemplateLive(promoTemplatesFor(event).offer) },
        rate: await rateStatus(db),
    });
};

const handleSend = async (req, res, { db, actor }) => {
    const b = req.body || {};
    const kind = b.kind === 'offer' ? 'offer' : b.kind === 'listing' ? 'listing' : null;
    if (!kind) return send(res, 400, { success: false, error: 'Choose which message to send.' });
    if (!isWhatsAppConfigured()) return send(res, 409, { success: false, error: 'The WhatsApp API isn’t set up yet.' });
    const event = await loadEvent(db, str(b.eventId, 128));
    if (!event) return send(res, 404, { success: false, error: 'Event not found.' });
    // A trip sends Ghumi Ghumi India's own messages.
    const template = promoTemplatesFor(event)[kind];
    if (!isTemplateLive(template)) return send(res, 409, { success: false, error: `${template} isn’t approved by Meta yet. Submit it from WhatsApp → Templates; it switches on by itself once Meta approves it.` });
    if (!event.isTicketed) return send(res, 409, { success: false, error: 'This event isn’t selling tickets.' });
    const state = eventSaleState(event).state;
    if (state === 'closed') return send(res, 409, { success: false, error: 'Sales for this event have ended.' });
    if (event.listed === false || event.showInApp === false) return send(res, 409, { success: false, error: 'This event is hidden in the app, so the Get tickets button wouldn’t open it. Show it in the app first.' });
    const note = oneLine(b.note, 300);
    if (kind === 'offer' && note.length < 8) return send(res, 400, { success: false, error: 'Write the line to send (the offer, the code or the news).' });

    const keys = [...new Set((Array.isArray(b.keys) ? b.keys : []).map(k => str(k, 20).replace(/\D/g, '')).filter(Boolean))];
    const extra = (Array.isArray(b.extra) ? b.extra : []).slice(0, MAX_EXTRA);
    if (!keys.length && !extra.length) return send(res, 400, { success: false, error: 'Choose at least one person.' });
    if (keys.length + extra.length > MAX_SEND) return send(res, 400, { success: false, error: `Up to ${MAX_SEND} at a time.` });

    const out = { queued: 0, skipped: { already: 0, noNumber: 0, optedOut: 0, whatsappOff: 0, notListed: 0 } };
    const recipients = [];
    if (keys.length) {
        // Checked again here: only people who are still in the city's list can be sent to by key.
        const { people } = await cityAudience(db, event, b.area);
        const byKey = new Map(people.map(p => [p.key, p]));
        keys.forEach((k) => {
            const p = byKey.get(k);
            if (p) recipients.push({ phone: p.phone, name: p.name }); else out.skipped.notListed += 1;
        });
    }
    if (extra.length) {
        const optSnap = await db.collection('creator_contacts').where('whatsappOptOut.at', '>', '').select().get().catch(() => ({ docs: [] }));
        const optedOut = new Set(optSnap.docs.map(d => d.id));
        extra.forEach((x) => {
            const phone = toE164(x?.phone);
            if (!phone) { out.skipped.noNumber += 1; return; }
            if (optedOut.has(contactIdFor(phone))) { out.skipped.optedOut += 1; return; }
            recipients.push({ phone, name: str(x?.name, 80) });
        });
    }

    // A Ghumi Ghumi India trip sends its own card, drawn for it (api/qr.js?trip=); a show, its picture (else the ticket card).
    const header = isTrip(event)
        ? { type: 'image', link: `${APP_URL}/api/qr?trip=${encodeURIComponent(event.id)}&kind=listing&v=${String(event.updatedAt || '').replace(/\D/g, '').slice(0, 14) || Date.now().toString(36)}` }
        : imageHeaderFor(template, headerImageUrl(event.hubImage || event.image) ? (event.hubImage || event.image) : null);
    const buttons = [{ index: 0, param: event.id }, { index: 1, payload: STOP_PAYLOAD }];
    const seen = new Set();
    for (const r of recipients) {
        if (seen.has(r.phone)) continue;
        seen.add(r.phone);
        const bodyParams = promoParams(kind, event, r.name, note);
        const id = await enqueueJob(db, {
            id: promoJobId(kind, event.id, r.phone),
            kind: 'template',
            again: b.again === true,
            createdBy: actor.actorEmail || 'Newbi team',
            data: {
                phone: r.phone, name: r.name || null, template, language: null, header, bodyParams, buttons,
                eventId: event.id,
                text: kind === 'offer' ? `${bodyParams[1]}: ${bodyParams[2]}` : `${isTrip(event) ? 'New trip' : 'New show'}: ${bodyParams[2]}`,
            },
        });
        if (id) out.queued += 1; else out.skipped.already += 1;
    }
    if (out.queued) {
        await db.collection('upcoming_events').doc(event.id).collection('promo_log').doc().set({
            kind, template, note: kind === 'offer' ? note : null, area: cleanArea(b.area, event.city), queued: out.queued, skipped: out.skipped,
            by: actor.actorEmail || null, at: new Date().toISOString(),
        }).catch(() => {});
        const req2 = { headers: { host: new URL(APP_URL).host } };
        if (!(await kickWorker(req2, 0).catch(() => false))) await runQueue({ db, deadline: Date.now() + 15_000 }).catch(() => null);
    }
    return send(res, 200, { success: true, ...out, rate: await rateStatus(db) });
};

export const handleEventPromoAction = async (action, req, res, ctx) => {
    await loadApprovedTemplates();
    if (action === 'event-promo-audience') return handleAudience(req, res, ctx);
    if (action === 'event-promo-send') return handleSend(req, res, ctx);
    return send(res, 400, { success: false, error: 'Unknown action.' });
};
