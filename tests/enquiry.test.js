import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FakeFirestore, fakeReq, fakeRes } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { setTransportForTests } from '../api/_lib/mail/transport.js';
import { handleEnquiry } from '../api/_lib/enquiry.js';
import { TIMELINES } from '../api/_lib/enquiryRules.js';

const enquiry = (extra = {}) => ({
    audience: 'brand', name: 'Test Person', email: 'person@example.com', company: 'Example Co',
    message: 'We would like to plan an event.', page: 'landing', ...extra,
});

let db;
let sent;
let ip = 0;
const post = async (body) => {
    const res = fakeRes();
    // A new address each time, so the per-IP limit stays out of the way.
    await handleEnquiry(db, fakeReq({ body, ip: `203.0.113.${++ip}` }), res);
    return res;
};

beforeEach(() => {
    db = new FakeFirestore();
    sent = [];
    setDbForTests(db);
    setTransportForTests({ sendMail: async (m) => { sent.push(m); return { messageId: 'm1', accepted: [m.to], rejected: [] }; } });
});
afterEach(() => { setDbForTests(null); setTransportForTests(null); });

describe('the "Work with us" form', () => {
    it.each(Object.entries(TIMELINES))('saves an enquiry with the timeline "%s"', async (timeline, label) => {
        const res = await post(enquiry({ timeline, budget: '1-5l' }));
        expect(res.statusCode).toBe(200);
        const [saved] = Object.values(db.dump('messages'));
        expect(saved.message).toContain(`Timeline: ${label}`);
        expect(saved.enquiry.timeline).toBe(timeline);
        expect(sent.map(m => m.to)).toEqual(['person@example.com']);
    });

    it('saves an enquiry with no timeline', async () => {
        const res = await post(enquiry());
        expect(res.statusCode).toBe(200);
        const [saved] = Object.values(db.dump('messages'));
        expect(saved.message).not.toContain('Timeline:');
    });
});
