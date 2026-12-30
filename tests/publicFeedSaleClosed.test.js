import { describe, it, expect } from 'vitest';
import { getPublicFeed } from '../api/_lib/publicFeed.js';

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const EVENTS = {
    open: { title: 'Open', date: day(10), isTicketed: true },
    ended: { title: 'Ended', date: day(11), isTicketed: true, salesEnd: day(-2) },
    paused: { title: 'Paused', date: day(12), isTicketed: true, salesPaused: true },
};
const db = {
    collection: (name) => ({
        limit: () => ({ get: async () => ({ docs: name === 'upcoming_events' ? Object.entries(EVENTS).map(([id, d]) => ({ id, data: () => d })) : [] }) }),
        doc: () => ({ get: async () => ({ exists: false }) }),
    }),
};

describe('public feed: sales that are over', () => {
    it('marks ended and paused sales, so newbi.live can leave them out', async () => {
        const { events } = await getPublicFeed(db);
        expect(Object.fromEntries(events.map((e) => [e.id, Boolean(e.saleClosed)]))).toEqual({ open: false, ended: true, paused: true });
    });
});
