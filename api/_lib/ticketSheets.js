/**
 * Ticket sheets: the team makes a batch of tickets up front and hands the links
 * to its POCs, who pass them on. Nobody fills a form: every ticket is a Newbi QR
 * pass made at once, and its link (app.newbi.live/p/<code>) opens straight to the QR.
 *
 * A sheet is for a ticket sale (eventId) or a campaign (campaignId). Each row is
 * a name (a company, a POC, anything the team types; it goes on every ticket in
 * the row), a category, how many tickets, and how many tickets each QR carries
 * (1 by default: a QR per person). 10 tickets at 4 per QR make 3 QRs: 4, 4 and 2.
 * The sheet the team downloads has one line per QR.
 *
 *   ticket_sheets/{id}  { kind: 'event' | 'campaign', eventId, campaignId, title, total,
 *                         rows: [{ name, category, tierId, admits, count, perQr, refs: [pass codes], sizes: [tickets per QR] }],
 *                         ticketCount, qrCount, people, createdAt, createdBy, cancelledAt? }
 *   passes/{ref}        source 'sheet', sourceId = the event or campaign (so the gate
 *                       scanner takes it), sheetId, sheetRow, holderName = the row's name
 *
 * Staff only, served by /api/forms?type=passes&action=… (passes.js):
 *   sheet-list    { eventId } | { campaignId }       → { sheets } with each ticket's state
 *   sheet-create  { eventId | campaignId, title?, total?, rows: [{ name, category, tierId?, count, perQr? }] }
 *   sheet-cancel  { sheetId, row? }                  → cancels the tickets not yet scanned
 */
import { FieldValue, nowIso } from './db.js';
import { cleanAmbient } from '../../src/lib/ambientColor.js';
import { eventTiers } from '../../src/lib/ticketing.js';
import { reserveSeats } from './eventSeats.js';
import { PassError, makePassRef, passUrl, orderPassDates, _sheetHelpers } from './passes.js';

export const SHEETS = 'ticket_sheets';
export const MAX_ROWS = 100;
export const MAX_TICKETS = 5000; // people's tickets per sheet
export const MAX_QRS = 1000; // QR passes per sheet; Firestore batches of 400 keep each write small
export const MAX_PER_QR = 50;
const BATCH = 400;

const idOk = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
const str = (v, n = 300) => (v === undefined || v === null ? '' : String(v).trim().slice(0, n));
const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''));
const mapLink = (v) => (/^https:\/\/\S+$/i.test(str(v, 600)) ? str(v, 600) : undefined);
const toIso = (v) => (!v ? null : typeof v?.toDate === 'function' ? v.toDate().toISOString() : String(v));

const requireStaff = (caller) => { if (!caller?.staff) throw new PassError('FORBIDDEN', 'Only the Newbi team can do this.', 403); };

/** How many tickets each QR carries: 10 at 4 per QR → [4, 4, 2]. */
export const qrSizes = (count, perQr = 1) => {
    const each = Math.max(1, Math.floor(perQr) || 1);
    const sizes = [];
    for (let left = count; left > 0; left -= each) sizes.push(Math.min(each, left));
    return sizes;
};

/** The rows as typed: a name, a category and a count each. Throws on the first problem. */
export const readRows = (rows, { categories = [], freeCategory = false } = {}) => {
    const list = (Array.isArray(rows) ? rows : []).filter(r => r && (str(r.name) || Number(r.count) > 0));
    if (!list.length) throw new PassError('VALIDATION', 'Add at least one row: a name, a category and how many tickets.');
    if (list.length > MAX_ROWS) throw new PassError('VALIDATION', `One sheet takes up to ${MAX_ROWS} rows. Split it into two.`);
    const out = list.map((r, i) => {
        const at = `Row ${i + 1}`;
        const name = str(r.name, 120);
        if (name.length < 2) throw new PassError('VALIDATION', `${at}: add the name for these tickets (a company, a POC, anything).`);
        const count = Math.floor(Number(r.count));
        if (!(count >= 1)) throw new PassError('VALIDATION', `${at}: how many tickets? At least 1.`);
        const perQr = r.perQr === undefined || r.perQr === null || r.perQr === '' ? 1 : Math.floor(Number(r.perQr));
        if (!(perQr >= 1 && perQr <= MAX_PER_QR)) throw new PassError('VALIDATION', `${at}: tickets per QR is 1 to ${MAX_PER_QR}.`);
        const tierId = str(r.tierId, 64);
        const typed = str(r.category, 60);
        let tier = tierId ? categories.find(c => c.id === tierId) : null;
        if (!tier && typed) tier = categories.find(c => c.name.toLowerCase() === typed.toLowerCase()) || null;
        if (!tier && !freeCategory) throw new PassError('VALIDATION', `${at}: pick one of this sale's ticket types.`);
        if (!tier && !typed) throw new PassError('VALIDATION', `${at}: add a category, like VIP or GA.`);
        return {
            name,
            category: tier ? tier.name : typed,
            tierId: tier?.id || null,
            admits: Math.max(1, Math.floor(Number(tier?.admits) || 1)),
            count,
            perQr: Math.min(perQr, count),
            sizes: qrSizes(count, perQr),
        };
    });
    const tickets = out.reduce((a, r) => a + r.count, 0);
    const qrs = out.reduce((a, r) => a + r.sizes.length, 0);
    if (tickets > MAX_TICKETS) throw new PassError('VALIDATION', `That's ${tickets} tickets. One sheet makes up to ${MAX_TICKETS}; split it into two.`);
    if (qrs > MAX_QRS) throw new PassError('VALIDATION', `That's ${qrs} QR codes. One sheet makes up to ${MAX_QRS}; put more tickets on each QR, or split it into two.`);
    return out;
};

/** What the tickets are for: a ticket sale, or a campaign (with its linked event's ticket types). */
const loadTarget = async (db, body) => {
    if (idOk(body.campaignId)) {
        const ctx = await _sheetHelpers.loadCampaignContext(db, body.campaignId);
        return {
            kind: 'campaign',
            sourceId: ctx.campaign.id,
            eventId: idOk(ctx.campaign.eventId) ? ctx.campaign.eventId : null,
            title: ctx.event.title || ctx.campaign.title || 'Campaign',
            campaignTitle: str(ctx.campaign.title, 200),
            categories: ctx.tiers,
            freeCategory: true,
            passWhen: (row) => _sheetHelpers.campaignPassWhen(ctx, row.category),
        };
    }
    if (!idOk(body.eventId)) throw new PassError('VALIDATION', 'Missing event.');
    const snap = await db.collection('upcoming_events').doc(body.eventId).get();
    if (!snap.exists) throw new PassError('NOT_FOUND', 'Event not found.', 404);
    const ev = { id: snap.id, ...snap.data() };
    const base = compact({
        title: ev.title, time: ev.time, venue: ev.location || ev.venue, city: ev.city,
        mapUrl: mapLink(ev.locationUrl), image: ev.hubImage || ev.image, ambientColor: cleanAmbient(ev.ambientColor),
    });
    return {
        kind: 'event',
        sourceId: ev.id,
        eventId: ev.id,
        title: ev.title || 'Event',
        categories: eventTiers(ev),
        freeCategory: false,
        // A one-day ticket of a multi-day show is for its day; a season pass is good every day.
        passWhen: (row) => {
            const when = orderPassDates({ items: [{ id: row.tierId, count: 1 }] }, ev);
            return {
                event: compact({ ...base, date: when?.date || toIso(ev.date), lastDate: when?.multiDay ? when.days[when.days.length - 1] : undefined }),
                multiDay: Boolean(when?.multiDay),
                days: when?.multiDay ? when.days : null,
            };
        },
    };
};

const sheetQuery = (db, body) => (idOk(body.campaignId)
    ? db.collection(SHEETS).where('campaignId', '==', body.campaignId)
    : db.collection(SHEETS).where('eventId', '==', str(body.eventId, 128)));

/** Each sheet with every ticket's link and whether it was used. */
const listAction = async (db, body, caller) => {
    requireStaff(caller);
    if (!idOk(body.campaignId) && !idOk(body.eventId)) throw new PassError('VALIDATION', 'Missing event or campaign.');
    const snap = await sheetQuery(db, body).get();
    let sheets = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    // An event's query also finds campaign sheets on it; those are listed under the campaign.
    if (!idOk(body.campaignId)) sheets = sheets.filter(s => s.kind !== 'campaign');
    const sourceId = idOk(body.campaignId) ? body.campaignId : body.eventId;
    const passes = await db.collection('passes').where('sourceId', '==', sourceId).get();
    const state = new Map();
    passes.docs.forEach(d => {
        const p = d.data();
        // After new QR passes for another day of the show, a ticket's link carries its new code.
        if (p.source === 'sheet') state.set(d.id, { status: p.status, checkedInAt: p.checkedInAt || null, code: p.qrCode || null });
    });
    return {
        success: true,
        sheets: sheets
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
            .map(s => ({
                ...s,
                rows: (s.rows || []).map(r => ({
                    ...r,
                    // One entry per QR: its link, how many tickets it carries, and whether it was scanned.
                    tickets: (r.refs || []).map((ref, i) => {
                        const { code, ...live } = state.get(ref) || { status: 'issued' };
                        return { ref, url: passUrl(code || ref), count: (r.sizes || [])[i] || 1, ...(code ? { code } : {}), ...live };
                    }),
                })),
            })),
    };
};

/** Makes every ticket on the sheet at once: one QR pass each. */
export const createSheet = async (db, body, { staffEmail = null } = {}) => {
    const target = await loadTarget(db, body);
    const rows = readRows(body.rows, { categories: target.categories, freeCategory: target.freeCategory });
    const tickets = rows.reduce((a, r) => a + r.count, 0);
    const people = rows.reduce((a, r) => a + r.count * r.admits, 0);
    const total = Math.floor(Number(body.total)) || 0;
    if (total > 0 && total !== people) {
        throw new PassError('VALIDATION', `The rows add up to ${people} ${people === 1 ? 'person' : 'people'}, but the total says ${total}. Make them match, or clear the total.`);
    }

    const sheetRef = db.collection(SHEETS).doc();
    const sheetTitle = str(body.title, 120) || target.title;
    const now = nowIso();
    const issuedBy = staffEmail || 'staff';
    const passDocs = [];
    const savedRows = rows.map((row, rowIndex) => {
        const when = target.passWhen(row);
        const refs = [];
        row.sizes.forEach((size, i) => {
            const n = i + 1;
            const ref = makePassRef();
            refs.push(ref);
            passDocs.push(compact({
                ref,
                eventId: target.eventId,
                holderUid: null,
                holderName: row.name,
                source: 'sheet',
                sourceId: target.sourceId,
                sheetId: sheetRef.id,
                // The sheet's name, so exports can give every sheet its own tab.
                sheetTitle,
                sheetRow: rowIndex,
                sheetSeq: n,
                status: 'issued',
                // People this QR lets in: its tickets, times the people each ticket admits (a couple ticket: 2).
                qty: size * row.admits,
                sheetTickets: size,
                tier: row.category,
                qr: true,
                mode: 'qr',
                multiDay: when.multiDay || undefined,
                days: when.multiDay ? when.days : undefined,
                event: when.event,
                campaignTitle: target.campaignTitle || undefined,
                issuedAt: now,
                issuedBy,
            }));
        });
        return { ...row, refs };
    });

    // The sheet first, so tickets are never left without one; then the passes in batches.
    const sheet = compact({
        kind: target.kind,
        eventId: target.eventId,
        campaignId: target.kind === 'campaign' ? target.sourceId : null,
        title: sheetTitle,
        total: total || null,
        rows: savedRows,
        ticketCount: tickets,
        qrCount: passDocs.length,
        people,
        createdAt: now,
        createdBy: issuedBy,
    });
    // Its tickets come out of the event's ticket sale: they're taken as the sheet is saved, before the QR codes are made.
    await db.runTransaction(async (tx) => {
        const seats = await reserveSeats(db, tx, { eventId: target.eventId, lines: rows.map(r => ({ id: r.tierId, name: r.category, count: r.count })) });
        if (seats.shortage && body.allowOver !== true) throw new PassError('SOLD_OUT', seats.shortage, 409);
        seats.commit();
        tx.set(sheetRef, { ...sheet, status: 'making' });
    });
    try {
        for (let i = 0; i < passDocs.length; i += BATCH) {
            const batch = db.batch();
            passDocs.slice(i, i + BATCH).forEach(p => batch.create(db.collection('passes').doc(p.ref), p));
            await batch.commit();
        }
    } catch (err) {
        await sheetRef.set({ status: 'failed', error: str(err.message, 300) }, { merge: true }).catch(() => {});
        throw err;
    }
    await sheetRef.update({ status: 'ready' });
    return { success: true, sheetId: sheetRef.id, ticketCount: tickets, qrCount: passDocs.length, people };
};

const createAction = (db, body, caller) => {
    requireStaff(caller);
    return createSheet(db, body, { staffEmail: caller.email || null });
};

/** Cancels a sheet's (or one row's) tickets that haven't been scanned. Scanned ones stay as they are. */
const cancelAction = async (db, body, caller) => {
    requireStaff(caller);
    if (!idOk(body.sheetId)) throw new PassError('VALIDATION', 'Missing sheet.');
    const sheetRef = db.collection(SHEETS).doc(body.sheetId);
    const snap = await sheetRef.get();
    if (!snap.exists) throw new PassError('NOT_FOUND', 'Sheet not found.', 404);
    const sheet = snap.data();
    const rowIndex = body.row === undefined || body.row === null ? null : Math.floor(Number(body.row));
    if (rowIndex !== null && !(rowIndex >= 0 && rowIndex < (sheet.rows || []).length)) throw new PassError('VALIDATION', 'That row isn’t on the sheet.');
    const refs = (rowIndex === null ? (sheet.rows || []).flatMap(r => r.refs || []) : sheet.rows[rowIndex].refs || []);
    const now = nowIso();
    let cancelled = 0;
    let kept = 0;
    // Tickets already scanned stay valid, so they keep their seats: counted per row.
    const place = new Map((sheet.rows || []).flatMap((r, i) => (r.refs || []).map((ref, k) => [ref, { row: i, tickets: (r.sizes || [])[k] || 1 }])));
    const keptTickets = {};
    for (let i = 0; i < refs.length; i += BATCH) {
        const docs = await db.getAll(...refs.slice(i, i + BATCH).map(r => db.collection('passes').doc(r)));
        const batch = db.batch();
        docs.forEach(d => {
            if (!d.exists) return;
            const p = d.data();
            if (p.status === 'checked_in') {
                kept++;
                const at = place.get(d.id);
                if (at) keptTickets[at.row] = (keptTickets[at.row] || 0) + at.tickets;
                return;
            }
            if (p.status === 'revoked') return;
            batch.update(d.ref, { status: 'revoked', revokedAt: now, revokedBy: caller.email || 'staff', revokeReason: 'Ticket sheet cancelled' });
            cancelled++;
        });
        await batch.commit();
    }
    const patch = { updatedAt: now };
    if (rowIndex === null) patch.cancelledAt = now;
    else patch[`cancelledRows.${rowIndex}`] = now;
    Object.entries(keptTickets).forEach(([row, count]) => { patch[`keptTickets.${row}`] = count; });
    await sheetRef.update({ ...patch, cancelCount: FieldValue.increment(cancelled) });
    return { success: true, cancelled, kept };
};

export const SHEET_ACTIONS = {
    'sheet-list': listAction,
    'sheet-create': createAction,
    'sheet-cancel': cancelAction,
};
