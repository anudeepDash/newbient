/**
 * An event's seats, counting every ticket that takes one: orders, tickets sent
 * from its campaigns, and ticket sheets (src/lib/eventTickets.js has the rules).
 * The checkout, tickets made by hand, campaign sends and ticket sheets all check
 * here, and all write ticket_locks/{eventId}, so two of them at once can't both
 * take the last seat.
 */
import { nowIso } from './db.js';
import { computeAvailability, eventTiers } from '../../src/lib/ticketing.js';
import { linesFromPasses, linesFromSheet } from '../../src/lib/eventTickets.js';

const read = (q, tx) => (tx ? tx.get(q) : q.get());
const rows = (snap) => snap.docs.map(d => ({ id: d.id, ...d.data() }));

/** Does anything on this event have a limit? Without one, nothing needs counting. */
export const hasSeatLimit = (event) => {
    const { tiers, total } = computeAvailability(event, []);
    return total.capacity !== null || Object.values(tiers).some(t => t.capacity !== null);
};

export const eventOrders = async (db, eventId, tx) => rows(await read(db.collection('ticket_orders').where('eventId', '==', eventId), tx));

/** Every ticket of the event without an order. `ignoreRef`: a pass that is about to be changed. */
export const issuedLines = async (db, eventId, tx, { ignoreRef = null } = {}) => {
    const passes = db.collection('passes');
    const sheets = db.collection('ticket_sheets');
    const [campaigns, sent, onEvent] = await Promise.all([
        read(db.collection('campaigns').where('eventId', '==', eventId), tx),
        read(passes.where('eventId', '==', eventId).where('source', '==', 'campaign'), tx),
        read(sheets.where('eventId', '==', eventId), tx),
    ]);
    const campaignIds = campaigns.docs.map(d => d.id);
    // Sent before the campaign was linked to this event: found by the campaign.
    const more = await Promise.all(campaignIds.flatMap(id => [
        read(passes.where('sourceId', '==', id).where('source', '==', 'campaign'), tx),
        read(sheets.where('campaignId', '==', id), tx),
    ]));
    const passById = new Map();
    const sheetById = new Map();
    rows(sent).forEach(p => passById.set(p.id, p));
    rows(onEvent).forEach(s => sheetById.set(s.id, s));
    more.forEach((snap, i) => rows(snap).forEach(d => (i % 2 ? sheetById : passById).set(d.id, d)));
    if (ignoreRef) passById.delete(ignoreRef);
    return [
        ...linesFromPasses([...passById.values()], eventId, campaignIds),
        ...[...sheetById.values()].filter(s => !s.eventId || s.eventId === eventId).flatMap(linesFromSheet),
    ];
};

/** Seats left, with the reads skipped when the event has no limits. */
export const eventAvailability = async (db, event, { tx, orders = null, ignoreRef = null, now = new Date() } = {}) => {
    const list = orders || await eventOrders(db, event.id, tx);
    const issued = hasSeatLimit(event) ? await issuedLines(db, event.id, tx, { ignoreRef }) : [];
    return computeAvailability(event, list, now, issued);
};

const left = (count, what) => `Only ${count} ${what}${count === 1 ? 'ticket is' : 'tickets are'} left`;

/** Why these lines ({ id?, name, count }) don't fit, or null. */
export const shortageMessage = (event, availability, lines) => {
    for (const line of lines) {
        const tier = availability.tiers[line.id];
        if (tier && tier.remaining !== null && line.count > tier.remaining) {
            return tier.remaining === 0 ? `${tier.name} is sold out.` : `${left(tier.remaining, `${tier.name} `)}.`;
        }
    }
    const want = lines.reduce((a, l) => a + l.count, 0);
    const total = availability.total.remaining;
    if (total !== null && want > total) return total === 0 ? 'This event is sold out.' : `${left(total, '')} for this event.`;
    return null;
};

/**
 * For a ticket sent from a campaign or made on a sheet, inside its transaction:
 * reads the sale, and answers { shortage, commit }. Call commit() with the other
 * writes. Reads only, until then. An event without tickets on sale has no seats to check.
 */
export const reserveSeats = async (db, tx, { eventId, lines, ignoreRef = null }) => {
    const none = { shortage: null, commit: () => {} };
    if (!eventId) return none;
    const snap = await tx.get(db.collection('upcoming_events').doc(eventId));
    if (!snap.exists) return none;
    const event = { id: snap.id, ...snap.data() };
    if (!event.isTicketed || !hasSeatLimit(event)) return none;
    const lockRef = db.collection('ticket_locks').doc(eventId);
    await tx.get(lockRef);
    const tiers = eventTiers(event);
    const named = lines.map(l => ({ ...l, id: l.id || (l.name ? tiers.find(t => t.name.toLowerCase() === String(l.name).toLowerCase())?.id : null) }));
    // Several rows can be for one ticket type: check them together.
    const byTier = new Map();
    named.forEach(l => byTier.set(l.id || '', { id: l.id, name: l.name, count: (byTier.get(l.id || '')?.count || 0) + l.count }));
    const availability = await eventAvailability(db, event, { tx, ignoreRef });
    return {
        shortage: shortageMessage(event, availability, [...byTier.values()]),
        commit: () => tx.set(lockRef, { lastOrderAt: nowIso(), eventId }, { merge: true }),
    };
};
