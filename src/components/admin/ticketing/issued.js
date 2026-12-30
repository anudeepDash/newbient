/*
 * An event's issued tickets: every ticket out there that wasn't sold. Free orders and
 * orders with more than 99% off (isIssuedOrder), ticket sheets, and creator tickets
 * sent from its campaigns. Shown in Ticket sales → an event → Issued, and downloaded
 * as a sheet with each ticket's link.
 */
import { isIssuedOrder, isOrderCheckedIn, orderItems, orderTicketCount, SOLD_STATUSES } from '../../../lib/ticketing';
import { passIsFor, passTickets } from '../../../lib/eventTickets';
import { exportSubtitle, fileDate } from '../../../lib/xlsx';
import { APP_ORIGIN } from '../../../app/host';
import { safeFileName, toDate } from './format';

export const ISSUED_KINDS = { sheet: 'Ticket sheet', campaign: 'Creator ticket', free: 'Free ticket' };

export const ticketUrl = (code) => (code ? `${APP_ORIGIN}/p/${encodeURIComponent(code)}` : '');

const isIn = (p) => p.status === 'checked_in' || Object.keys(p.checkIns || {}).length > 0;
const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
const latest = (a, b) => (String(b || '') > String(a || '') ? b : a);
// A partner's own ticket (a link or PDF): not one of this sale's seats, but the creator still has it.
const isPartner = (p) => Boolean(p.externalTicket) && p.qr === false;

/**
 * One row per person or name: { key, source: 'sheet' | 'campaign' | 'free', name, phone, email,
 * from (the sheet, campaign or coupon), campaignId, tier, tickets (their total), seats (how many
 * take this sale's seats), links: [{ code, url, count, in }], checkedIn (tickets), partner, at, order? }.
 * All the QRs of one ticket-sheet row are one row here, with the total across them.
 */
export const buildIssuedRows = ({ eventId, orders = [], passes = [], campaignIds = [], sheetTitles = {} }) => {
    const rows = [];
    orders.filter(o => isIssuedOrder(o) && SOLD_STATUSES.includes(o.status)).forEach(o => {
        const tickets = orderTicketCount(o);
        const checked = isOrderCheckedIn(o);
        rows.push({
            key: `order:${o.id}`, source: 'free', order: o,
            name: o.customerName || o.name || 'Unnamed', phone: o.customerPhone || o.phone || '', email: o.customerEmail || o.email || '',
            from: o.appliedCoupon?.code ? `Coupon ${o.appliedCoupon.code}` : o.source === 'manual' ? 'Made by the team' : 'Free booking',
            tier: orderItems(o).map(it => (it.count > 1 ? `${it.count}× ${it.name}` : it.name)).join(', '),
            tickets, seats: tickets, checkedIn: checked ? tickets : 0,
            links: [{ code: o.bookingRef || '', url: ticketUrl(o.bookingRef), count: tickets, in: checked }],
            at: toDate(o.createdAt)?.toISOString() || '',
        });
    });

    const sheetRows = new Map();
    passes.filter(p => p && p.status !== 'revoked' && passIsFor(p, eventId, campaignIds)).forEach(p => {
        const code = p.qrCode || p.ref;
        if (p.source === 'campaign') {
            const tickets = passTickets(p) || Math.max(1, n(p.qty));
            // Handed over in person, with no QR yet: there is nothing to open.
            const noLink = p.mode === 'inperson' && p.qr === false && !p.externalTicket;
            rows.push({
                key: `pass:${p.ref}`, source: 'campaign', name: p.holderName || 'Creator', phone: p.holderPhone || '', email: p.holderEmail || '',
                from: p.campaignTitle || 'Campaign', campaignId: p.sourceId, tier: p.tier || '', tickets, seats: passTickets(p), partner: isPartner(p),
                checkedIn: isIn(p) ? tickets : 0,
                links: [{ code, url: noLink ? '' : ticketUrl(code), count: tickets, in: isIn(p) }], at: p.issuedAt || '',
            });
        }
        if (p.source === 'sheet') {
            const key = `sheet:${p.sheetId || p.sourceId}:${p.sheetRow ?? `${p.holderName}:${p.tier}`}`;
            const count = passTickets(p);
            const row = sheetRows.get(key) || {
                key, source: 'sheet', name: p.holderName || 'Ticket sheet', phone: '', email: '',
                from: p.sheetTitle || sheetTitles[p.sheetId] || 'Ticket sheet', campaignId: p.campaignTitle ? p.sourceId : null,
                tier: p.tier || '', tickets: 0, seats: 0, checkedIn: 0, links: [], at: '',
            };
            row.tickets += count;
            row.seats += count;
            if (isIn(p)) row.checkedIn += count;
            row.links.push({ code, url: ticketUrl(code), count, in: isIn(p), seq: n(p.sheetSeq) });
            row.at = latest(row.at, p.issuedAt);
            sheetRows.set(key, row);
        }
    });
    sheetRows.forEach(r => { r.links.sort((a, b) => a.seq - b.seq); rows.push(r); });
    return rows.sort((a, b) => String(b.at).localeCompare(String(a.at)) || a.name.localeCompare(b.name));
};

/** { all, sheet, campaign, free }: tickets, not rows. */
export const issuedTotals = (rows) => rows.reduce((t, r) => ({ ...t, all: t.all + r.tickets, [r.source]: t[r.source] + r.tickets }), { all: 0, sheet: 0, campaign: 0, free: 0 });

const LINK_COLUMNS = [
    { header: 'Name', key: 'name' }, { header: 'Type', key: 'kind' }, { header: 'From', key: 'from', width: 28 }, { header: 'Category', key: 'tier' },
    { header: 'QR', key: 'qr' }, { header: 'Tickets on this QR', key: 'count', type: 'number' }, { header: 'Total for this name', key: 'total', type: 'number' },
    { header: 'Link', key: 'url', width: 44 }, { header: 'Code', key: 'code' }, { header: 'Phone', key: 'phone' }, { header: 'Email', key: 'email' }, { header: 'Checked in', key: 'in' },
];
const NAME_COLUMNS = [
    { header: 'Name', key: 'name' }, { header: 'Type', key: 'kind' }, { header: 'From', key: 'from', width: 28 }, { header: 'Category', key: 'tier' },
    { header: 'Total tickets', key: 'tickets', type: 'number' }, { header: 'QRs', key: 'qrs', type: 'number' }, { header: 'Checked in', key: 'checkedIn', type: 'number' },
];

/** For ExportMenu: a line per QR with its link; Excel and Google Sheets also get a tab with one line per name. */
export const issuedSpec = (event, rows) => {
    const base = (r) => ({ name: r.name, kind: r.partner ? 'Creator ticket (partner)' : ISSUED_KINDS[r.source], from: r.from, tier: r.tier });
    const lines = rows.flatMap(r => r.links.map((l, i) => ({
        ...base(r), qr: `${i + 1} of ${r.links.length}`, count: l.count, total: r.tickets, url: l.url, code: l.code, phone: r.phone, email: r.email, in: l.in ? 'Yes' : 'No',
    })));
    const tickets = issuedTotals(rows).all;
    return {
        filename: `${safeFileName(event?.title)}_issued_tickets_${fileDate()}`,
        sheetName: 'Issued tickets',
        title: `${event?.title || 'Event'}: issued tickets`,
        subtitle: exportSubtitle(tickets, 'ticket'),
        columns: LINK_COLUMNS,
        rows: lines,
        totals: { count: true },
        sheets: lines.length ? [{
            sheetName: 'Totals by name', title: 'Totals by name', subtitle: exportSubtitle(tickets, 'ticket'), columns: NAME_COLUMNS,
            rows: rows.map(r => ({ ...base(r), tickets: r.tickets, qrs: r.links.length, checkedIn: r.checkedIn })),
            totals: { tickets: true, qrs: true, checkedIn: true },
        }] : [],
    };
};
