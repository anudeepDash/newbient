import { describe, it, expect } from 'vitest';
import { readAsk } from '../src/app/ask/readAsk.js';
import { artistAsked, showsOf } from '../src/app/ask/askArtist.js';
import { buildPrompt, cleanItems } from '../api/_lib/askNewbi.js';

const ARTISTS = [
    { key: 'seedhemaut', name: 'Seedhe Maut', type: 'Hip-hop' },
    { key: 'prateekkuhad', name: 'Prateek Kuhad', type: 'Indie' },
    { key: 'king', name: 'King', type: 'Hip-hop' },
    { key: 'krna', name: 'KR$NA', type: 'Hip-hop' },
    { key: 'apdhillon', name: 'AP Dhillon', type: 'Punjabi' },
];
const THINGS = [
    { key: 'listing:2', kind: 'shows', title: 'Later', when: new Date('2099-03-01T00:00:00'), lineup: ['Seedhe Maut'] },
    { key: 'listing:1', kind: 'shows', title: 'Nayaab Tour', when: new Date('2099-02-01T00:00:00'), lineup: ['seedhe maut', 'Bharg'] },
    { key: 'listing:3', kind: 'shows', title: 'Other', when: new Date('2099-02-02T00:00:00'), lineup: [{ name: 'Someone' }] },
];
const now = new Date('2099-01-05T12:00:00');
const asked = (q, things = THINGS) => artistAsked(ARTISTS, readAsk(q, { now }), things)?.name || null;

describe('asking Ask Newbi after an artist', () => {
    it('finds them however the question is put', () => {
        for (const q of ['Seedhe Maut', 'who is seedhe maut?', 'tell me about Prateek Kuhad', 'is ap dhillon playing', 'seedhe maut shows in delhi', 'prateek kuhad ka show kab hai', 'KR$NA', 'krsna songs', 'who is king']) {
            expect(asked(q), q).not.toBeNull();
        }
        expect(asked('is AP Dhillon coming to India')).toBe('AP Dhillon');
    });

    it('leaves a night out, a show question or another subject to the usual answer', () => {
        expect(asked('seedhe maut this weekend under 1000')).toBeNull();
        expect(asked('something loud like seedhe maut')).toBeNull();
        expect(asked('what time do gates open for seedhe maut')).toBeNull();
        expect(asked('free parking at the venue')).toBeNull();
        expect(asked('the king of comedy tonight')).toBeNull();
        expect(asked('what is on this weekend')).toBeNull();
        expect(asked('any campaigns for me')).toBeNull();
        expect(artistAsked([], readAsk('seedhe maut', { now }), THINGS)).toBeNull();
    });

    it('answers for an artist with no show listed, even when asked when', () => {
        expect(asked('when is prateek kuhad playing')).toBe('Prateek Kuhad');
        expect(asked('when is seedhe maut playing')).toBeNull();
        expect(asked('when is seedhe maut playing', [])).toBe('Seedhe Maut');
    });

    it('lists their shows soonest first', () => {
        expect(showsOf(ARTISTS[0], THINGS).map(x => x.key)).toEqual(['listing:1', 'listing:2']);
        expect(showsOf(ARTISTS[1], THINGS)).toEqual([]);
    });

    it('tells the AI what we know about the acts, and never as something to pick', () => {
        const items = cleanItems([{ key: 'listing:1', kind: 'shows', title: 'Nayaab Tour', date: '2099-02-01', lineup: ['Seedhe Maut'] }]);
        const notes = [{ id: 'seedhemaut', name: 'Seedhe Maut', music: 'Hip-hop', big: true, about: 'A Delhi duo.', listed: true }];
        const { system, user } = buildPrompt({ q: 'anything like seedhe maut', items, today: '2099-01-05', artists: notes });
        expect(JSON.parse(user).ARTISTS).toEqual([{ name: 'Seedhe Maut', music: 'Hip-hop', big: true, about: 'A Delhi duo.', listed: true }]);
        expect(system).toMatch(/Say nothing about a person that ARTISTS does not say/);
        expect(JSON.parse(buildPrompt({ q: 'x', items, today: '2099-01-05' }).user).ARTISTS).toBeUndefined();
    });
});
