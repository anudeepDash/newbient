import mark from '../../assets/logo/newbi-icon.svg';
import { rolesLine } from '../../lib/campusRoles';
import { sizedImage } from '../../lib/image';
import { drawCover, loadImage, roundRect, wrap } from '../community/giveaway/storyCard';

/*
 * The picture a student shares of their Newbi ID (a 1080×1350 post), drawn in the browser.
 * It says on it that it's a picture and not the ID, and leaves out the course and the date
 * it lasts to: showing off is what it's for, not getting a discount.
 */
const W = 1080;
const H = 1350;
const GREEN = '#39FF14';
const FONT = 'Outfit, Inter, sans-serif';
const LINE = 'NEWBI CAMPUS ✦ VERIFIED STUDENT ✦ ';

export const drawIdPicture = async ({ student, photo, brands }) => {
    const [face, logo, ...marks] = await Promise.all([
        loadImage(photo ? sizedImage(photo, 960) : ''), loadImage(mark), ...brands.map(b => loadImage(sizedImage(b.logo, 480))),
        ...['800 100px Outfit', '700 40px Outfit'].map(f => document.fonts?.load?.(f).catch(() => null)),
    ]);
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext('2d');
    const font = (weight, size) => { c.font = `${weight} ${size}px ${FONT}`; };
    c.fillStyle = '#0b0d12'; c.fillRect(0, 0, W, H);
    // The neon half, with its words.
    c.save(); c.beginPath(); c.rect(0, 0, W, 610); c.clip();
    c.fillStyle = GREEN; c.fillRect(0, 0, W, 610);
    c.translate(W / 2, 300); c.rotate(-0.105);
    c.fillStyle = 'rgba(0,0,0,0.09)'; font(800, 92); c.textAlign = 'left';
    for (let i = -4; i < 5; i += 1) c.fillText(LINE.repeat(3), -900 + (i % 2 ? -260 : 0), i * 100);
    c.restore();
    c.fillStyle = '#000'; c.textAlign = 'center'; font(800, 58); c.fillText('Verified student', W / 2, 128);
    // The photo, tilted over the edge.
    c.save(); c.translate(W / 2, 470); c.rotate(-0.052);
    c.fillStyle = '#fff'; roundRect(c, -232, -232, 488, 488, 96); c.fill();
    c.fillStyle = '#000'; roundRect(c, -248, -248, 488, 488, 96); c.fill();
    c.save(); roundRect(c, -234, -234, 460, 460, 84); c.clip();
    c.fillStyle = '#ff5fa2'; c.fillRect(-234, -234, 460, 460);
    if (face) drawCover(c, face, -234, -234, 460, 460);
    else { c.fillStyle = '#000'; font(800, 240); c.fillText(student.name.charAt(0).toUpperCase(), -4, 82); }
    c.restore(); c.restore();
    // Their brands, along the corner of the photo.
    marks.slice(0, brands.length).forEach((img, i) => {
        const [x, y, r] = [W / 2 + 236, 690 - i * 128, 78];
        c.beginPath(); c.arc(x, y, r + 14, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
        c.beginPath(); c.arc(x, y, r + 6, 0, Math.PI * 2); c.fillStyle = '#000'; c.fill();
        c.save(); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.clip(); c.fillStyle = '#fff'; c.fillRect(x - r, y - r, r * 2, r * 2);
        if (img) { const wide = img.width / img.height; if (wide > 0.88 && wide < 1.14) drawCover(c, img, x - r, y - r, r * 2, r * 2); else { const k = Math.min((r * 1.6) / img.width, (r * 1.6) / img.height); c.drawImage(img, x - (img.width * k) / 2, y - (img.height * k) / 2, img.width * k, img.height * k); } }
        c.restore();
    });
    c.fillStyle = '#fff'; c.textAlign = 'center';
    let size = 104; do { font(800, size); size -= 4; } while (c.measureText(student.name).width > W - 140 && size > 48);
    c.fillText(student.name, W / 2, 900);
    font(700, 44); let y = 972;
    wrap(c, student.college, W - 200, 2).forEach((line) => { c.fillText(line, W / 2, y); y += 54; });
    if (brands.length) { c.fillStyle = GREEN; font(700, 40); wrap(c, rolesLine(brands), W - 200, 2).forEach((line, i) => c.fillText(line, W / 2, y + 20 + i * 50)); }
    c.fillStyle = 'rgba(255,255,255,0.7)'; font(600, 32); c.textAlign = 'left';
    c.fillText('newbi.live/campus', 80, H - 104); font(500, 26); c.fillText('A picture to share, not an ID.', 80, H - 64);
    if (logo) { const h = 96; c.drawImage(logo, W - 80 - (logo.width / logo.height) * h, H - 80 - h + 16, (logo.width / logo.height) * h, h); }
    return new Promise((resolve) => { try { canvas.toBlob(resolve, 'image/png'); } catch { resolve(null); } });
};
