import { describe, it, expect } from 'vitest';
import { MAX_BIO, artistRow, cleanLineup, cleanSongs, cleanSpotify, lineupProblem, parseAppleArtist, parseSpotify, spotifyEmbed } from '../src/lib/artists.js';
import { pickSongs } from '../src/lib/songLookup.js';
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
        expect(a).toEqual({ name: 'Arijit', role: 'Headliner', image: '', instagram: 'arijit', spotify: LINK, bio: 'b'.repeat(MAX_BIO), songs: [] });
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
        expect(publicCampaign('c1', { lineup: [{ name: 'A', spotify: LINK, secret: 1 }] }).lineup[0]).toEqual({ name: 'A', role: '', image: '', instagram: '', spotify: LINK, bio: '', songs: [] });
        expect(publicCampaign('c1', {}).lineup).toEqual([]);
    });
});

describe('songs', () => {
    const PREVIEW = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/x.p.m4a';
    const track = (trackName, n) => ({ wrapperType: 'track', kind: 'song', trackName, previewUrl: `${PREVIEW}?${n}`, trackViewUrl: `https://music.apple.com/in/album/x/1?i=${n}` });
    it('keeps five, one per song, and skips ones without a preview', () => {
        const songs = pickSongs([
            { wrapperType: 'artist', artistName: 'Alan Walker' },
            track('Faded', 1), track('Faded (Instrumental)', 2), { ...track('Silent', 3), previewUrl: undefined },
            track('Alone', 4), track('Alone, Pt. II', 5), track('The Spectre', 6), track('Darkside (feat. Au/Ra)', 7), track('Lily', 8),
        ]);
        expect(songs.map(s => s.title)).toEqual(['Faded', 'Alone', 'Alone, Pt. II', 'The Spectre', 'Darkside (feat. Au/Ra)']);
    });
    it('plays only Apple previews', () => {
        expect(cleanSongs([{ title: 'A', preview: 'https://evil.com/a.mp3' }, { title: 'B', preview: PREVIEW, link: 'javascript:alert(1)' }])).toEqual([{ title: 'B', preview: PREVIEW, link: '' }]);
        expect(cleanSongs([{ title: 'A', preview: 'https://evil.com/x.itunes.apple.com/a' }])).toEqual([]);
    });
    it('reads an Apple Music artist link', () => {
        expect(parseAppleArtist('https://music.apple.com/in/artist/papon/263668447')).toBe('263668447');
        expect(parseAppleArtist('Papon')).toBe('');
    });
    it('is kept by the ticket editor', () => {
        const songs = [{ title: 'B', preview: PREVIEW, link: '' }];
        expect(toPayload(fromEvent({ title: 'Show', lineup: [{ name: 'A', songs }] })).lineup[0].songs).toEqual(songs);
    });
});
