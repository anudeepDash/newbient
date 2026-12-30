/*
 * Tickets of an event that no order stands behind: the ones sent from a
 * campaign, and the ones made in bulk on a ticket sheet. They take seats like
 * any ticket sold, so Ticket sales, the checkout and every send count them
 * (computeAvailability in ticketing.js takes them as `issued`).
 *
 * A line is { source: 'campaign' | 'sheet', sourceId, label, tier, tierId, count, checkedIn }.
 * Partner tickets (a link or PDF from another platform) come out of that
 * platform's seats, not this sale's, so they aren't counted.
 */

const n = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** How many of the sale's tickets a pass is. 0 when it isn't one of them. */
export const passTickets = (p) => {
    if (!p || p.status === 'revoked') return 0;
    if (p.source === 'sheet') return Math.max(1, n(p.sheetTickets) || n(p.qty));
    if (p.source !== 'campaign' || (p.externalTicket && p.qr === false)) return 0;
    const inHand = n(p.inPerson);
    // Handed over in person and nothing else yet: that count is the whole ticket.
    if (p.mode === 'inperson' && p.qr === false) return Math.max(1, inHand);
    return Math.max(1, n(p.qty)) + inHand;
};

/**
 * Whether a pass is for this event. A pass keeps the event its campaign had when it was
 * sent; one sent before its campaign was linked to any event follows the campaign.
 */
export const passIsFor = (p, eventId, campaignIds = []) => (p?.eventId ? p.eventId === eventId : campaignIds.includes(p?.sourceId));

export const linesFromPasses = (passes, eventId, campaignIds = []) => (passes || [])
    .filter(p => passIsFor(p, eventId, campaignIds))
    .map(p => ({
        source: p.source,
        sourceId: p.source === 'sheet' ? (p.sheetId || p.sourceId) : p.sourceId,
        campaignId: p.campaignTitle ? p.sourceId : null,
        label: p.source === 'sheet' ? (p.sheetTitle || 'Ticket sheet') : (p.campaignTitle || 'Campaign'),
        tier: p.tier || '',
        count: passTickets(p),
        checkedIn: p.status === 'checked_in' || Object.keys(p.checkIns || {}).length > 0,
    }))
    .filter(l => l.count > 0);

/** The same from a sheet's own document, which is far cheaper to read than its passes. */
export const linesFromSheet = (sheet) => {
    if (!sheet || sheet.status === 'failed') return [];
    return (sheet.rows || []).map((row, i) => {
        const cancelled = Boolean(sheet.cancelledAt || sheet.cancelledRows?.[i]);
        return {
            source: 'sheet', sourceId: sheet.id, campaignId: sheet.campaignId || null, label: sheet.title || 'Ticket sheet',
            tier: row.category || '', tierId: row.tierId || null,
            // Cancelling leaves the tickets already scanned at the gate as they are.
            count: cancelled ? n(sheet.keptTickets?.[i]) : n(row.count),
        };
    }).filter(l => l.count > 0);
};

/** One row per campaign or sheet: { source, sourceId, campaignId, label, count, checkedIn }. */
export const groupLines = (lines) => {
    const map = new Map();
    (lines || []).forEach(l => {
        const key = `${l.source}:${l.sourceId}`;
        const g = map.get(key) || { source: l.source, sourceId: l.sourceId, campaignId: l.campaignId, label: l.label, count: 0, checkedIn: 0 };
        g.count += l.count;
        if (l.checkedIn) g.checkedIn += l.count;
        map.set(key, g);
    });
    return [...map.values()].sort((a, b) => b.count - a.count);
};
