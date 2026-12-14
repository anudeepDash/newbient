import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { issueTickets } from '../api/_lib/tickets.js';

const fails = async (p, code) => {
    try { await p; } catch (err) { expect(err.code).toBe(code); return err; }
    throw new Error(`expected ${code}`);
};

describe('tickets made by hand', () => {
    let db;
    let deliver;
    let makePass;
    const opts = () => ({ staffEmail: 'team@newbi.live', deliver, makePass });
    const body = (over = {}) => ({ eventId: 'e1', customer: { name: 'Riya Shah', email: 'riya@example.com', phone: '9876543210' }, items: [{ id: 'ga', count: 2 }], ...over });
    const orders = async () => (await db.collection('ticket_orders').where('eventId', '==', 'e1').get()).docs.map(d => d.data());

    beforeEach(() => {
        db = new FakeFirestore({
            'upcoming_events/e1': {
                title: 'House Party', isTicketed: true, salesPaused: true,
                ticketCategories: [{ id: 'ga', name: 'GA', price: 500, capacity: 3 }, { id: 'vip', name: 'VIP', price: 1500, hidden: true }],
            },
        });
        deliver = vi.fn(async () => ({ delivery: { email: { status: 'sent' }, whatsapp: { status: 'sent' } } }));
        makePass = vi.fn(async () => 'ref');
    });

    it('makes a free ticket and sends it, even while sales are paused', async () => {
        const res = await issueTickets(db, body({ send: true }), opts());
        expect(res).toMatchObject({ success: true, status: 'dispatched', sent: true, emailed: true, whatsapp: true });
        expect(res.bookingRef).toMatch(/^NB-/);
        const [o] = await orders();
        expect(o).toMatchObject({ source: 'manual', issuedBy: 'team@newbi.live', totalAmount: 0, paymentRef: 'FREE', people: 2, status: 'dispatched', discount: 1000 });
        expect(makePass).toHaveBeenCalledTimes(1);
        expect(deliver).toHaveBeenCalledWith(res.orderId, expect.objectContaining({ whatsappOnly: false }));
    });

    it('sends nothing unless asked, and records money that was already paid', async () => {
        const res = await issueTickets(db, body({ amount: 800, note: 'Cash at the door', customer: { name: 'Sam' } }), opts());
        expect(res).toMatchObject({ status: 'approved', sent: false });
        expect(deliver).not.toHaveBeenCalled();
        expect(makePass).toHaveBeenCalledTimes(1);
        const [o] = await orders();
        expect(o).toMatchObject({ totalAmount: 800, paymentMethod: 'manual', issueNote: 'Cash at the door', customerEmail: '', discount: 200 });
    });

    it('uses WhatsApp alone when there is no email', async () => {
        await issueTickets(db, body({ send: true, customer: { name: 'Sam', phone: '98765 43210' } }), opts());
        expect(deliver).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ whatsappOnly: true }));
    });

    it('sends only where the team chose', async () => {
        await issueTickets(db, body({ send: true, channels: ['email'] }), opts());
        expect(deliver).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ whatsappOnly: false, emailOnly: true }));
        await issueTickets(db, body({ send: true, channels: ['whatsapp'], items: [{ id: 'ga', count: 1 }] }), opts());
        expect(deliver).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ whatsappOnly: true, emailOnly: false }));
        await fails(issueTickets(db, body({ send: true, channels: ['email'], customer: { name: 'Sam', phone: '9876543210' } }), opts()), 'VALIDATION');
    });

    it('refuses bad input', async () => {
        await fails(issueTickets(db, body({ customer: { name: ' ' } }), opts()), 'VALIDATION');
        await fails(issueTickets(db, body({ customer: { name: 'Sam', email: 'nope' } }), opts()), 'VALIDATION');
        await fails(issueTickets(db, body({ items: [{ id: 'zzz', count: 1 }] }), opts()), 'VALIDATION');
        await fails(issueTickets(db, body({ send: true, customer: { name: 'Sam' } }), opts()), 'VALIDATION');
        await fails(issueTickets(db, body({ amount: -5 }), opts()), 'VALIDATION');
        expect(await orders()).toHaveLength(0);
    });

    it('stops at capacity unless told to go over', async () => {
        await issueTickets(db, body(), opts());
        const err = await fails(issueTickets(db, body(), opts()), 'SOLD_OUT');
        expect(err.message).toMatch(/Only 1 GA/);
        const res = await issueTickets(db, body({ allowOver: true }), opts());
        expect(res.overCapacity).toBe(true);
        expect(await orders()).toHaveLength(2);
    });
});
