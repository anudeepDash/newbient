import { describe, it, expect } from 'vitest';
import { MAX_BIO, artistRow, cleanLineup, cleanSpotify, lineupProblem, parseSpotify, spotifyEmbed } from '../src/lib/artists.js';
import { fromEvent, toPayload, saleProblems, EMPTY_SALE } from '../src/components/admin/ticketing/saleModel.js';
import { publicCampaign } from '../api/_lib/outreach.js';

const ID = '4YRxDV8wJFPHPTeXepOstw';
const LINK = `https://open.spotify.com/artist/${ID}`;

describe('Spotify links', () => {
    it('reads the ways people paste them, without the share tracking', () => {
        for (const v of [LINK, `${LINK}?si=abc123`, `open.spotify.com/intl-en/artist/${ID}`, `spotify:artist:${ID}`, ` ${LINK} `]) {
            expect(cleanSpotify(v)).toBe(LINK);
        }
        expect(parseSpotify(`https://open.spotify.com/track/${ID}`)).toEqual({ type: 'track', id: ID });
    });
    it('refuses anything else, so no other site can be put in the player', () => {
        for (const v of ['', null, 'Arijit Singh', 'https://spotify.link/abc', `https://evil.com/artist/${ID}`, `https://open.spotify.com.evil.com/artist/${ID}`, `https://evil.com/?u=${LINK}`, `javascript:alert(1)//${LINK}`, 'https://open.spotify.com/user/someone']) {
            expect(cleanSpotify(v)).toBe('');
            expect(spotifyEmbed(v)).toBeNull();
        }
    });
    it('gives the player link', () => {
        expect(spotifyEmbed(LINK)).toEqual({ src: `https://open.spotify.com/embed/artist/${ID}`, height: 352 });
    });
});

describe('line-up', () => {
    it('cleans what is saved and drops unnamed rows', () => {
        const [a, ...rest] = cleanLineup([
            { id: 'x', name: ' Arijit ', role: 'Headliner', image: 'http://a.com/x.jpg', instagram: 'https://www.instagram.com/arijit/?hl=en', spotify: `${LINK}?si=1`, bio: 'b'.repeat(900) },
            { name: ' ' },
        ]);
        expect(rest).toEqual([]);
        expect(a).toEqual({ name: 'Arijit', role: 'Headliner', image: '', instagram: 'arijit', spotify: LINK, bio: 'b'.repeat(MAX_BIO) });
        expect(cleanLineup(undefined)).toEqual([]);
    });
    it('says what stops it from being saved', () => {
        expect(lineupProblem([artistRow()])).toBe('');
        expect(lineupProblem([artistRow({ spotify: LINK })])).toMatch(/needs a name/);
        expect(lineupProblem([artistRow({ name: 'A', spotify: 'https://spotify.link/x' })])).toMatch(/Spotify/);
    });
    it('survives the ticket editor, old entries and plain names included', () => {
        const event = { title: 'Show', lineup: [{ name: 'Old', instagram: 'old' }, { name: 'New', spotify: LINK, bio: 'Hi' }] };
        const saved = toPayload(fromEvent(event)).lineup;
        expect(saved.map(a => [a.name, a.instagram, a.spotify, a.bio])).toEqual([['Old', 'old', '', ''], ['New', '', LINK, 'Hi']]);
        expect(toPayload(fromEvent({ title: 'Show', artists: ['Plain'] })).lineup[0].name).toBe('Plain');
        const bad = { ...EMPTY_SALE(), lineup: [artistRow({ name: 'A', spotify: 'nope' })] };
        expect(saleProblems(bad).some(p => p.section === 'lineup')).toBe(true);
    });
    it('reaches the open application page', () => {
        expect(publicCampaign('c1', { lineup: [{ name: 'A', spotify: LINK, secret: 1 }] }).lineup[0]).toEqual({ name: 'A', role: '', image: '', instagram: '', spotify: LINK, bio: '' });
        expect(publicCampaign('c1', {}).lineup).toEqual([]);
    });
});
