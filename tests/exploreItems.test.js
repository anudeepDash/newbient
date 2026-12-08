import { describe, it, expect } from 'vitest';
import { matchesSearch, dateRange, inRange, pickFeatured } from '../src/app/explore/exploreItems.js';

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

    it('features promoted, then pinned, then shows on sale', () => {
        const list = pickFeatured([
            item({ key: 'plain', when: new Date('2026-12-10') }),
            item({ key: 'sale', kind: 'shows', onSale: true, when: new Date('2026-12-20') }),
            item({ key: 'pinned', featured: true, when: new Date('2026-12-25') }),
            item({ key: 'paid', promoted: true, when: new Date('2026-12-30') }),
            item({ key: 'nopic', image: null, promoted: true }),
        ]);
        expect(list.map(i => i.key)).toEqual(['paid', 'pinned', 'sale', 'plain']);
    });
});
