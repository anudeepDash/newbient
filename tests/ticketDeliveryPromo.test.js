import { describe, it, expect } from 'vitest';
import { ticketDeliveryOf, TICKET_DELIVERY } from '../src/lib/ticketing.js';
import { eventVenueMap, heightForImage, normalizeVenueMap } from '../src/lib/venueMap.js';

describe('ticket delivery', () => {
    it('defaults to a QR ticket and keeps the three known choices', () => {
        expect(ticketDeliveryOf({})).toBe('qr');
        expect(ticketDeliveryOf(null)).toBe('qr');
        expect(ticketDeliveryOf({ ticketDelivery: 'nonsense' })).toBe('qr');
        expect(TICKET_DELIVERY.map(d => d.value)).toEqual(['qr', 'confirmation', 'guestlist']);
        expect(ticketDeliveryOf({ ticketDelivery: 'guestlist' })).toBe('guestlist');
        expect(ticketDeliveryOf({ ticketDelivery: 'confirmation' })).toBe('confirmation');
    });
});

describe('venue map floor plans', () => {
    const plan = 'https://example.com/plan.png';
    it('shows an untraced floor plan to buyers at full strength, even if saved with the old show:false', () => {
        const map = eventVenueMap({ venueMap: { h: 600, background: { url: plan, opacity: 0.6, show: false }, elements: [] } });
        expect(map.background.url).toBe(plan);
        expect(map.background.show).toBe(true);
        expect(map.background.opacity).toBe(1);
    });
    it('keeps the plan hidden when the team hid it, and shows nothing if nothing else is drawn', () => {
        expect(eventVenueMap({ venueMap: { background: { url: plan, hidden: true }, elements: [] } })).toBeNull();
        const drawn = eventVenueMap({ venueMap: { background: { url: plan, hidden: true, opacity: 0.5 }, elements: [{ type: 'stage', x: 0, y: 0, w: 200, h: 80 }] } });
        expect(drawn.background.show).toBe(false);
        expect(drawn.elements).toHaveLength(1);
    });
    it('keeps the strength the team set when zones are traced over it', () => {
        const map = eventVenueMap({ venueMap: { background: { url: plan, opacity: 0.5 }, elements: [{ type: 'stage', x: 0, y: 0, w: 200, h: 80 }] } });
        expect(map.background.opacity).toBe(0.5);
    });
    it('respects hideVenueMap', () => {
        expect(eventVenueMap({ hideVenueMap: true, venueMap: { background: { url: plan }, elements: [] } })).toBeNull();
    });
    it('fits the canvas height to the plan', () => {
        expect(heightForImage(2000, 1000)).toBe(500);
        expect(heightForImage(1000, 3000)).toBe(1600);
        expect(heightForImage(0, 0)).toBe(700);
        expect(normalizeVenueMap({ h: heightForImage(1600, 900), background: { url: plan }, elements: [] }).h).toBe(560);
    });
});
