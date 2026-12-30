import { describe, it, expect } from 'vitest';
import { qrSizes, readRows, createSheet, SHEET_ACTIONS } from '../api/_lib/ticketSheets.js';

/* Ticket sheets: QR links made in bulk for POCs (api/_lib/ticketSheets.js). */

// A small in-memory Firestore: enough for set/update/get, batches and one where().
const fakeDb = (seed = {}) => {
    const data = new Map(Object.entries(seed));
    let n = 0;
    const docRef = (col, id) => ({
        id,
        path: `${col}/${id}`,
        get: async () => ({ exists: data.has(`${col}/${id}`), id, data: () => data.get(`${col}/${id}`), ref: docRef(col, id) }),
        set: async (v, opts) => { data.set(`${col}/${id}`, opts?.merge ? { ...(data.get(`${col}/${id}`) || {}), ...v } : v); },
        update: async (v) => { data.set(`${col}/${id}`, { ...(data.get(`${col}/${id}`) || {}), ...v }); },
    });
    const db = {
        data,
        collection: (col) => ({
            doc: (id) => docRef(col, id || `auto${++n}`),
            where: (field, op, value) => ({
                get: async () => ({
                    docs: [...data.entries()]
                        .filter(([k, v]) => k.startsWith(`${col}/`) && v[field] === value)
                        .map(([k, v]) => ({ id: k.slice(col.length + 1), data: () => v })),
                }),
            }),
        }),
        batch: () => {
            const ops = [];
            return {
                create: (ref, v) => ops.push(() => { if (data.has(ref.path)) throw new Error('exists'); data.set(ref.path, v); }),
                update: (ref, v) => ops.push(() => data.set(ref.path, { ...data.get(ref.path), ...v })),
                commit: async () => ops.forEach(op => op()),
            };
        },
        runTransaction: async (fn) => {
            const writes = [];
            const out = await fn({ get: r => r.get(), set: (ref, v, opts) => writes.push(() => ref.set(v, opts)) });
            for (const write of writes) await write();
            return out;
        },
        getAll: async (...refs) => Promise.all(refs.map(r => r.get())),
    };
    return db;
};

const event = {
    title: 'Sunburn Arena', date: '2027-01-16', time: '18:00', location: 'NESCO', city: 'Mumbai', isTicketed: true,
    ticketCategories: [{ id: 'ga', name: 'GA', price: 1500 }, { id: 'cp', name: 'Couple', price: 2500, admits: 2 }],
};
const staff = { staff: true, email: 'team@newbi.live' };

describe('ticket sheets', () => {
    it('splits tickets across QRs', () => {
        expect(qrSizes(10, 4)).toEqual([4, 4, 2]);
        expect(qrSizes(3, 1)).toEqual([1, 1, 1]);
        expect(qrSizes(2, 5)).toEqual([2]);
    });

    it('reads rows and refuses bad ones', () => {
        const cats = [{ id: 'ga', name: 'GA', admits: 1 }];
        expect(readRows([{ name: 'Red Bull', tierId: 'ga', count: 5, perQr: 2 }], { categories: cats })[0])
            .toMatchObject({ name: 'Red Bull', category: 'GA', count: 5, perQr: 2, sizes: [2, 2, 1] });
        expect(() => readRows([{ name: 'X', tierId: 'ga', count: 1 }], { categories: cats })).toThrow(/name/);
        expect(() => readRows([{ name: 'Red Bull', tierId: 'vip', count: 1 }], { categories: cats })).toThrow(/ticket types/);
        expect(() => readRows([{ name: 'Red Bull', tierId: 'ga', count: 1, perQr: 99 }], { categories: cats })).toThrow(/per QR/);
        // Campaigns take any category.
        expect(readRows([{ name: 'College POC', category: 'Backstage', count: 2 }], { categories: [], freeCategory: true })[0].category).toBe('Backstage');
    });

    it('makes one QR pass per QR, named for the row, with the right head count', async () => {
        const db = fakeDb({ 'upcoming_events/e1': event });
        const out = await createSheet(db, {
            eventId: 'e1', total: 9,
            rows: [{ name: 'Red Bull India', tierId: 'ga', count: 5, perQr: 2 }, { name: 'Ravi', tierId: 'cp', count: 2 }],
        }, { staffEmail: 'team@newbi.live' });
        expect(out).toMatchObject({ success: true, ticketCount: 7, qrCount: 5, people: 9 });

        const passes = [...db.data.entries()].filter(([k]) => k.startsWith('passes/')).map(([, v]) => v);
        expect(passes).toHaveLength(5);
        const redBull = passes.filter(p => p.holderName === 'Red Bull India');
        expect(redBull.map(p => p.qty).sort()).toEqual([1, 2, 2]);
        expect(redBull.every(p => p.source === 'sheet' && p.sourceId === 'e1' && p.qr === true && p.tier === 'GA' && p.status === 'issued')).toBe(true);
        expect(passes.filter(p => p.tier === 'Couple').map(p => p.qty)).toEqual([2, 2]); // a couple ticket lets in 2

        const sheet = db.data.get(`ticket_sheets/${out.sheetId}`);
        expect(sheet.status).toBe('ready');
        // Every pass carries its sheet's name, so exports can give each sheet its own tab.
        expect(passes.every(p => p.sheetId === out.sheetId && p.sheetTitle === sheet.title && sheet.title)).toBe(true);
        expect(sheet.rows[0].sizes).toEqual([2, 2, 1]);

        // The list gives one link per QR, straight to the pass page.
        const list = await SHEET_ACTIONS['sheet-list'](db, { eventId: 'e1' }, staff);
        const row = list.sheets[0].rows[0];
        expect(row.tickets).toHaveLength(3);
        expect(row.tickets[0].url).toMatch(/\/p\/[A-Z0-9]{10}$/);
        expect(row.tickets.map(t => t.count)).toEqual([2, 2, 1]);
    });

    it('refuses a total the rows do not add up to', async () => {
        const db = fakeDb({ 'upcoming_events/e1': event });
        await expect(createSheet(db, { eventId: 'e1', total: 10, rows: [{ name: 'Red Bull', tierId: 'ga', count: 4 }] })).rejects.toThrow(/add up to 4/);
    });

    it('cancels only tickets not yet scanned, and only for staff', async () => {
        const db = fakeDb({ 'upcoming_events/e1': event });
        const { sheetId } = await createSheet(db, { eventId: 'e1', rows: [{ name: 'Red Bull', tierId: 'ga', count: 3 }] });
        const refs = db.data.get(`ticket_sheets/${sheetId}`).rows[0].refs;
        db.data.set(`passes/${refs[0]}`, { ...db.data.get(`passes/${refs[0]}`), status: 'checked_in' });
        await expect(SHEET_ACTIONS['sheet-cancel'](db, { sheetId }, {})).rejects.toThrow(/Newbi team/);
        const res = await SHEET_ACTIONS['sheet-cancel'](db, { sheetId }, staff);
        expect(res).toMatchObject({ cancelled: 2, kept: 1 });
        expect(db.data.get(`passes/${refs[0]}`).status).toBe('checked_in');
        expect(db.data.get(`passes/${refs[1]}`).status).toBe('revoked');
    });
});
