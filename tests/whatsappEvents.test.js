import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { setWhatsAppFetchForTests } from '../api/_lib/whatsapp.js';
import { setTransportForTests } from '../api/_lib/mail/transport.js';
import { handleEvent } from '../api/_lib/mail/events.js';
import { runEventReminders } from '../api/_lib/eventReminders.js';
import { approvedSummary } from '../src/lib/outreach/whatsappTemplate.js';

const STAFF = { uid: 'u-admin', email: 'ops@newbi.live', staff: true };
const LIVE = ['SUBMISSION_CHANGES', 'ALL_POSTS_APPROVED', 'ORDER_CANCELLED', 'GIVEAWAY_WINNER', 'CAMPAIGN_PAYOUT_SENT', 'GIG_SELECTED', 'EVENT_REMINDER'];

let db;
let sent;
let mails;
const templates = () => sent.map(m => m.template.name);
const bodyOf = (m) => m.template.components.find(c => c.type === 'body').parameters.map(p => p.text);

beforeEach(() => {
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'test-token');
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '123');
    LIVE.forEach(n => vi.stubEnv(`WHATSAPP_TEMPLATE_${n}`, n.toLowerCase()));
    db = new FakeFirestore({
        'users/u1': { email: 'riya@example.com', displayName: 'Riya Sharma', phoneNumber: '+919876500001' },
        'campaigns/c1': {
            title: 'Bacardi NH7 Hype',
            tasks: [{ id: 't1', title: 'Reel' }, { id: 't2', title: 'Story' }, { id: 't3', title: 'Bonus post', priority: 'optional' }],
        },
        'campaigns/c1/submissions/u1': { tasks: { t1: { status: 'approved' }, t2: { status: 'submitted' } } },
        'admins/gm': { email: 'gate@newbi.live', role: 'gate_manager', displayName: 'Gate Lead', phone: '+919876500020' },
        'admins/ed': { email: 'editor@newbi.live', role: 'editor', phone: '+919876500021' },
        'ticket_orders/o1': { status: 'rejected', customerName: 'Riya Sharma', customerPhone: '9876500001', paymentRef: '412345678901', totalAmount: 1499, eventTitle: 'NH7 Weekender' },
        'ticket_orders/o2': { status: 'pending', customerName: 'Arjun K', customerEmail: 'arjun@example.com', customerPhone: '9876500002', paymentRef: '512345678901', totalAmount: 999, eventTitle: 'Sunburn Arena', bookingRef: 'NB-2' },
        'volunteer_gigs/g1': { formId: 'f1', title: 'NH7 registrations desk', dates: ['2026-12-05'], time: '2:00 PM', location: 'Gate 2' },
        'form_responses/r1': { formId: 'f1', name: 'Meera Iyer', status: 'confirmed', fields: [{ id: 'ph', type: 'phone' }], answers: { ph: '9876500009' } },
    });
    setDbForTests(db);
    sent = [];
    mails = [];
    setWhatsAppFetchForTests(async (url, init) => {
        sent.push(JSON.parse(init.body));
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.${sent.length}` }] }) };
    });
    setTransportForTests({ sendMail: async (m) => { mails.push(m); return { messageId: 'mail-1' }; } });
});

afterEach(() => {
    vi.unstubAllEnvs();
    setDbForTests(null);
    setWhatsAppFetchForTests(null);
    setTransportForTests(null);
});

describe('submission reviews', () => {
    it('sends nothing on WhatsApp for one approved post, and one message when the last required post is approved', async () => {
        await handleEvent('submission-reviewed', { campaignId: 'c1', reviews: [{ uid: 'u1', taskId: 't1', status: 'approved' }] }, STAFF);
        expect(sent).toHaveLength(0);

        db.store.set('campaigns/c1/submissions/u1', { tasks: { t1: { status: 'approved' }, t2: { status: 'approved' } } });
        await handleEvent('submission-reviewed', { campaignId: 'c1', reviews: [{ uid: 'u1', taskId: 't2', status: 'approved' }] }, STAFF);
        expect(templates()).toEqual(['all_posts_approved']);
        // The optional task doesn't count; the summary names the required ones.
        expect(bodyOf(sent[0])).toEqual(['Riya', 'Bacardi NH7 Hype', 'Reel and Story']);

        // Re-approving later never sends it again.
        await handleEvent('submission-reviewed', { campaignId: 'c1', reviews: [{ uid: 'u1', taskId: 't2', status: 'approved' }] }, STAFF);
        expect(templates()).toEqual(['all_posts_approved']);
    });

    it('sends the change request with the reason and the campaign button', async () => {
        await handleEvent('submission-reviewed', { campaignId: 'c1', reviews: [{ uid: 'u1', taskId: 't2', status: 'changes', reason: 'Tag the brand in the caption' }] }, STAFF);
        expect(templates()).toEqual(['submission_changes']);
        expect(bodyOf(sent[0])).toEqual(['Riya', 'Bacardi NH7 Hype', 'Tag the brand in the caption']);
        expect(sent[0].template.components.find(c => c.type === 'button').parameters[0].text).toBe('c1');
    });
});

describe('cancelled orders', () => {
    it('tells the buyer it is cancelled and what happens with the money, once per cancellation', async () => {
        const res = await handleEvent('order-cancelled', { orderId: 'o1', refund: 'sent' }, STAFF);
        expect(res.status).toBe(200);
        expect(templates()).toEqual(['order_cancelled']);
        expect(sent[0].to).toBe('919876500001');
        expect(bodyOf(sent[0])).toEqual(['Riya', 'NH7 Weekender', 'Not given', '₹1,499 is going back to the way you paid. Banks usually take 5 to 7 working days.']);
        expect(JSON.stringify([sent, mails])).not.toMatch(/UTR|find (this|the) payment/i);
        expect((await handleEvent('order-cancelled', { orderId: 'o1' }, STAFF)).body.duplicate).toBe(true);
        expect((await handleEvent('order-cancelled', { orderId: 'o1' }, { uid: 'x' })).status).toBe(403);
        // Brought back and cancelled again: told again. Nothing chosen about the money promises nothing.
        db.store.set('ticket_orders/o1', { ...db.store.get('ticket_orders/o1'), rejectedAt: '2027-01-02T00:00:00Z' });
        await handleEvent('order-cancelled', { orderId: 'o1' }, STAFF);
        expect(bodyOf(sent[1])[3]).toBe('We’ll contact you about your refund.');
    });

    it('refuses an order that is still on, and leaves trips to their own cancellation', async () => {
        expect((await handleEvent('order-cancelled', { orderId: 'o2' }, STAFF)).status).toBe(409);
        db.store.set('ticket_orders/t1', { status: 'rejected', saleKind: 'trip', customerPhone: '9876500001' });
        expect((await handleEvent('order-cancelled', { orderId: 't1' }, STAFF)).body.skipped).toBe('trip');
        expect(sent).toHaveLength(0);
    });
});

describe('winners and payouts', () => {
    it('tells each winner once, on WhatsApp only when their number is verified', async () => {
        db.store.set('giveaways/gw', { name: 'Backstage passes', slug: 'backstage' });
        db.store.set('users/u1', { email: 'riya@example.com', phone: '+919876500001', phoneVerified: true });
        db.store.set('users/u2', { email: 'dev@example.com', phone: '+919876500002' });
        ['u1', 'u2'].forEach(u => db.store.set(`giveaway_entries/gw_${u}`, { campaignId: 'gw', userId: u, name: 'Riya Sharma', email: `${u}@example.com`, phone: '+919876500009', isWinner: true, drawId: 'd1', prize: 'Two passes' }));
        db.store.set('giveaway_entries/gw_u3', { campaignId: 'gw', userId: 'u3', email: 'no@example.com' });
        const res = await handleEvent('giveaway-won', { giveawayId: 'gw', entryIds: ['gw_u1', 'gw_u2', 'gw_u3'] }, STAFF);
        expect(res.body.told).toBe(2);
        expect(sent.map(m => m.to)).toEqual(['919876500001']);
        expect(bodyOf(sent[0])).toEqual(['Riya', 'Backstage passes', 'Two passes']);
        expect(mails.map(m => m.to).sort()).toEqual(['u1@example.com', 'u2@example.com']);
        expect((await handleEvent('giveaway-won', { giveawayId: 'gw', entryIds: ['gw_u1'] }, STAFF)).body.told).toBe(0);
        expect((await handleEvent('giveaway-won', { giveawayId: 'gw', entryIds: ['gw_u1'] }, { uid: 'u1' })).status).toBe(403);
    });

    it('tells a creator only about a payment that was saved', async () => {
        db.store.set('creators/c9', { uid: 'u9', email: 'meera@example.com', name: 'Meera Iyer', whatsapp: '9876500007', isPhoneVerified: true, campaignPayouts: { c1: { status: 'paid', amount: 2500, recordedAt: 'x' } } });
        db.store.set('creators/c8', { uid: 'u8', email: 'not@example.com' });
        const res = await handleEvent('campaign-paid', { campaignId: 'c1', creatorIds: ['u9', 'c8'] }, STAFF);
        expect(res.body.told).toBe(1);
        expect(templates()).toEqual(['campaign_payout_sent']);
        expect(bodyOf(sent[0]).slice(0, 3)).toEqual(['Meera', '2,500', 'Bacardi NH7 Hype']);
        expect(mails.map(m => m.to)).toEqual(['meera@example.com']);
    });
});

describe('volunteer gigs', () => {
    it('sends the gig details to confirmed volunteers once', async () => {
        await handleEvent('gig-selected', { responseIds: ['r1'] }, STAFF);
        expect(templates()).toEqual(['gig_selected']);
        expect(sent[0].to).toBe('919876500009');
        expect(bodyOf(sent[0])).toEqual(['Meera', 'NH7 registrations desk', 'Sat, 5 Dec, 2:00 PM', 'Gate 2']);
        await handleEvent('gig-selected', { responseIds: ['r1'] }, STAFF);
        expect(sent).toHaveLength(1);
    });
});

describe('event reminders', () => {
    it('reminds every issued pass for tomorrow, once', async () => {
        const now = Date.parse('2026-12-04T03:30:00Z'); // 09:00 IST on the 4th
        db.store.set('passes/NB7K2Q', { ref: 'NB7K2Q', status: 'issued', holderName: 'Riya Sharma', holderPhone: '+919876500001', event: { title: 'NH7 Weekender', date: '2026-12-05T16:00', time: '4:00 PM', venue: 'Mahalaxmi Lawns', city: 'Pune' } });
        db.store.set('passes/OLD', { ref: 'OLD', status: 'revoked', holderPhone: '+919876500003', event: { title: 'NH7', date: '2026-12-05' } });
        db.store.set('passes/LATER', { ref: 'LATER', status: 'issued', holderPhone: '+919876500004', event: { title: 'Other', date: '2026-12-09' } });
        const first = await runEventReminders({ db, now });
        expect(first).toMatchObject({ date: '2026-12-05', sent: 1 });
        expect(templates()).toEqual(['event_reminder']);
        expect(bodyOf(sent[0])).toEqual(['Riya', 'NH7 Weekender', '4:00 PM', 'Mahalaxmi Lawns, Pune']);
        expect(sent[0].template.components.find(c => c.type === 'button').parameters[0].text).toBe('NB7K2Q');
        expect((await runEventReminders({ db, now })).sent).toBe(0);
        expect(mails).toHaveLength(0);
    });

    it('emails the people WhatsApp can’t reach, and nobody whose order was cancelled', async () => {
        const now = Date.parse('2026-12-04T03:30:00Z');
        const event = { title: 'NH7 Weekender', date: '2026-12-05T16:00', time: '4:00 PM', venue: 'Mahalaxmi Lawns', city: 'Pune' };
        db.store.set('passes/NOPHONE', { ref: 'NOPHONE', status: 'issued', holderName: 'Dev', holderEmail: 'dev@example.com', event });
        db.store.set('passes/GONE', { ref: 'GONE', status: 'issued', source: 'order', sourceId: 'o1', holderName: 'Riya', holderEmail: 'riya@example.com', holderPhone: '+919876500001', event });
        expect((await runEventReminders({ db, now })).sent).toBe(1);
        expect(sent).toHaveLength(0);
        expect(mails.map(m => m.to)).toEqual(['dev@example.com']);
        expect(mails[0].subject).toBe('Tomorrow: NH7 Weekender');
    });
});

describe('approvedSummary', () => {
    it('names a few posts and counts many', () => {
        expect(approvedSummary(['Reel'])).toBe('Reel');
        expect(approvedSummary(['Reel', 'Story 1', 'Story 2'])).toBe('Reel, Story 1 and Story 2');
        expect(approvedSummary(['a', 'b', 'c', 'd', 'e'])).toBe('All 5 posts');
        expect(approvedSummary([])).toBe('All your posts');
    });
});
