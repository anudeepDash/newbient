import { describe, it, expect } from 'vitest';
import { getPublicFeed } from '../api/_lib/publicFeed.js';
import { FakeFirestore } from './helpers/fakeFirestore.js';

describe('the welcome film switch', () => {
    it('is off until someone turns it on in the admin', async () => {
        const feed = await getPublicFeed(new FakeFirestore({}));
        expect(feed.settings.showWelcome).toBe(false);
    });

    it('is on only when the setting is exactly true', async () => {
        const on = await getPublicFeed(new FakeFirestore({ 'site_settings/general': { showWelcome: true } }));
        expect(on.settings.showWelcome).toBe(true);
        const off = await getPublicFeed(new FakeFirestore({ 'site_settings/general': { showWelcome: false } }));
        expect(off.settings.showWelcome).toBe(false);
        const odd = await getPublicFeed(new FakeFirestore({ 'site_settings/general': { showWelcome: 'yes' } }));
        expect(odd.settings.showWelcome).toBe(false);
    });
});
