import { describe, it, expect } from 'vitest';
import { getPublicFeed } from '../api/_lib/publicFeed.js';
import { FakeFirestore } from './helpers/fakeFirestore.js';

const soon = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const sale = (extra) => ({ title: 'Show', date: soon, isTicketed: true, ...extra });

describe('link-only ticket sales', () => {
    it('stay off the website Upcoming, whatever its switches say', async () => {
        const feed = await getPublicFeed(new FakeFirestore({
            'upcoming_events/open': sale({ title: 'Open' }),
            'upcoming_events/linkonly': sale({ title: 'Link only', listed: false, showOnSite: true, showInApp: true }),
        }));
        expect(feed.events.map(e => e.id)).toEqual(['open']);
        expect(feed.events[0].showInApp).toBe(true);
    });
});
