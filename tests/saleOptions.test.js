import { describe, expect, it } from 'vitest';
import { guestlistProblem, saleOptions, saleOptionsPayload } from '../src/components/admin/ticketing/saleOptions';

describe('ticket sale options', () => {
    it('keeps a poster that differs from the banner', () => {
        const o = saleOptions({ image: 'poster', hubImage: 'banner' });
        expect(saleOptionsPayload(o).image).toBe('poster');
        expect('image' in saleOptionsPayload(saleOptions({ image: 'a', hubImage: 'a' }))).toBe(false);
    });
    it('only touches status for drafts', () => {
        const o = saleOptions({});
        expect('status' in saleOptionsPayload(o, { status: 'Live' })).toBe(false);
        expect(saleOptionsPayload(o, { status: 'draft' }).status).toBe('');
        expect(saleOptionsPayload(o, null, { asDraft: true }).status).toBe('draft');
    });
    it('leaves guestlist rules alone while it is off', () => {
        expect(saleOptionsPayload(saleOptions({ maxSpots: 50 }))).toEqual({ isPinned: false, venueLayout: '', isGuestlistEnabled: false });
        expect(saleOptionsPayload(saleOptions({ isGuestlistEnabled: true, maxSpots: 50, perUserLimit: 3 }))).toMatchObject({ isGuestlistEnabled: true, maxSpots: 50, perUserLimit: 3, guestlistMode: 'qr' });
    });
    it('checks spots per person against the capacity', () => {
        expect(guestlistProblem({ isGuestlistEnabled: true, maxSpots: '2', perUserLimit: '4' })).toBeTruthy();
        expect(guestlistProblem({ isGuestlistEnabled: false, maxSpots: '2', perUserLimit: '4' })).toBe('');
    });
});
