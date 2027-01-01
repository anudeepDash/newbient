import { describe, it, expect } from 'vitest';
import { matchesSearch, dateRange, inRange, pickFeatured, deckItems, groupByStretch } from '../src/app/explore/exploreItems.js';
import { isConcert } from '../src/lib/showListings.js';

const item = (extra = {}) => ({ key: 'k', title: 'Monsoon Indie Nights', venue: 'The Warehouse', city: 'Delhi', kind: 'guestlist', image: 'x.jpg', when: null, ...extra });

describe('Explore items', () => {
    it('plain search finds the telling words in a sentence', () => {
        expect(matchesSearch(item(), 'indie')).toBe(true);
        expect(matchesSearch(item(), 'something free in delhi this weekend')).toBe(true);
        expect(matchesSearch(item(), 'techno in mumbai')).toBe(false);
        expect(matchesSearch(item(), 'something this weekend')).toBe(false);
    });

    it('this weekend is the coming Saturday and Sunday', () => {
        const tue = new Date('2026-12-08T10:00:00');
        const [from, to] = dateRange('weekend', tue);
        expect(from.getDate()).toBe(12);
        expect(to.getDate()).toBe(14);
        expect(inRange(item({ when: new Date('2026-12-13T00:00:00') }), [from, to])).toBe(true);
        expect(inRange(item({ when: new Date('2026-12-14T00:00:00') }), [from, to])).toBe(false);
        const sun = new Date('2026-12-13T10:00:00');
        expect(dateRange('weekend', sun)[0].getDate()).toBe(13);
    });

    it('features promoted, then pinned, then shows on sale, with closed pinned ones after', () => {
        const list = pickFeatured([
            item({ key: 'plain', when: new Date('2026-12-10') }),
            item({ key: 'sale', kind: 'shows', onSale: true, when: new Date('2026-12-20') }),
            item({ key: 'pinned', featured: true, onSale: true, when: new Date('2026-12-25') }),
            item({ key: 'pinned-closed', featured: true, onSale: false, when: new Date('2026-12-09') }),
            item({ key: 'paid', promoted: true, when: new Date('2026-12-30') }),
            item({ key: 'nopic', image: null, promoted: true }),
        ]);
        expect(list.map(i => i.key)).toEqual(['paid', 'pinned', 'sale', 'pinned-closed', 'plain']);
    });

    it('groups a long list by stretch, each thing once, undated last', () => {
        const now = new Date('2026-12-30T10:00:00'); // a Wednesday
        const list = [item({ key: 'open' }), ...Array.from({ length: 45 }, (_, n) => item({ key: `s${n}`, when: new Date(2026, 11, 30 + n) }))];
        const groups = groupByStretch(list, now);
        expect(groups.map(g => g.title)).toEqual(['This week', 'This weekend', 'Next week', 'January', 'February', 'Open now']);
        expect(groups.reduce((sum, g) => sum + g.items.length, 0)).toBe(46);
    });

    it('puts concerts and festivals first in the deck and in each stretch, and tells them from the rest', () => {
        const now = new Date('2026-12-30T10:00:00');
        const at = (key, day, extra) => item({ key, kind: 'shows', onSale: true, elsewhere: true, title: key, when: new Date(2027, 0, day), ...extra });
        const list = [at('comedy', 11, { genre: 'Comedy' }), at('fest', 15, { genre: 'Festival' }), at('trip', 16, { kind: 'trips', elsewhere: false }), at('pop', 20, { genre: 'Pop' })];
        expect(pickFeatured(list).map(i => i.key)).toEqual(['fest', 'pop', 'comedy', 'trip']);
        expect(groupByStretch(list, now)[0].items.map(i => i.key)).toEqual(['fest', 'pop', 'comedy', 'trip']);
        const other = (title, extra) => isConcert(at(title, 11, { genre: 'Other', ...extra }));
        expect([other('An Evening of Poetry & Music'), other('Simple Truth'), other('Crowd work, stand-up')]).toEqual([true, false, false]);
        expect([isConcert(item({ elsewhere: false })), isConcert(item({ category: 'Comedy' })), isConcert(item({ kind: 'giveaway', title: 'Concert tickets' }))]).toEqual([true, false, false]);
    });

    it('shows a featured show in every city, and other far ones only when little is near', () => {
        const at = (key, extra) => item({ key, kind: 'shows', onSale: true, ...extra });
        const near = ['a', 'b', 'c'].map(k => at(k));
        const far = [at('far'), at('far-pinned', { featured: true })];
        expect(deckItems(near, far).map(i => i.key)).toEqual(['far-pinned', 'a', 'b', 'c']);
        expect(deckItems(near.slice(0, 1), far).map(i => i.key)).toEqual(['far-pinned', 'a', 'far']);
    });
});
