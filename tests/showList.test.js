import { describe, it, expect } from 'vitest';
import { FakeFirestore } from './helpers/fakeFirestore.js';
import { bringsDetails, readShowList, showListPrompt } from '../src/lib/showList.js';
import { SHOW_TYPES } from '../src/lib/showListings.js';
import { compareWithPage, handleShows } from '../api/_lib/showListings.js';

const TODAY = '2026-12-31';
const show = (n, extra = {}) => ({ title: `Show ${n}`, type: 'Comedy', date: '2099-02-13', time: '20:00', venue: 'Fandom', city: 'Delhi', priceFrom: 499, ticketUrl: `https://www.district.in/events/show-${n}`, ...extra });
const page = (o = {}) => ({ status: 200, html: `<script type="application/ld+json">${JSON.stringify({ '@type': 'Event', name: 'Show 1', startDate: '2099-02-13T20:00', location: { name: 'Fandom' }, offers: { price: 599 }, ...o })}</script>` });

describe('Shows found by Claude', () => {
    it('asks for Spotify pages and details, and reads them back', () => {
        const prompt = showListPrompt({ city: 'Delhi', from: '2027-01-01', to: '2027-02-28' });
        for (const w of ['artists is each', 'endTime', 'ticketTypes', 'address', 'know is up to 8']) expect(prompt).toContain(w);
        const entry = { title: 'Night', date: '2099-01-02', ticketUrl: 'https://www.district.in/events/n', lineup: ['Niyam'], artists: [{ name: 'niyam', spotify: 'https://open.spotify.com/artist/5gSTgaslwP1tp7SO8cHBYL?si=1' }], address: '5 Road', endTime: '23:00', know: ['Bring ID'], info: { parking: true }, ticketTypes: [{ name: 'GA', price: 499 }] };
        const [full, plain] = readShowList(JSON.stringify([entry, { title: 'Bare', date: '2099-01-02', ticketUrl: 'https://www.district.in/events/b', address: '', know: [], info: { parking: false } }]), '2098-01-01').shows;
        expect(full).toMatchObject({ address: '5 Road', endTime: '23:00', know: ['Bring ID'], artists: [{ name: 'Niyam', spotify: 'https://open.spotify.com/artist/5gSTgaslwP1tp7SO8cHBYL' }] });
        expect([bringsDetails(full), bringsDetails(plain), 'know' in plain]).toEqual([true, false, false]);
    });

    it('keeps curly quotes inside a name, and what was read from the ticket page', () => {
        const entry = { title: 'Kenji “Nabe” Live', date: '2099-01-02', ticketUrl: 'https://www.district.in/events/k', page: { readOn: '2099-01-01' }, detailsOnly: true };
        for (const reply of [JSON.stringify([entry]), `Here it is:\n\`\`\`json\n${JSON.stringify({ shows: [entry] })}\n\`\`\``]) {
            const { shows, skipped } = readShowList(reply, '2098-12-01');
            expect(skipped).toEqual([]);
            expect(shows[0]).toMatchObject({ title: 'Kenji “Nabe” Live', page: { readOn: '2099-01-01' }, detailsOnly: true });
        }
    });

    it('asks for real ticket pages, the dates and city chosen, and not what’s already here', () => {
        const p = showListPrompt({ city: 'Pune', from: '2027-01-01', to: '2027-01-31', have: ['Nightshift'] });
        ['Pune', '2027-01-01 to 2027-01-31', 'Nightshift', 'Never guess', 'opened its ticket page', ...SHOW_TYPES].forEach(x => expect(p).toContain(x));
        // The prompt's own example reads back, so what Claude is shown is what we can import.
        expect(readShowList(p, TODAY).shows).toHaveLength(1);
    });

    it('reads a reply with chat around it, a wrapper, curly quotes and trailing commas', () => {
        const reply = `Here you go!\n\`\`\`json\n{ “shows”: [${JSON.stringify(show(1))},\n${JSON.stringify(show(2)).replace('}', ',}')}] }\n\`\`\`\nHope {this} helps`;
        expect(readShowList(reply, TODAY).shows.map(s => s.title)).toEqual(['Show 1', 'Show 2']);
        expect(readShowList('I can’t browse the web.', TODAY)).toEqual({ shows: [], skipped: [] });
    });

    it('keeps the shows before a cut-off, and says what it left out and why', () => {
        const list = [show(1), show(2, { date: '2020-01-01' }), show(3, { ticketUrl: 'district.in' }), show(4, { ticketUrl: show(1).ticketUrl }), show(5, { priceFrom: '₹1,499', type: 'Circus' })];
        const { shows, skipped } = readShowList(`${JSON.stringify(list).slice(0, -1)}, {"title": "Cut o`, TODAY);
        expect(shows.map(s => [s.title, s.priceFrom, s.type])).toEqual([['Show 1', 499, 'Comedy'], ['Show 5', 1499, '']]);
        expect(skipped.map(s => s.why)).toEqual(['it has already happened', 'it has no ticket link', 'it’s in the list twice', 'cut off or not readable']);
    });

    it('checks each one against its ticket page', () => {
        expect(compareWithPage(show(1), page())).toMatchObject({ check: 'match', flags: [], priceFrom: 599 });
        expect(compareWithPage(show(1), page({ startDate: '2099-02-20T20:00' }))).toMatchObject({ check: 'differs', date: '2099-02-13', flags: ['The ticket page says 2099-02-20'] });
        expect(compareWithPage(show(1), page({ startDate: '2099-02-13T18:00' }))).toMatchObject({ check: 'differs', time: '20:00', flags: ['The ticket page says it starts at 18:00'] });
        const two = { status: 200, html: page().html + page({ startDate: '2099-02-13T22:30' }).html + page({ startDate: '2099-02-14T20:00' }).html };
        expect(['20:00', '22:30'].map(time => compareWithPage(show(1, { time }), two).check)).toEqual(['match', 'match']);
        expect(compareWithPage(show(1, { date: '2099-02-14' }), two).check).toBe('match');
        expect(compareWithPage(show(1, { date: '2099-02-16' }), two).flags).toEqual(['The ticket page says 2099-02-13, 2099-02-14']);
        expect(compareWithPage(show(1), page({ name: 'Garba Mahotsav' })).flags[0]).toContain('Garba Mahotsav');
        expect(compareWithPage(show(1), { status: 404, html: '' })).toMatchObject({ check: 'differs', link: 'broken' });
        expect(compareWithPage(show(1), { status: 403, html: '' })).toMatchObject({ check: 'unread', flags: [] });
        expect(compareWithPage(show(1, { venue: '', time: '' }), page())).toMatchObject({ venue: 'Fandom', time: '20:00' });
    });

    it('adds drafts only, never twice, never ours, and never featured or paid', async () => {
        const db = new FakeFirestore();
        await db.collection('upcoming_events').doc('mine').set({ title: 'Show 3', isTicketed: true, date: '2099-02-13' });
        const asked = [];
        const banner = async (u) => { asked.push(u); return u.includes('broken') ? '' : 'https://firebasestorage.googleapis.com/copy.webp'; };
        let html = '';
        const add = async (shows, user = { uid: 's', email: 'team@example.com' }, staff = true) => {
            const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(d) { this.data = d; return this; } };
            await handleShows({ method: 'POST', query: { action: 'admin-import' }, body: { shows }, headers: {} }, res, { db, verify: async () => user, staff: async () => staff, reader: async () => ({ status: html ? 200 : 403, html }), banner });
            return res;
        };
        expect((await add([show(1)], { uid: 'u' }, false)).code).toBe(403);
        const { data } = await add([show(1, { promoted: true, pinned: true, image: 'https://x.example/p.jpg', status: 'live' }), show(1, { ticketUrl: 'https://in.bookmyshow.com/show-1' }), show(3)]);
        expect(data.added).toHaveLength(1);
        expect(data.added[0]).toMatchObject({ status: 'draft', source: 'claude', promoted: false, pinned: false, image: 'https://firebasestorage.googleapis.com/copy.webp', check: 'unread' });
        expect(asked).toEqual(['https://x.example/p.jpg']);
        expect(data.skipped.map(s => s.why)).toEqual(['it’s already here', 'Newbi sells this one itself']);
        expect((await add([show(1)])).data.added).toHaveLength(0);
        // The page's own banner is used before the one in the list, and a show without either still comes in.
        html = page({ name: 'Show 7', image: 'https://cdn.example/own.jpg' }).html;
        expect((await add([show(7, { image: 'https://x.example/p.jpg' })])).data.added[0].image).toContain('copy.webp');
        expect(asked.at(-1)).toBe('https://cdn.example/own.jpg');
        html = '';
        expect((await add([show(8, { image: 'https://x.example/broken.jpg' })])).data.added[0].image).toBe('');
        const live = { setHeader() {}, status() { return this; }, json(d) { this.data = d; } };
        await handleShows({ method: 'GET', query: {}, headers: {} }, live, { db });
        expect(live.data.shows).toEqual([]);
    });
});
