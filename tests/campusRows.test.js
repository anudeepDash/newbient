import { describe, expect, it } from 'vitest';
import { campusLead, campusMoves, campusOnHome, openTasks, studentShows } from '../src/app/campus/campusRows.js';

const today = '2026-12-31';
const task = (id, extra = {}) => ({ id, ends: '2027-01-20', points: 50, left: null, mine: null, ambassadors: false, ...extra });
const program = (id, extra = {}) => ({ id, open: true, closes: '2027-01-10', mine: null, ...extra });
const show = (key, extra = {}) => ({ key, kind: 'shows', to: `/shows/${key}`, onSale: true, price: 1200, city: 'Delhi', when: new Date('2027-01-20T00:00:00'), ...extra });

describe('what leads Campus', () => {
    const shows = [show('a')];
    const lead = (x) => campusLead({ shows, today, ...x });
    it('goes from what is waiting on you down to a show', () => {
        const tasks = [task('open'), task('soon', { ends: '2027-01-02' }), task('brand', { ambassadors: true }), task('back', { mine: { status: 'again', note: 'x' } })];
        const brands = [{ id: 'b', over: true, ends: '2026-12-30' }];
        const programs = [program('p')];
        const prices = [{ id: 's', left: 3, mine: false }];
        const all = { tasks, brands, programs, prices };
        expect(lead(all)).toMatchObject({ why: 'again', task: { id: 'back' } });
        expect(lead({ ...all, tasks: tasks.slice(0, 3) })).toMatchObject({ why: 'ending', days: 2, task: { id: 'soon' } });
        const calm = [tasks[0], tasks[2]];
        expect(lead({ ...all, tasks: calm }).kind).toBe('certificate');
        expect(lead({ ...all, tasks: calm, brands: [] })).toMatchObject({ why: 'brand', task: { id: 'brand' } });
        expect(lead({ ...all, tasks: [tasks[0]], brands: [] }).kind).toBe('program');
        expect(lead({ tasks: [tasks[0]], prices })).toMatchObject({ why: 'open', task: { id: 'open' } });
        expect(lead({ prices }).kind).toBe('price');
        expect(lead({}).kind).toBe('show');
        expect(campusLead({ today })).toBe(null);
    });
    it('skips what the student can’t act on', () => {
        expect(lead({
            tasks: [task('full', { left: 0 }), task('sent', { mine: { status: 'sent' } }), task('done', { mine: { status: 'done' } })],
            programs: [program('asked', { mine: { status: 'sent' } }), program('shut', { open: false })],
            brands: [{ id: 'old', over: true, ends: '2026-11-01' }, { id: 'now', over: false, ends: '2027-02-01' }],
            prices: [{ id: 'a', left: 0 }, { id: 'b', left: null, mine: true }],
        }).kind).toBe('show');
    });
});

describe('the cards under it', () => {
    it('are never empty, and leave out what leads', () => {
        expect(campusMoves({}).map(m => m.kind)).toEqual(['creator', 'share', 'fest']);
        expect(campusMoves({ isCreator: true }).map(m => m.kind)).toEqual(['share', 'fest']);
        const tasks = [task('a'), task('b')];
        const kinds = campusMoves({ tasks, lead: { kind: 'task', task: tasks[0] } }).map(m => m.key);
        expect(kinds).toEqual(['b', 'creator', 'share', 'fest']);
        expect(campusMoves({ tasks: Array.from({ length: 12 }, (_, i) => task(`t${i}`)) })).toHaveLength(10);
    });
    it('puts what came back first, then what ends soonest', () => {
        expect(openTasks([task('late'), task('early', { ends: '2027-01-05' }), task('back', { ends: '2027-02-01', mine: { status: 'again' } })]).map(x => x.id)).toEqual(['back', 'early', 'late']);
    });
});

describe('shows on Campus', () => {
    it('are only ones listed for students, near them first, and never twice', () => {
        const items = [show('general'), show('mumbai', { campus: true, city: 'Mumbai' }), show('listing:priced', { campus: true }), show('delhi', { campus: true }), show('soldout', { campus: true, onSale: false })];
        expect(studentShows({ items, city: 'Delhi', priced: ['priced'] }).map(i => i.key)).toEqual(['delhi', 'mumbai']);
        expect(studentShows({ items: [show('general')], city: 'Delhi' })).toEqual([]);
    });
});

describe('Campus on Home', () => {
    it('leads only when it can’t wait', () => {
        const calm = campusOnHome({ tasks: [task('a')], programs: [program('p')], today });
        expect(calm.lead).toBe(null);
        expect(calm.moves.map(m => m.kind)).toEqual(['campusTask', 'campusBrand']);
        expect(campusOnHome({ tasks: [task('a', { ends: '2027-01-01' })], today }).lead).toMatchObject({ kind: 'task', why: 'ending' });
        const tonight = campusOnHome({ tasks: [task('a')], programs: [program('p', { closes: today })], today });
        expect(tonight.lead).toMatchObject({ kind: 'program', program: { id: 'p' } });
        expect(tonight.moves.map(m => m.key)).toEqual(['campus:a']);
    });
    it('keeps it to two tasks, their brand’s first, and nothing already sent', () => {
        const tasks = [task('a'), task('b', { ends: '2027-01-05' }), task('c', { ambassadors: true, ends: '2027-02-01' }), task('sent', { mine: { status: 'sent' } })];
        expect(campusOnHome({ tasks, today }).moves.map(m => m.key)).toEqual(['campus:c', 'campus:b']);
        expect(campusOnHome({ programs: [program('p', { mine: { status: 'sent' } })], today })).toEqual({ lead: null, moves: [] });
    });
});
