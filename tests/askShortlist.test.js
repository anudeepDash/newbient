import { describe, it, expect } from 'vitest';
import { carryOn, readAsk, readBudget, readCity, readDays, readPeople } from '../src/app/ask/readAsk.js';
import { shortlist, toAskItem } from '../src/app/ask/shortlist.js';
import { completeAnswer, detailText, earlierOf, localAnswer, planOf, versusOf } from '../src/app/ask/localAnswer.js';
import { icsOf } from '../src/app/ask/askCalendar.js';
import { packTurns, unpackTurns } from '../src/app/ask/askStore.js';
import { t } from '../src/i18n/index.js';

// Saturday 2 January 2027, mid-afternoon.
const NOW = new Date(2027, 0, 2, 15, 0, 0);
const day = (iso) => new Date(`${iso}T00:00:00`);
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const read = (text) => readAsk(text, { now: NOW });

const show = (key, title, date, extra = {}) => ({ key, kind: 'shows', title, when: day(date), city: 'Mumbai', venue: 'antiSOCIAL', timeLabel: '8:00 PM', price: 799, free: false, onSale: true, to: `/shows/${key}`, ...extra });
const THINGS = [
    show('listing:rock', 'aswekeepsearching live', '2027-01-03', { genre: 'Indie', lineup: ['aswekeepsearching'], price: 750 }),
    show('show:party', 'Back To School 90s Dance Party', '2027-01-02', { ours: true, price: 999, timeLabel: '9:00 PM' }),
    show('listing:techno', 'Dauwd', '2027-01-08', { genre: 'Techno', price: 499 }),
    show('listing:comedy', 'Azeem Banatwalla: Duos', '2027-01-02', { genre: 'Comedy', price: 799, timeLabel: '4:00 PM', venue: 'Khar Comedy Club' }),
    show('listing:big', 'Lollapalooza India 2027', '2027-01-23', { genre: 'Festival', price: 5999, featured: true }),
    show('listing:pune', 'Prateek Kuhad in Pune', '2027-01-03', { city: 'Pune', genre: 'Indie', price: 1499 }),
    show('listing:free', 'Sunday open mic', '2027-01-03', { genre: 'Comedy', price: null, free: true }),
    { key: 'show:trip', kind: 'trips', title: 'Manali × Kasol girls trip', when: day('2027-01-08'), city: 'Delhi', price: 6499, priceLabel: 'Book with ₹2,000', ours: true, onSale: true, to: '/tickets/trip' },
    { key: 'campaign:c1', kind: 'campaign', title: 'Dhanda Nyoliwala India Tour', when: null, reward: '2 event passes', note: 'You get: 2 event passes', ours: true, open: true, rank: 3, fit: 3, to: '/c/c1' },
    { key: 'task:t1', kind: 'task', title: 'Share Nightshift in class', when: null, points: 40, gets: '+40 NB points', ours: true, open: true, to: '/campus?task=t1' },
];
const keys = (short) => short.list.slice(0, short.answers).map(e => e.thing.key);
const pick = (text, opts = {}) => shortlist(THINGS, read(text), { city: 'Mumbai', now: NOW, ...opts });

describe('Ask Newbi: reading the days in a question', () => {
    const days = (text) => { const r = readDays(text, NOW); return r ? [ymd(r.range[0]), ymd(r.range[1]), r.words] : null; };
    it('knows the weekend, with today in it on a Saturday', () => {
        expect(days('anything this weekend')).toEqual(['2027-01-02', '2027-01-04', 'this weekend']);
        expect(days('next weekend plans')).toEqual(['2027-01-09', '2027-01-11', 'next weekend']);
    });
    it('knows today, tonight, tomorrow and the day after, in Hinglish too', () => {
        expect(days('kuch aaj raat')).toEqual(['2027-01-02', '2027-01-03', 'tonight']);
        expect(days('kal kya hai')).toEqual(['2027-01-03', '2027-01-04', 'tomorrow']);
        expect(days('parso free hu')).toEqual(['2027-01-04', '2027-01-05', 'the day after tomorrow']);
    });
    it('knows a named day and a named month', () => {
        expect(days('friday night')).toEqual(['2027-01-08', '2027-01-09', 'on Friday']);
        expect(days('only saturday?')).toEqual(['2027-01-02', '2027-01-03', 'on Saturday']);
        expect(days('next saturday')).toEqual(['2027-01-09', '2027-01-10', 'on Saturday']);
        expect(days('shows in feb')).toEqual(['2027-02-01', '2027-03-01', 'in February']);
        expect(days('something in january')).toEqual(['2027-01-02', '2027-02-01', 'in January']);
    });
    it('makes nothing of a question with no day in it', () => {
        expect(days('good comedy shows')).toBeNull();
        expect(days('may i know what is on')).toBeNull();
    });
});

describe('Ask Newbi: reading money, city and what it is about', () => {
    it('reads a budget however it is said', () => {
        expect(readBudget('under 1000')).toBe(1000);
        expect(readBudget('below ₹1,500 please')).toBe(1500);
        expect(readBudget('2k ke andar')).toBe(2000);
        expect(readBudget('500 tak')).toBe(500);
        expect(readBudget('shows on 26 jan')).toBeNull();
    });
    it('reads a city by any of its names', () => {
        expect(readCity('gigs in bangalore')).toBe('Bengaluru');
        expect(readCity('kuch pune mein')).toBe('Pune');
        expect(readCity('new delhi this week')).toBe('Delhi');
        expect(readCity('something fun')).toBeNull();
    });
    it('tells a question about their own things from one to look up', () => {
        expect(read('what’s pending for me?').about).toBe('brief');
        expect(read('any deadlines this week').about).toBe('brief');
        expect(read('show my tickets').about).toBe('brief');
        expect(read('what do you know about me').about).toBe('knows');
        expect(read('how do i earn more points').about).toBe('points');
        expect(read('tickets for techno this weekend').about).toBe('find');
        expect(read('how do i get paid').about).toBe('find');
        expect(read('Change what I like').about).toBe('tune');
        expect(read('i like techno, what is on').about).toBe('find');
    });
    it('knows a question about squads or I’m going from a search that only mentions friends', () => {
        expect(read('how do squads work?').about).toBe('squads');
        expect(read('squads').about).toBe('squads');
        expect(read('how can i go with my friends').about).toBe('squads');
        expect(read('what does i’m going do').about).toBe('going');
        expect(read('how do i get a reminder').about).toBe('going');
        expect(read('a trip with my girls').about).toBe('find');
        expect(read('something for me and 4 friends on saturday').about).toBe('find');
        expect(read('shows my squad would love this weekend in pune').about).toBe('find');
        expect(localAnswer(t, { ask: read('how do squads work?'), short: { list: [], answers: 0 } }).layout).toBe('squads');
    });
    it('hears who to follow, and doesn’t mistake a search for it', () => {
        expect(read('tell me when prateek kuhad announces a show')).toMatchObject({ about: 'follow', followName: 'prateek kuhad' });
        expect(read('Let me know when Diljit is coming to Mumbai')).toMatchObject({ about: 'follow', followName: 'diljit' });
        expect(read('follow antiSOCIAL')).toMatchObject({ about: 'follow', followName: 'antisocial' });
        expect(read('who do i follow?').about).toBe('knows');
        expect(read('let me know what is on this weekend').about).toBe('find');
        expect(read('tell me about lollapalooza').about).toBe('find');
    });
    it('puts a show by someone they follow first, and says so', () => {
        const things = THINGS.map(x => (x.key === 'listing:techno' ? { ...x, followed: 'Dauwd' } : x));
        const short = shortlist(things, read('shows near me'), { city: 'Mumbai', now: NOW });
        expect(short.list[0]).toMatchObject({ fit: 3, reason: { tag: 'follow:Dauwd', why: 'follows' } });
        expect(short.list[0].thing.key).toBe('listing:techno');
    });
    it('reads the kind, the mood and the ask to plan or compare', () => {
        expect(read('any campaigns for me').kinds).toEqual(['campaign']);
        expect(read('a trip with my girls').kinds).toEqual(['trips']);
        expect(read('something loud under 1000')).toMatchObject({ moods: ['loud'], budget: 1000 });
        expect(read('plan my weekend').plan).toBe(true);
        expect(read('compare the top two').compare).toBe(true);
        expect(read('free comedy tonight')).toMatchObject({ free: true, types: ['Comedy'] });
    });
    it('keeps what the last question set, for a follow-up', () => {
        const first = read('something loud this weekend under 1000');
        const next = carryOn(first, read('only saturday?'));
        expect(next).toMatchObject({ follow: true, budget: 1000, moods: ['loud'], rangeWords: 'on Saturday' });
        // A new subject starts again.
        expect(carryOn(first, read('any campaigns for me in pune')).follow).toBeUndefined();
    });
});

describe('Ask Newbi: who is going, when in the day, and questions about one show', () => {
    it('counts the people, however it is said', () => {
        expect(readPeople('something for 4 this saturday')).toBe(4);
        expect(readPeople('me and 3 friends want comedy')).toBe(4);
        expect(readPeople('six of us, loud')).toBe(6);
        expect(readPeople('a date night idea')).toBe(2);
        expect(readPeople('going solo tonight')).toBe(1);
        expect(readPeople('shows for 500 rupees')).toBeNull();
        expect(readPeople('what is on')).toBeNull();
    });
    it('splits a budget that is for everyone', () => {
        expect(read('4 of us, 4000 total, saturday')).toMatchObject({ people: 4, budget: 1000 });
        expect(read('4 of us under 1000')).toMatchObject({ people: 4, budget: 1000 });
    });
    it('reads an occasion as a mood, and the part of the day', () => {
        expect(read('my birthday is on saturday').moods).toContain('dance');
        expect(read('team outing next week').moods).toContain('funny');
        expect(read('something late night').time).toBe('late');
        expect(read('an afternoon thing on sunday').time).toBe('day');
    });
    it('answers a question about a named show from its listing, and says what the listing doesn’t', () => {
        const big = { ...THINGS[4], gates: '12:00 PM', lineup: ['Olivia Dean', 'Limp Bizkit'], priceTo: 15999, venue: 'Mahalaxmi Race Course' };
        const things = [...THINGS.filter(x => x.key !== 'listing:big'), big];
        const ask = read('what time do gates open for lollapalooza');
        const a = localAnswer(t, { ask, short: shortlist(things, ask, { city: 'Mumbai', now: NOW }) });
        expect(a).toMatchObject({ layout: 'detail', lead: 'About', word: 'Lollapalooza India 2027' });
        expect(a.cards.map(c => c.thing.key)).toEqual(['listing:big']);
        expect(a.text).toContain('Gates open at 12:00 PM.');
        expect(detailText(t, big, ['who', 'price'])).toBe('On the bill: Olivia Dean, Limp Bizkit. Tickets run from ₹5,999 to ₹15,999.');
        expect(detailText(t, THINGS[0], ['gates', 'age'])).toBe('The listing doesn’t say when gates open. The listing doesn’t give an age limit.');
    });
    it('leaves a show that is well under way out of "tonight", unless it was asked for by name', () => {
        const late = new Date(2027, 0, 2, 19, 0, 0);
        const tonight = shortlist(THINGS, readAsk('anything on tonight', { now: late }), { city: 'Mumbai', now: late });
        expect(keys(tonight)).toContain('show:party');
        expect(keys(tonight)).not.toContain('listing:comedy');
        const named = shortlist(THINGS, readAsk('azeem banatwalla duos', { now: late }), { city: 'Mumbai', now: late });
        expect(keys(named)[0]).toBe('listing:comedy');
    });
    it('keeps to the part of the day asked for', () => {
        const got = keys(pick('something this weekend in the afternoon'));
        expect(got).toContain('listing:comedy');
        expect(got).not.toContain('show:party');
    });
    it('picks one for "surprise me", outside their usual when it can', () => {
        const ask = read('surprise me');
        const short = shortlist(THINGS, ask, { city: 'Mumbai', now: NOW, taste: { 'type:Indie': { weight: 5, why: 'picked', top: 3 } } });
        const a = localAnswer(t, { ask, short });
        expect(a).toMatchObject({ layout: 'picks', lead: 'Try', word: 'this one' });
        expect(a.cards).toHaveLength(3);
        expect(a.cards[0].thing.genre).not.toBe('Indie');
    });
    it('starts again for "surprise me", whatever came before', () => {
        expect(carryOn(read('comedy on saturday under 500'), read('surprise me')).follow).toBeUndefined();
    });
    it('shows something else for "something different"', () => {
        const first = read('comedy this weekend');
        const next = carryOn(first, read('something different'));
        expect(next).toMatchObject({ follow: true, fresh: true, types: ['Comedy'] });
        const got = keys(shortlist(THINGS, next, { city: 'Mumbai', now: NOW, shown: ['listing:comedy'], hide: ['listing:comedy'] }));
        expect(got).toEqual(['listing:free']);
    });
    it('writes a plan as a calendar file, in India’s time', () => {
        const ics = icsOf([THINGS[0], { ...THINGS[6], timeLabel: null }], { now: new Date('2027-01-02T10:00:00Z') });
        expect(ics).toContain('BEGIN:VCALENDAR');
        expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
        expect(ics).toContain('DTSTART;TZID=Asia/Kolkata:20270103T200000');
        expect(ics).toContain('DTEND;TZID=Asia/Kolkata:20270103T230000');
        expect(ics).toContain('SUMMARY:aswekeepsearching live');
        // No start time: an all-day entry.
        expect(ics).toContain('DTSTART;VALUE=DATE:20270103');
        expect(icsOf([{ key: 'x', title: 'No date' }])).toBe('');
    });
});

describe('Ask Newbi: picking the chat up again', () => {
    const ask = read('something loud this weekend');
    const turns = [
        { id: 't1', q: 'something loud this weekend', answer: { layout: 'picks', lead: 'Loud', word: 'this weekend', text: 'Two.', by: 'ai', via: 'vercel', next: ['Only Saturday?'], ask, cards: [{ thing: THINGS[1], why: 'A dance floor', me: null }, { thing: THINGS[0], why: '', me: { tag: 'type:Indie', why: 'picked' } }] } },
        { id: 't2', q: 'compare them', answer: { layout: 'compare', lead: 'Two', word: 'ways', text: '', by: 'app', next: [], ask, cards: [{ thing: THINGS[1], why: '' }, { thing: THINGS[0], why: '' }] } },
        { id: 't3', q: 'what’s pending', answer: { layout: 'brief', cards: [], next: [], by: 'app', ask: read('what’s pending for me') } },
        { id: 't4', q: 'still thinking', answer: null },
    ];
    it('keeps the words and each card as its key, never the card’s facts', () => {
        const kept = packTurns(turns);
        expect(kept).toHaveLength(3);
        expect(kept[0].answer.cards).toEqual([{ key: 'show:party', why: 'A dance floor', me: null }, { key: 'listing:rock', why: '', me: { tag: 'type:Indie', why: 'picked' } }]);
        const text = JSON.stringify(kept);
        expect(text).not.toContain('antiSOCIAL');
        expect(JSON.parse(text)[0].answer.ask.range).toEqual(ask.range.map(d => d.toISOString()));
    });
    it('comes back from what is listed now, without the shows that have gone', () => {
        const kept = JSON.parse(JSON.stringify(packTurns(turns)));
        const back = unpackTurns(kept, THINGS.filter(x => x.key !== 'listing:rock'));
        expect(back.map(x => x.q)).toEqual(['something loud this weekend', 'compare them', 'what’s pending']);
        expect(back[0].answer.cards.map(c => c.thing.title)).toEqual(['Back To School 90s Dance Party']);
        // A comparison with one side gone is shown as a plain pick.
        expect(back[1].answer.layout).toBe('picks');
        expect(back[2].answer.layout).toBe('brief');
        expect(back[0].answer.ask.range[0]).toBeInstanceOf(Date);
        // With nothing left to show, the turn is dropped.
        expect(unpackTurns(kept, []).map(x => x.q)).toEqual(['what’s pending']);
    });
});

describe('Ask Newbi: the short list', () => {
    it('keeps to the days and the city asked, with ours first among what fits', () => {
        const short = pick('what’s on this weekend');
        expect(short.relaxed).toBeNull();
        expect(keys(short)[0]).toBe('show:party');
        expect(keys(short)).toEqual(expect.arrayContaining(['listing:rock', 'listing:comedy', 'listing:free']));
        expect(keys(short)).not.toContain('listing:techno');
        expect(keys(short)).not.toContain('listing:pune');
        expect(keys(short)).not.toContain('campaign:c1');
    });
    it('never answers with something over the budget', () => {
        const got = keys(pick('anything under 800'));
        expect(got).toEqual(expect.arrayContaining(['listing:rock', 'listing:techno', 'listing:comedy', 'listing:free']));
        expect(got).not.toContain('show:party');
        expect(got).not.toContain('listing:big');
    });
    it('takes a mood as part of the question: a comedy club isn’t loud', () => {
        const got = keys(pick('something loud this weekend under 1000'));
        expect(got).toEqual(expect.arrayContaining(['show:party']));
        expect(got).not.toContain('listing:comedy');
        expect(got).not.toContain('listing:free');
    });
    it('answers free with free things only', () => {
        expect(keys(pick('something free'))).toEqual(['listing:free']);
    });
    it('puts what they like ahead of the rest, and says why', () => {
        const short = pick('shows near me', { taste: { 'type:Techno': { weight: 5, why: 'picked', top: 3 } } });
        const techno = short.list.find(e => e.thing.key === 'listing:techno');
        expect(techno).toMatchObject({ fit: 3, reason: { tag: 'type:Techno', why: 'picked' } });
        expect(short.list.indexOf(techno)).toBeLessThan(short.list.findIndex(e => e.thing.key === 'listing:comedy'));
    });
    it('finds a named act wherever they are on the bill, whatever their taste', () => {
        expect(keys(pick('aswekeepsearching'))[0]).toBe('listing:rock');
        const comedyFan = { 'type:Comedy': { weight: 5, why: 'picked', top: 3 } };
        expect(keys(pick('who is playing lollapalooza', { taste: comedyFan }))[0]).toBe('listing:big');
    });
    it('goes to another city only when there is nothing near, and says so', () => {
        const short = pick('indie in pune this weekend');
        expect(keys(short)).toEqual(['listing:pune']);
        const none = shortlist(THINGS, read('techno in chennai'), { now: NOW });
        expect(none.relaxed).toBe('city');
        expect(keys(none)).toEqual(['listing:techno']);
    });
    it('leaves out a show they hold a ticket for, unless they ask for it by name', () => {
        const things = THINGS.map(x => (x.key === 'show:party' ? { ...x, held: true } : x));
        expect(keys(shortlist(things, read('what’s on this weekend'), { city: 'Mumbai', now: NOW }))).not.toContain('show:party');
        const named = shortlist(things, read('back to school dance party'), { city: 'Mumbai', now: NOW });
        expect(keys(named)[0]).toBe('show:party');
        expect(localAnswer(t, { ask: read('back to school dance party'), short: named }).cards[0].why).toBe('You already have a ticket');
    });
    it('finds a show asked for by name in another city, but keeps to a city they named', () => {
        expect(keys(pick('prateek kuhad'))[0]).toBe('listing:pune');
        expect(keys(shortlist(THINGS, read('prateek kuhad in mumbai'), { city: 'Mumbai', now: NOW }))).not.toContain('listing:pune');
    });
    it('says so when a name they typed isn’t on Newbi', () => {
        const ask = read('zakir khan');
        const a = localAnswer(t, { ask, short: shortlist(THINGS, ask, { city: 'Mumbai', now: NOW }) });
        expect(a).toMatchObject({ lead: 'Nothing called', word: 'zakir khan' });
        expect(a.cards.length).toBeGreaterThan(0);
    });
    it('gives campaigns when they are asked for, and adds them to a creator’s list for the AI either way', () => {
        expect(keys(pick('any campaigns for me'))).toEqual(['campaign:c1']);
        const creator = pick('what’s on this weekend', { roles: ['creator'] });
        expect(creator.list.map(e => e.thing.key)).toContain('campaign:c1');
        expect(keys(creator)).not.toContain('campaign:c1');
        expect(pick('what’s on this weekend').list.map(e => e.thing.key)).not.toContain('campaign:c1');
    });
    it('gives a student their Campus things', () => {
        expect(keys(pick('campus tasks', { roles: ['student'] }))).toEqual(['task:t1']);
    });
    it('gives trips when a trip is asked for, whatever the city', () => {
        expect(keys(pick('a trip this month'))).toEqual(['show:trip']);
    });
    it('sends the AI public facts and how well each suits them, nothing else', () => {
        const short = pick('what’s on this weekend');
        const sent = toAskItem(short.list[0]);
        expect(Object.keys(sent).sort()).toEqual(['city', 'date', 'endDate', 'featured', 'fit', 'free', 'key', 'kind', 'lineup', 'note', 'open', 'ours', 'price', 'time', 'title', 'type', 'venue']);
        expect(sent).toMatchObject({ key: 'show:party', date: '2027-01-02', ours: true, price: 999 });
    });
});

describe('Ask Newbi: the app’s own answer', () => {
    const answer = (text, opts) => { const ask = read(text); const short = shortlist(THINGS, ask, { city: 'Mumbai', now: NOW, ...opts }); return { ask, short, answer: localAnswer(t, { ask, short }) }; };
    it('leads with the budget and says how far under each one is', () => {
        const { answer: a } = answer('something loud under 1000');
        expect(a).toMatchObject({ layout: 'picks', lead: 'Loud, and under', word: '₹1,000', by: 'app' });
        expect(a.cards.find(c => c.thing.key === 'listing:techno').why).toBe('₹501 under your budget');
        expect(a.next).toHaveLength(2);
    });
    it('says so plainly when nothing fits', () => {
        const ask = read('opera in shillong tonight under 50');
        const a = localAnswer(t, { ask, short: shortlist([], ask, { now: NOW }) });
        expect(a.cards).toEqual([]);
        expect(a.word).toBe('that yet');
    });
    it('says when it had to look in another city', () => {
        const ask = read('techno in chennai');
        const a = localAnswer(t, { ask, short: shortlist(THINGS, ask, { now: NOW }) });
        expect(a.lead).toBe('Not in Chennai,');
    });
    it('plans a weekend in the order it happens, and adds it up', () => {
        const { answer: a } = answer('plan my weekend');
        expect(a.layout).toBe('plan');
        const plan = planOf(t, a.cards);
        expect(plan.days.map(d => d.key)).toEqual(['2027-01-02', '2027-01-03']);
        expect(plan.days[0].stops.map(s => s.card.thing.key)).toEqual(['listing:comedy', 'show:party']);
        expect(plan.days[0].stops[0]).toMatchObject({ time: '4:00', ap: 'PM', gap: '5 hours to the next one' });
        expect(plan.total).toBe(plan.bill.reduce((sum, b) => sum + (b.amount || 0), 0));
        expect(plan.bill.every(b => b.label)).toBe(true);
        // A plan is for more than one, so it offers to explain squads.
        expect(a.next).toContain('How do squads work?');
    });
    it('compares two and marks the cheaper', () => {
        const { answer: a } = answer('compare shows this weekend');
        expect(a.layout).toBe('compare');
        const rows = versusOf(t, a.cards);
        const from = rows.find(r => r.label === 'From');
        expect(['a', 'b']).toContain(from.best);
    });
    it('answers about their own things without a list at all', () => {
        expect(localAnswer(t, { ask: read('what’s pending for me?'), short: { list: [], answers: 0 } })).toMatchObject({ layout: 'brief', cards: [], by: 'app' });
    });
});

describe('Ask Newbi: the AI’s answer, filled in by the app', () => {
    const ask = read('something loud this weekend');
    const short = shortlist(THINGS, ask, { city: 'Mumbai', now: NOW, taste: { 'type:Indie': { weight: 3, why: 'picked', top: 3 } } });
    it('takes the order and the words from the AI and every fact from the list', () => {
        const a = completeAnswer(t, { layout: 'picks', lead: 'Loud', word: 'this weekend', text: 'Two.', picks: [{ key: 'listing:rock', why: 'A full band' }, { key: 'show:party', why: '' }], next: ['Only Saturday?'] }, { ask, short });
        expect(a.by).toBe('ai');
        expect(a.cards.map(c => c.thing.title)).toEqual(['aswekeepsearching live', 'Back To School 90s Dance Party']);
        expect(a.cards[0]).toMatchObject({ why: 'A full band', me: { tag: 'type:Indie', why: 'picked' } });
        // No reason given: the app's own.
        expect(a.cards[1].why).toBe('Booked right here on Newbi');
        expect(a.next).toEqual(['Only Saturday?']);
    });
    it('drops a key that isn’t on the list, and a layout the cards can’t fill', () => {
        const a = completeAnswer(t, { layout: 'compare', lead: 'Two', word: 'ways', text: 'x', picks: [{ key: 'listing:rock' }, { key: 'listing:nope' }] }, { ask, short });
        expect(a.layout).toBe('picks');
        expect(a.cards).toHaveLength(1);
    });
    it('shows one show for a question about it, with the AI’s answer', () => {
        const a = completeAnswer(t, { layout: 'detail', lead: 'About', word: 'the 90s party', text: 'It starts at 9 PM at antiSOCIAL.', picks: [{ key: 'show:party' }, { key: 'listing:rock' }], by: 'vercel' }, { ask, short });
        expect(a).toMatchObject({ layout: 'detail', by: 'ai', via: 'vercel' });
        expect(a.cards).toHaveLength(1);
    });
    it('is nothing when it chose nothing and said nothing', () => {
        expect(completeAnswer(t, { layout: 'picks', picks: [{ key: 'listing:nope' }], text: '' }, { ask, short })).toBeNull();
        expect(completeAnswer(t, null, { ask, short })).toBeNull();
    });
    it('keeps a words-only answer, and the layouts about the person', () => {
        expect(completeAnswer(t, { layout: 'none', lead: 'Getting', word: 'paid', text: 'Add your payout details on Home.', picks: [] }, { ask, short })).toMatchObject({ layout: 'none', cards: [] });
        expect(completeAnswer(t, { layout: 'brief', picks: [] }, { ask, short }).layout).toBe('brief');
    });
    it('tells the AI what was asked and shown before, not what the app answered about them', () => {
        const turns = [
            { q: 'loud this weekend', answer: { by: 'ai', lead: 'Loud', word: 'this weekend', cards: [{ thing: THINGS[0] }] } },
            { q: 'still thinking', answer: null },
        ];
        expect(earlierOf(turns)).toEqual([{ q: 'loud this weekend', a: 'Loud this weekend', keys: ['listing:rock'] }]);
    });
});
