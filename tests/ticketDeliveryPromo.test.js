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

import { dayOfTier, matchPageTier, orderSegments, groupSegments, allocatePages, segmentRef, eventDates } from '../src/lib/ticketSegments.js';
import { stateOfCity, nearbyStates, inArea, cleanArea } from '../src/lib/indiaRegions.js';

describe('ticket segments', () => {
    const names = ['Student Pass – Day 1', 'GA – Day 1', 'GA – Day 2', 'VIP Standing – Day 1', 'Season Pass'];
    const tiers = names.map((name, i) => ({ id: `t${i}`, name, description: i === 4 ? 'Both days, 19–20 Dec' : '' }));
    it('reads the day from the ticket type', () => {
        expect(tiers.map(t => dayOfTier(t).label)).toEqual(['Day 1', 'Day 1', 'Day 2', 'Day 1', 'All days']);
        expect(eventDates({ date: '2026-12-19T16:00' }, tiers)).toEqual(['2026-12-19', '2026-12-20']);
    });
    it('matches sheet pages to the right type and day', () => {
        expect(matchPageTier('DISTRICT PINNACA GA DAY 2 20 DEC', tiers)?.id).toBe('t2');
        expect(matchPageTier('Pinnaca VIP STANDING Day 1', tiers)?.id).toBe('t3');
        expect(matchPageTier('Student pass · Day 1 · General Access', tiers)?.id).toBe('t0');
        expect(matchPageTier('SEASON PASS', tiers)?.id).toBe('t4');
        expect(matchPageTier('nothing here', tiers)).toBeNull();
    });
    it('gives each order one pass per type and hands out pages fairly', () => {
        const orders = [
            { id: 'o1', bookingRef: 'NB-AAAAAA', status: 'confirmed', createdAt: '1', items: [{ id: 't1', name: 'GA – Day 1', count: 2 }, { id: 't2', name: 'GA – Day 2', count: 1 }] },
            { id: 'o2', bookingRef: 'NB-BBBBBB', status: 'confirmed', createdAt: '2', items: [{ id: 't1', name: 'GA – Day 1', count: 1 }] },
            { id: 'o3', bookingRef: 'NB-CCCCCC', status: 'pending', items: [{ id: 't1', count: 1 }] },
        ];
        const segs = orderSegments(orders, tiers);
        expect(segs.map(s => s.ref)).toEqual(['NB-AAAAAA', 'NB-AAAAAA-2', 'NB-BBBBBB']);
        expect(segmentRef('nb-aaaaaa', 2)).toBe('NB-AAAAAA-3');
        expect(groupSegments(segs, tiers).map(d => d.day.label)).toEqual(['Day 1', 'Day 2']);
        const plan = allocatePages(segs, [{ id: 1, tierId: 't1' }, { id: 2, tierId: 't1' }, { id: 3, tierId: 't2' }]);
        expect(plan.give.map(g => [g.segment.ref, g.pages])).toEqual([['NB-AAAAAA', [1, 2]], ['NB-AAAAAA-2', [3]]]);
        expect(plan.short).toEqual({ t1: 1 });
        const again = allocatePages(segs, [{ id: 9, tierId: 't1' }], { done: new Set(['NB-AAAAAA']) });
        expect(again.give.map(g => g.segment.ref)).toEqual(['NB-BBBBBB']);
    });
});

describe('promotion areas', () => {
    it('finds states from typed cities', () => {
        expect(stateOfCity('Lucknow')).toBe('Uttar Pradesh');
        expect(stateOfCity('bangalore')).toBe('Karnataka');
        expect(stateOfCity('Navi Mumbai')).toBe('Maharashtra');
        expect(stateOfCity('Somewhere')).toBeNull();
        expect(nearbyStates('Uttar Pradesh')).toContain('Delhi');
    });
    it('reaches people in the cities or the states picked', () => {
        const match = (a, b) => a.toLowerCase() === b.toLowerCase();
        const area = cleanArea({ cities: ['Lucknow'], states: ['Delhi'] });
        expect(inArea(area, 'Lucknow', match)).toBe(true);
        expect(inArea(area, 'New Delhi', match)).toBe(true);
        expect(inArea(area, 'Kanpur', match)).toBe(false);
        expect(inArea(cleanArea({ states: ['Uttar Pradesh'] }), 'Kanpur', match)).toBe(true);
        expect(cleanArea({}, 'Lucknow')).toEqual({ cities: ['Lucknow'], states: [] });
        expect(cleanArea({ states: ['Atlantis'] }, 'Lucknow').states).toEqual([]);
    });
});

import { presentersOf } from '../src/lib/ticketing.js';
import { fromEvent, toPayload, EMPTY_SALE } from '../src/components/admin/ticketing/saleModel.js';

describe('presenters', () => {
    it('reads the list, else the older single organizer', () => {
        expect(presentersOf({ organizer: 'Astrohm', organizerLogo: 'https://x.test/l.png' })).toEqual([{ name: 'Astrohm', logo: 'https://x.test/l.png' }]);
        expect(presentersOf({ presenters: [{ name: 'A', logo: 'http://insecure' }, { name: '', logo: '' }] })).toEqual([{ name: 'A', logo: '' }]);
        expect(presentersOf({})).toEqual([]);
    });
    it('saves the list with organizer kept for older screens', () => {
        expect(fromEvent({ organizer: 'Astrohm' }).presenters.map(p => p.name)).toEqual(['Astrohm']);
        const out = toPayload({ ...EMPTY_SALE(), title: 'X', presenters: [{ name: 'Astrohm', logo: 'https://a.test/l.png' }, { name: 'Cult', logo: '' }, { name: '', logo: '' }] });
        expect(out.presenters).toEqual([{ name: 'Astrohm', logo: 'https://a.test/l.png' }, { name: 'Cult', logo: '' }]);
        expect(out.organizer).toBe('Astrohm × Cult');
        expect(out.organizerLogo).toBe('https://a.test/l.png');
    });
});

import { isTemplateLive, setApprovedTemplatesForTests } from '../api/_lib/whatsapp.js';
import { EVENTS } from '../api/_lib/notify.js';

describe('templates Meta approved switch on by themselves', () => {
    it('uses Meta approval for the newer templates, the env var for the rest, and "off" to keep one off', () => {
        setApprovedTemplatesForTests(['event_new_listing', 'ticket_qr_confirmed', 'campaign_task_brief']);
        expect(isTemplateLive('event_new_listing')).toBe(true);
        expect(isTemplateLive('event_ticket_offer')).toBe(false);
        expect(isTemplateLive('campaign_task_brief')).toBe(false); // older ones still need WHATSAPP_TEMPLATE_*
        process.env.WHATSAPP_TEMPLATE_EVENT_NEW_LISTING = 'off';
        expect(isTemplateLive('event_new_listing')).toBe(false);
        delete process.env.WHATSAPP_TEMPLATE_EVENT_NEW_LISTING;
        setApprovedTemplatesForTests([]);
    });
    it('sends QR passes with the livelier ticket once approved, with the ticket picture', () => {
        setApprovedTemplatesForTests(['ticket_qr_confirmed', 'ticket_booking_qr']);
        const wa = EVENTS['pass-confirmed'].whatsapp;
        const d = { name: 'Riya Sharma', eventName: 'Newbi Live Night', date: '2026-12-19', ref: 'NB-7K2QXM', mode: 'qr', items: [{ name: 'GA', count: 2 }] };
        expect(wa.template(d)).toBe('ticket_qr_confirmed');
        const built = wa.build(d);
        expect(built.header.link).toMatch(/\/api\/qr\?ticket=NB-7K2QXM/);
        expect(built.bodyParams).toHaveLength(6);
        expect(built.bodyParams[4]).toBe('2× GA');
        setApprovedTemplatesForTests([]);
    });
    it('sends a campaign QR pass as the same QR ticket, and keeps the link message for the rest', () => {
        const wa = EVENTS['campaign-ticket'].whatsapp;
        const d = { name: 'Kiran Rao', campaignTitle: 'Pinnaca Promo', eventName: 'Pinnaca Music Festival', date: '2026-12-19', venue: 'Ekana Stadium', ref: 'AB12CD34EF', ownQr: true, tier: 'Creator Pass', qty: 2, ticketToken: 'tok' };
        expect(wa.template(d)).toBe('campaign_ticket_link'); // nothing approved yet
        expect(wa.build(d).buttons).toEqual([{ index: 0, param: 'tok' }]);
        setApprovedTemplatesForTests(['ticket_qr_confirmed']);
        expect(wa.template(d)).toBe('ticket_qr_confirmed');
        const built = wa.build(d);
        expect(built.header.link).toMatch(/\/api\/qr\?ticket=AB12CD34EF/);
        expect(built.bodyParams).toHaveLength(6);
        expect(built.bodyParams[4]).toBe('2× Creator Pass');
        expect(built.buttons).toEqual([{ index: 0, param: 'AB12CD34EF' }]);
        // A confirmation (no QR), a partner's link and a partner's PDF keep their own messages.
        expect(wa.template({ ...d, ownQr: false, ref: '', confirmation: true })).toBe('campaign_ticket_link');
        expect(wa.template({ ...d, ownQr: false })).toBe('campaign_ticket_link');
        expect(wa.template({ ...d, ownQr: false, whatsappDocumentUrl: 'https://x.test/t.pdf' })).toBe('campaign_ticket');
        expect(wa.template({ ...d, guestlist: true, ownQr: false })).toBe('guestlist_rsvp_confirmed');
        setApprovedTemplatesForTests([]);
    });
});

import { campaignPassDays, orderPassDays, dateRangeLabel, datesBetween } from '../src/lib/ticketSegments.js';

describe('passes for a show over several days', () => {
    const tiers = [{ id: 'a', name: 'GA – Day 1' }, { id: 'b', name: 'Fan Pit – Day 2' }, { id: 'c', name: 'Season Pass' }];
    const event = { date: '2026-12-19' };
    it('a ticket order: a Season Pass is good both days, a day ticket on its own day', () => {
        expect(orderPassDays(event, tiers, [{ id: 'c', name: 'Season Pass', count: 1 }])).toEqual({ days: ['2026-12-19', '2026-12-20'], multiDay: true, date: '2026-12-19' });
        expect(orderPassDays(event, tiers, [{ id: 'b', name: 'Fan Pit – Day 2', count: 2 }])).toEqual({ days: ['2026-12-20'], multiDay: false, date: '2026-12-20' });
        expect(orderPassDays(event, tiers, [{ id: 'a' }, { id: 'b' }]).multiDay).toBe(true);
        expect(orderPassDays(event, [{ id: 'x', name: 'GA' }], [{ id: 'x' }])).toBe(null); // a one-day event
    });
    it('a campaign pass: from its category, or the campaign’s last day', () => {
        expect(campaignPassDays({ date: '2026-12-19', tiers, tier: 'Season Pass' })).toEqual({ days: ['2026-12-19', '2026-12-20'], multiDay: true, date: '2026-12-19' });
        expect(campaignPassDays({ date: '2026-12-19', tiers, tier: 'Fan Pit – Day 2' })).toEqual({ days: null, multiDay: false, date: '2026-12-20' });
        expect(campaignPassDays({ date: '2026-12-19', tiers, tier: 'Creator Pass' }).multiDay).toBe(false);
        expect(campaignPassDays({ date: '2026-12-19', tiers, tier: '' }).multiDay).toBe(false);
        // No linked event: the campaign's own last day makes every pass without a day good throughout.
        expect(campaignPassDays({ date: '2026-12-19', lastDate: '2026-12-21', tier: 'Creator Pass' }).days).toEqual(['2026-12-19', '2026-12-20', '2026-12-21']);
        expect(campaignPassDays({ date: '2026-12-19', lastDate: '2026-12-20', tier: 'Media – Day 2' })).toEqual({ days: null, multiDay: false, date: '2026-12-20' });
        expect(campaignPassDays({ date: '2026-12-19', tier: 'Season Pass' }).multiDay).toBe(false); // nothing says there's a second day
        expect(campaignPassDays({ date: '2026-12-19', names: ['Media – Day 2', 'Season Pass'], tier: 'Season Pass' }).multiDay).toBe(true);
    });
    it('writes both dates', () => {
        expect(dateRangeLabel(['2026-12-19', '2026-12-20'])).toBe('Sat, 19 Dec – Sun, 20 Dec, 2026');
        expect(dateRangeLabel(['2026-12-19'])).toBe('');
        expect(datesBetween('2026-12-19', '2026-12-18')).toEqual(['2026-12-19']);
        const wa = EVENTS['pass-confirmed'].whatsapp;
        setApprovedTemplatesForTests(['ticket_qr_confirmed']);
        expect(wa.build({ name: 'Riya', eventName: 'Pinnaca', date: '2026-12-19', dateLabel: 'Sat, 19 Dec – Sun, 20 Dec 2026', ref: 'NB-1', mode: 'qr', tier: 'Season Pass' }).bodyParams[2]).toBe('Sat, 19 Dec – Sun, 20 Dec 2026');
        setApprovedTemplatesForTests([]);
    });
});
