import { useEffect, useState } from 'react';
import { sizedImage } from '../../lib/image';

/** The main colour of some pixels (RGBA bytes) as { h, s }, or null when they are black, white or grey. */
export const mainColor = (pixels) => {
    const bins = Array.from({ length: 24 }, () => ({ weight: 0, x: 0, y: 0, s: 0 }));
    let seen = 0;
    let coloured = 0;
    for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 128) continue;
        seen += 1;
        const [r, g, b] = [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255];
        const max = Math.max(r, g, b);
        const d = max - Math.min(r, g, b);
        const l = max - d / 2;
        const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
        if (d < 0.15 || s < 0.25) continue;
        coloured += 1;
        const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
        const bin = bins[Math.floor(h / 15) % 24];
        const rad = (h * Math.PI) / 180;
        bin.weight += d;
        bin.x += Math.cos(rad) * d;
        bin.y += Math.sin(rad) * d;
        bin.s += s * d;
    }
    // A few stray coloured pixels round the edge of a black logo aren't its colour.
    if (!seen || coloured / seen < 0.02) return null;
    const top = bins.reduce((a, b) => (b.weight > a.weight ? b : a));
    return { h: Math.round(((Math.atan2(top.y, top.x) * 180) / Math.PI + 360) % 360), s: Math.round(Math.min(0.85, top.s / top.weight) * 100) };
};

/** The logo's main colour, or null: still loading, no colour in it, or its host doesn't let us read it. */
export const useLogoColor = (logo) => {
    const [found, setFound] = useState({ logo: '', color: null });
    useEffect(() => {
        if (!logo) return undefined;
        let live = true;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            try {
                const size = 64;
                const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                ctx.drawImage(img, 0, 0, size, size);
                const color = mainColor(ctx.getImageData(0, 0, size, size).data);
                if (live) setFound({ logo, color });
            } catch { /* the page keeps its own colours */ }
        };
        img.src = sizedImage(logo, 160);
        return () => { live = false; };
    }, [logo]);
    return found.logo === logo ? found.color : null;
};
