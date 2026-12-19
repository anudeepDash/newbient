import { describe, it, expect } from 'vitest';
import { attendeeSpec, ordersSpec } from '../src/components/admin/ticketing/exports.js';

describe('attendee export', () => {
    const event = { title: 'Skyline', time: '8 PM onwards', location: 'Rooftop lounge, Bandra', locationUrl: 'https://maps.app.goo.gl/abc' };
    const entry = { id: 'e1', bookingRef: 'AB12CD34EF', name: 'Asha', guestsCount: 3, plusOneNames: ['Priya Shah', '', 'Arjun Rao'], status: 'confirmed', createdAt: '2026-10-01T10:00:00Z' };

    it('lists who is coming with each guest in its own column', () => {
        const spec = attendeeSpec(event, [], [entry]);
        expect(spec.columns.map(c => c.key)).toContain('guests');
        expect(spec.rows[0].guests).toBe('Priya Shah, Arjun Rao');
        expect(spec.rows[0].tickets).toBe(3);
    });

    it('puts the time, venue and map link in the sheet header', () => {
        const { subtitle } = attendeeSpec(event, [], [entry]);
        expect(subtitle).toContain('8 PM onwards');
        expect(subtitle).toContain('Rooftop lounge, Bandra');
        expect(subtitle).toContain('https://maps.app.goo.gl/abc');
    });

    it('leaves the guest-names column out of the orders-only export', () => {
        const spec = ordersSpec([{ id: 'ev', title: 'Skyline' }], [{ eventId: 'ev', bookingRef: 'ZZ', status: 'confirmed' }]);
        expect(spec.columns.map(c => c.key)).not.toContain('guests');
    });

    it('puts campaign passes and ticket-sheet QRs in the same sheet, without doubling orders', () => {
        const passes = [
            { ref: 'P1', source: 'campaign', status: 'issued', holderName: 'Riya', holderPhone: '+919800000000', qty: 2, tier: 'VIP', campaignTitle: 'Skyline creators', mode: 'qr' },
            { ref: 'P2', source: 'campaign', status: 'revoked', holderName: 'Gone', qty: 1 },
            { ref: 'P3', source: 'sheet', status: 'checked_in', holderName: 'Acme POC', qty: 4, tier: 'GA', sheetSeq: 2, mode: 'qr' },
            { ref: 'P4', source: 'order', status: 'issued', holderName: 'Buyer' },
            { ref: 'P5', source: 'campaign', status: 'issued', holderName: 'Kabir', mode: 'inperson', qr: false, inPerson: 3, qty: 1 },
        ];
        const order = { id: 'o1', bookingRef: 'ORD1', status: 'confirmed', source: 'manual', customerName: 'Team pick' };
        const { rows } = attendeeSpec(event, [order], [entry], passes);
        expect(rows.map(r => r.ref)).toEqual(['ORD1', 'AB12CD34EF', 'P1', 'P3', 'P5']);
        expect(rows[0].type).toBe('Issued ticket');
        expect(rows[2]).toMatchObject({ type: 'Campaign pass', phone: '+919800000000', tickets: 2, detail: 'VIP · Campaign: Skyline creators' });
        expect(rows[3]).toMatchObject({ type: 'Ticket sheet', checkedIn: 'Yes', tickets: 4, detail: 'GA · QR 2' });
        expect(rows[4]).toMatchObject({ type: 'Campaign, given in person', tickets: 3 });
    });
});
