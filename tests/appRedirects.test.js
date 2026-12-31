import { describe, it, expect } from 'vitest';
import { legacyAppPath } from '../src/app/redirects.jsx';
import { moduleForPath, visibleTabs } from '../src/app/modules.js';

describe('old links after the 4-tab change', () => {
    it('sends the old lists to Explore', () => {
        expect(legacyAppPath('/community')).toBe('/explore');
        expect(legacyAppPath('/community-join')).toBe('/explore');
        expect(legacyAppPath('/tickets')).toBe('/explore?type=shows');
        expect(legacyAppPath('/forms')).toBe('/explore');
    });

    it('opens what an old share link pointed at', () => {
        expect(legacyAppPath('/community', '?gig=g1')).toBe('/gig/g1');
        expect(legacyAppPath('/community', '?gl=list1')).toBe('/community/g/list1');
        expect(legacyAppPath('/community', '?form=f1')).toBe('/forms/f1');
        expect(legacyAppPath('/tickets', '?event=e1')).toBe('/tickets/e1');
    });

    it('keeps detail pages under the Explore tab', () => {
        expect(moduleForPath('/tickets/e1')?.id).toBe('explore');
        expect(moduleForPath('/community/g/list1')?.id).toBe('explore');
        expect(moduleForPath('/explore')?.id).toBe('explore');
        expect(moduleForPath('/gig/g1')).toBe(null);
    });

    it('shows Home, Explore, Creator and You', () => {
        expect(visibleTabs(() => false).map(t => t.label)).toEqual(['Home', 'Explore', 'Creator', 'Campus', 'You']);
    });
});
