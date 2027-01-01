import { sizedJpeg } from '../../../src/lib/image.js';
import { esc, isPresent, safeUrl } from './layout.js';

/*
 * The app's own style as an email: one big headline, one block holding the thing the email is about, then
 * plain rows with thin lines. No boxes in boxes. Two looks (the user's call: a brand's email isn't a student's):
 *   look 'poster'   playful, for students and fans: a green key word, a bright block, sticker art
 *   look 'client'   calm, for brands: their own dark card, greys, a black or white button. No stickers, no brights
 *
 * model: { client, before, title, word (a part of title), blocks, cta, reason }
 * blocks, besides { p } and { note }:
 *   { panel: { color, art, label, big, line, mono } }   the bright block
 *   { card: { name, logo, label, big, line, bars: [numbers], barsNote } }   the client's card (look 'client')
 *   { pics: [{ image, title, tag }], url }  work to look at; one is shown large
 *   { bubble, from }                        a message
 *   { rows: [[label, value]], title }       facts
 *   { lines: [[head, text]], title }        things to know
 * Art is made by scripts/email-art.mjs.
 */
export const COLORS = { yellow: '#ffd83d', pink: '#ff8fbd', sky: '#6fdcff', lilac: '#b9a6ff', green: '#39FF14' };
const INK = '#0b0d12';
const FONT = "Outfit,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const para = (t) => esc(t).replace(/\r?\n/g, '<br>');
const color = (c) => COLORS[c] || COLORS.yellow;
const filled = (list) => (Array.isArray(list) ? list : []).filter(r => Array.isArray(r) && isPresent(r[0]) && isPresent(r[1]));
const table = (inner, style = '', attrs = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ${attrs} style="border-collapse:separate;${style}">${inner}</table>`;
const heading = (t) => (isPresent(t) ? `<h2 class="ink" style="margin:0 0 6px;font-size:19px;line-height:1.3;font-weight:800;letter-spacing:-.3px;color:#ffffff">${esc(t)}</h2>` : '');

/* A number a day, as bars. The highest has its own colour. */
const bars = (list, { bar, best }) => {
    const values = (list || []).map(n => Math.max(0, Number(n) || 0));
    const top = Math.max(0, ...values);
    if (values.length < 3 || !top) return '';
    const peak = values.indexOf(top);
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;table-layout:fixed"><tr>${values.map((v, i) => `<td valign="bottom" style="height:72px;padding:0 1px;font-size:0;line-height:0"><div style="height:${Math.max(3, Math.round((v / top) * 72))}px;background:${i === peak ? best : bar};border-radius:4px 4px 0 0;font-size:0;line-height:0">&nbsp;</div></td>`).join('')}</tr></table>`;
};

const panel = (p, { origin }) => {
    const bg = color(p.color);
    const size = String(p.big || '').length > 11 ? 34 : String(p.big || '').length > 8 ? 46 : 60;
    return table(`${p.art ? `<tr><td style="padding:0;font-size:0;line-height:0"><img src="${esc(`${origin}/brand/email/${p.art}.png`)}" alt="" width="560" style="display:block;width:100%;height:auto;border:0" /></td></tr>` : ''}
<tr><td class="panel" align="center" bgcolor="${bg}" style="padding:${p.art ? '14px' : '34px'} 26px 32px;background:${bg};border-radius:${p.art ? '0 0 32px 32px' : '32px'};text-align:center;color:${INK}">
${isPresent(p.label) ? `<p style="margin:0 0 4px;font-size:16px;line-height:1.35;font-weight:700;color:${INK}">${esc(p.label)}</p>` : ''}
${isPresent(p.big) ? `<p class="${size === 60 ? 'huge' : 'big'}" style="margin:0;font-family:${p.mono ? 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace' : FONT};font-size:${size}px;line-height:1.05;font-weight:900;letter-spacing:${p.mono ? '6px;padding-left:6px' : '-2px'};color:${INK};word-break:break-word">${esc(p.big)}</p>` : ''}
${isPresent(p.line) ? `<p style="margin:8px 0 0;font-size:16px;line-height:1.4;font-weight:600;color:${INK}">${esc(p.line)}</p>` : ''}
</td></tr>`, 'margin:0 0 34px');
};

/* The client's own card, as on their sign-in page: their logo and name, with what the email is about on it. */
const card = (c, { origin }) => {
    const logo = sizedJpeg(safeUrl(c.logo, origin), 480);
    const tile = logo
        ? `<td align="center" valign="middle" bgcolor="#ffffff" style="width:60px;height:60px;background:#ffffff;border-radius:17px"><img src="${esc(logo)}" alt="" width="48" style="display:block;width:48px;max-height:48px;height:auto;object-fit:contain;border:0;margin:0 auto" /></td>`
        : `<td align="center" valign="middle" bgcolor="#ffffff" style="width:60px;height:60px;background:#ffffff;border-radius:17px;font-size:29px;font-weight:800;color:${INK}">${esc(String(c.name || 'N').charAt(0).toUpperCase())}</td>`;
    const long = String(c.big || '').length;
    const size = long > 22 ? 28 : long > 11 ? 34 : 54;
    const chart = bars(c.bars, { bar: '#4b525c', best: COLORS.green });
    return table(`<tr><td class="client" bgcolor="#14171b" style="padding:26px 28px 28px;background:#14171b;background-image:radial-gradient(90% 120% at 100% 0%,rgba(57,255,20,.3),rgba(57,255,20,0) 62%),linear-gradient(135deg,#22262b,#0d0f12);border:1px solid #2c3138;border-radius:28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${tile}<td valign="middle" style="padding-left:14px;font-size:17px;line-height:1.3;font-weight:700;color:#ffffff;word-break:break-word">${esc(c.name)}</td></tr></table>
${isPresent(c.label) ? `<p style="margin:44px 0 4px;font-size:15px;line-height:1.4;color:#b9bec6">${esc(c.label)}</p>` : '<div style="height:44px;line-height:44px;font-size:0">&nbsp;</div>'}
${isPresent(c.big) ? `<p class="${size === 54 ? 'huge' : 'big'}" style="margin:0;font-size:${size}px;line-height:1.1;font-weight:800;letter-spacing:${size === 54 ? '-1.6px' : '-.6px'};color:#ffffff;word-break:break-word">${esc(c.big)}</p>` : ''}
${isPresent(c.line) ? `<p style="margin:6px 0 0;font-size:16px;line-height:1.45;color:#d4d7dc">${esc(c.line)}</p>` : ''}
${chart}${chart && isPresent(c.barsNote) ? `<p style="margin:10px 0 0;font-size:13px;line-height:1.4;color:#b9bec6">${esc(c.barsNote)}</p>` : ''}</td></tr>`, 'margin:0 0 34px');
};

/* Work sits on a quiet grey mat, whole and uncropped, whatever its shape. */
const pics = (list, url, { origin }) => {
    const href = safeUrl(url, origin);
    const items = (list || []).filter(c => c && isPresent(c.title));
    if (!items.length) return '';
    const link = (inner) => (href ? `<a href="${esc(href)}" target="_blank" style="text-decoration:none;color:${INK}">${inner}</a>` : inner);
    const one = items.length === 1;
    const mat = (c) => {
        const src = sizedJpeg(safeUrl(c.image, origin), 1080);
        const img = src
            ? `<img class="${one ? '' : 'pic'}" src="${esc(src)}" alt="${esc(c.title)}" style="display:block;margin:0 auto;max-width:100%;max-height:${one ? 440 : 190}px;width:auto;height:auto;border:0;border-radius:${one ? 16 : 10}px" />`
            : `<span class="soft" style="display:block;padding:${one ? '60px 0' : '0'};font-size:15px;line-height:1.4;font-weight:600;color:#a3a9b3">Open to see it</span>`;
        return table(`<tr><td class="${one ? 'tint' : 'tint mat'}" align="center" valign="middle" bgcolor="#181b20" style="padding:${one ? '26px' : '16px'};${one ? '' : 'height:190px;'}background:#181b20;border-radius:${one ? 28 : 22}px">${link(img)}</td></tr>`)
            + `<p class="ink" style="margin:${one ? '16px 0 2px;font-size:22px' : '10px 0 2px;font-size:16px'};line-height:1.3;font-weight:800;letter-spacing:-.3px;color:#ffffff;word-break:break-word">${esc(c.title)}</p>${isPresent(c.tag) ? `<p class="soft" style="margin:0;font-size:14px;line-height:1.45;color:#a3a9b3">${esc(c.tag)}</p>` : ''}`;
    };
    if (one) return `<div style="margin:0 0 30px">${mat(items[0])}${isPresent(items[0].text) ? `<p class="txt" style="margin:8px 0 0;font-size:16px;line-height:1.55;color:#d4d7dc">${para(items[0].text)}</p>` : ''}</div>`;
    const rows = [];
    for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).map(mat));
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;table-layout:fixed">${rows.map(([a, b]) => `<tr><td width="50%" valign="top" style="padding:0 7px 22px 0">${a}</td><td width="50%" valign="top" style="padding:0 0 22px 7px">${b || '&nbsp;'}</td></tr>`).join('')}</table>`;
};

const block = (b, ctx) => {
    if (!b) return '';
    if (b.panel) return panel(b.panel, ctx);
    if (b.card) return card(b.card, ctx);
    if (b.pics) return pics(b.pics, b.url, ctx);
    if (b.bubble !== undefined) {
        return isPresent(b.bubble) ? `${table(`<tr><td class="tint ink" bgcolor="#181b20" style="padding:24px 26px;background:#181b20;border-radius:26px 26px 26px 6px;font-size:19px;line-height:1.55;font-weight:500;color:#ffffff;word-break:break-word">${para(b.bubble)}</td></tr>`)}${isPresent(b.from) ? `<p class="soft" style="margin:10px 0 32px 4px;font-size:14px;color:#a3a9b3">${esc(b.from)}</p>` : '<div style="height:30px"></div>'}` : '';
    }
    if (b.rows) {
        const rows = filled(b.rows);
        return rows.length ? `${heading(b.title)}${table(rows.map(([l, v], i) => `<tr><td class="soft line" valign="top" style="${i ? 'border-top:1px solid #262b33;' : ''}padding:15px 16px 15px 0;font-size:16px;line-height:1.4;color:#a3a9b3;white-space:nowrap">${esc(l)}</td><td class="ink line" align="right" valign="top" style="${i ? 'border-top:1px solid #262b33;' : ''}padding:15px 0;font-size:16px;line-height:1.4;font-weight:700;color:#ffffff;text-align:right;word-break:break-word">${para(v)}</td></tr>`).join(''), 'margin:0 0 30px')}` : '';
    }
    if (b.lines) {
        const rows = filled(b.lines);
        return rows.length ? `${heading(b.title)}${table(rows.map(([h, t], i) => `<tr><td class="line" style="${i ? 'border-top:1px solid #262b33;' : ''}padding:15px 0"><p class="ink" style="margin:0 0 1px;font-size:17px;line-height:1.35;font-weight:800;color:#ffffff">${esc(h)}</p><p class="soft" style="margin:0;font-size:15px;line-height:1.5;color:#a3a9b3">${para(t)}</p></td></tr>`).join(''), 'margin:0 0 30px')}` : '';
    }
    if (isPresent(b.p)) return `<p class="txt" style="margin:0 0 30px;font-size:17px;line-height:1.6;color:#d4d7dc">${para(b.p)}</p>`;
    if (isPresent(b.note)) return `<p class="soft" style="margin:0 0 28px;font-size:14px;line-height:1.6;color:#a3a9b3">${para(b.note)}</p>`;
    return '';
};

/** The same block in the plain-text version. */
export const posterText = (b) => {
    if (b?.panel) return [b.panel.label, b.panel.big, b.panel.line].filter(isPresent).join('\n');
    if (b?.card) return [b.card.name, b.card.label, b.card.big, b.card.line].filter(isPresent).join('\n');
    if (b?.pics) return b.pics.filter(c => isPresent(c?.title)).map(c => `- ${[c.title, c.tag].filter(isPresent).join(' · ')}`).join('\n');
    if (b?.bubble !== undefined) return isPresent(b.bubble) ? `"${b.bubble}"` : '';
    if (b?.rows || b?.lines) { const rows = filled(b.rows || b.lines); return rows.length ? [b.title, ...rows.map(([l, v]) => `${l}: ${v}`)].filter(isPresent).join('\n') : ''; }
    return '';
};

/* The headline, with its key word as the green sticker. */
const headline = (title, word) => {
    const t = String(title || '');
    const at = isPresent(word) ? t.lastIndexOf(word) : -1;
    if (at < 0) return esc(t);
    return `${esc(t.slice(0, at))}<span style="padding:0 .16em .03em;border-radius:.2em;background:${COLORS.green};color:${INK};-webkit-box-decoration-break:clone;box-decoration-break:clone">${esc(word)}</span>${esc(t.slice(at + word.length))}`;
};

export const posterHtml = ({ model, blocks, origin, ctaHref, hasCta, preheader, preheaderPad = '', year, footLinks = [] }) => {
    const ctx = { origin };
    const calm = model.look === 'client';
    const logo = (file, cls, hide) => `<img class="${cls}" src="${esc(`${origin}/brand/${file}`)}" alt="newbi.live" width="92" style="display:${hide ? 'none' : 'block'};width:92px;height:auto;border:0" />`;
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<title>${esc(model.subject || 'Newbi')}</title>
<style>
body{margin:0;padding:0;-webkit-text-size-adjust:100%}
@media (prefers-color-scheme:light){
.dk{display:none!important}.lt{display:block!important}
body,.bg{background:#ffffff!important}
.ink{color:#0b0d12!important}.txt{color:#3a404a!important}.soft,.soft a{color:#646b76!important}
.line{border-color:#e6e8ec!important}.tint{background:#f2f3f5!important}
.plainbtn{background:#0b0d12!important}.plainbtn a{color:#ffffff!important}
}
@media (max-width:600px){
.wrap{padding:22px 20px 34px!important}.title{font-size:${calm ? 31 : 34}px!important}.top{padding-bottom:34px!important}
.huge{font-size:${calm ? 46 : 52}px!important}.pic{max-height:130px!important}.mat{height:130px!important;padding:12px!important}
.panel{padding-left:18px!important;padding-right:18px!important}.client{padding:22px 22px 24px!important}
}
</style>
</head>
<body class="bg" style="margin:0;padding:0;background:#08090c;font-family:${FONT}">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${esc(preheader)}${preheaderPad}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg" bgcolor="#08090c" style="background:#08090c"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:608px"><tr><td class="wrap" align="left" style="padding:36px 24px 48px;text-align:left">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="top" valign="middle" style="padding:0 0 44px"><a href="${esc(origin)}" target="_blank" style="display:inline-block;text-decoration:none">${logo('newbi-logo-email.png', 'dk')}<!--[if !mso]><!-->${logo('newbi-logo-email-light.png', 'lt', true)}<!--<![endif]--></a></td>${isPresent(model.client) ? `<td class="top soft" align="right" valign="middle" style="padding:0 0 44px 16px;font-size:15px;line-height:1.3;font-weight:600;color:#a3a9b3">${esc(model.client)}</td>` : ''}</tr></table>
<h1 class="title ink" style="margin:0 0 30px;font-size:${calm ? 40 : 45}px;line-height:1.28;font-weight:800;letter-spacing:-.7px;word-spacing:.06em;color:#ffffff;word-break:break-word">${isPresent(model.before) ? `<span class="soft" style="color:#8f96a1">${esc(model.before)}</span><br>` : ''}${calm ? esc(model.title) : headline(model.title, model.word)}</h1>
${blocks.map(b => block(b, ctx)).join('\n')}
${hasCta ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:2px 0 40px;border-collapse:separate"><tr><td align="center" class="${calm ? 'plainbtn' : ''}" bgcolor="${calm ? '#ffffff' : COLORS.green}" style="border-radius:${calm ? '18px' : '999px'};background:${calm ? '#ffffff' : COLORS.green};${calm ? '' : 'border-bottom:5px solid #1fa50a'}"><a href="${esc(ctaHref)}" target="_blank" style="display:block;padding:${calm ? '19px 24px' : '19px 24px 17px'};border-radius:${calm ? '18px' : '999px'};font-size:18px;line-height:1.2;font-weight:800;color:${INK};text-decoration:none">${esc(model.cta.label)}</a></td></tr></table>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="line soft" style="border-top:1px solid #262b33;padding:22px 0 0;font-size:13px;line-height:1.65;color:#8f96a1">${isPresent(model.reason) ? `${esc(model.reason)}<br>` : ''}${[...footLinks, ['Instagram', 'https://www.instagram.com/newbi.live']].map(([l, h]) => `<a class="soft" href="${esc(h)}" target="_blank" style="color:#8f96a1;text-decoration:underline">${esc(l)}</a>`).join('&nbsp;&nbsp; ')}<br>© ${year} newbi.live. All rights reserved.</td></tr></table>
</td></tr></table>
</td></tr></table>
</body>
</html>`;
};
