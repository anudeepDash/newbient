import { describe, it, expect } from 'vitest';
import { handleArtistPhoto } from '../api/_lib/artistPhoto.js';
import { artistPhoto, spotifyArtistId } from '../src/lib/artists.js';
import { pickMatch, playsMusic } from '../src/lib/spotifyMatch.js';

const ID = '2FPwX3Gh0w4Qr1v3zSTtcT';
const get = async (query, deps, method = 'GET') => {
    const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(d) { this.data = d; return this; }, end(b) { this.body = b; return this; } };
    await handleArtistPhoto({ method, query }, res, deps);
    return res;
};

describe('Artists from Spotify', () => {
    it('passes a photo through without keeping it, and only from Spotify', async () => {
        const asked = [];
        const from = (thumbnail_url, status = 200) => ({ fetcher: async (u) => { asked.push(u); return Response.json({ thumbnail_url }, { status }); }, picture: async (u) => { asked.push(u); return { type: 'image/jpeg', body: Buffer.from('pic') }; } });
        const ok = await get({ id: ID }, from('https://image-cdn-ak.spotifycdn.com/image/x'));
        expect([ok.statusCode, ok.headers['Content-Type'], ok.body.toString()]).toEqual([200, 'image/jpeg', 'pic']);
        expect(ok.headers['Cache-Control']).toContain('s-maxage=86400');
        asked.length = 0;
        expect((await get({ id: ID }, from('https://spotifycdn.com.evil.example/x'))).statusCode).toBe(404);
        expect((await get({ id: '../../etc' }, from('https://i.scdn.co/x'))).statusCode).toBe(404);
        expect(asked).toHaveLength(1);
        expect((await get({ id: ID }, from('', 500))).headers['Cache-Control']).toContain('s-maxage=600');
        expect((await get({ id: ID }, { fetcher: async () => { throw new Error('down'); } })).statusCode).toBe(404);
    });

    it('uses an uploaded photo first, and only an artist’s own page', () => {
        expect(artistPhoto({ image: 'https://a.example/p.jpg', spotify: `https://open.spotify.com/artist/${ID}` })).toBe('https://a.example/p.jpg');
        expect(artistPhoto({ spotify: `https://open.spotify.com/artist/${ID}` })).toContain(ID);
        expect(artistPhoto({ spotify: `https://open.spotify.com/album/${ID}` })).toBe('');
        expect(spotifyArtistId('https://open.spotify.com/track/' + ID)).toBe('');
    });

    it('matches by name only when there’s one well-known musician called that', () => {
        const who = (name, about, wikis, id = ID) => ({ labels: { en: { value: name } }, descriptions: { en: { value: about } }, sitelinks: Object.fromEntries(Array.from({ length: wikis }, (_, i) => [i, {}])), claims: { P1902: [{ mainsnak: { datavalue: { value: id } } }] } });
        expect(pickMatch('Sonu Nigam', { a: who('Sonu Nigam', 'Indian singer', 42) })).toBe(`https://open.spotify.com/artist/${ID}`);
        expect(pickMatch('Raito', { a: who('Raito', 'Japanese video game composer', 1) })).toBe('');
        expect(pickMatch('Sonu', { a: who('Sonu Nigam', 'Indian singer', 42) })).toBe('');
        expect(pickMatch('Nova', { a: who('Nova', 'Spanish singer', 9), b: who('Nova', 'rock band', 7) })).toBe('');
        expect(playsMusic('Smash Ultimate Player')).toBe(false);
        expect([undefined, 'Headliner', 'DJ', 'Singer and rapper'].every(playsMusic)).toBe(true);
    });
});
