import { describe, it, expect } from 'vitest';
import { bubbleWidth, frameOf, scrollFor } from '../src/tour/frame.js';

const H = 220;
const LAPTOP = { vw: 1300, vh: 720, bubbleH: H };
const PHONE = { vw: 375, vh: 812, bubbleH: H };
const TOP_TAB = { x: 590, y: 16, w: 110, h: 40 };
const LOW_TAB = { x: 130, y: 745, w: 48, h: 48 };
const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const scene = (size, box, tab = null) => {
    const by = scrollFor({ ...size, box, tab, from: 92, to: size.vh - 20 });
    const { hole, spot } = frameOf({ ...size, box: { ...box, y: box.y - by }, tab });
    return { by, hole, spot, bubble: { x: spot.x, y: spot.y, w: bubbleWidth(size.vw), h: H } };
};

describe('a scene of the tour is framed so everything in it can be seen', () => {
    const boxes = [[60, 40], [180, 60], [360, 300], [360, 520], [1100, 200], [1100, 420], [1100, 900]];
    for (const [name, size, tab] of [['laptop', LAPTOP, TOP_TAB], ['laptop, no tab', LAPTOP, null], ['phone', PHONE, LOW_TAB], ['phone, no tab', PHONE, null]]) {
        it(name, () => {
            for (const [w0, h] of boxes) for (const y of [-300, 100, 400, 690, 1500]) for (const x of [16, 500, 1180]) {
                const w = Math.min(w0, size.vw - 32);
                const s = scene(size, { x: Math.min(x, size.vw - w - 16), y, w, h }, tab);
                const what = JSON.stringify({ w, h, y, ...s });
                expect(meets(s.bubble, s.hole), what).toBe(false);
                expect(s.bubble.y >= 0 && s.bubble.y + H <= size.vh && s.bubble.x >= 0 && s.bubble.x + s.bubble.w <= size.vw, what).toBe(true);
                expect(s.hole.y >= 0 && s.hole.y + s.hole.h <= size.vh && s.hole.h >= Math.min(h, 120), what).toBe(true);
                if (tab) expect(meets(s.bubble, tab) || meets(s.hole, tab), what).toBe(false);
            }
        });
    }
    it('leaves the page alone when it all fits already', () => {
        expect(scrollFor({ ...LAPTOP, box: { x: 60, y: 140, w: 360, h: 200 }, from: 92, to: 700 })).toBe(0);
    });
    it('scrolls a button out from behind a sheet’s own bar', () => {
        expect(scrollFor({ ...LAPTOP, box: { x: 500, y: 640, w: 140, h: 44 }, from: 60, to: 620 })).toBeGreaterThan(30);
    });
});
