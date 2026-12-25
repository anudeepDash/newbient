import { describe, expect, it } from 'vitest';
import { cleanMedia, creditLink, mediaForm, mediaProblem, parseVideo } from '../src/lib/showcase.js';
import { fromEvent, toPayload } from '../src/components/admin/ticketing/saleModel.js';
import { publicCampaign } from '../api/_lib/outreach.js';

const YT = 'https://www.youtube.com/watch?v=60ItHLz5WEA&t=3s';
const FILE = 'https://firebasestorage.googleapis.com/v0/b/x/o/media%2Fabc%2Fteaser.mp4?alt=media';

describe('parseVideo', () => {
    it('reads the links people paste', () => {
        for (const url of [YT, 'https://youtu.be/60ItHLz5WEA?si=x', 'https://m.youtube.com/watch?v=60ItHLz5WEA', 'https://youtube.com/live/60ItHLz5WEA']) {
            expect(parseVideo(url)).toMatchObject({ provider: 'youtube', tall: false });
            expect(parseVideo(url).embed).toContain('youtube-nocookie.com/embed/60ItHLz5WEA');
        }
        expect(parseVideo('https://youtube.com/shorts/60ItHLz5WEA').tall).toBe(true);
        expect(parseVideo('https://vimeo.com/76979871/abc123def').embed).toBe('https://player.vimeo.com/video/76979871?autoplay=1&dnt=1&h=abc123def');
        expect(parseVideo('https://www.instagram.com/newbi/reel/DAbc_12345/?igsh=1').embed).toBe('https://www.instagram.com/reel/DAbc_12345/embed/');
        expect(parseVideo(FILE).provider).toBe('file');
    });
    it('refuses anything else', () => {
        for (const url of ['', 'hello', 'http://youtu.be/60ItHLz5WEA', 'https://youtube.com/@newbi', 'https://evil.com/youtube.com', 'javascript:alert(1)', 'https://instagram.com/newbi']) expect(parseVideo(url)).toBe(null);
    });
});

describe('media', () => {
    const media = {
        master: { image: 'https://x.co/p.jpg', credit: 'Asha', link: '@asha.designs' },
        videos: [{ url: YT, title: 'Teaser', cover: '', credit: 'Ravi', link: 'https://ravi.co' }],
        photos: [{ image: 'https://x.co/1.jpg', credit: '', link: '' }],
        credits: [{ role: 'Sound', name: 'Boom', link: '' }],
    };
    it('turns handles into links and drops unsafe ones', () => {
        expect(creditLink('@asha.designs')).toBe('https://instagram.com/asha.designs');
        expect(creditLink('javascript:alert(1)')).toBe('');
        expect(creditLink('asha.com')).toBe('');
    });
    it('survives the ticket editor and reaches the application page', () => {
        const saved = toPayload(fromEvent({ title: 'Show', media })).media;
        expect(saved).toEqual(cleanMedia(media));
        expect(saved.master.link).toBe('https://instagram.com/asha.designs');
        expect(publicCampaign('a', { title: 'C', media }).media).toEqual(saved);
    });
    it('is empty, not broken, on older events', () => {
        expect(cleanMedia(undefined)).toEqual({ master: null, videos: [], photos: [], credits: [] });
        expect(mediaProblem(mediaForm(undefined))).toBe('');
    });
    it('says what needs fixing', () => {
        expect(mediaProblem({ videos: [{ url: 'https://x.co', title: '' }] })).toMatch('Video 1');
        expect(mediaProblem({ videos: [{ url: '' }] })).toBe('');
        expect(mediaProblem({ credits: [{ role: 'Sound', name: '' }] })).toMatch('Credit 1');
        expect(mediaProblem({ videos: [{ url: YT, link: 'ravi.co' }] })).toMatch('ravi.co');
    });
});
