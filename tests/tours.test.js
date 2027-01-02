import { describe, it, expect } from 'vitest';
import { APP_TOURS, TAB_GUIDES } from '../src/tour/tours/app.js';
import { guideIn, readAsk } from '../src/app/ask/readAsk.js';
import { TEAM_TOURS } from '../src/tour/tours/team.js';
import { CLIENT_TOURS } from '../src/tour/tours/client.js';
import { appRoutes } from '../src/app/modules.js';
import { ADMIN_NAV_GROUPS } from '../src/constants/adminNavigation.js';
import { toursToAdopt, toursToSave } from '../src/tour/store.js';
import { GUIDES, guideFor } from '../src/app/guide/tabGuides.js';

/*
 * The live tours are plain data (src/tour/tours). These checks keep them few and short, and
 * keep a tour from sending people to a page that isn't there.
 */

const SETS = [['app', APP_TOURS], ['team', TEAM_TOURS], ['client', CLIENT_TOURS]];
const steps = SETS.flatMap(([set, tours]) => Object.values(tours).flatMap(t => t.steps.map((s, i) => ({ at: `${set}/${t.id}/${i + 1}`, ...s }))));

describe('asking Ask Newbi for a guide', () => {
    const about = (q) => { const a = readAsk(q, { cities: ['Hyderabad'], guides: true }); return a.about === 'guide' ? a.guide : a.about; };
    it('starts the one they mean', () => {
        for (const q of ['Show me around', 'show me around again please', 'give me a tour', 'I’m new here', 'how do I use this app?', 'How does Newbi work', 'tutorial']) expect(about(q), q).toBe('around');
        for (const q of ['How do I apply to a campaign?', 'how to become a creator', 'How do I get into a campaign?', 'how do i send my deliverables']) expect(about(q), q).toBe('creator');
        for (const q of ['How do I verify my college', 'how does campus work']) expect(about(q), q).toBe('campus');
        for (const q of ['How do I book a show?', 'how to buy tickets']) expect(about(q), q).toBe('explore');
        for (const q of ['how do I show my QR', 'how do i change settings']) expect(about(q), q).toBe('you');
    });
    it('leaves searches and their own things alone', () => {
        for (const q of ['show me shows around me', 'Arijit Singh tour', 'hip-hop this weekend', 'how about something cheaper', 'campaigns open for me', 'student price shows', 'tickets under 500', 'How can I find student shows this weekend']) expect(about(q), q).toBe('find');
        expect(about('what’s waiting on me?')).toBe('brief');
        expect(about('my tickets')).toBe('brief');
        expect(about('how do squads work?')).toBe('squads');
        expect(about('how do I earn more points')).toBe('points');
        expect(about('what do you know about me')).toBe('knows');
    });
    it('offers none while the tutorial is switched off', () => {
        for (const q of ['show me around', 'how do I apply to a campaign?']) expect(readAsk(q, { guides: false }).about, q).not.toBe('guide');
    });
    it('only leads to guides that exist', () => {
        for (const q of ['show me around', 'how do I apply to a campaign', 'how does campus work', 'how to book', 'how do i show my qr', 'how does the home page work']) expect(APP_TOURS[guideIn(q)], q).toBeTruthy();
    });
});

describe('the live tours', () => {
    it('are few in the app: the way around and one for each tab', () => {
        expect(Object.keys(APP_TOURS)).toEqual(['around', 'home', 'explore', 'creator', 'campus', 'you']);
        expect(Object.values(TAB_GUIDES).sort()).toEqual(['campus', 'creator', 'explore', 'home', 'you']);
        expect(APP_TOURS.around.steps.length).toBeLessThanOrEqual(10);
        for (const id of Object.values(TAB_GUIDES)) expect(APP_TOURS[id].steps.length, id).toBeLessThanOrEqual(7);
    });

    it('are each named by their key, and lead to one that exists', () => {
        for (const [set, tours] of SETS) for (const [key, tour] of Object.entries(tours)) {
            expect(tour.id, `${set}/${key}`).toBe(key);
            if (tour.next) expect(tours[tour.next], `${key} → ${tour.next}`).toBeTruthy();
        }
    });

    it('say it in one green word and a short line', () => {
        for (const s of steps) {
            expect(s.title.split('*').length, `${s.at}: ${s.title}`).toBe(3);
            expect(s.title.replaceAll('*', '').length, s.at).toBeLessThanOrEqual(48);
            expect(s.body.length, `${s.at}: ${s.body.length}`).toBeLessThanOrEqual(s.at.startsWith('app/') ? 100 : 200);
        }
    });

    it('in the app, always point at something real', () => {
        for (const s of steps.filter(x => x.at.startsWith('app/'))) expect(s.target, s.at).toBeTruthy();
    });

    it('only look inside something a tap opened', () => {
        for (const tour of Object.values(APP_TOURS)) tour.steps.forEach((s, i) => {
            if (s.inside) expect(tour.steps[i - 1].inside || tour.steps[i - 1].click, `${tour.id}/${i + 1}`).toBeTruthy();
        });
    });

    it('pass over only a step that points at something', () => {
        for (const s of steps) if (s.optional || s.click || s.missing) expect(s.target, s.at).toBeTruthy();
    });

    it('send people to pages that exist', () => {
        const paths = new Set(appRoutes().map(r => r.path || ''));
        const pages = new Set(['/admin', ...ADMIN_NAV_GROUPS.flatMap(g => g.items.map(i => i.path))]);
        for (const s of steps.filter(x => x.path != null)) {
            if (s.at.startsWith('app/')) expect(paths.has(s.path.replace(/^\//, '')), `${s.at}: ${s.path}`).toBe(true);
            if (s.at.startsWith('team/')) expect(pages.has(s.path), `${s.at}: ${s.path}`).toBe(true);
        }
    });
});

describe('a tour is offered once to a person, not once a phone', () => {
    it('learns what the account knows, and tells it what only this phone does', () => {
        expect(toursToAdopt(['around'], { around: true, explore: true })).toEqual(['explore']);
        expect(toursToSave(['around', 'you'], { around: true })).toEqual(['you']);
        expect(toursToAdopt([], undefined)).toEqual([]);
        expect(toursToSave([], undefined)).toEqual([]);
    });
});

describe('a tab offers its guide the first time anyone opens it', () => {
    it('asks everyone, creators and students included, once', () => {
        for (const path of Object.keys(GUIDES)) {
            expect(APP_TOURS[GUIDES[path].tour], path).toBeTruthy();
            for (const inside of [true, false]) expect(guideFor({ path, signedIn: true, isIn: () => inside })?.tour, path).toBe(GUIDES[path].tour);
            expect(guideFor({ path, signedIn: true, done: id => id === GUIDES[path].tour || id === 'home' }), path).toBe(null);
        }
        expect(guideFor({ path: '/creator', signedIn: true, isIn: () => true }).body).toMatch(/your work/);
    });
    it('offers Home’s own guide once the way around has been offered', () => {
        expect(guideFor({ path: '/' }).tour).toBe('around');
        expect(guideFor({ path: '/', done: id => id === 'around' }).tour).toBe('home');
    });
    it('leaves Home to the welcome film until it has played, and You to people signed in', () => {
        expect(guideFor({ path: '/', filmWaiting: true })).toBe(null);
        expect(guideFor({ path: '/explore', filmWaiting: true })?.tour).toBe('explore');
        expect(guideFor({ path: '/profile', signedIn: false })).toBe(null);
        expect(guideFor({ path: '/shows/x', signedIn: true })).toBe(null);
    });
});
