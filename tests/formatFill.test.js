import { describe, expect, it } from 'vitest';
import { mergeRows, readDateTime, readNumber } from '../src/lib/formatText.js';
import { applySaleFormat, parseSaleFormat, SALE_FORMAT, SALE_FORMAT_EXAMPLE, SALE_FORMAT_PROMPT } from '../src/components/admin/ticketing/saleFormat.js';
import { EMPTY_SALE, fromEvent, saleProblems, toPayload } from '../src/components/admin/ticketing/saleModel.js';
import { applyCampaignFormat, parseCampaignFormat, textToHtml, CAMPAIGN_FORMAT, CAMPAIGN_FORMAT_EXAMPLE, CAMPAIGN_FORMAT_PROMPT } from '../src/components/admin/campaigns/campaignFormat.js';

const today = '2026-12-25';

describe('reading values', () => {
    it('numbers', () => {
        expect(['₹1,499/-', '10k', '2 lakh', '1,00,000', 'Free', '20 spots', 'Rs. 500', '999.50'].map(readNumber)).toEqual(['1499', '10000', '200000', '100000', '0', '20', '500', '999.5']);
        // A range or words: left for a person rather than guessed.
        expect(['999-1499', 'TBA', ''].map(readNumber)).toEqual(['', '', '']);
    });
    it('dates with times', () => {
        expect(readDateTime('28 Dec 2026, 10:00 AM', today)).toBe('2026-12-28T10:00');
        expect(readDateTime('28 Dec 2026 at 6pm', today)).toBe('2026-12-28T18:00');
        expect(readDateTime('28 Dec 2026', today)).toBe('2026-12-28T00:00');
        expect(readDateTime('28 Dec 2026', today, { end: true })).toBe('2026-12-28T23:59');
        expect(readDateTime('soon', today)).toBe('');
    });
    it('rows keep their id and what was not given', () => {
        const old = [{ id: 'a', name: 'GA', price: '1', image: 'x' }, { id: 'b', name: 'VIP' }];
        const opts = { make: (r) => ({ id: 'new', ...r }) };
        const given = [{ name: 'Fan pit' }, { name: 'ga ', price: '2', image: '' }];
        expect(mergeRows(old, given, { ...opts, keepRest: true }).map(r => r.id)).toEqual(['a', 'b', 'new']);
        expect(mergeRows(old, given, opts)[1]).toMatchObject({ id: 'a', price: '2', image: 'x' });
        expect(mergeRows(old, given, opts)).toHaveLength(2);
    });
});

describe('the ticket sale format', () => {
    it('fills a sale from the example that can be saved', () => {
        const { patch, unread } = parseSaleFormat(SALE_FORMAT_EXAMPLE, { today });
        expect(unread).toEqual([]);
        const form = applySaleFormat(EMPTY_SALE(), patch);
        expect(saleProblems(form)).toEqual([]);
        const saved = toPayload(form);
        expect(saved).toMatchObject({
            saleKind: 'event', title: 'Neon Nights Bengaluru', category: 'Concert', genres: ['Techno', 'House'], organizer: 'Newbi Entertainment',
            date: '2027-01-16T19:00', endTime: '23:30', doorsOpen: '18:00', location: 'Jayamahal Palace', city: 'Bengaluru',
            ticketCapacity: 700, maxPerOrder: 6, salesStart: '2026-12-28T10:00', salesEnd: '2027-01-16T18:00', ticketDelivery: 'qr',
        });
        expect(saved.info).toMatchObject({ ageLimit: '18+', seating: 'standing', venueType: 'outdoor', dressCode: 'Neon', kidFriendly: false, accessible: true, parking: true });
        expect(saved.description).toBe("One night, two stages and a sunrise set.\n\nBring your loudest friends. We'll bring the lights.");
        expect(saved.ticketCategories.map(t => [t.name, t.price, t.capacity, t.admits, t.originalPrice])).toEqual([
            ['Early bird', 799, 100, 1, 999], ['General admission', 999, 500, 1, null], ['Couple pass', 1799, 100, 2, 1998],
        ]);
        expect(saved.lineup.map(a => a.instagram)).toEqual(['asharao.live', 'kabirsen']);
        expect(saved.thingsToKnow).toHaveLength(2);
        expect(saved.ticketingRules.split('\n')).toHaveLength(2);
        expect(saved.faqs).toEqual([{ q: 'Can I come in late?', a: 'Yes, until 10 PM.' }]);
    });
    it('a blank format changes nothing, and the downloaded file’s example is never read', () => {
        expect(parseSaleFormat(SALE_FORMAT, { today })).toEqual({ patch: {}, read: [], unread: [] });
        expect(parseSaleFormat(`${SALE_FORMAT}\n\n--- AN EXAMPLE, FILLED IN ---\n\n${SALE_FORMAT_EXAMPLE}`, { today }).read).toEqual([]);
    });
    it('on a saved sale, keeps ticket ids and the types it did not mention', () => {
        const form = fromEvent({ title: 'Old', ticketCategories: [{ id: 'ga', name: 'GA', price: 500, color: '#ff0000' }, { id: 'vip', name: 'VIP', price: 2000 }] });
        const { patch } = parseSaleFormat('TICKETS\nga | 600 | |\nFan pit | 1500 | 50 |', { today });
        const next = applySaleFormat(form, patch, { editing: true });
        expect(next.title).toBe('Old');
        expect(next.tiers.map(t => [t.id, t.price]).slice(0, 2)).toEqual([['ga', '600'], ['vip', '2000']]);
        expect(next.tiers[0].color).toBe('#ff0000');
        expect(next.tiers[2]).toMatchObject({ name: 'Fan pit', price: '1500', capacity: '50' });
    });
    it('reads Claude’s reply as it comes and says what it left out', () => {
        const reply = `Here you go:\n\n\`\`\`text\n## SHOW\n**Name:** Goa Beach Fest\n\nABOUT\nTickets: going fast.\n\nTICKETS\n- GA | 999-1499 | 100 | |\n\nGOOD TO KNOW\nAge limit: 5+\nVibe: chill\n\`\`\`\nStill needed: the date`;
        const { patch, unread } = parseSaleFormat(reply, { today });
        expect(patch.title).toBe('Goa Beach Fest');
        expect(patch.description).toBe('Tickets: going fast.');
        expect(patch.tickets[0]).toMatchObject({ name: 'GA', price: '', capacity: '100' });
        expect(unread).toEqual(['GA: price “999-1499”', 'Age limit: 5+', 'Vibe: chill']);
    });
    it('the prompt carries the format', () => expect(SALE_FORMAT_PROMPT).toContain(SALE_FORMAT));
});

describe('the campaign format', () => {
    const blank = { title: '', status: 'Draft', lineup: [], tasks: [], scripts: [], scriptPick: false, targetCities: [], targetCity: 'Any' };
    it('fills a campaign from the example', () => {
        const { patch, unread } = parseCampaignFormat(CAMPAIGN_FORMAT_EXAMPLE, { today });
        expect(unread).toEqual([]);
        const form = applyCampaignFormat(blank, patch);
        expect(form).toMatchObject({
            title: 'Neon Nights creator drop', brand: 'Neon Nights', reward: '₹3,000 + 2 GA passes', payoutPerCreator: '3000', totalSpots: '25', status: 'Draft',
            targetCities: ['Bengaluru'], targetCity: 'Bengaluru', showToAllCities: false, minInstagramFollowers: '5000', preferredNiches: ['Music & Dance', 'Travel & Lifestyle'],
            eventDate: '2027-01-16', eventTime: '7 PM', entryVia: 'guestlist', passKind: 'qr', ticketsPerCreator: '2', passCategories: ['GA', 'Creator Pass'],
            applicationDeadline: '2027-01-05', postingDeadline: '2027-01-12', scriptPick: true,
        });
        expect(form.description).toMatch(/^<p>Neon Nights lands.*<\/p><ul><li>Keep it fun/);
        expect(form.tasks.map(t => [t.taskType, t.title, t.deadline, t.priority])).toEqual([
            ['reel', 'Announcement reel', '2027-01-08', 'required'], ['story', 'Ticket link story', '2027-01-12', 'required'], ['visit_event', 'Come to the show', '2027-01-16', 'optional'],
        ]);
        expect(form.tasks[0]).toMatchObject({ submissionsOpen: false, captionScript: 'Neon Nights is coming to Bengaluru. See you there?' });
        expect(form.tasks[0].description).toContain('<li>Tag @neonnights</li>');
        expect(new Set(form.tasks.map(t => t.id)).size).toBe(3);
        expect(form.scripts.map(s => s.no)).toEqual([1, 2]);
    });
    it('a blank format changes nothing', () => {
        expect(parseCampaignFormat(CAMPAIGN_FORMAT, { today })).toEqual({ patch: {}, read: [], unread: [] });
        expect(CAMPAIGN_FORMAT_PROMPT).toContain(CAMPAIGN_FORMAT);
    });
    it('on a saved campaign, keeps submissions and the deliverables it did not mention', () => {
        const form = { ...blank, tasks: [{ id: 't1', title: 'Reel one', submissions: { u: { status: 'approved' } }, submissionsOpen: true, priority: 'optional' }, { id: 't2', title: 'Story' }] };
        const { patch } = parseCampaignFormat('DELIVERABLES\nReel | reel one | New steps | 8 Jan 2027 | |', { today });
        const next = applyCampaignFormat(form, patch, { editing: true });
        expect(next.tasks.map(t => t.id)).toEqual(['t1', 't2']);
        expect(next.tasks[0]).toMatchObject({ submissions: { u: { status: 'approved' } }, submissionsOpen: true, priority: 'optional', deadline: '2027-01-08' });
    });
    it('keeps a brief whole, and safe', () => {
        const { patch, unread } = parseCampaignFormat('BRIEF\nDeliverables:\n(be kind)\nUse <b>your</b> voice\n\nWHO CAN APPLY\nCities: Bangalore, Nagpur\nNiches: Music, Knitting', { today });
        expect(patch.description).toBe('<p>Deliverables:<br>(be kind)<br>Use &lt;b&gt;your&lt;/b&gt; voice</p>');
        expect(patch.targetCities).toEqual(['Bengaluru', 'Nagpur']);
        expect(patch.preferredNiches).toEqual(['Music & Dance']);
        expect(unread).toEqual(['Niches: Knitting']);
        expect(textToHtml('**Hi**\n- a\n- b\nend')).toBe('<p><strong>Hi</strong></p><ul><li>a</li><li>b</li></ul><p>end</p>');
    });
    it('"Anywhere" clears the cities', () => {
        const { patch } = parseCampaignFormat('WHO CAN APPLY\nCities: Anywhere', { today });
        expect(applyCampaignFormat({ ...blank, targetCities: ['Pune'], targetCity: 'Pune' }, patch)).toMatchObject({ targetCities: [], targetCity: 'Any' });
    });
});
