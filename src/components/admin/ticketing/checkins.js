/*
 * Who came in, for one event: every bought ticket, guestlist place, ticket-sheet
 * QR and creator (campaign) ticket, with the days each was checked in on.
 * Shared by the event overview, the check-in desk and the gate scanner so all
 * three always show the same numbers.
 *
 * A check-in day comes from wherever the scan was written: a pass's
 * checkIns map (one entry per day on a ticket for several days), its
 * checkedInAt, the order or guestlist entry's own attendedAt / scannedAt, and
 * the checkIns map the desk writes. Days are India dates ('YYYY-MM-DD').
 */
import { SOLD_STATUSES, isIssuedOrder, orderItems, orderTicketCount, isOrderCheckedIn, isGuestAdmissible, eventTiers } from '../../../lib/ticketing';
import { isMultiDay, eventDates, datesBetween, dayDate } from '../../../lib/ticketSegments';
import { toDate } from './format';

/** India date of a timestamp ('YYYY-MM-DD'), or null. */
export const istDay = (value) => {
    const d = toDate(value);
    return d ? new Date(d.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10) : null;
};
export const istToday = () => istDay(new Date());

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const keysOn = (map) => (map && typeof map === 'object' ? Object.keys(map).filter(k => DAY_RE.test(k) && map[k]) : []);
const latest = (list) => list.filter(Boolean).sort((a, b) => (toDate(b)?.getTime() || 0) - (toDate(a)?.getTime() || 0))[0] || null;

// Earlier entries kept when the team let passes in again for another day ("Another day").
const historyTimes = (x) => (Array.isArray(x?.entryHistory) ? x.entryHistory.map(h => h?.checkedInAt).filter(Boolean) : []);

/** The days a pass was scanned on (this round and earlier ones), and when it was last scanned. */
const passScans = (p) => {
    const days = new Set(keysOn(p.checkIns));
    if (p.status === 'checked_in' && p.checkedInAt && !p.multiDay) days.add(istDay(p.checkedInAt));
    historyTimes(p).forEach(t => days.add(istDay(t)));
    const times = [...Object.values(p.checkIns || {}), p.status === 'checked_in' ? p.checkedInAt : null, ...historyTimes(p)];
    return { days: [...days].filter(Boolean), at: latest(times) };
};

/** Every day ('YYYY-MM-DD') one pass was checked in on, earlier rounds ("Another day") included. */
export const passCheckInDays = (p) => [...passScans(p || {}).days].sort();

const PASS_LABEL = { sheet: 'Ticket sheet', campaign: 'Creator ticket' };
// QR passes with nothing behind them in orders or guestlists.
const STANDALONE_PASSES = ['sheet', 'campaign'];

/**
 * One row per ticket holder: { key, id, kind: 'ticket' | 'guest' | 'pass', source: 'order' | 'free' |
 * 'guestlist' | 'sheet' | 'campaign', admissible, name, phone, email, ref, count, detail,
 * days (sorted check-in days), checkedIn (on any day), scanned (a QR scan is behind it), at }.
 */
export const buildCheckInRows = ({ orders = [], guestEntries = [], passes = [], sheetTitles = {} }) => {
    const live = passes.filter(p => p && p.status !== 'revoked');
    const byOrder = new Map();
    const byEntry = new Map();
    live.forEach(p => {
        if (p.source === 'order' && p.sourceId) (byOrder.get(p.sourceId) || byOrder.set(p.sourceId, []).get(p.sourceId)).push(p);
        if (p.source === 'guestlist' && p.entryId) (byEntry.get(p.entryId) || byEntry.set(p.entryId, []).get(p.entryId)).push(p);
    });
    const linkedScans = (list = []) => {
        const scans = list.map(passScans);
        return { days: scans.flatMap(s => s.days), at: latest(scans.map(s => s.at)) };
    };
    const finish = (row, ownDays, flagged, flagAt, linked, ownTimes = []) => {
        const days = new Set([...ownDays, ...linked.days]);
        if (flagged && flagAt) days.add(istDay(flagAt));
        const sorted = [...days].filter(Boolean).sort();
        return {
            ...row,
            days: sorted,
            checkedIn: row.admissible && (flagged || sorted.length > 0),
            scanned: linked.days.length > 0,
            at: latest([flagged ? flagAt : null, linked.at, ...ownTimes]),
        };
    };

    const rows = [];
    orders.forEach(o => {
        const admissible = SOLD_STATUSES.includes(o.status);
        if (!admissible && o.status !== 'pending') return;
        rows.push(finish({
            key: `t-${o.id}`, id: o.id, kind: 'ticket', source: isIssuedOrder(o) ? 'free' : 'order', admissible,
            name: o.customerName || o.name || 'Ticket holder',
            phone: o.customerPhone || o.phone || '',
            email: o.customerEmail || o.email || '',
            ref: o.bookingRef || '',
            count: orderTicketCount(o),
            detail: orderItems(o).map(it => `${it.count}× ${it.name}`).join(', ') || 'Ticket',
        }, [...keysOn(o.checkIns), ...historyTimes(o).map(istDay)], admissible && isOrderCheckedIn(o), o.scannedAt || o.attendedAt, linkedScans(byOrder.get(o.id)), [...Object.values(o.checkIns || {}), ...historyTimes(o)]));
    });
    guestEntries.forEach(e => {
        const admissible = isGuestAdmissible(e);
        if (!admissible && e.status === 'rejected') return;
        const n = Number(e.guestsCount) || 1;
        const withNames = Array.isArray(e.plusOneNames) ? e.plusOneNames.filter(Boolean) : [];
        rows.push(finish({
            key: `g-${e._glId}-${e.id}`, id: e.id, glId: e._glId, kind: 'guest', source: 'guestlist', admissible,
            name: e.customerName || e.name || 'Guest',
            phone: e.customerPhone || e.phone || '',
            email: e.customerEmail || e.email || '',
            ref: e.bookingRef || '',
            count: n,
            detail: `Guestlist · ${n} ${n > 1 ? 'people' : 'person'}${withNames.length ? ` · with ${withNames.join(', ')}` : ''}`,
        }, [...keysOn(e.checkIns), ...historyTimes(e).map(istDay)], admissible && Boolean(e.attended), e.attendedAt, linkedScans(byEntry.get(e.id)), [...Object.values(e.checkIns || {}), ...historyTimes(e)]));
    });
    live.forEach(p => {
        if (!STANDALONE_PASSES.includes(p.source) || p.qr === false) return;
        const n = Math.max(1, Number(p.qty) || 1);
        const scans = passScans(p);
        rows.push({
            key: `p-${p.ref}`, id: p.ref, kind: 'pass', source: p.source, admissible: true,
            name: p.holderName || 'Guest',
            phone: p.holderPhone || '',
            email: p.holderEmail || '',
            // The code on its QR now: a new one after "Another day" sent new QR passes.
            ref: p.qrCode || p.ref,
            count: n,
            sheet: p.source === 'sheet' ? (p.sheetTitle || sheetTitles[p.sheetId] || '') : '',
            detail: [PASS_LABEL[p.source], p.source === 'sheet' ? (p.sheetTitle || sheetTitles[p.sheetId]) : p.campaignTitle, p.tier, `${n} ${n > 1 ? 'people' : 'person'}`].filter(Boolean).join(' · '),
            days: [...scans.days].sort(),
            checkedIn: scans.days.length > 0 || p.status === 'checked_in',
            scanned: true,
            multiDay: Boolean(p.multiDay),
            at: scans.at,
        });
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name) || String(a.ref).localeCompare(String(b.ref)));
};

/** True when the row was checked in on `day` ('all' = on any day). */
export const isInOn = (row, day = 'all') => Boolean(row.admissible && (day === 'all' ? row.checkedIn : row.days.includes(day)));

/**
 * The days this event runs on, for a day picker: its numbered ticket days, a trip's
 * end date, the days on its passes and every day someone was actually checked in.
 * One day (or none) means a one-day event.
 */
export const eventCheckInDays = (event, rows = [], passes = []) => {
    const set = new Set();
    const tiers = eventTiers(event || {});
    if (event?.date && isMultiDay(tiers)) eventDates(event, tiers).forEach(d => set.add(d));
    if (event?.date && event?.endDate) datesBetween(event.date, event.endDate).forEach(d => set.add(d));
    passes.forEach(p => (Array.isArray(p?.days) ? p.days : []).forEach(d => set.add(String(d).slice(0, 10))));
    // Let in again for another day: that day counts even before anyone is scanned on it
    // (the day it was done, or the day after the last earlier entry, whichever is later).
    // Never past the event's own last day when it has one (a pass let in again on day 2 after a day-2 scan).
    const lastKnown = [...set].filter(d => DAY_RE.test(d)).sort().pop();
    passes.forEach(p => {
        if (!p?.reentry?.at) return;
        const last = historyTimes(p).map(istDay).filter(Boolean).sort().pop();
        const next = [istDay(p.reentry.at), last ? dayDate(last, 2) : null].filter(Boolean).sort().pop();
        if (next && (!lastKnown || next <= lastKnown)) set.add(next);
    });
    rows.forEach(r => r.days.forEach(d => set.add(d)));
    return [...set].filter(d => DAY_RE.test(d)).sort();
};

/** The day the desk and scanner should open on: today while the event runs, else every day. */
export const defaultCheckInDay = (days, today = istToday()) => (days.length > 1 && days.includes(today) ? today : 'all');

export const KINDS = ['order', 'free', 'sheet', 'campaign', 'guestlist'];
export const SOURCE_LABELS = { order: 'Bought tickets', free: 'Free tickets', sheet: 'Ticket sheets', campaign: 'Creator tickets', guestlist: 'Guestlist' };

/**
 * Totals for one day ('all' = anyone checked in on any day): people expected and in,
 * split by where the ticket came from, plus people in on each day.
 */
export const checkInSummary = (rows, day = 'all', days = []) => {
    const bySource = Object.fromEntries(KINDS.map(k => [k, { expected: 0, in: 0, passes: 0 }]));
    let expected = 0;
    let arrived = 0;
    rows.forEach(r => {
        if (!r.admissible) return;
        const s = bySource[r.source] || (bySource[r.source] = { expected: 0, in: 0, passes: 0 });
        s.expected += r.count;
        s.passes += 1;
        expected += r.count;
        if (isInOn(r, day)) { s.in += r.count; arrived += r.count; }
    });
    const perDay = days.map(d => ({
        day: d,
        in: rows.reduce((a, r) => a + (isInOn(r, d) ? r.count : 0), 0),
    }));
    const guestsIn = bySource.guestlist.in;
    return { expected, arrived, ticketsIn: arrived - guestsIn, guestsIn, bySource, perDay };
};

/** "Sat 19 Dec" for a check-in day. */
export const dayLabel = (day) => {
    if (!DAY_RE.test(String(day))) return 'All days';
    return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
};
