import { describe, it, expect } from 'vitest';
import { APP_TOURS, APP_TRACKS, nextTour } from '../src/tour/tours/app.js';
import { TEAM_TOURS, TEAM_TRACKS } from '../src/tour/tours/team.js';
import { CLIENT_TOURS } from '../src/tour/tours/client.js';
import { appRoutes } from '../src/app/modules.js';
import { ADMIN_NAV_GROUPS } from '../src/constants/adminNavigation.js';

/*
 * The live tours are plain data (src/tour/tours). These checks keep a tour from sending
 * people to a page that isn't there, or from ending on a step nobody can see.
 */

const SETS = [['app', APP_TOURS, APP_TRACKS], ['team', TEAM_TOURS, TEAM_TRACKS], ['client', CLIENT_TOURS, []]];
const steps = SETS.flatMap(([set, tours]) => Object.values(tours).flatMap(t => t.steps.map((s, i) => ({ at: `${set}/${t.id}/${i + 1}`, ...s }))));

describe('the live tours', () => {
    it('names every tour by its key, and lists each one once', () => {
        for (const [set, tours, tracks] of SETS) {
            for (const [key, tour] of Object.entries(tours)) {
                expect(tour.id, `${set}/${key}`).toBe(key);
                expect(tour.id).toMatch(/^[a-z]+$/);
                expect(tour.steps.length, key).toBeGreaterThanOrEqual(2);
                if (tour.next) expect(tours[tour.next], `${key} → ${tour.next}`).toBeTruthy();
            }
            const listed = tracks.flatMap(t => t.tours);
            if (tracks.length) expect([...listed].sort()).toEqual(Object.keys(tours).sort());
        }
    });

    it('gives every step one green word and a line that fits its card', () => {
        for (const s of steps) {
            expect(s.title.split('*').length, `${s.at}: ${s.title}`).toBe(3);
            expect(s.title.replaceAll('*', '').length, s.at).toBeLessThanOrEqual(48);
            expect(s.body.length, s.at).toBeGreaterThan(10);
            expect(s.body.length, `${s.at}: ${s.body.length}`).toBeLessThanOrEqual(200);
        }
    });

    it('only passes over a step that points at something', () => {
        for (const s of steps) {
            if (s.optional || s.click || s.missing) expect(s.target, s.at).toBeTruthy();
        }
    });

    it('ends every tour on a step that always shows', () => {
        for (const [, tours] of SETS) for (const t of Object.values(tours)) {
            expect(t.steps.some(s => !s.optional), t.id).toBe(true);
        }
    });

    it('starts every tour on a page, except the client dashboard’s', () => {
        for (const [set, tours] of SETS) for (const t of Object.values(tours)) {
            if (set !== 'client') expect(typeof t.steps[0].path, t.id).toBe('string');
        }
    });

    it('sends the app’s tours to pages the app has', () => {
        const paths = new Set(appRoutes().map(r => r.path || ''));
        for (const s of steps.filter(x => x.at.startsWith('app/') && x.path != null)) {
            expect(paths.has(s.path.replace(/^\//, '')), `${s.at}: ${s.path}`).toBe(true);
        }
    });

    it('sends the team’s tours to pages the admin has', () => {
        const pages = new Set(['/admin', ...ADMIN_NAV_GROUPS.flatMap(g => g.items.map(i => i.path))]);
        for (const s of steps.filter(x => x.at.startsWith('team/') && x.path != null)) {
            expect(pages.has(s.path), `${s.at}: ${s.path}`).toBe(true);
        }
    });
});

describe('what the N. offers next', () => {
    const after = (id, creator, campus, ...seen) => nextTour(id, { creator, campus }, new Set(seen));
    it('after the first tour is the part they came for', () => {
        expect(after('basics', null, null)).toBe('home');
        expect(after('basics', 'picked', null)).toBe('join');
        expect(after('basics', 'is', null)).toBe('campaigns');
        expect(after('basics', null, 'picked')).toBe('verify');
        expect(after('basics', null, 'is')).toBe('campustasks');
    });
    it('goes from one part to the other for someone who is both', () => {
        expect(after('join', 'picked', 'picked', 'join')).toBe('verify');
        expect(after('verify', 'picked', 'picked', 'verify')).toBe('join');
        // Both starts seen: deeper into the one just finished, then what's left of the other.
        expect(after('verify', 'picked', 'picked', 'join', 'verify')).toBe('campustasks');
        expect(after('campusmore', 'picked', 'picked', 'join', 'verify', 'campustasks', 'campusmore')).toBe('campaigns');
        expect(after('campusmore', 'is', 'is', 'campustasks', 'campusmore')).toBe('campaigns');
    });
    it('carries on through a part, and ends with the first tour if they skipped it', () => {
        expect(after('join', 'picked', null, 'join')).toBe('campaigns');
        expect(after('grow', 'picked', null, 'grow')).toBe('basics');
        expect(after('grow', 'picked', null, 'grow', 'basics')).toBe(null);
        expect(after('you', null, null, 'you', 'basics')).toBe(null);
    });
});
