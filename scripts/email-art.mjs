// The art at the top of the poster emails' bright blocks (api/_lib/mail/posterLayout.js):
// a coloured panel's top edge with one big sticker standing out of it, as public/brand/email/<name>.png.
//   node scripts/email-art.mjs
// Needs Chrome. The colours are COLORS in posterLayout.js, so panel and art always match.
// Mail apps keep a picture by its address: give a changed one a new name.
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { build } from 'esbuild';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { ART, COLORS } from '../api/_lib/mail/posterLayout.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public/brand/email');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// A panel has a `picture`, or an `icon` from src/icons with its `accent`.
const PANELS = Object.fromEntries(Object.entries({
    'top-campus': { picture: path.join(root, 'src/assets/campus/campus.webp'), word: 'CAMPUS' },
    'top-ticket': { icon: 'ticket', accent: COLORS.pink, word: 'TICKET' },
    'top-list': { icon: 'clipboard-check', accent: COLORS.yellow, word: 'GUESTLIST' },
    'top-void': { icon: 'ticket-x', accent: COLORS.yellow, word: 'NOT VALID' },
    'top-paid': { icon: 'receipt-indian-rupee', accent: COLORS.yellow, word: 'PAID' },
    'top-payout': { icon: 'wallet', accent: COLORS.sky, word: 'PAYOUT' },
    'top-creators': { icon: 'camera', accent: COLORS.yellow, word: 'CREATORS' },
    'top-approved': { icon: 'badge-check', accent: COLORS.green, word: 'APPROVED' },
    'top-changes': { icon: 'pencil', accent: COLORS.yellow, word: 'CHANGES' },
    'top-key': { icon: 'key-round', accent: COLORS.yellow, word: 'ACCOUNT' },
    'top-welcome': { icon: 'party-popper', accent: COLORS.pink, word: 'WELCOME' },
    'top-gift': { icon: 'gift', accent: COLORS.yellow, word: 'GIVEAWAY' },
    'top-group': { icon: 'messages-square', accent: COLORS.green, word: 'JOIN IN' },
    'top-rate': { icon: 'star', accent: COLORS.pink, word: 'HOW WAS IT' },
    'top-mail': { icon: 'mail-open', accent: COLORS.pink, word: 'HELLO AGAIN' },
}).map(([name, p]) => [name, { ...p, color: COLORS[ART[name]] }]));
// Names after the command draw only those.
const only = process.argv.slice(2);

const icons = [...new Set(Object.values(PANELS).map(p => p.icon).filter(Boolean))];
const built = await build({
    stdin: {
        contents: `import { createElement as h } from 'react'; import { renderToStaticMarkup as r } from 'react-dom/server';
${icons.map((n, i) => `import I${i} from './src/icons/${n}.js';`).join('\n')}
const all = { ${icons.map((n, i) => `'${n}': I${i}`).join(', ')} };
export default (name, accent, size) => r(h(all[name], { size, variant: 'sticker', accent }));`,
        resolveDir: root,
    },
    bundle: true, platform: 'node', format: 'cjs', write: false, define: { 'process.env.NODE_ENV': '"production"' },
});
const mod = { exports: {} };
new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const sticker = mod.exports.default;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'newbi-email-art-'));
const shoot = (name, html, w, h) => {
    const page = path.join(tmp, `${name}.html`);
    const file = path.join(out, `${name}.png`);
    fs.rmSync(file, { force: true });
    fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;position:relative;font-family:Outfit,Inter,'Helvetica Neue',Arial,sans-serif">${html}`);
    // Chrome can stay open after the picture is written, so it is given a few seconds and then stopped.
    try {
        execFileSync(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--force-device-scale-factor=2', '--default-background-color=00000000', '--allow-file-access-from-files',
            `--user-data-dir=${path.join(tmp, `p-${name}`)}`, `--window-size=${w},${h}`, `--screenshot=${file}`, pathToFileURL(page).href], { stdio: 'ignore', timeout: 8000 });
    } catch (e) { if (!fs.existsSync(file)) throw e; }
    console.log(`public/brand/email/${name}.png  ${Math.round(fs.statSync(file).size / 1024)} KB`);
};

for (const [name, p] of Object.entries(PANELS)) {
    if (only.length && !only.includes(name)) continue;
    const rows = [0, 1].map(i => `<div style="white-space:nowrap;font-weight:900;font-size:54px;line-height:56px;letter-spacing:-2px;margin-left:${i ? -150 : -40}px">${`${p.word} `.repeat(8)}</div>`).join('');
    const art = p.picture
        ? `<img src="${pathToFileURL(p.picture).href}" style="position:absolute;left:50%;top:0;height:196px;transform:translateX(-50%)">`
        : `<div style="position:absolute;left:50%;top:12px;transform:translateX(-50%) rotate(-7deg)">${sticker(p.icon, p.accent, 168)}</div>`;
    shoot(name, `<div style="position:absolute;inset:72px 0 0;background:${p.color};border-radius:32px 32px 0 0;overflow:hidden"><div style="color:rgba(0,0,0,.09);padding-top:10px;-webkit-mask-image:linear-gradient(#000 55%,transparent 96%)">${rows}</div></div>${art}`, 560, 204);
}
fs.rmSync(tmp, { recursive: true, force: true });
