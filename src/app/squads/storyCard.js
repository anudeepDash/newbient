import { brandThumb } from '../../lib/brandThumbs';
import { H, W, loadImage, roundRect } from '../community/giveaway/storyCard';

/*
 * Squad stories for Instagram: 1080×1920 pictures drawn in the browser (nothing
 * is uploaded). Each is written to make a friend answer:
 *
 *   chat     your side of a group chat, with someone still typing
 *   seat     a ticket for the empty seat next to you
 *   dare     coming, or watching it on my story?
 *   bingo    every excuse they're about to use
 *   missing  a lost-and-found flyer for your plus one
 *   call     the show is ringing: pick up, or stay home
 *   bill     what staying home costs
 *
 * A story is public, so it says how many friends are in, never who.
 * The squad's link is printed on each one, so it works even without Instagram's
 * link sticker, and marks where to put the sticker. Everything that matters sits
 * between y 200 and 1660, clear of Instagram's own bars.
 *
 *   info: { title, day, soon, place, link, posterUrl, count, trip }
 */

const NEON = '#39FF14';
const INK = '#0b0d12';
const CREAM = '#FFF6E5';
const SEAT_BACKS = [['#FF4F8B', INK], ['#3D3BF3', '#fff'], ['#FFD43B', INK], ['#A855F7', INK]];
const M = 80; // side margin

const font = (ctx, size, weight = 800, family = 'Outfit') => { ctx.font = `${weight} ${size}px ${family}, sans-serif`; };

/* Text broken to fit, stepping the size down until it takes at most `lines` lines. */
const fit = (ctx, text, max, { size, min = 44, lines = 2, weight = 800, family }) => {
    for (let s = size; ; s -= 4) {
        font(ctx, s, weight, family);
        const out = [];
        let line = '';
        String(text).split(/\s+/).forEach((w) => {
            const next = line ? `${line} ${w}` : w;
            if (line && ctx.measureText(next).width > max) { out.push(line); line = w; } else line = next;
        });
        if (line) out.push(line);
        const wide = out.some(l => ctx.measureText(l).width > max);
        if ((out.length <= lines && !wide) || s <= min) return { size: s, rows: out.slice(0, lines) };
    }
};
const write = (ctx, { rows, size }, x, y, gap = 1.02) => { rows.forEach((l, i) => ctx.fillText(l, x, y + i * size * gap)); return y + (rows.length - 1) * size * gap; };

/* The poster in its own shape, never cropped, inside a rounded frame. Returns its height. */
const posterAt = (ctx, img, x, y, w, r, maxH = 900) => {
    const ratio = img ? img.height / img.width : 9 / 16;
    const h = Math.min(maxH, w * ratio);
    ctx.save();
    roundRect(ctx, x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = INK;
    ctx.fillRect(x, y, w, h);
    if (img) { const dw = h / ratio; ctx.drawImage(img, x + (w - dw) / 2, y, dw, h); }
    ctx.restore();
    return h;
};

/* An empty place, waiting for whoever is looking. */
const emptyFace = (ctx, x, y, r, colour) => {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.setLineDash([r * 0.3, r * 0.22]); ctx.lineCap = 'round'; ctx.lineWidth = r * 0.12; ctx.strokeStyle = colour; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = colour; ctx.textAlign = 'center';
    font(ctx, r * 0.62);
    ctx.fillText('you?', x, y + r * 0.2);
    ctx.textAlign = 'left';
};
/* The squad link, big enough to type, and the place for the link sticker. */
const linkPill = (ctx, info, y, { back, text, edge = null }) => {
    const h = 150;
    if (edge) { ctx.fillStyle = edge; roundRect(ctx, M + 10, y + 12, W - M * 2, h, h / 2); ctx.fill(); }
    ctx.fillStyle = back;
    roundRect(ctx, M, y, W - M * 2, h, h / 2);
    ctx.fill();
    if (edge) { ctx.lineWidth = 7; ctx.strokeStyle = edge; ctx.stroke(); }
    ctx.fillStyle = text;
    ctx.textAlign = 'center';
    font(ctx, 52);
    ctx.fillText('Join my squad', W / 2, y + 66);
    font(ctx, 36, 600, 'Inter');
    ctx.fillText(info.link.replace(/^https?:\/\//, ''), W / 2, y + 115);
    ctx.textAlign = 'left';
};

const others = (n) => (n <= 1 ? 'I’m already in' : `${n} of us are already in`);
const whenLine = (i) => [i.day, i.soon].filter(Boolean).join(', ');

// ── chat ─────────────────────────────────────────────────────────────────────

const bubble = (ctx, text, y, { size = 58 } = {}) => {
    const f = fit(ctx, text, 720, { size, lines: 3, weight: 700 });
    const w = Math.max(...f.rows.map(l => ctx.measureText(l).width)) + 88;
    const h = f.rows.length * f.size * 1.16 + 56;
    const x = W - M - w;
    ctx.fillStyle = NEON;
    roundRect(ctx, x, y, w, h, 52);
    ctx.fill();
    // The square corner that says "I sent this".
    ctx.fillRect(x + w - 52, y + h - 52, 52, 52);
    ctx.fillStyle = INK;
    write(ctx, f, x + 44, y + 28 + f.size * 0.88, 1.16);
    return y + h;
};

const drawChat = (ctx, info, poster) => {
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    // The app's dot grid.
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let y = 30; y < H; y += 44) for (let x = 30; x < W; x += 44) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); }

    let y = bubble(ctx, info.trip ? 'okay who’s coming on this trip with me' : 'okay who’s coming to this with me', 215, { size: 66 });
    // The show, like a link dropped in the chat.
    y += 24;
    const w = 800;
    const x = W - M - w;
    const ph = w * (poster ? Math.min(1, poster.height / poster.width) : 9 / 16);
    ctx.save();
    const t = fit(ctx, info.title, w - 88, { size: 62, lines: 2 });
    const cardH = ph + 60 + t.rows.length * t.size * 1.05 + 74;
    ctx.fillStyle = '#1d212b';
    roundRect(ctx, x, y, w, cardH, 52);
    ctx.fill();
    ctx.clip();
    posterAt(ctx, poster, x, y, w, 0, ph);
    ctx.restore();
    ctx.fillStyle = '#fff';
    font(ctx, t.size);
    const ty = write(ctx, t, x + 44, y + ph + 36 + t.size * 0.86, 1.05);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    const wl = fit(ctx, whenLine(info), w - 88, { size: 42, min: 30, lines: 1, weight: 600, family: 'Inter' });
    write(ctx, wl, x + 44, ty + 66);
    y = bubble(ctx, others(info.count), y + cardH + 24);
    y = bubble(ctx, 'you’re not going to leave me on read right', y + 18);

    // Someone typing: you.
    y += 34;
    const r = 58;
    emptyFace(ctx, M + r, y + r, r, 'rgba(255,255,255,0.85)');
    ctx.fillStyle = '#2a2f3b';
    roundRect(ctx, M + r * 2 + 28, y + 4, 230, 108, 54);
    ctx.fill();
    [0.45, 0.7, 1].forEach((a, i) => { ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(M + r * 2 + 28 + 65 + i * 50, y + 58, 14, 0, 7); ctx.fill(); });

    linkPill(ctx, info, Math.max(1500, y + 170), { back: '#fff', text: INK });
};

// ── seat ─────────────────────────────────────────────────────────────────────

const drawSeat = (ctx, info, poster) => {
    const [back, ink] = SEAT_BACKS[[...info.title].reduce((n, c) => n + c.charCodeAt(0), 0) % SEAT_BACKS.length];
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, W, H);
    // Rays from behind the ticket.
    ctx.save();
    ctx.translate(W / 2, 1000);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    for (let i = 0; i < 14; i += 1) { ctx.rotate(Math.PI / 7); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-130, -1700); ctx.lineTo(130, -1700); ctx.fill(); }
    ctx.restore();

    ctx.fillStyle = ink;
    const head = fit(ctx, 'The seat next to me is empty', W - M * 2, { size: 150, lines: 2 });
    font(ctx, head.size);
    const top = write(ctx, head, M, 215 + head.size * 0.8, 0.98) + head.size * 0.3 + 40;

    // The ticket: hard edge and shadow, notches at the tear.
    const w = 900;
    const ph = w * (poster ? Math.min(0.75, poster.height / poster.width) : 9 / 16);
    const title = fit(ctx, info.title, w - 110, { size: 78, lines: 2 });
    const infoH = 76 + title.rows.length * title.size * 1.04 + 64 + 58;
    const stub = 210;
    const h = ph + infoH + stub;
    const shape = () => {
        const n = 34;
        const ty = -h / 2 + ph + infoH;
        const [l, r, t, b, c] = [-w / 2, w / 2, -h / 2, h / 2, 48];
        ctx.beginPath();
        ctx.moveTo(l + c, t); ctx.arcTo(r, t, r, t + c, c); ctx.lineTo(r, ty - n); ctx.arc(r, ty, n, -Math.PI / 2, Math.PI / 2, true);
        ctx.arcTo(r, b, r - c, b, c); ctx.arcTo(l, b, l, b - c, c); ctx.lineTo(l, ty + n); ctx.arc(l, ty, n, Math.PI / 2, -Math.PI / 2, true);
        ctx.arcTo(l, t, l + c, t, c); ctx.closePath();
        return ty;
    };
    ctx.save();
    // Whatever the poster's shape, the ticket stays between the headline and the link (its tilt needs a little room too).
    const room = 1450 - top;
    const scale = Math.min(1, room / (h + 60));
    ctx.translate(W / 2, top + room / 2);
    ctx.scale(scale, scale);
    ctx.rotate(-0.045);
    ctx.save(); ctx.translate(16, 20); shape(); ctx.fillStyle = INK; ctx.fill(); ctx.restore();
    const ty = shape();
    ctx.fillStyle = CREAM; ctx.fill();
    ctx.save(); ctx.clip(); posterAt(ctx, poster, -w / 2, -h / 2, w, 0, ph); ctx.restore();
    shape(); ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = INK;
    font(ctx, title.size);
    let y = write(ctx, title, -w / 2 + 55, -h / 2 + ph + 40 + title.size * 0.86, 1.04);
    const small = (text, yy) => { const f = fit(ctx, text, w - 110, { size: 44, min: 30, lines: 1, weight: 600, family: 'Inter' }); write(ctx, f, -w / 2 + 55, yy); };
    y += 68; small(whenLine(info), y);
    if (info.place) { y += 58; small(info.place, y); }
    ctx.setLineDash([4, 22]); ctx.lineCap = 'round'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-w / 2 + 62, ty); ctx.lineTo(w / 2 - 62, ty); ctx.stroke(); ctx.setLineDash([]);
    font(ctx, 38, 600, 'Inter');
    ctx.fillText(info.count > 1 ? `${info.count} of us are in. This one’s for` : 'I’m in. This one’s for', -w / 2 + 55, ty + 82);
    font(ctx, 98);
    ctx.fillText('you, if you say yes', -w / 2 + 55, ty + 170, w - 110);
    ctx.restore();

    linkPill(ctx, info, 1500, { back: NEON, text: INK, edge: INK });
};

// ── dare ─────────────────────────────────────────────────────────────────────

const option = (ctx, text, y, ticked) => {
    const s = 96;
    ctx.fillStyle = '#fff';
    roundRect(ctx, M, y, s, s, 22);
    ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
    if (ticked) {
        ctx.beginPath(); ctx.moveTo(M + 14, y + 44); ctx.lineTo(M + 42, y + 74); ctx.lineTo(M + 112, y - 22);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 22; ctx.strokeStyle = INK; ctx.stroke();
        ctx.lineWidth = 0;
    }
    ctx.fillStyle = INK;
    const f = fit(ctx, text, W - M * 2 - s - 40, { size: 76, lines: 1 });
    write(ctx, f, M + s + 40, y + 48 + f.size * 0.35);
};

const drawDare = (ctx, info, poster) => {
    ctx.fillStyle = NEON;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK;
    const q = fit(ctx, info.title.replace(/[?!.]+$/, ''), W - M * 2, { size: 176, min: 84, lines: 2 });
    font(ctx, q.size);
    let y = write(ctx, { ...q, rows: q.rows.map((r, i) => (i === q.rows.length - 1 ? `${r}?` : r)) }, M, 215 + q.size * 0.8, 0.96);
    const wl = fit(ctx, whenLine(info), W - M * 2, { size: 50, min: 34, lines: 1, weight: 700, family: 'Inter' });
    y += 76; write(ctx, wl, M, y);

    // The poster as a taped print.
    const w = 700;
    const ph = w * (poster ? Math.min(0.72, poster.height / poster.width) : 9 / 16);
    ctx.save();
    ctx.translate(W / 2 + 20, y + 70 + (ph + 60) / 2);
    ctx.rotate(0.05);
    ctx.fillStyle = INK; ctx.fillRect(-w / 2 - 16, -ph / 2 - 14, w + 64, ph + 64);
    ctx.fillStyle = '#fff'; ctx.fillRect(-w / 2 - 30, -ph / 2 - 30, w + 60, ph + 60);
    posterAt(ctx, poster, -w / 2, -ph / 2, w, 0, ph);
    ctx.fillStyle = 'rgba(255,79,139,0.92)';
    ctx.rotate(-0.12); ctx.fillRect(-120, -ph / 2 - 62, 240, 62);
    ctx.restore();
    y += 70 + ph + 60;

    const gap = Math.max(40, Math.min(84, (1450 - y - 96 * 2 - 24) / 3 + 10));
    option(ctx, info.count > 1 ? `Coming with the ${info.count} of us` : 'Coming with me', y + gap, true);
    option(ctx, 'Watching it on my story', y + gap + 124, false);
    linkPill(ctx, info, 1510, { back: INK, text: '#fff' });
};

// ── bingo ────────────────────────────────────────────────────────────────────

const EXCUSES = ['next time for sure', 'who all are coming?', 'I have work', 'let me see', null, 'it’s so far though', 'I’m broke this month', '5 mins away', 'my mom said no'];

const drawBingo = (ctx, info, poster) => {
    ctx.fillStyle = '#FFD43B';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK;
    const head = fit(ctx, 'Excuse bingo', W - M * 2, { size: 164, lines: 1 });
    font(ctx, head.size);
    write(ctx, head, M, 215 + head.size * 0.76);

    // The show: its poster, with the name and day beside it.
    const pw = 500;
    const py = 390;
    const ph = posterAt(ctx, poster, M, py, pw, 30, 300);
    const tx = M + pw + 40;
    const tw = W - M - tx;
    ctx.fillStyle = INK;
    const title = fit(ctx, info.title, tw, { size: 62, min: 38, lines: 3 });
    font(ctx, title.size);
    const day = [info.day, info.soon].filter(Boolean);
    const block = title.rows.length * title.size * 1.05 + day.length * 48 + 10;
    let y = write(ctx, title, tx, py + Math.max(0, (ph - block) / 2) + title.size * 0.82, 1.05) + 58;
    day.forEach((l) => { const f = fit(ctx, l, tw, { size: 38, min: 26, lines: 1, weight: 600, family: 'Inter' }); write(ctx, f, tx, y); y += 48; });

    // The card. A few are already crossed off; the free square is the answer.
    const gy = py + ph + 50;
    const cw = (W - M * 2) / 3;
    const ch = Math.min(236, (1450 - gy) / 3);
    ctx.fillStyle = INK;
    roundRect(ctx, M + 14, gy + 16, cw * 3, ch * 3, 40); ctx.fill();
    ctx.save();
    roundRect(ctx, M, gy, cw * 3, ch * 3, 40); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip();
    ctx.fillStyle = '#FF4F8B'; ctx.fillRect(M + cw, gy + ch, cw, ch);
    ctx.lineWidth = 8; ctx.strokeStyle = INK;
    [1, 2].forEach((i) => {
        ctx.beginPath(); ctx.moveTo(M + cw * i, gy); ctx.lineTo(M + cw * i, gy + ch * 3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(M, gy + ch * i); ctx.lineTo(M + cw * 3, gy + ch * i); ctx.stroke();
    });
    ctx.restore();
    ctx.textAlign = 'center';
    EXCUSES.forEach((text, i) => {
        const cx = M + cw * (i % 3) + cw / 2;
        const cy = gy + ch * Math.floor(i / 3) + ch / 2;
        if ([0, 1, 5].includes(i)) {
            ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,79,139,0.5)';
            const [dx, dy] = [cw / 2 - 46, ch / 2 - 36];
            ctx.beginPath(); ctx.moveTo(cx - dx, cy - dy); ctx.lineTo(cx + dx, cy + dy); ctx.moveTo(cx + dx - 8, cy - dy + 6); ctx.lineTo(cx - dx + 6, cy + dy - 4); ctx.stroke();
        }
        ctx.fillStyle = INK;
        const f = fit(ctx, text || 'just say yes', cw - 48, { size: text ? 46 : 62, min: 34, lines: 3, weight: text ? 700 : 800 });
        write(ctx, f, cx, cy - ((f.rows.length - 1) * f.size * 1.08) / 2 + f.size * 0.34, 1.08);
    });
    ctx.textAlign = 'left';
    linkPill(ctx, info, 1510, { back: INK, text: '#fff' });
};

// ── missing ──────────────────────────────────────────────────────────────────

const drawMissing = (ctx, info, poster) => {
    ctx.fillStyle = CREAM;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    const head = fit(ctx, 'MISSING', W - M * 2, { size: 250, lines: 1 });
    font(ctx, head.size);
    let y = write(ctx, head, W / 2, 205 + head.size * 0.74);
    font(ctx, 62, 700);
    y += 88; ctx.fillText('my plus one for', W / 2, y);

    const w = 800;
    const ph = w * (poster ? Math.min(0.62, poster.height / poster.width) : 9 / 16);
    y += 44;
    ctx.fillStyle = INK; ctx.fillRect((W - w) / 2 - 12, y, w + 24, ph + 24);
    posterAt(ctx, poster, (W - w) / 2, y + 12, w, 0, ph);
    y += ph + 24;
    ctx.fillStyle = INK;
    const title = fit(ctx, info.title, W - M * 2, { size: 84, lines: 2 });
    font(ctx, title.size);
    y = write(ctx, title, W / 2, y + 34 + title.size * 0.82, 1.03);
    const wl = fit(ctx, whenLine(info), W - M * 2, { size: 44, min: 30, lines: 1, weight: 600, family: 'Inter' });
    y += 66; write(ctx, wl, W / 2, y);

    // What we know. Spread over the room that's left above the link.
    const facts = ['Last seen saying “maybe next time”', info.count > 1 ? `${info.count} of us are out looking` : 'Reward: the good half of my fries'];
    const step = Math.min(108, (1460 - y) / (facts.length + 0.4));
    facts.forEach((l, i) => { const f = fit(ctx, l, W - M * 2, { size: 54, lines: 1, weight: 700 }); write(ctx, f, W / 2, y + step * (i + 1)); });
    ctx.textAlign = 'left';
    linkPill(ctx, info, 1500, { back: '#FF4F8B', text: INK, edge: INK });

    // Tear-off strips along the bottom edge, one already taken.
    const top = 1716;
    const n = 9;
    const sw = W / n;
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.setLineDash([16, 12]);
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
    for (let i = 0; i < n; i += 1) {
        if (i === 5) { ctx.fillStyle = INK; ctx.fillRect(i * sw, top, sw, H - top); continue; }
        if (i) { ctx.beginPath(); ctx.moveTo(i * sw, top); ctx.lineTo(i * sw, H); ctx.stroke(); }
        ctx.save(); ctx.translate(i * sw + sw / 2 + 16, H - 34); ctx.rotate(-Math.PI / 2); ctx.fillStyle = INK; font(ctx, 48); ctx.fillText('I’m in', 0, 0); ctx.restore();
    }
    ctx.setLineDash([]);
};

// ── call ─────────────────────────────────────────────────────────────────────

const handset = (ctx, x, y, r, colour, turn) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(x, y + r * 0.12); ctx.rotate(turn);
    ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
    ctx.lineWidth = r * 0.24; ctx.beginPath(); ctx.arc(0, r * 0.34, r * 0.56, 1.16 * Math.PI, 1.84 * Math.PI); ctx.stroke();
    ctx.lineWidth = r * 0.34;
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.moveTo(s * r * 0.5, r * 0.06); ctx.lineTo(s * r * 0.54, r * 0.2); ctx.stroke(); });
    ctx.restore();
};

const drawCall = (ctx, info, poster) => {
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    if (poster) {
        // The poster's own colours, blown up soft.
        const tiny = document.createElement('canvas');
        tiny.width = 20; tiny.height = 20;
        tiny.getContext('2d').drawImage(poster, 0, 0, 20, 20);
        ctx.save(); ctx.globalAlpha = 0.55; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(tiny, -200, -200, W + 400, H + 400); ctx.restore();
        ctx.fillStyle = 'rgba(11,13,18,0.55)'; ctx.fillRect(0, 0, W, H);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    font(ctx, 46, 600, 'Inter');
    ctx.fillText('Incoming call', W / 2, 262);
    ctx.fillStyle = '#fff';
    const title = fit(ctx, info.title, W - M * 2, { size: 132, lines: 2 });
    font(ctx, title.size);
    let y = write(ctx, title, W / 2, 312 + title.size * 0.8, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    const wl = fit(ctx, whenLine(info), W - M * 2, { size: 46, min: 32, lines: 1, weight: 600, family: 'Inter' });
    y += 76; write(ctx, wl, W / 2, y);

    // The poster, ringing.
    const ratio = poster ? Math.min(0.72, poster.height / poster.width) : 9 / 16;
    // As big as the room between the date and the buttons allows, rings included.
    const ph = Math.min(720 * ratio, 1190 - y - 236);
    const w = ph / ratio;
    const mid = y + (1190 - y) / 2 + 8;
    [3, 2, 1].forEach((i) => { ctx.strokeStyle = `rgba(57,255,20,${0.62 - i * 0.16})`; ctx.lineWidth = 9; roundRect(ctx, (W - w) / 2 - i * 32, mid - ph / 2 - i * 32, w + i * 64, ph + i * 64, 44 + i * 30); ctx.stroke(); });
    ctx.textAlign = 'left';
    posterAt(ctx, poster, (W - w) / 2, mid - ph / 2, w, 44, ph);

    ctx.textAlign = 'center';
    handset(ctx, 300, 1310, 88, '#FF3B4E', Math.PI * 0.0);
    handset(ctx, W - 300, 1310, 88, '#1FB834', -Math.PI * 0.75);
    ctx.fillStyle = '#fff';
    font(ctx, 48, 700);
    ctx.fillText('Stay home', 300, 1456);
    ctx.fillText(info.count > 1 ? 'Join us' : 'Come with me', W - 300, 1456);
    ctx.textAlign = 'left';
    linkPill(ctx, info, 1510, { back: NEON, text: INK });
};

// ── bill ─────────────────────────────────────────────────────────────────────

const MONO = 'ui-monospace, Menlo, Consolas, monospace';

const drawBill = (ctx, info, poster) => {
    ctx.fillStyle = '#3D3BF3';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    const head = fit(ctx, 'What staying home will cost you', W - M * 2, { size: 118, lines: 2 });
    font(ctx, head.size);
    const top = write(ctx, head, M, 210 + head.size * 0.8, 1) + head.size * 0.3 + 34;

    const rows = [['1 night on the sofa', '₹0'], ['7 episodes, again', '₹0'], info.count > 1 ? [`${info.count} friends’ stories`, 'pain'] : ['1 friend, alone', 'rude'], ['“you should’ve come”', 'forever']];
    const w = 820;
    const pad = 50;
    const ph = (w - pad * 2) * (poster ? Math.min(0.6, poster.height / poster.width) : 9 / 16);
    const title = fit(ctx, info.title, w - pad * 2, { size: 60, lines: 2 });
    const titleH = title.rows.length * title.size * 1.04;
    const h = 56 + ph + 30 + titleH + 62 + 44 + rows.length * 62 + 30 + 104 + 30;
    const room = 1460 - top;
    const scale = Math.min(1.06, room / (h + 50));
    // Paper with a torn zigzag top and bottom.
    const paper = () => {
        const [l, t, teeth] = [-w / 2, -h / 2, 20];
        const step = w / teeth;
        ctx.beginPath(); ctx.moveTo(l, t);
        for (let i = 0; i < teeth; i += 1) { ctx.lineTo(l + step * (i + 0.5), t + 22); ctx.lineTo(l + step * (i + 1), t); }
        ctx.lineTo(l + w, t + h);
        for (let i = teeth; i > 0; i -= 1) { ctx.lineTo(l + step * (i - 0.5), t + h - 22); ctx.lineTo(l + step * (i - 1), t + h); }
        ctx.closePath();
    };
    ctx.save();
    ctx.translate(W / 2, top + room / 2);
    ctx.scale(scale, scale);
    ctx.rotate(0.025);
    ctx.save(); ctx.translate(16, 18); paper(); ctx.fillStyle = INK; ctx.fill(); ctx.restore();
    paper(); ctx.fillStyle = '#fff'; ctx.fill();
    const x = -w / 2 + pad;
    const right = w / 2 - pad;
    let y = -h / 2 + 56;
    posterAt(ctx, poster, x, y, w - pad * 2, 12, ph);
    ctx.fillStyle = INK;
    font(ctx, title.size);
    y = write(ctx, title, x, y + ph + 30 + title.size * 0.8, 1.04);
    const wl = fit(ctx, whenLine(info), w - pad * 2, { size: 36, min: 26, lines: 1, weight: 500, family: MONO });
    y += 56; write(ctx, wl, x, y);
    const rule = () => { ctx.setLineDash([14, 12]); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(right, y); ctx.stroke(); ctx.setLineDash([]); };
    y += 34; rule();
    rows.forEach(([what, cost]) => {
        y += 62;
        font(ctx, 38, 500, MONO);
        ctx.textAlign = 'left'; ctx.fillText(what, x, y - 6, w - pad * 2 - 180);
        ctx.textAlign = 'right'; ctx.fillText(cost, right, y - 6);
    });
    y += 26; rule();
    font(ctx, 76); y += 84;
    ctx.textAlign = 'left'; ctx.fillText('Total', x, y);
    ctx.textAlign = 'right'; ctx.fillStyle = '#E0266A'; ctx.fillText('not worth it', right, y);
    ctx.textAlign = 'left';
    ctx.restore();
    linkPill(ctx, info, 1510, { back: NEON, text: INK, edge: INK });
};

export const STORIES = [
    { key: 'chat', label: 'Chat', draw: drawChat },
    { key: 'bingo', label: 'Bingo', draw: drawBingo },
    { key: 'seat', label: 'Ticket', draw: drawSeat },
    { key: 'missing', label: 'Missing', draw: drawMissing },
    { key: 'dare', label: 'Dare', draw: drawDare },
    { key: 'call', label: 'Call', draw: drawCall },
    { key: 'bill', label: 'Bill', draw: drawBill },
];

/*
 * Draws them one after another on one canvas (seven big canvases at once is too
 * much for an older iPhone), handing each over as it's ready: onStory(key, blob),
 * with blob null when the browser couldn't make it. Stops once `stopped()` is true.
 */
export const drawStories = async (info, onStory, stopped = () => false) => {
    // The fonts have to be ready, or the canvas draws with a fallback.
    try { await Promise.all(['800 100px Outfit', '700 60px Outfit', '600 40px Inter', '700 40px Inter'].map(f => document.fonts?.load(f))); } catch { /* fallback it is */ }
    // Newbi's own artwork stands in for a poster that won't load.
    const poster = await loadImage(info.posterUrl) || await loadImage(brandThumb(info.title));
    const canvas = document.createElement('canvas');
    for (const { key, draw } of STORIES) {
        if (stopped()) return;
        // Setting the size also wipes the canvas and its settings for the next one.
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        let blob = null;
        try {
            draw(ctx, info, poster);
            blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
        } catch { /* leave this one out */ }
        if (stopped()) return;
        onStory(key, blob);
    }
};
