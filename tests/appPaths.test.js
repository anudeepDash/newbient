import { describe, it, expect } from 'vitest';
import { visibleTabs } from '../src/app/modules.js';
import { pathForPage, shownTabs } from '../src/app/paths/paths.js';

const labels = tabs => tabs.map(t => t.label);
const nobody = () => visibleTabs(() => false);

describe('tabs by who you are', () => {
    it('shows Home, Explore and You to everyone', () => {
        expect(labels(shownTabs(nobody()))).toEqual(['Home', 'Explore', 'You']);
    });

    it('adds Creator and Campus for the people who hold them', () => {
        expect(labels(shownTabs(visibleTabs(c => c === 'creator')))).toEqual(['Home', 'Explore', 'Creator', 'You']);
        expect(labels(shownTabs(visibleTabs(c => c === 'campus')))).toEqual(['Home', 'Explore', 'Campus', 'You']);
        expect(labels(shownTabs(visibleTabs(() => true)))).toEqual(['Home', 'Explore', 'Creator', 'Campus', 'You']);
    });

    it('adds a tab someone picked, and takes it out when they unpick it', () => {
        expect(labels(shownTabs(nobody(), { creator: true }))).toEqual(['Home', 'Explore', 'Creator', 'You']);
        expect(labels(shownTabs(nobody(), { creator: true, campus: true }))).toEqual(['Home', 'Explore', 'Creator', 'Campus', 'You']);
        expect(labels(shownTabs(nobody(), { creator: false }))).toEqual(['Home', 'Explore', 'You']);
    });

    it('keeps the tab of the page you are on, so a shared link has its tab lit', () => {
        expect(labels(shownTabs(nobody(), {}, 'campus'))).toEqual(['Home', 'Explore', 'Campus', 'You']);
    });

    it('counts applying or verifying as picking', () => {
        expect(pathForPage('/creator/apply')).toBe('creator');
        expect(pathForPage('/campus/verify')).toBe('campus');
        expect(pathForPage('/creator')).toBe(null);
        expect(pathForPage('/campus/reach')).toBe(null);
        expect(pathForPage('/')).toBe(null);
    });
});
