/**
 * Yesterday's ticket sales, to the ticketing team each morning: in the app, as a push and, once Meta approves
 * team_sales_summary, on WhatsApp. Nothing on a day without sales. Run by the mail worker (api/mail.js).
 *
 * Counted as everywhere else in the admin: orders made that day that are paid for. Free and 99%-off orders are
 * issued, not sold, and cancelled ones don't count. A trip paid in part counts what was paid.
 */
import { getDb, istDate, nowIso } from './db.js';
import { sendPush } from './push.js';
import { sendTeamAlert, TICKET_TEAM } from './teamAlerts.js';
import { loadApprovedTemplates } from './whatsapp.js';
import { isIssuedOrder, orderTicketCount, SOLD_STATUSES } from '../../src/lib/ticketing.js';

const DAY_MS = 86_400_000;
const FROM = 9;
const TO = 20;
const istHour = (now) => Number(new Date(now).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }));
const many = (n, one) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : `${one}s`}`;

export const salesOn = async (db, day) => {
    const start = Date.parse(`${day}T00:00:00+05:30`);
    const snap = await db.collection('ticket_orders').where('createdAt', '>=', new Date(start).toISOString()).where('createdAt', '<', new Date(start + DAY_MS).toISOString()).get();
    const orders = snap.docs.map(d => d.data()).filter(o => SOLD_STATUSES.includes(o.status) && !isIssuedOrder(o));
    const shows = new Map();
    let tickets = 0;
    let money = 0;
    orders.forEach((o) => {
        const n = orderTicketCount(o);
        const paid = Number(o.saleKind === 'trip' ? o.amountPaid ?? o.totalAmount : o.totalAmount) || 0;
        tickets += n;
        money += paid;
        const name = o.eventTitle || 'An event';
        shows.set(name, (shows.get(name) || 0) + n);
    });
    const [top, topCount] = [...shows].sort((a, b) => b[1] - a[1])[0] || ['', 0];
    return { orders: orders.length, tickets, money: Math.round(money), top, topCount, events: shows.size };
};

export const runSalesSummary = async (db = getDb(), { now = Date.now(), push = sendPush } = {}) => {
    if (istHour(now) < FROM || istHour(now) >= TO) return { told: 0, skipped: 'hours' };
    const today = istDate(new Date(now));
    const marker = db.collection('system_stats').doc('sales_summary');
    const mine = await db.runTransaction(async (tx) => {
        if ((await tx.get(marker)).data()?.day === today) return false;
        tx.set(marker, { day: today, at: nowIso() }, { merge: true });
        return true;
    });
    if (!mine) return { told: 0, skipped: 'done' };

    const day = istDate(new Date(now - DAY_MS));
    const s = await salesOn(db, day);
    if (!s.orders) return { told: 0, skipped: 'no sales' };
    const sold = `${many(s.tickets, 'ticket')} in ${many(s.orders, 'order')}`;
    const top = `${s.top} (${s.topCount})`;
    const title = `Yesterday: ₹${s.money.toLocaleString('en-IN')} in ticket sales`;
    const message = `${sold}. ${s.events > 1 ? 'Most for' : 'All for'} ${s.events > 1 ? top : s.top}.`;
    const admins = await db.collection('admins').where('role', 'in', TICKET_TEAM).get();
    const uids = [...new Set(admins.docs.map(d => d.data().uid).filter(Boolean))];
    await Promise.all(uids.map(async (uid) => {
        await db.collection('notifications').add({ userId: uid, type: 'ticket', title, message, content: message, link: '/admin/ticketing', image: '', isRead: false, createdAt: nowIso(), event: 'team-sales' });
        await push(uid, { title, body: message, link: '/admin/ticketing', tag: 'team-sales' });
    }).map(job => job.catch(err => console.warn('[SALES SUMMARY]', err.message))));
    await loadApprovedTemplates().catch(() => null);
    const label = new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
    const whatsapp = await sendTeamAlert(db, { roles: TICKET_TEAM, template: 'team_sales_summary', bodyParams: [label, sold, s.money.toLocaleString('en-IN'), top.slice(0, 120)], event: 'team-sales' });
    return { told: uids.length, whatsapp: whatsapp.sent, ...s };
};
