/**
 * Ghumi Ghumi India's own email design (model.brand === 'ghumi'), from its logo
 * kit and trip slides: a cream page, a cobalt hero with the lockup, a big
 * lowercase headline in lime, sticker-style cards with an ink outline, and a
 * lime button. Always light: the colours are the brand, so it doesn't follow
 * the mail app's dark mode.
 *
 * Draws the same model as the main layout (layout.js calls this for the HTML and
 * keeps its own plain-text version): { eyebrow, title, hero, blocks, cta, reason }.
 * Blocks it draws: p, lead, note, list, details, items, code, qr, button, image.
 * Pure JS, like layout.js, so the admin can preview it.
 */
import { esc, isPresent, safeUrl } from './layout.js';
import { sizedJpeg } from '../../../src/lib/image.js';

export const GHUMI_MAIL = { cobalt: '#3D3BF3', lime: '#D4FF3F', bubblegum: '#FF6BB5', ink: '#0E0E12', cream: '#FFF6E8', muted: '#5E5A6B' };
const C = GHUMI_MAIL;
const FONT = "'Bricolage Grotesque','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const BODY = "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const para = (text) => esc(text).replace(/\r?\n/g, '<br>');

// A white card with an ink outline and a thicker bottom edge, like the stickers in the kit.
const STICKER = `border-collapse:separate;background:#ffffff;border:2px solid ${C.ink};border-bottom:5px solid ${C.ink};border-radius:20px`;
const label = (text) => `<p style="margin:0 0 8px;font-family:${FONT};font-size:12px;font-weight:800;letter-spacing:0.2px;text-transform:lowercase;color:${C.cobalt}">${esc(text)}</p>`;

const pill = (href, text, { bg, fg, block = false, size = 16, pad = '15px 30px' }) => `<table role="presentation" cellpadding="0" cellspacing="0" ${block ? 'width="100%"' : ''} style="margin:0 0 22px;border-collapse:separate"><tr><td align="center" bgcolor="${bg}" style="border-radius:999px;background:${bg};border:2px solid ${C.ink};border-bottom:5px solid ${C.ink}"><a href="${esc(href)}" target="_blank" style="display:block;padding:${pad};font-family:${FONT};font-size:${size}px;font-weight:800;line-height:1.2;color:${fg};text-decoration:none;text-transform:lowercase">${esc(text)}&nbsp;&rarr;</a></td></tr></table>`;

const block = (b, origin) => {
    if (!b) return '';
    if (b.p !== undefined) return isPresent(b.p) ? `<p style="margin:0 0 20px;font-family:${BODY};font-size:16px;line-height:1.65;color:${C.ink}">${para(b.p)}</p>` : '';
    if (b.lead !== undefined) return isPresent(b.lead) ? `<p style="margin:0 0 20px;font-family:${BODY};font-size:17px;line-height:1.55;font-weight:700;color:${C.ink}">${para(b.lead)}</p>` : '';
    if (b.note !== undefined) return isPresent(b.note) ? `<p style="margin:0 0 18px;font-family:${BODY};font-size:13px;line-height:1.6;color:${C.muted}">${para(b.note)}</p>` : '';
    if (b.list) {
        const items = b.list.filter(isPresent);
        return items.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px">${items.map((item, i) => `<tr><td valign="top" style="width:38px;padding:0 0 12px"><span style="display:inline-block;width:26px;height:26px;border-radius:13px;background:${C.lime};border:2px solid ${C.ink};font-family:${FONT};font-size:13px;font-weight:800;line-height:26px;text-align:center;color:${C.ink}">${i + 1}</span></td><td valign="top" style="padding:4px 0 12px;font-family:${BODY};font-size:15px;line-height:1.5;font-weight:600;color:${C.ink}">${para(item)}</td></tr>`).join('')}</table>` : '';
    }
    if (b.details) {
        const rows = b.details.filter(r => Array.isArray(r) && isPresent(r[1]));
        if (!rows.length) return '';
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;${STICKER}">
${rows.map(([k, v], i) => {
        const rule = i > 0 ? `border-top:2px dotted #D9D3C7;` : '';
        return `<tr><td style="${rule}padding:13px 16px;font-family:${FONT};font-size:12.5px;font-weight:800;text-transform:lowercase;color:${C.cobalt};white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="${rule}padding:13px 16px;font-family:${BODY};font-size:14.5px;font-weight:700;color:${C.ink};text-align:right;word-break:break-word">${para(v)}</td></tr>`;
    }).join('')}
</table>`;
    }
    if (b.items) {
        const items = b.items.filter(i => i && isPresent(i.name));
        if (!items.length) return '';
        const showPrice = items.some(i => Number(i.price) > 0);
        const cell = (n) => `${n > 0 ? 'border-top:2px dotted #D9D3C7;' : ''}padding:13px 16px;font-family:${BODY};font-size:14.5px;color:${C.ink}`;
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;${STICKER}">
${items.map((i, n) => `<tr><td style="${cell(n)};font-weight:700">${esc(i.name)}${Number(i.count) > 1 ? ` <span style="color:${C.muted};font-weight:600">× ${esc(i.count)}</span>` : ''}</td>${showPrice ? `<td style="${cell(n)};font-weight:700;text-align:right;white-space:nowrap">${Number(i.price) > 0 ? money(Number(i.price) * (Number(i.count) || 1)) : 'Free'}</td>` : ''}</tr>`).join('')}
${isPresent(b.total) && showPrice ? `<tr><td bgcolor="${C.lime}" style="padding:14px 16px;border-top:2px solid ${C.ink};background:${C.lime};border-radius:0 0 0 16px;font-family:${FONT};font-size:14px;font-weight:800;text-transform:lowercase;color:${C.ink}">${esc(b.totalLabel || 'Total')}</td><td bgcolor="${C.lime}" style="padding:14px 16px;border-top:2px solid ${C.ink};background:${C.lime};border-radius:0 0 16px 0;font-family:${FONT};font-size:17px;font-weight:800;color:${C.ink};text-align:right">${money(b.total)}</td></tr>` : ''}
</table>`;
    }
    if (b.code) {
        if (!isPresent(b.code)) return '';
        return `${label(b.label || 'Reference')}<p style="margin:0 0 24px"><span style="display:inline-block;padding:11px 18px;border-radius:14px;background:${C.ink};font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:19px;font-weight:700;letter-spacing:2px;color:${C.lime}">${esc(b.code)}</span></p>`;
    }
    if (b.qr) {
        if (!isPresent(b.qr.value)) return '';
        const src = `${origin}/api/qr?text=${encodeURIComponent(b.qr.value)}&size=360&margin=1`;
        return `<div style="margin:4px 0 24px;text-align:center"><img src="${esc(src)}" width="184" height="184" alt="${esc(b.qr.alt || 'QR code')}" style="width:184px;height:184px;padding:12px;border-radius:20px;background:#ffffff;border:2px solid ${C.ink};border-bottom:5px solid ${C.ink}" />${isPresent(b.qr.caption) ? `<p style="margin:10px 0 0;font-family:${BODY};font-size:12.5px;font-weight:600;color:${C.muted}">${esc(b.qr.caption)}</p>` : ''}</div>`;
    }
    if (b.image) {
        const src = sizedJpeg(safeUrl(b.image.url, origin), 1080);
        return src ? `<img src="${esc(src)}" alt="${esc(b.image.alt || '')}" width="520" style="width:100%;max-width:100%;height:auto;display:block;margin:0 0 24px;border-radius:18px;border:2px solid ${C.ink}" />` : '';
    }
    if (b.button) {
        const href = safeUrl(b.button.url, origin);
        return href && isPresent(b.button.label) ? pill(href, b.button.label, { bg: '#ffffff', fg: C.ink, size: 14, pad: '11px 22px' }) : '';
    }
    return '';
};

/**
 * The HTML for a Ghumi Ghumi email.
 * { model, blocks, origin, heroSrc, ctaHref, hasCta, preheader, preheaderPad, year, footLinks: [[label, href]] }
 */
export const ghumiHtml = ({ model, blocks, origin, heroSrc, ctaHref, hasCta, preheader, preheaderPad = '', year, footLinks = [] }) => {
    const hero = heroSrc ? sizedJpeg(heroSrc, 1200) : '';
    // The headline in two colours, as on the slides: the last word or two in lime.
    const words = String(model.title || '').trim().split(/\s+/).filter(Boolean);
    const split = words.length > 2 ? Math.ceil(words.length / 2) : words.length;
    const headline = `${esc(words.slice(0, split).join(' '))}${words.length > split ? `<br><span style="color:${C.lime}">${esc(words.slice(split).join(' '))}</span>` : ''}`;
    return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light only" />
<meta name="supported-color-schemes" content="light only" />
<title>${esc(model.subject || 'Ghumi Ghumi India')}</title>
<style>
:root{color-scheme:light only}
body{margin:0;padding:0;-webkit-text-size-adjust:100%}
a{color:${C.cobalt}}
@media (max-width:600px){.g-wrap{padding:0!important}.g-hero{border-radius:0 0 28px 28px!important;padding:22px 22px 26px!important}.g-body{padding:24px 18px 4px!important}.g-title{font-size:36px!important}.g-foot{padding:8px 22px 30px!important}}
</style>
</head>
<body style="margin:0;padding:0;background:${C.cream}">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${esc(preheader)}${preheaderPad}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.cream}" style="background:${C.cream}">
<tr><td align="center" class="g-wrap" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td class="g-hero" bgcolor="${C.cobalt}" style="padding:26px 30px 30px;background:${C.cobalt};border-radius:28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td align="left" valign="middle"><a href="https://ghumighumiindia.com" target="_blank" style="display:inline-block;text-decoration:none"><img src="${esc(`${origin}/brand/ghumi-logo-email.png`)}" alt="Ghumi Ghumi India" width="176" height="46" style="display:block;width:176px;height:46px;border:0" /></a></td>
${isPresent(model.badge || model.eyebrowTag) ? `<td align="right" valign="middle"><span style="display:inline-block;padding:7px 13px;border-radius:999px;background:${C.cream};font-family:${FONT};font-size:12px;font-weight:800;text-transform:lowercase;color:${C.cobalt}">${esc(model.badge || model.eyebrowTag)}</span></td>` : ''}
</tr></table>
${hero ? `<img src="${esc(hero)}" alt="${esc(model.hero?.alt || '')}" width="540" style="display:block;width:100%;max-width:100%;height:auto;margin:22px 0 0;border-radius:18px;border:5px solid ${C.cream}" />` : ''}
<h1 class="g-title" style="margin:${hero ? '22px' : '30px'} 0 0;font-family:${FONT};font-size:44px;line-height:0.98;font-weight:800;letter-spacing:-1.8px;text-transform:lowercase;color:${C.cream}">${headline}</h1>
${isPresent(model.tagline) ? `<p style="margin:14px 0 0;font-family:${BODY};font-size:16px;line-height:1.5;color:${C.cream}">${esc(model.tagline)}</p>` : ''}
</td></tr>
<tr><td class="g-body" style="padding:28px 26px 4px">
${blocks.map(b => block(b, origin)).join('\n')}
${hasCta ? pill(ctaHref, model.cta.label, { bg: C.lime, fg: C.ink, block: true }) : ''}
</td></tr>
<tr><td class="g-foot" align="center" style="padding:8px 30px 34px;text-align:center">
<p style="margin:0 0 14px;font-family:${FONT};font-size:20px;font-weight:800;letter-spacing:-0.6px;text-transform:lowercase;color:${C.cobalt}">let&rsquo;s roam together<span style="color:${C.bubblegum}">.</span></p>
<p style="margin:0 0 16px;font-family:${BODY};font-size:13px;line-height:1.7;font-weight:600;color:${C.ink}"><a href="mailto:hello@ghumighumiindia.com" style="color:${C.ink};text-decoration:underline">hello@ghumighumiindia.com</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="https://instagram.com/ghumighumiindia" target="_blank" style="color:${C.ink};text-decoration:underline">@ghumighumiindia</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="https://ghumighumiindia.com" target="_blank" style="color:${C.ink};text-decoration:underline">ghumighumiindia.com</a></p>
${isPresent(model.reason) ? `<p style="margin:0 auto 10px;max-width:440px;font-family:${BODY};font-size:12px;line-height:1.6;color:${C.muted}">${esc(model.reason)}</p>` : ''}
<p style="margin:0 auto 10px;max-width:440px;font-family:${BODY};font-size:12px;line-height:1.6;color:${C.muted}">Ghumi Ghumi India trips are booked and paid for through <a href="${esc(origin)}" target="_blank" style="color:${C.muted};font-weight:700">Newbi</a>.</p>
<p style="margin:0;font-family:${BODY};font-size:12px;line-height:1.6;color:${C.muted}">${footLinks.map(([text, href]) => `<a href="${esc(href)}" target="_blank" style="color:${C.muted};text-decoration:underline">${esc(text)}</a>`).join('&nbsp;&nbsp;·&nbsp;&nbsp;')}&nbsp;&nbsp;·&nbsp;&nbsp;© ${year} Ghumi Ghumi India</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
};
