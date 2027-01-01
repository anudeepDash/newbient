import { describe, it, expect } from 'vitest';
import { hasTaste, learn, rankCampaigns, rankForHome, rankForYou, tagsOf, tasteFrom } from '../src/lib/taste.js';
import { campaignRows, leadFor, movesFor, rowsBelow, showShelves, ticketRows, weekDays } from '../src/app/home/homeRows.js';
import { greetingFor, shortTitle } from '../src/app/pages/greeting.js';

const NOW = new Date('2027-01-05T10:00:00').getTime();
const DAY = 86400000;
const show = (key, extra = {}) => ({ key, kind: 'shows', title: key, city: 'Bengaluru', when: new Date(NOW + 10 * DAY), onSale: true, ...extra });
const keys = (ranked) => ranked.map(r => r.item.key);

describe('what someone likes', () => {
    it('reads the type and the artists of a show', () => {
        expect(tagsOf({ title: 'Punjabi hip-hop night', lineup: ['Karan', { name: 'Raftaar' }] })).toEqual(expect.arrayContaining(['type:Hip-hop', 'type:Punjabi', 'artist:karan', 'artist:raftaar']));
        expect(tagsOf({ title: 'A night out', genre: 'Other' })).toEqual([]);
        expect(tagsOf({ title: 'Spiti', kind: 'trips' })).toEqual(['type:Group trips']);
    });

    it('needs more than one look to call it a taste, counts a show once a day, and lets it fade', () => {
        const techno = (n) => show(`t${n}`, { genre: 'Techno' });
        let log = learn(null, techno(1), { now: NOW });
        expect(learn(log, techno(1), { now: NOW + 1000 })).toBe(log);
        expect(hasTaste(tasteFrom({ learned: log, now: NOW }))).toBe(false);
        log = learn(log, techno(2), { now: NOW });
        expect(tasteFrom({ learned: log, now: NOW })['type:Techno'].why).toBe('opened');
        expect(hasTaste(tasteFrom({ learned: log, now: NOW + 60 * DAY }))).toBe(false);
    });

    it('gives the strongest source as the reason, and ignores cancelled passes', () => {
        const pass = (status) => ({ status, event: { title: 'Techno Warehouse' } });
        expect(tasteFrom({ picks: { types: ['Techno'] }, passes: [pass('issued')] })['type:Techno'].why).toBe('picked');
        expect(tasteFrom({ passes: [pass('issued')] })['type:Techno'].why).toBe('went');
        expect(hasTaste(tasteFrom({ passes: [pass('revoked')] }))).toBe(false);
    });
});

describe('For you', () => {
    const taste = tasteFrom({ picks: { types: ['Techno'] } });

    it('puts a match first and says why; the rest carry no reason', () => {
        const ranked = rankForYou([show('comedy', { genre: 'Comedy', when: new Date(NOW + DAY) }), show('techno', { genre: 'Techno' })], { taste, city: 'Bengaluru', now: NOW });
        expect(keys(ranked)).toEqual(['techno', 'comedy']);
        expect(ranked[0].reason).toEqual({ tag: 'type:Techno', why: 'picked' });
        expect(ranked[1].reason).toBe(null);
    });

    it('keeps to near you, except for a strong match elsewhere', () => {
        const near = [1, 2, 3].map(n => show(`near${n}`, { genre: 'Pop' }));
        const ranked = rankForYou([...near, show('far-pop', { city: 'Delhi', genre: 'Pop' }), show('far-techno', { city: 'Delhi', genre: 'Techno' })], { taste, city: 'Bengaluru', now: NOW });
        expect(keys(ranked)).toContain('far-techno');
        expect(keys(ranked)).not.toContain('far-pop');
        // With nothing near, other cities fill in.
        expect(keys(rankForYou([show('far-pop', { city: 'Delhi' })], { city: 'Bengaluru', now: NOW }))).toEqual(['far-pop']);
    });

    it('mixes types, drops what can’t be booked, and never lifts a paid placement', () => {
        const items = [...[1, 2, 3, 4, 5].map(n => show(`rock${n}`, { genre: 'Rock and metal' })), show('techno', { genre: 'Techno' }), show('gone', { genre: 'Techno', onSale: false })];
        const both = tasteFrom({ picks: { types: ['Techno', 'Rock and metal'] } });
        expect(keys(rankForYou(items, { taste: both, city: 'Bengaluru', max: 3, now: NOW }))).toContain('techno');
        expect(keys(rankForYou(items, { taste: both, now: NOW }))).not.toContain('gone');
        const paid = rankForYou([show('a'), show('b', { promoted: true })], { now: NOW });
        expect(paid[0].score).toBe(paid[1].score);
    });
});

describe('campaigns for a creator', () => {
    it('orders by niche, then city, and puts ones they fall short of last', () => {
        const list = [
            { id: 'big', targetCity: 'Pune', preferredNiches: ['Food & Beverage'], minInstagramFollowers: 90000 },
            { id: 'any', targetCity: 'Any' },
            { id: 'city', targetCity: 'Pune' },
            { id: 'niche', targetCity: 'Any', preferredNiches: ['Food & Beverage'] },
        ];
        const ranked = rankCampaigns(list, { creator: { niches: ['Food & Beverage'], instagramFollowers: 5000 }, city: 'Pune' });
        expect(ranked.map(r => r.campaign.id)).toEqual(['niche', 'city', 'any', 'big']);
        expect(ranked.map(r => r.reason)).toEqual(['niche', 'city', null, null]);
    });

    it('puts your move first, and leaves out tasks that aren’t open and campaigns that are done', () => {
        const item = (status, task = {}) => ({ status, required: true, task: { id: 't', ...task } });
        const mine = (id, shortlisted, items, extra = {}) => ({ campaign: { id, title: id }, shortlisted, progress: { items, submitted: 0, requiredDone: false, ...extra } });
        const rows = campaignRows({
            mine: [
                mine('applied', false, [item('not_started')]),
                mine('waiting', true, [item('not_started', { submissionsOpen: false })]),
                mine('later', true, [item('not_started', { deadline: '2027-01-20' })]),
                mine('sooner', true, [item('not_started', { deadline: '2027-01-08' })]),
                mine('fix', true, [item('rejected')]),
                mine('done', true, [], { requiredDone: true }),
            ],
            outreach: [{ campaignId: 'fix', appId: '1', status: 'joined' }, { campaignId: 'form', appId: '2', title: 'form', status: 'applied' }, { campaignId: 'old', appId: '3', status: 'paid' }],
        });
        expect(rows.map(r => [r.title, r.turn, r.tasks])).toEqual([['fix', 'fix', 1], ['sooner', 'post', 1], ['later', 'post', 1], ['waiting', 'wait', 0], ['applied', 'applied', 0], ['form', 'applied', 0]]);
    });
});

describe('your tickets', () => {
    it('lists passes and shows you’re going to, soonest first, each once', () => {
        const now = new Date();
        const day = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
        const at = (n) => new Date(`${day(n)}T00:00:00`);
        const rows = ticketRows({
            passes: [{ ref: 'B', status: 'issued', event: { title: 'Gig B', date: day(9) } }, { ref: 'A', status: 'issued', event: { title: 'Gig A', date: `${day(1)}T20:00:00` } }, { ref: 'X', status: 'revoked', event: { title: 'Gone', date: day(2) } }, { ref: 'P', status: 'issued', event: { title: 'Past', date: day(-3) } }],
            going: [{ key: 'listing:1', title: 'gig b', when: at(9) }, { key: 'listing:2', title: 'Gig C', when: at(4) }],
            now,
        });
        expect(rows.map(r => [r.key, r.days])).toEqual([['A', 1], ['listing:2', 4], ['B', 9]]);
    });
});

describe('the greeting', () => {
    const now = new Date('2027-01-05T10:00:00');
    const pass = (days) => ({ title: 'Gig', when: new Date(now.getTime() + days * DAY) });
    it('says a ticket for tomorrow first, then tasks, then a ticket later in the week', () => {
        expect(greetingFor({ signedIn: true, now, tasks: 2, nextPass: pass(1) }).note).toEqual({ text: 'Gig is tomorrow', about: 'pass' });
        expect(greetingFor({ signedIn: true, now, tasks: 2, nextPass: pass(4) }).note.text).toBe('2 tasks to send');
        expect(greetingFor({ signedIn: true, now, nextPass: pass(4) }))
            .toMatchObject({ hello: 'Good morning', note: { text: 'Gig is in 4 days' } });
    });
    it('changes with the day and the hour, stays put within it, and always has something to say', () => {
        const at = (d, h) => greetingFor({ signedIn: true, city: 'Pune', now: new Date(2027, 1, d, h) });
        const said = (d, h) => `${at(d, h).title} ${at(d, h).word}`;
        for (let d = 1; d <= 28; d++) {
            expect(said(d, 9)).toBe(said(d, 11));
            expect(new Set([2, 9, 14, 19].map(h => said(d, h))).size).toBe(4);
            for (const h of [2, 9, 14, 19]) { expect(at(d, h).title && at(d, h).word).toBeTruthy(); expect(said(d, h)).not.toBe(said(d + 1, h)); }
        }
        expect(greetingFor({ signedIn: true, now: new Date(2027, 0, 1, 9) }).hello).toBe('Happy New Year');
    });
});

describe('a show’s name in the headline', () => {
    it('drops brackets and tails, and cuts a long one at a word', () => {
        expect(shortTitle('Rooftop Sessions (sample)')).toBe('Rooftop Sessions');
        expect(shortTitle('Karan Aujla | Live in Delhi')).toBe('Karan Aujla');
        expect(shortTitle('(Untitled)')).toBe('(Untitled)');
        expect(shortTitle('The Very Long Night of Techno and Friends')).toBe('The Very Long Night of Techno…');
    });
});

describe('our own first', () => {
    it('puts ours ahead of better-fitting shows sold elsewhere, other cities included', () => {
        const items = [
            ...['a', 'b', 'c'].map(k => show(k, { city: 'Delhi', genre: 'Techno' })),
            ...['x', 'y', 'z'].map(k => show(k, { city: 'Delhi', ours: true, when: new Date(NOW + 40 * DAY) })), show('trip', { city: 'Bengaluru', ours: true, kind: 'trips' }),
        ];
        const ranked = rankForHome(items, { taste: tasteFrom({ picks: { types: ['Techno'] }, now: NOW }), city: 'Delhi', max: 6, now: NOW });
        // Our concerts, then concerts sold elsewhere; the trip waits behind them.
        expect(ranked.map(r => Boolean(r.item.ours))).toEqual([true, true, true, false, false, false]);
        expect(keys(rankForHome(items, { city: 'Delhi', max: 7, now: NOW })).at(-1)).toBe('trip');
    });

    it('puts concerts and festivals ahead of a better-fitting comedy show, near ones before far', () => {
        const taste = tasteFrom({ picks: { types: ['Comedy'] }, now: NOW });
        const items = [show('laughs', { genre: 'Comedy', elsewhere: true }), show('fest', { genre: 'Festival', elsewhere: true }), show('rock', { genre: 'Rock and metal', elsewhere: true })];
        expect(keys(rankForHome(items, { taste, city: 'Bengaluru', now: NOW })).at(-1)).toBe('laughs');
        const far = show('far-rock', { city: 'Delhi', genre: 'Rock and metal', elsewhere: true });
        expect(keys(rankForHome([far, items[0]], { city: 'Bengaluru', now: NOW }))).toEqual(['laughs', 'far-rock']);
    });
});

describe('Featured on Home', () => {
    const near = [1, 2, 3, 4].map(n => show(`rock${n}`, { genre: 'Rock and metal', elsewhere: true, image: 'x' }));
    const pinned = show('pinned', { genre: 'Festival', elsewhere: true, featured: true, image: 'x', when: new Date(NOW + 40 * DAY) });
    const trip = (key) => show(key, { kind: 'trips', city: 'Delhi', ours: true, image: 'x' });
    const shelves = (items) => showShelves({ items: items.map(i => ({ ...i, to: `/shows/${i.key}` })), city: 'Bengaluru', now: NOW });

    it('leads with a pinned concert, and never makes a row of one', () => {
        const s = shelves([...near, pinned, trip('trip')]);
        expect(keys(s.ranked)).toEqual(['pinned', 'rock1', 'rock2', 'rock3', 'rock4', 'trip']);
        expect(s.featured).toEqual([]);
    });

    it('has its own row from two up, our concert leads over a pinned one, and nothing shows twice', () => {
        const s = shelves([...near, pinned, trip('a'), show('paid', { genre: 'Pop', elsewhere: true, promoted: true, image: 'x' }), show('ours', { ours: true, image: 'x' })]);
        expect(s.ranked[0].item.key).toBe('ours');
        expect(s.featured.map(i => i.key)).toEqual(['paid', 'pinned', 'a']);
        const all = [...keys(s.ranked), ...s.featured.map(i => i.key)];
        expect(new Set(all).size).toBe(all.length);
    });

    it('doesn’t lead with a pinned show in another city', () => {
        expect(shelves([...near, { ...pinned, city: 'Delhi' }]).ranked[0].item.key).toBe('rock1');
    });
});

describe('the rows under the lead', () => {
    const on = (key, days, extra = {}) => show(key, { to: `/shows/${key}`, image: 'x', elsewhere: true, when: new Date(NOW + days * DAY), ...extra });
    const rows = (items, taste = {}) => {
        const shelves = showShelves({ items, taste, city: 'Bengaluru', now: NOW });
        const lead = leadFor({ ...shelves, now: new Date(NOW) });
        return { lead, ...rowsBelow({ items, ...shelves, lead, taste, city: 'Bengaluru', now: NOW }) };
    };
    const items = [
        on('pin-techno', 20, { genre: 'Techno', featured: true }), on('pin-pop', 5, { genre: 'Pop', featured: true }),
        on('pin-far', 12, { genre: 'Techno', featured: true, city: 'Delhi' }),
        on('techno-late', 30, { genre: 'Techno' }), on('techno-soon', 9, { genre: 'Techno' }),
        ...[8, 3, 6, 2, 7, 4, 11, 10].map(n => on(`rock${n}`, n, { genre: 'Rock and metal' })), on('laughs', 1, { genre: 'Comedy' }),
        on('trip', 60, { kind: 'trips', ours: true, elsewhere: false }),
    ];

    it('puts matches first by date, featured ones that fit included, then the rest by date', () => {
        const r = rows(items, tasteFrom({ picks: { types: ['Techno'] }, now: NOW }));
        expect(r.lead.pool.map(x => x.item.key)).toEqual(expect.arrayContaining(['pin-techno', 'pin-pop', 'pin-far', 'trip']));
        expect(keys(r.forYou).slice(0, 4)).toEqual(['techno-soon', 'pin-far', 'pin-techno', 'techno-late']);
        expect(keys(r.forYou)).toHaveLength(6);
        expect(keys(r.forYou)).not.toContain('pin-pop');
        const tail = r.forYou.slice(4).map(x => x.item.when.getTime());
        expect(tail).toEqual([...tail].sort((a, b) => a - b));
    });

    it('leaves featured ones to the lead when nobody’s taste is known', () => {
        expect(rows(items).forYou.some(x => x.item.featured || x.item.ours)).toBe(false);
    });

    it('puts every featured one in the row when a ticket leads', () => {
        const shelves = showShelves({ items, city: 'Bengaluru', now: NOW });
        const r = rowsBelow({ items, ...shelves, lead: { kind: 'ticket', row: {} }, city: 'Bengaluru', now: NOW });
        expect(new Set(r.featured.map(i => i.key))).toEqual(new Set(['pin-techno', 'pin-pop', 'pin-far', 'trip']));
        expect(r.comingUp.some(i => r.featured.includes(i))).toBe(false);
        expect(r.forYou.some(x => r.featured.includes(x.item))).toBe(false);
    });

    it('runs Coming up by date, the soonest first, and repeats nothing in it', () => {
        const r = rows(items);
        const left = items.filter(i => !i.featured && !i.ours && !r.forYou.some(x => x.item === i)).sort((a, b) => a.when - b.when);
        expect(r.comingUp).toEqual(left.slice(0, 4));
        expect(r.comingUp[0].key).toBe('laughs');
    });
});

describe('what Home leads with', () => {
    const now = new Date('2027-01-05T10:00:00');
    const at = (n) => new Date(2027, 0, 5 + n);
    const ticket = (days, status = 'issued') => ({ key: `t${days}`, title: 'Gig', days, when: at(days), pass: { ref: 'A', status, event: {} } });
    const task = (turn, due) => ({ key: turn, turn, due, campaign: { id: turn }, title: turn });
    const ranked = [1, 2, 3, 4, 5, 6].map(n => ({ item: show(`s${n}`) }));

    it('is a ticket for today or tomorrow, then a task that’s pressing, then the best shows', () => {
        const campaigns = [task('post', at(1))];
        expect(leadFor({ tickets: [ticket(1)], campaigns, ranked, now })).toMatchObject({ kind: 'ticket' });
        expect(leadFor({ tickets: [ticket(0, 'checked_in'), ticket(4)], campaigns, ranked, now })).toMatchObject({ kind: 'task', row: { dueIn: 1 } });
        expect(leadFor({ tickets: [ticket(4)], campaigns: [task('post', at(6)), task('applied', null)], ranked, now }).pool).toHaveLength(3);
        expect(leadFor({ campaigns: [task('fix', null)], ranked, now })).toMatchObject({ kind: 'task', row: { dueIn: null } });
        // Too few to share with the row below: just the one.
        expect(leadFor({ ranked: ranked.slice(0, 4), now }).pool).toHaveLength(1);
        expect(leadFor({ now })).toBe(null);
    });

    it('keeps the rest of our own shows in the row below, and goes through others in the lead', () => {
        const mixed = [...[1, 2, 3].map(n => ({ item: show(`ours${n}`, { ours: true }) })), ...[1, 2, 3].map(n => ({ item: show(`other${n}`) }))];
        expect(leadFor({ ranked: mixed, now }).pool.map(r => r.item.key)).toEqual(['ours1', 'other1', 'other2']);
    });

    it('goes through every featured show in the lead, ours or a pinned concert first', () => {
        const items = [show('plain', { image: 'x' }), ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => show(`pin${n}`, { image: 'x', featured: true })), show('bare', { ours: true }), show('trip', { kind: 'trips', image: 'x', ours: true })].map(i => ({ ...i, to: '/x' }));
        const { spotlight, ranked } = showShelves({ items, city: 'Bengaluru', now: NOW });
        const { kind, pool } = leadFor({ ranked, spotlight, now });
        expect(kind).toBe('show');
        expect(new Set(pool.map(r => r.item.key))).toEqual(new Set(items.slice(1).map(i => i.key)));
        expect(pool).toHaveLength(10);
        expect(leadFor({ ranked, spotlight: spotlight.slice(0, 1), now }).pool[0]).toBe(ranked[0]);
    });

    it('lays out seven days: yours, what’s due, and how many are on, a festival on each of its days', () => {
        const week = weekDays({ tickets: [ticket(2)], campaigns: [task('post', at(3)), task('wait', at(4))], items: [show('a', { when: at(0), until: at(1) }), show('b', { when: at(1) }), show('c', { when: at(9) })], now });
        expect(week).toHaveLength(7);
        expect(week.map(d => d.count)).toEqual([1, 2, 0, 0, 0, 0, 0]);
        expect(week.map(d => Boolean(d.mine))).toEqual([false, false, true, false, false, false, false]);
        expect(week.map(d => d.due?.key || null)).toEqual([null, null, null, 'post', null, null, null]);
    });
});

describe('Your move', () => {
    const now = new Date('2027-01-05T10:00:00');
    const trip = (ref, booking) => ({ ref, title: ref, booking: { balance: 0, dueDate: '2027-01-20', needsPay: false, needsDetails: false, ...booking } });
    it('lists what waits on you, most pressing first, and leaves out what already leads', () => {
        const row = (key, turn, extra = {}) => ({ key, turn, title: key, tasks: 1, due: null, campaign: { id: key }, ...extra });
        const campaigns = [row('send', 'post'), row('redo', 'fix'), row('lead', 'fix'), row('wait', 'wait', { payoutLink: 'tok' }), row('applied', 'applied')];
        const moves = movesFor({
            trips: [trip('A', { needsDetails: true }), trip('B', { needsPay: true, needsDetails: true, balance: 500 }), trip('C', { needsPay: true, balance: 900, dueDate: '2027-01-02' }), trip('D', {})],
            campaigns, lead: { kind: 'task', row: { key: 'lead' } }, needsCity: true, needsGender: true, now,
        });
        expect(moves.map(m => m.key)).toEqual(['pay:C', 'pay:B', 'redo', 'send', 'payout:wait', 'who:A', 'city', 'about']);
        expect(moves[0]).toMatchObject({ amount: 900, late: true, path: '/p/C' });
        expect(moves[1]).toMatchObject({ late: false, inDays: 15 });
        expect(moves[4].path).toBe('/pay/tok');
        expect(movesFor({ trips: [trip('D', {})], now })).toEqual([]);
    });
});
