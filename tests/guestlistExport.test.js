import { describe, it, expect } from 'vitest';
import { attendeeSpec, ordersSpec } from '../src/components/admin/ticketing/exports.js';
import { unzipSync, strFromU8 } from 'fflate';
import { buildXlsx } from '../src/lib/xlsx.js';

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
            { ref: 'P3', source: 'sheet', status: 'checked_in', holderName: 'Acme POC', qty: 4, tier: 'GA', sheetSeq: 2, mode: 'qr', sheetId: 's1', sheetTitle: 'Acme' },
            { ref: 'P4', source: 'order', status: 'issued', holderName: 'Buyer' },
            { ref: 'P5', source: 'campaign', status: 'issued', holderName: 'Kabir', mode: 'inperson', qr: false, inPerson: 3, qty: 1 },
        ];
        const order = { id: 'o1', bookingRef: 'ORD1', status: 'confirmed', source: 'manual', totalAmount: 0, customerName: 'Team pick' };
        const { rows } = attendeeSpec(event, [order], [entry], passes);
        expect(rows.map(r => r.ref)).toEqual(['ORD1', 'AB12CD34EF', 'P1', 'P3', 'P5']);
        expect(rows[0].type).toBe('Issued ticket');
        expect(rows[2]).toMatchObject({ type: 'Campaign pass', phone: '+919800000000', tickets: 2, detail: 'VIP · Campaign: Skyline creators' });
        expect(rows[3]).toMatchObject({ type: 'Ticket sheet', checkedIn: 'Yes', tickets: 4, detail: 'GA · Sheet: Acme · QR 2' });
        expect(rows[4]).toMatchObject({ type: 'Campaign, given in person', tickets: 3 });
    });
});

describe('all-tickets workbook tabs', () => {
    const event = { title: 'Skyline' };
    const orders = [
        { id: 'o1', bookingRef: 'S1', status: 'confirmed', totalAmount: 500 },
        { id: 'o2', bookingRef: 'M1', status: 'confirmed', source: 'manual', totalAmount: 0 },
    ];
    const passes = [
        { ref: 'C1', source: 'campaign', status: 'issued', campaignTitle: 'Creators', qty: 1 },
        { ref: 'C2', source: 'campaign', status: 'checked_in', campaignTitle: 'Creators', qty: 1 },
        { ref: 'T1', source: 'sheet', status: 'issued', qty: 2, sheetSeq: 1, sheetId: 's1', sheetTitle: 'Acme' },
    ];

    it('adds a tab per kind of ticket and per campaign after the full list', () => {
        const spec = attendeeSpec(event, orders, [], passes);
        expect(spec.sheetName).toBe('All tickets');
        expect(spec.sheets.map(t => t.sheetName)).toEqual(['Sold', 'Issued free', 'Campaign - Creators', 'Sheet - Acme']);
        expect(spec.sheets[2].rows.map(r => r.ref)).toEqual(['C1', 'C2']);
        expect(spec.sheets[2].columns.map(c => c.key)).not.toContain('amount');
        expect(spec.sheets[0].columns.map(c => c.key)).toContain('amount');
    });

    it('makes no extra tabs when there is only one kind', () => {
        expect(attendeeSpec(event, [orders[0]], [], []).sheets).toEqual([]);
    });

    it('writes every tab into the Excel file', () => {
        const zip = unzipSync(buildXlsx(attendeeSpec(event, orders, [], passes)));
        const workbook = strFromU8(zip['xl/workbook.xml']);
        expect(workbook.match(/<sheet name=/g)).toHaveLength(5);
        expect(workbook).toContain('name="Campaign - Creators"');
        expect(Object.keys(zip).filter(k => k.startsWith('xl/worksheets/'))).toHaveLength(5);
        expect(strFromU8(zip['xl/worksheets/sheet4.xml'])).toContain('C2');
        expect(strFromU8(zip['[Content_Types].xml'])).toContain('/xl/worksheets/sheet5.xml');
    });

    it('keeps tab names unique and within Excel limits', () => {
        const zip = unzipSync(buildXlsx({
            sheetName: 'Tickets', columns: [{ header: 'A', key: 'a' }], rows: [{ a: 1 }],
            sheets: [{ sheetName: 'Tickets', rows: [{ a: 2 }] }, { sheetName: 'A/very:long*name?that[goes]past thirty-one', rows: [] }],
        }));
        const names = [...strFromU8(zip['xl/workbook.xml']).matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1]);
        expect(names[0]).toBe('Tickets');
        expect(names[1]).toBe('Tickets 2');
        expect(names[2].length).toBeLessThanOrEqual(31);
        expect(names[2]).not.toMatch(/[\\/?*[\]:]/);
    });

    it('gives every ticket sheet its own tab, even two with the same name', () => {
        const sheetPasses = [
            { ref: 'A1', source: 'sheet', status: 'issued', sheetId: 's1', sheetTitle: 'College POCs', qty: 1 },
            { ref: 'A2', source: 'sheet', status: 'issued', sheetId: 's1', sheetTitle: 'College POCs', qty: 1 },
            { ref: 'B1', source: 'sheet', status: 'issued', sheetId: 's2', qty: 1 },
            { ref: 'C1', source: 'sheet', status: 'issued', sheetId: 's3', sheetTitle: 'College POCs', qty: 1 },
        ];
        const spec = attendeeSpec(event, [orders[0]], [], sheetPasses, { sheetTitles: { s2: 'Brand team' } });
        const tabs = spec.sheets.filter(t => t.sheetName.startsWith('Sheet'));
        expect(tabs.map(t => t.rows.map(r => r.ref))).toEqual([['B1'], ['A1', 'A2'], ['C1']]);
        expect(tabs.map(t => t.sheetName)).toEqual(['Sheet - Brand team', 'Sheet - College POCs', 'Sheet - College POCs']);
        const names = [...strFromU8(unzipSync(buildXlsx(spec))['xl/workbook.xml']).matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1]);
        expect(new Set(names).size).toBe(names.length);
        expect(names).toContain('Sheet - College POCs 2');
    });
});
