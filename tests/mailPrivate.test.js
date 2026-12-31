import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';

const box = vi.hoisted(() => ({ sent: [], fail: null, quota: true }));
vi.mock('../api/_lib/mail/transport.js', () => ({
    send: async (m) => { if (box.fail) throw box.fail; box.sent.push(m); return { rejected: [], messageId: 'm1' }; },
    reserveQuota: async () => box.quota, markQuotaExhausted: async () => {},
    isQuotaError: () => false, isTransientError: (e) => e.transient === true,
}));
const { sendTransactional } = await import('../api/_lib/mail/send.js');
const { setDbForTests } = await import('../api/_lib/db.js');

const TO = 'riya@north.edu.in';
const data = { code: '482913', college: 'North City College' };
const opts = { uid: 'riya', idempotencyKey: 'campus_riya_1', private: true, retries: 1 };

describe('a private email', () => {
    let db; let printed;
    const kept = () => JSON.stringify([...db.store.entries()]) + JSON.stringify(printed);
    beforeEach(() => {
        db = new FakeFirestore(); setDbForTests(db); printed = [];
        Object.assign(box, { sent: [], fail: null, quota: true });
        vi.spyOn(console, 'error').mockImplementation((...a) => { printed.push(a); });
    });
    afterAll(() => { setDbForTests(null); vi.restoreAllMocks(); });

    it('is sent, and logged without the address or the code', async () => {
        expect((await sendTransactional('campus-code', TO, data, opts)).ok).toBe(true);
        expect(box.sent[0].to).toBe(TO);
        expect(db.store.get('mail_log/campus_riya_1')).toMatchObject({ status: 'sent', uid: 'riya' });
        expect(kept()).not.toMatch(/north\.edu\.in|482913/);
    });

    it('leaves nothing behind when it fails or the daily limit is reached', async () => {
        box.fail = Object.assign(new Error(`450 <${TO}> try later`), { transient: true });
        expect((await sendTransactional('campus-code', TO, data, opts)).status).toBe('failed');
        expect(kept()).not.toMatch(/north\.edu\.in|482913/);
        box.fail = null; box.quota = false;
        expect((await sendTransactional('campus-code', TO, data, { ...opts, idempotencyKey: 'campus_riya_2' })).ok).toBe(false);
        expect(db.store.get('mail_log/campus_riya_2').status).toBe('failed');
        expect(kept()).not.toMatch(/north\.edu\.in|482913/);
    });

    it('changes nothing for other emails', async () => {
        await sendTransactional('campus-code', TO, data, { idempotencyKey: 'x' });
        expect(db.store.get('mail_log/x').to).toBe(TO);
    });
});
