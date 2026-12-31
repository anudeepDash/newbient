import campusArt from '../../assets/campus/campus.webp';
import { kindOf } from '../../lib/campusRoles';
import { sizedImage } from '../../lib/image';
import { loadImage, roundRect, wrap } from '../community/giveaway/storyCard';

/*
 * The certificate for an ambassador, an intern or event crew (what differs is in SAYS), drawn on a canvas in the browser: A4 on its side,
 * in Newbi's sticker look. What's on the page is the same picture that is saved.
 */
const W = 2000;
const H = 1414;
const GREEN = '#39FF14';
const FONT = 'Outfit, Inter, sans-serif';
const LEFT = 130;
const SAYS = {
    ambassador: { top: 'Certified campus', big: 'ambassador.', seal: 'NEWBI CAMPUS • AMBASSADOR • ', did: c => `who represented ${c.brand} on campus` },
    internship: { top: 'Certified Newbi Campus', big: 'intern.', seal: 'NEWBI CAMPUS • INTERNSHIP • ', did: c => `who completed an internship as ${c.role} with ${c.brand}` },
    crew: { top: 'Certified event', big: 'crew.', seal: 'NEWBI CAMPUS • EVENT CREW • ', did: c => `who worked as ${c.role} for ${c.brand}` },
};
const nice = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

const fit = (ctx, img, x, y, w, h) => {
    const s = Math.min(w / img.width, h / img.height);
    ctx.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
};
const glow = (ctx, x, y, r, rgb, a) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
};
/* Turned by `deg` around a point, then put back. */
const turned = (ctx, x, y, deg, draw) => { ctx.save(); ctx.translate(x, y); ctx.rotate(deg * Math.PI / 180); draw(); ctx.restore(); };
/* The largest size, down to `min`, at which the words fit in `max`. */
const sizeFor = (ctx, text, weight, from, min, max) => {
    let size = from;
    for (; size > min; size -= 4) { ctx.font = `${weight} ${size}px ${FONT}`; if (ctx.measureText(text).width <= max) break; }
    ctx.font = `${weight} ${size}px ${FONT}`;
    return size;
};

/* Neon words cut out like a sticker: a white edge, thrown a little down and right, then black, then green. */
const sticker = (ctx, text, size) => {
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = size * 0.17; ctx.strokeText(text, size * 0.025, size * 0.035);
    ctx.strokeStyle = '#000'; ctx.lineWidth = size * 0.12; ctx.strokeText(text, 0, 0);
    ctx.fillStyle = GREEN; ctx.fillText(text, 0, 0);
};

/* A round seal with a pinked edge and words running round it. */
const seal = (ctx, r, year, words) => {
    const burst = (radius, colour) => {
        ctx.beginPath();
        for (let i = 0; i < 48; i += 1) {
            const a = (i / 48) * Math.PI * 2;
            const d = i % 2 ? radius * 0.92 : radius;
            ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
        }
        ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
    };
    burst(r + 16, '#fff'); burst(r + 5, '#000'); burst(r, '#FFD60A');
    ctx.beginPath(); ctx.arc(0, 0, r * 0.57, 0, Math.PI * 2); ctx.fillStyle = '#000'; ctx.fill();
    ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${r * 0.165}px ${FONT}`;
    [...words].forEach((ch, i) => { ctx.save(); ctx.rotate((i / words.length) * Math.PI * 2); ctx.fillText(ch, 0, -r * 0.735); ctx.restore(); });
    ctx.fillStyle = GREEN; ctx.font = `800 ${r * 0.4}px ${FONT}`; ctx.fillText(year, 0, r * 0.03);
};

export const drawCertificate = async (c) => {
    const [ours, theirs, campus] = await Promise.all([
        loadImage('/brand/newbi-logo.svg'), loadImage(sizedImage(c.logo, 960)), loadImage(campusArt),
        ...['800 100px Outfit', '600 40px Outfit', '500 40px Outfit'].map(f => document.fonts?.load?.(f).catch(() => {})),
    ]);
    const says = SAYS[kindOf(c)];
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#060606'; ctx.fillRect(0, 0, W, H);
    glow(ctx, W * 0.86, H * 0.2, 1150, '57,255,20', 0.42);
    glow(ctx, 0, H, 1000, '124,58,237', 0.4);
    // Halftone dots, larger towards the brand's corner.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let x = 30; x < W; x += 34) for (let y = 30; y < H; y += 34) {
        const near = 1 - Math.min(1, Math.hypot(x - W, y) / 1500);
        if (near > 0.05) { ctx.beginPath(); ctx.arc(x, y, near * 8, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 6; roundRect(ctx, 44, 44, W - 88, H - 88, 56); ctx.stroke();

    // Right: the campus, the brand's logo as a big sticker, and the seal over its corner.
    if (campus) fit(ctx, campus, 1200, 800, 700, 560);
    turned(ctx, 1560, 430, 5, () => {
        const box = (grow, colour, dx = 0, dy = 0) => { roundRect(ctx, -240 - grow + dx, -240 - grow + dy, 480 + grow * 2, 480 + grow * 2, 84 + grow); ctx.fillStyle = colour; ctx.fill(); };
        box(12, GREEN, 26, 28); box(12, '#000'); box(0, '#fff');
        // A square logo fills the tile, as in the app; any other shape is shown whole.
        const shape = theirs ? theirs.width / theirs.height : 0;
        if (shape > 0.88 && shape < 1.14) { ctx.save(); roundRect(ctx, -240, -240, 480, 480, 84); ctx.clip(); const k = 480 / Math.min(theirs.width, theirs.height); ctx.drawImage(theirs, -theirs.width * k / 2, -theirs.height * k / 2, theirs.width * k, theirs.height * k); ctx.restore(); }
        else if (theirs) fit(ctx, theirs, -200, -200, 400, 400);
        else {
            ctx.fillStyle = '#000'; ctx.textAlign = 'center';
            // No picture to use: the name instead, sized by its longest word.
            const size = sizeFor(ctx, c.brand.split(/\s+/).sort((a, b) => b.length - a.length)[0], 800, 84, 28, 400);
            const lines = wrap(ctx, c.brand, 410, 4);
            lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.05 + size * 0.34));
        }
    });
    turned(ctx, 1800, 700, -12, () => seal(ctx, 128, c.ends.slice(0, 4), says.seal));

    // Left: who, what and when.
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    if (ours) { const s = 120 / ours.height; ctx.drawImage(ours, LEFT, 116, ours.width * s, 120); }
    const room = 1080;
    ctx.fillStyle = '#fff'; sizeFor(ctx, says.top, 800, 118, 60, 1020); ctx.fillText(says.top, LEFT, 384);
    turned(ctx, LEFT + 8, 572, -2, () => sticker(ctx, says.big, 164));
    ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.font = `500 40px ${FONT}`; ctx.fillText('This one belongs to', LEFT, 712);
    ctx.fillStyle = '#fff';
    const size = sizeFor(ctx, c.name, 800, 132, 44, room);
    let y = 722 + Math.max(size, 84);
    ctx.fillText(c.name, LEFT, y);
    ctx.font = `600 42px ${FONT}`; y += 74;
    for (const line of wrap(ctx, c.college, room - 60, 2)) { ctx.fillText(line, LEFT, y); y += 54; }
    y += 26;
    ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.font = `500 40px ${FONT}`;
    const when = c.starts === c.ends ? `on ${nice(c.ends)}` : `from ${nice(c.starts)} to ${nice(c.ends)}`;
    const did = c.done > 0 ? `, and finished ${c.done} ${c.done === 1 ? 'task' : 'tasks'} for the brand` : '';
    for (const line of wrap(ctx, `${says.did(c)} ${when}${did}.`, room - 60, 4)) { ctx.fillText(line, LEFT, y); y += 54; }
    ctx.fillStyle = '#fff'; ctx.font = `600 30px ${FONT}`; ctx.fillText('Newbi Entertainment & Marketing LLP', LEFT, H - 104);
    ctx.fillStyle = GREEN; ctx.fillText('newbi.live', LEFT + ctx.measureText('Newbi Entertainment & Marketing LLP').width + 28, H - 104);
    return canvas;
};

export const certificateFile = (c, ext) => `${`${c.brand} ${c.role || 'ambassador'} ${c.name}`.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.${ext}`;
export const certificatePdf = async (canvas) => {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 297, 210);
    return pdf;
};
