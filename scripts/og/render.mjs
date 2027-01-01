// Renders the link-preview cards in scripts/og/cards.html to public/og/
// (1200×630 JPEG) with headless Chrome. macOS only (uses sips for the JPEG step).
//   node scripts/og/render.mjs            all cards
//   node scripts/og/render.mjs creator    one card (wa-pass etc. for the WhatsApp headers)
// Each card is written to its path in OG_IMAGES (src/app/seo.js). Chats cache a
// preview by its image URL, so after changing a card bump OG_CARD_VERSION there
// first, render, and delete the old files.
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { build } from 'esbuild';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { OG_IMAGES, WA_CARDS } from '../../src/app/seo.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, '..', '..', 'public');
const ALL = { ...OG_IMAGES, ...WA_CARDS };
const CARDS = Object.keys(ALL);
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const only = process.argv.slice(2);
const cards = only.length ? CARDS.filter((c) => only.includes(c)) : CARDS;
fs.mkdirSync(path.join(publicDir, 'og'), { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'newbi-og-'));

// The app's own sticker icons (src/icons) for the Campus cards, and the client dashboard's icons for the client ones:
// handed to the page as window.STICKERS and window.GLYPHS.
const GLYPHS = ['billing', 'creatives', 'sign', 'results', 'chat', 'ads', 'work'];
const STICKERS = { 'graduation-cap': '#39FF14', pencil: '#ff8fbd', 'id-card': '#c4b0ff', star: '#39FF14', megaphone: '#ff8fbd', award: '#ffd83d', 'clipboard-list': '#fff', 'clipboard-check': '#39FF14', ticket: '#ff8fbd', 'badge-check': '#39FF14', trophy: '#ffd83d', zap: '#ffd83d', 'party-popper': '#6fdcff' };
const entry = `import { createElement as h } from 'react'; import { renderToStaticMarkup as r } from 'react-dom/server';
${Object.keys(STICKERS).map((n, i) => `import I${i} from './src/icons/${n}.js';`).join('\n')}
import { Glyph } from './src/pages/Client/icons.jsx';
export const glyph = (name) => r(h(Glyph, { name }));
export default (accents) => Object.fromEntries([${Object.keys(STICKERS).map((n, i) => `['${n}', I${i}]`).join(',')}].map(([n, I]) => [n, (a) => r(h(I, { size: 100, variant: 'sticker', accent: a || accents[n] }))]));`;
const built = await build({ stdin: { contents: entry, resolveDir: path.join(here, '..', '..') }, bundle: true, jsx: 'automatic', platform: 'node', format: 'cjs', write: false, define: { 'process.env.NODE_ENV': '"production"' } });
const mod = { exports: {} };
new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const art = mod.exports.default(STICKERS);
fs.writeFileSync(path.join(tmp, 'stickers.js'), `window.STICKERS = ${JSON.stringify(Object.fromEntries(Object.entries(art).map(([n, f]) => [n, f()])))}; window.GLYPHS = ${JSON.stringify(Object.fromEntries(GLYPHS.map(n => [n, mod.exports.glyph(n)])))};`);

for (const card of cards) {
    const png = path.join(tmp, `${card}.png`);
    const url = `${pathToFileURL(path.join(here, 'cards.html')).href}?card=${card}&stickers=${encodeURIComponent(pathToFileURL(path.join(tmp, 'stickers.js')).href)}`;
    execFileSync(CHROME, [
        '--headless=new', '--hide-scrollbars', '--force-device-scale-factor=1',
        '--allow-file-access-from-files', '--virtual-time-budget=8000',
        '--window-size=1200,630', `--screenshot=${png}`, url,
    ], { stdio: 'ignore' });
    const jpg = path.join(publicDir, ALL[card].path);
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '88', png, '--out', jpg], { stdio: 'ignore' });
    console.log(`public${ALL[card].path}  ${Math.round(fs.statSync(jpg).size / 1024)} KB`);
}
fs.rmSync(tmp, { recursive: true, force: true });
