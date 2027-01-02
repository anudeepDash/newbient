import { describe, it, expect } from 'vitest';
import { visibleTabs } from '../src/app/modules.js';
import { choiceCards, CARD_DAYS, cardsOpen, pathForPage, picksToAdopt, picksToSave, shownTabs, welcomeDue } from '../src/app/paths/paths.js';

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

    it('keeps the creator and student cards on Home for three days from the first visit', () => {
        const day = 86400000;
        const first = Date.UTC(2027, 0, 2);
        expect(CARD_DAYS).toBe(3);
        expect(cardsOpen(null, first)).toBe(true);
        expect(cardsOpen(first, first)).toBe(true);
        expect(cardsOpen(first, first + 2 * day + 23 * 3600000)).toBe(true);
        expect(cardsOpen(first, first + 3 * day)).toBe(false);
        expect(cardsOpen(first, first + 30 * day)).toBe(false);
    });

    it('plays the welcome film once for a person, and not again', () => {
        const on = true;
        // Not before we know who they are.
        expect(welcomeDue({ on, known: false, seen: false, onAccount: false })).toBe(false);
        // A first visit.
        expect(welcomeDue({ on, known: true, seen: false, onAccount: false })).toBe(true);
        // Seen on this phone.
        expect(welcomeDue({ on, known: true, seen: true, onAccount: false })).toBe(false);
        // A new phone, but their account has seen it.
        expect(welcomeDue({ on, known: true, seen: false, onAccount: true })).toBe(false);
        // The dev-only replay plays it whatever was seen.
        expect(welcomeDue({ on, known: true, seen: true, onAccount: true, replay: true })).toBe(true);
    });

    it('plays nothing while the team has the film switched off, or before the switch is known', () => {
        expect(welcomeDue({ on: false, known: true, seen: false, onAccount: false })).toBe(false);
        expect(welcomeDue({ on: null, known: true, seen: false, onAccount: false })).toBe(false);
        expect(welcomeDue({ on: false, known: true, seen: false, onAccount: false, replay: true })).toBe(false);
        // Turned on later: someone who hasn't seen it gets it then.
        expect(welcomeDue({ on: true, known: true, seen: false, onAccount: false })).toBe(true);
    });

    it('only ever adds picked tabs between a phone and the account', () => {
        expect(picksToSave({ creator: true }, {})).toEqual(['creator']);
        expect(picksToSave({ creator: true, campus: true }, { creator: true })).toEqual(['campus']);
        expect(picksToSave({ creator: false }, { creator: true })).toEqual([]);
        expect(picksToAdopt({}, { campus: true })).toEqual(['campus']);
        expect(picksToAdopt({ campus: true }, { campus: true })).toEqual([]);
        expect(picksToAdopt({ creator: true }, {})).toEqual([]);
    });

    it('always offers creator and student, ticked for what someone already is', () => {
        expect(choiceCards({})).toEqual([{ id: 'creator', held: false }, { id: 'campus', held: false }]);
        // A creator still sees the student card, and the other way round.
        expect(choiceCards({ isCreator: true })).toEqual([{ id: 'creator', held: true }, { id: 'campus', held: false }]);
        expect(choiceCards({ isStudent: true })).toEqual([{ id: 'creator', held: false }, { id: 'campus', held: true }]);
        // Both: nobody is left with the shows card alone.
        expect(choiceCards({ isCreator: true, isStudent: true })).toEqual([{ id: 'creator', held: true }, { id: 'campus', held: true }]);
        // Campus not launched: no student card at all.
        expect(choiceCards({ isCreator: true, campus: false })).toEqual([{ id: 'creator', held: true }]);
    });
});
