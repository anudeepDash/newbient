import { isIssuedOrder, orderItems, orderTicketCount, isOrderCheckedIn, SOLD_STATUSES, isGuestAdmissible } from '../../../lib/ticketing';
import { downloadXlsx, downloadCsv, exportSubtitle } from '../../../lib/xlsx';
import { safeFileName, toDate } from './format';
import { buildCheckInRows, dayLabel } from './checkins';
import { ticketUrl } from './issued';

const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const guestNames = (e) => (Array.isArray(e.plusOneNames) ? e.plusOneNames.filter(Boolean).join(', ') : '');

/*
 * Passes that have no order or guestlist entry behind them: creator tickets
 * sent from a campaign linked to the event, and QR links from ticket sheets.
 * Order and guestlist passes are left out, since their order or entry is
 * already a row. Revoked passes are left out too.
 */
export const extraPasses = (passes = []) => (passes || [])
    .filter(p => p && p.status !== 'revoked' && (p.source === 'campaign' || p.source === 'sheet'));

const passPeople = (p) => {
    const inPerson = Number(p.inPerson) > 0 ? Math.floor(Number(p.inPerson)) : 0;
    // Given in person only (no QR, no partner ticket): the count handed over is the whole ticket.
    if (p.mode === 'inperson' && p.qr === false && !p.externalTicket) return inPerson || 1;
    return Math.max(1, Number(p.qty) || 1) + inPerson;
};

const passKind = (p) => (p.source === 'sheet' ? 'Ticket sheet'
    : p.externalTicket ? 'Campaign ticket'
    : p.mode === 'inperson' && p.qr === false ? 'Campaign, given in person'
    : p.mode === 'guestlist' && p.qr === false ? 'Campaign guestlist'
    : p.qr === false ? 'Campaign confirmation'
    : 'Campaign pass');

// A ticket sheet's name: saved on its passes, else from the sheets list, else its campaign.
const sheetName = (p, sheetTitles = {}) => p.sheetTitle || sheetTitles[p.sheetId] || (p.campaignTitle ? `${p.campaignTitle} sheet` : 'Ticket sheet');

// Check-in columns from the same counter the desk and scanner use (every day of a show over several days).
const scanCols = (scan) => ({
    checkedIn: scan?.checkedIn ? 'Yes' : 'No',
    inDays: scan?.checkedIn ? scan.days.map(dayLabel).join('; ') : '',
    inAt: scan?.checkedIn ? toDate(scan.at) : null,
});

const passRow = (p, sheetTitles, scan) => ({
    // Each ticket sheet gets its own tab; tabKey keeps two sheets with one name apart.
    tab: p.source === 'sheet' ? `Sheet - ${sheetName(p, sheetTitles)}` : (p.campaignTitle ? `Campaign - ${p.campaignTitle}` : 'Campaign passes'),
    tabKey: p.source === 'sheet' ? `sheet:${p.sheetId || sheetName(p, sheetTitles)}` : undefined,
    // The code on its QR now (a new one after "new QR passes" for another day).
    ref: p.qrCode || p.ref,
    type: passKind(p),
    url: p.mode === 'inperson' && p.qr === false && !p.externalTicket ? '' : ticketUrl(p.qrCode || p.ref),
    name: p.holderName || '',
    email: p.holderEmail || '',
    phone: p.holderPhone || '',
    status: p.status === 'checked_in' ? 'Checked In' : 'Issued',
    checkedIn: p.status === 'checked_in' || Object.keys(p.checkIns || {}).length > 0 ? 'Yes' : 'No',
    ...(scan ? scanCols(scan) : {}),
    tickets: passPeople(p),
    guests: Array.isArray(p.plusOneNames) ? p.plusOneNames.filter(Boolean).join(', ') : '',
    detail: [
        p.tier,
        p.source === 'sheet' && `Sheet: ${sheetName(p, sheetTitles)}`,
        p.campaignTitle && `Campaign: ${p.campaignTitle}`,
        p.source === 'sheet' && p.sheetSeq && `QR ${p.sheetSeq}`,
    ].filter(Boolean).join(' · '),
    amount: null,
    coupon: '',
    paymentRef: '',
    task: '',
    date: toDate(p.issuedAt || p.createdAt),
});

// One row per order, guestlist entry and campaign or ticket-sheet pass; both exports share it.
const attendeeRows = (event, orders, guestEntries, passes = [], sheetTitles = {}) => {
    const scans = new Map(buildCheckInRows({ orders, guestEntries, passes }).map(r => [r.key, r]));
    return [
    ...orders.map(o => ({
        tab: isIssuedOrder(o) ? 'Issued free' : 'Sold',
        ref: o.bookingRef || o.id,
        type: isIssuedOrder(o) ? 'Issued ticket' : 'Ticket',
        url: SOLD_STATUSES.includes(o.status) ? ticketUrl(o.bookingRef) : '',
        name: o.customerName || o.name || '',
        email: o.customerEmail || o.email || '',
        phone: o.customerPhone || o.phone || '',
        status: titleCase(o.status || 'pending'),
        checkedIn: SOLD_STATUSES.includes(o.status) && isOrderCheckedIn(o) ? 'Yes' : 'No',
        ...(scans.has(`t-${o.id}`) ? scanCols(scans.get(`t-${o.id}`)) : {}),
        tickets: orderTicketCount(o),
        guests: '',
        detail: orderItems(o).map(i => `${i.count}× ${i.name}`).join(', '),
        amount: o.totalAmount !== undefined ? Number(o.totalAmount) || 0 : 0,
        coupon: o.appliedCoupon?.code || '',
        paymentRef: o.paymentRef || '',
        task: '',
        date: toDate(o.createdAt),
    })),
    ...guestEntries.map(e => ({
        tab: event?.guestlistMode === 'rsvp' ? 'RSVPs' : 'Guestlist',
        ref: e.bookingRef || e.id,
        type: event?.guestlistMode === 'rsvp' ? 'RSVP' : 'Guestlist',
        name: e.customerName || e.name || '',
        email: e.customerEmail || e.email || '',
        phone: e.customerPhone || e.phone || '',
        status: titleCase(e.status || (isGuestAdmissible(e) ? 'approved' : 'pending')),
        checkedIn: e.attended ? 'Yes' : 'No',
        ...(scans.has(`g-${e._glId}-${e.id}`) ? scanCols(scans.get(`g-${e._glId}-${e.id}`)) : {}),
        list: e._glId || '',
        tickets: Number(e.guestsCount) || 1,
        guests: guestNames(e),
        detail: 'Guest entry',
        amount: null,
        coupon: '',
        paymentRef: '',
        task: e.taskSubmission ? [e.taskSubmission.fileUrl, e.taskSubmission.link, e.taskSubmission.text].filter(Boolean).join(' | ') : '',
        date: toDate(e.createdAt),
    })),
    ...extraPasses(passes).map(p => passRow(p, sheetTitles, scans.get(`p-${p.ref}`))),
    ];
};

const COLUMNS = [
    { header: 'Booking Ref', key: 'ref' },
    { header: 'Type', key: 'type' },
    { header: 'Name', key: 'name' },
    { header: 'Email', key: 'email' },
    { header: 'Phone', key: 'phone' },
    { header: 'Status', key: 'status' },
    { header: 'Checked In', key: 'checkedIn' },
    { header: 'Checked In On', key: 'inDays', width: 26 },
    { header: 'Last Scan', key: 'inAt', type: 'datetime' },
    { header: 'People', key: 'tickets', type: 'number' },
    { header: 'Coming With Them', key: 'guests', width: 34 },
    { header: 'Tickets', key: 'detail', width: 34 },
    { header: 'Amount Paid', key: 'amount', type: 'money' },
    { header: 'Coupon', key: 'coupon' },
    { header: 'UTR / Payment Ref', key: 'paymentRef' },
    { header: 'Task Material', key: 'task', width: 40 },
    { header: 'Booked', key: 'date', type: 'datetime' },
    { header: 'Ticket Link', key: 'url', width: 44 },
];

// The columns each kind of tab needs: no payment columns where nothing was paid.
const TAB_DROPS = {
    Sold: ['guests', 'task'],
    'Issued free': ['guests', 'task'],
    Guestlist: ['amount', 'coupon', 'paymentRef'],
    RSVPs: ['amount', 'coupon', 'paymentRef'],
};
const PASS_DROPS = ['amount', 'coupon', 'paymentRef', 'task'];
const TAB_ORDER = ['Sold', 'Issued free', 'Guestlist', 'RSVPs'];

/** One tab per kind of ticket (and per campaign), after the tab that has them all. Only when there's more than one kind. */
export const ticketTabs = (rows) => {
    const groups = new Map();
    rows.forEach(r => {
        const key = r.tabKey || r.tab;
        if (!groups.has(key)) groups.set(key, { name: r.tab, list: [] });
        groups.get(key).list.push(r);
    });
    if (groups.size < 2) return [];
    const rank = (key, name) => (TAB_ORDER.includes(name) ? TAB_ORDER.indexOf(name) : String(key).startsWith('sheet:') ? 99 : 50);
    return [...groups.entries()]
        .sort(([ka, a], [kb, b]) => rank(ka, a.name) - rank(kb, b.name) || a.name.localeCompare(b.name))
        .map(([, { name, list }]) => {
            const drop = TAB_DROPS[name] || PASS_DROPS;
            const checked = list.filter(r => r.checkedIn === 'Yes').length;
            return {
                sheetName: name,
                title: name,
                subtitle: exportSubtitle(list.length, 'row', `${checked} checked in`),
                columns: COLUMNS.filter(c => !drop.includes(c.key)),
                rows: list,
            };
        });
};

const spec = (event, orders, guestEntries, passes = [], { sheetTitles = {} } = {}) => {
    const rows = attendeeRows(event, orders, guestEntries, passes, sheetTitles);
    const sold = rows.filter(r => r.checkedIn === 'Yes').length;
    return {
        filename: `${safeFileName(event?.title)}_all_tickets`,
        sheetName: 'All tickets',
        title: event?.title || 'Event attendees',
        // Where and when, with the map link, so the sheet works as the door list on its own.
        subtitle: exportSubtitle(rows.length, 'row', [`${sold} checked in`, event?.time, event?.location || event?.venue, event?.locationUrl].filter(Boolean).join(' · ')),
        columns: COLUMNS,
        rows,
        totals: { tickets: true, amount: true },
        // Excel and Google Sheets: a tab per kind of ticket too. CSV stays the one list.
        sheets: ticketTabs(rows),
    };
};

/** For ExportMenu: every order, guest, campaign pass and ticket-sheet QR of one event. */
export const attendeeSpec = spec;

/** For ExportMenu on the events list: every order of the listed events. */
export const ordersSpec = (events, orders, label = 'Ticket orders') => {
    const byId = Object.fromEntries((events || []).map(e => [e.id, e]));
    const rows = (orders || []).filter(o => byId[o.eventId]).map(o => ({
        ...attendeeRows(byId[o.eventId], [o], [])[0],
        event: byId[o.eventId]?.title || '',
    }));
    return {
        filename: safeFileName(label),
        sheetName: 'Orders',
        title: label,
        subtitle: exportSubtitle(rows.length, 'order'),
        columns: [{ header: 'Event', key: 'event', width: 28 }, ...COLUMNS.filter(c => c.key !== 'task' && c.key !== 'guests')],
        rows,
        totals: { tickets: true, amount: true },
    };
};

export const exportCsv = (event, orders, guestEntries, passes) => downloadCsv(spec(event, orders, guestEntries, passes));

// Styled Excel workbook: title band, frozen header, filters, ₹ totals.
export const exportExcelReport = (event, orders, guestEntries, passes) => downloadXlsx(spec(event, orders, guestEntries, passes));
