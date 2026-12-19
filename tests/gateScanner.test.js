import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { setDbForTests } from '../api/_lib/db.js';
import { _internal, makePassRef } from '../api/_lib/passes.js';
import { refFromCode, isNewPassRef, passApiFailure, admittedByRetry, repeatWindowMs, sinceLabel } from '../src/components/admin/events/scanLogic.js';

/* The gate scanner: its client-side decisions, and server check-in of ticket-sheet QRs. */

describe('reading scanned codes', () => {
    it('reads a plain pass code, a pass link and an old booking ref', () => {
        expect(refFromCode('k7qm2xpa9z')).toBe('K7QM2XPA9Z');
        expect(refFromCode('https://app.newbi.live/p/K7QM2XPA9Z')).toBe('K7QM2XPA9Z');
        expect(refFromCode('https://app.newbi.live/p/K7QM2XPA9Z?from=wa')).toBe('K7QM2XPA9Z');
        expect(refFromCode('{"ref":"nb-abc123"}')).toBe('NB-ABC123');
        expect(refFromCode('Booking NB-ABC123 for Riya')).toBe('NB-ABC123');
        expect(refFromCode('  k7qm 2xpa 9z ')).toBe('K7QM2XPA9Z');
    });

    it('knows the pass codes only the server can check', () => {
        for (let i = 0; i < 50; i++) expect(isNewPassRef(makePassRef())).toBe(true);
        expect(isNewPassRef('NB-ABC123')).toBe(false);
        expect(isNewPassRef('GL-XY9Z')).toBe(false);
        expect(isNewPassRef('K7QM2XPA9')).toBe(false); // 9 characters
        expect(isNewPassRef('K7QM2XPA0Z')).toBe(false); // 0 is never in a pass code
    });
});

describe('a failed passes-API answer', () => {
    it('sorts failures so the gate never shows a valid pass as "not found"', () => {
        expect(passApiFailure({ ok: true })).toBe(null);
        expect(passApiFailure({ ok: false, code: 'OFFLINE' })).toBe('network');
        expect(passApiFailure({ ok: false, code: 'FORBIDDEN', status: 403 })).toBe('signed_out');
        expect(passApiFailure({ ok: false, code: 'AUTH', status: 401 })).toBe('signed_out');
        expect(passApiFailure({ ok: false, code: 'SERVER', status: 500 })).toBe('server');
        expect(passApiFailure({ ok: false, code: 'UNAVAILABLE', status: 504 })).toBe('server');
        expect(passApiFailure({ ok: false, code: 'UNAVAILABLE', status: 0 })).toBe('server');
        expect(passApiFailure({ ok: false, code: 'VALIDATION', status: 400 })).toBe('other');
    });

    it('treats "already in" seconds after a failed first try as this scan', () => {
        const now = Date.parse('2026-12-19T20:00:00Z');
        const already = (iso) => ({ reason: 'already', data: { previousAt: iso } });
        expect(admittedByRetry(already('2026-12-19T19:59:58Z'), now)).toBe(true);
        expect(admittedByRetry(already('2026-12-19T19:30:00Z'), now)).toBe(false);
        expect(admittedByRetry(already(null), now)).toBe(false);
        expect(admittedByRetry({ reason: 'admitted', data: {} }, now)).toBe(false);
    });
});

describe('the camera seeing the same pass again', () => {
    it('waits longer after a let-in, but not long enough to hide a reused screenshot', () => {
        expect(repeatWindowMs('admitted')).toBe(8000);
        expect(repeatWindowMs('already')).toBe(8000);
        expect(repeatWindowMs('not_found')).toBe(4000);
        expect(repeatWindowMs(undefined)).toBe(4000);
    });

    it('says how long ago a pass was first scanned', () => {
        const now = Date.parse('2026-12-19T20:00:00Z');
        expect(sinceLabel('2026-12-19T19:59:48Z', now)).toBe('12 seconds ago');
        expect(sinceLabel('2026-12-19T19:59:59Z', now)).toBe('1 second ago');
        expect(sinceLabel('2026-12-19T19:55:00Z', now)).toBe('5 minutes ago');
        expect(sinceLabel('2026-12-19T15:00:00Z', now)).toBe('');
        expect(sinceLabel('', now)).toBe('');
    });
});

describe('checking in ticket-sheet QRs', () => {
    const STAFF = { uid: 'u-gate', email: 'gate@newbi.live', staff: true };
    const checkin = (db, code, eventId, extra = {}) => _internal.actions.checkin(db, { code, eventId, ...extra }, STAFF);
    const sheetPass = (over = {}) => ({
        eventId: 'ev1', holderName: 'Acme Corp', source: 'sheet', sourceId: 'ev1', sheetId: 's1', sheetRow: 0,
        status: 'issued', qty: 4, sheetTickets: 4, tier: 'VIP', qr: true, mode: 'qr', event: { title: 'Winter Fest' }, ...over,
    });
    let db;

    beforeEach(() => {
        vi.stubEnv('WHATSAPP_ACCESS_TOKEN', '');
        db = new FakeFirestore({
            'passes/AAAAAAAAAA': sheetPass(),
            'passes/BBBBBBBBBB': sheetPass({ status: 'revoked', revokeReason: 'Ticket sheet cancelled' }),
            'passes/CCCCCCCCCC': sheetPass({ eventId: null, sourceId: 'camp1', holderName: 'POC Riya', qty: 1 }),
            'passes/DDDDDDDDDD': sheetPass({ qty: 2, multiDay: true, days: ['2026-12-19', '2026-12-20'] }),
        });
        setDbForTests(db);
    });

    it('lets a group QR in once, for everyone on it, then shows it as used', async () => {
        const first = await checkin(db, 'AAAAAAAAAA', 'ev1');
        expect(first).toMatchObject({ found: true, valid: true, reason: 'admitted' });
        expect(first.data).toMatchObject({ name: 'Acme Corp', people: 4, type: 'Ticket', items: [{ name: 'VIP', count: 4 }] });
        expect(db.store.get('passes/AAAAAAAAAA')).toMatchObject({ status: 'checked_in', checkedInBy: 'gate@newbi.live' });

        const again = await checkin(db, 'https://app.newbi.live/p/AAAAAAAAAA', 'ev1');
        expect(again).toMatchObject({ found: true, reason: 'already' });
        expect(again.data.previousAt).toBe(db.store.get('passes/AAAAAAAAAA').checkedInAt);
    });

    it('refuses a cancelled sheet ticket and a ticket for another event', async () => {
        expect(await checkin(db, 'BBBBBBBBBB', 'ev1')).toMatchObject({ found: true, valid: false, reason: 'rejected' });
        const wrong = await checkin(db, 'AAAAAAAAAA', 'ev2');
        expect(wrong).toMatchObject({ found: true, valid: false, reason: 'wrong_event' });
        expect(wrong.message).toContain('Winter Fest');
        expect(db.store.get('passes/AAAAAAAAAA').status).toBe('issued');
    });

    it("checks a campaign's sheet in at the campaign's gate", async () => {
        expect(await checkin(db, 'CCCCCCCCCC', 'camp1')).toMatchObject({ found: true, reason: 'admitted' });
    });

    it('lets a multi-day sheet ticket in once a day', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        try {
            vi.setSystemTime(new Date('2026-12-19T14:00:00Z'));
            expect((await checkin(db, 'DDDDDDDDDD', 'ev1')).reason).toBe('admitted');
            expect((await checkin(db, 'DDDDDDDDDD', 'ev1')).reason).toBe('already');
            vi.setSystemTime(new Date('2026-12-20T14:00:00Z'));
            expect((await checkin(db, 'DDDDDDDDDD', 'ev1')).reason).toBe('admitted');
        } finally {
            vi.useRealTimers();
        }
    });

    it('says not found for a code that is no pass, so the older look-up can try', async () => {
        expect(await checkin(db, 'ZZZZZZZZZZ', 'ev1')).toEqual({ success: true, found: false });
    });
});
