import { sizedJpeg } from '../../../src/lib/image.js';
import { esc, isPresent, safeUrl, sanitizeHtml } from './layout.js';

/*
 * The email design: the app's own style. One big headline, one block holding the thing the email is about, then
 * plain rows with thin lines. No boxes in boxes. Every email uses it except Ghumi Ghumi India's trips
 * (ghumiLayout.js). Three looks (the user's call: a brand's email isn't a student's):
 *   look 'poster'   playful, for students, fans and creators (the default): a green key word, a bright block, sticker art
 *   look 'client'   calm, for brands and paperwork: the amount or name set very big on the base, their logo across from ours,
 *                   a black or white button. No stickers, no brights, no dark card
 *                   (the user had it removed)
 *   look 'paper'    invoices and proposals, the design they always had (the user's word): the white PDF card,
 *                   plain rows ending in the amount (the three tiles were rejected), a green button and the team's sign-off
 *
 * Both sit on the emails' base design, which the user wants kept: the framed card, the dot matrix with the big
 * "N." in the corner (card-bg.png), and the N. footer.
 *
 * model: { client, logo (shown beside client), before, title, word (a part of title), hero: { url, alt }, blocks, cta, reason }
 * hero is a picture on its own; an event's or campaign's picture goes in the panel instead (panel.image).
 * blocks:
 *   { panel: { art, color, image, alt, label, big, line, mono, qr, code, codeLabel } }   the bright block
 *   { document: { kind, name, meta: [texts], url, label } }   an invoice or a proposal as a file (look 'paper')
 *   { figure: { label, big, line, bars: [numbers], barsNote } }   the one thing to know (look 'client')
 *   { pics: [{ image, title, tag }], url }  work to look at; one is shown large
 *   { bubble, from }                        a message
 *   { rows: [[label, value]], title, total: [label, value], sum: [label, amount] (set big), wrap }   facts, or what was bought (wrap: long labels)
 *   { lines: [[head, text]], title, numbered }   things to know, or steps in order
 *   { story: { title, tag, text, image, url, label, compact } }      a post
 *   { file: { name, line } }                an attachment
 *   { button: { label, url } }              a second, quieter button
 *   { heading } { p } { note } { html }     html is what staff wrote in the editor, sanitised
 * Art is made by scripts/email-art.mjs; each piece has its panel's colour baked in (ART).
 */
export const COLORS = { yellow: '#ffd83d', pink: '#ff8fbd', sky: '#6fdcff', lilac: '#b9a6ff', green: '#39FF14' };
export const ART = {
    'top-campus': 'yellow', 'top-ticket': 'yellow', 'top-list': 'pink', 'top-void': 'pink', 'top-paid': 'sky', 'top-payout': 'yellow',
    'top-creators': 'pink', 'top-approved': 'yellow', 'top-changes': 'lilac', 'top-key': 'sky', 'top-welcome': 'yellow',
    'top-gift': 'pink', 'top-group': 'lilac', 'top-rate': 'yellow', 'top-mail': 'sky',
};
const INK = '#0b0d12';
const FONT = "Outfit,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const para = (t) => esc(t).replace(/\r?\n/g, '<br>');
const color = (c) => COLORS[c] || COLORS.yellow;
const filled = (list) => (Array.isArray(list) ? list : []).filter(r => Array.isArray(r) && isPresent(r[0]) && isPresent(r[1]));
const headed = (list) => (Array.isArray(list) ? list : []).filter(r => Array.isArray(r) && isPresent(r[0]));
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

const sizeFor = (text) => { const n = String(text || '').length; return n > 40 ? 25 : n > 11 ? 34 : n > 8 ? 46 : 60; };

/* The bright block: a picture or a sticker on top, then the one thing to know. */
const panel = (p, { origin }) => {
    const bg = color(ART[p.art] || p.color);
    const size = sizeFor(p.big);
    const photo = sizedJpeg(safeUrl(p.image, origin), 1200);
    const art = !photo && p.art ? `${origin}/brand/email/${p.art}.png` : '';
    const text = (t, style) => (isPresent(t) ? `<p style="margin:0;color:${INK};word-break:break-word;${style}">${esc(t)}</p>` : '');
    const qr = isPresent(p.qr) ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:22px auto 0;border-collapse:separate"><tr><td bgcolor="#ffffff" style="padding:14px;background:#ffffff;border-radius:24px;font-size:0;line-height:0"><img src="${esc(`${origin}/api/qr?text=${encodeURIComponent(p.qr)}&size=400&margin=1`)}" width="200" height="200" alt="Entry QR code" style="display:block;width:200px;height:200px;border:0" /></td></tr></table>` : '';
    return table(`${photo || art ? `<tr><td style="padding:0;font-size:0;line-height:0"><img src="${esc(photo || art)}" alt="${esc(photo ? p.alt || '' : '')}" width="560" style="display:block;width:100%;height:auto;border:0${photo ? ';border-radius:32px 32px 0 0' : ''}" /></td></tr>` : ''}
<tr><td class="panel" align="center" bgcolor="${bg}" style="padding:${photo ? '26px' : art ? '14px' : '34px'} 26px 32px;background:${bg};border-radius:${photo || art ? '0 0 32px 32px' : '32px'};text-align:center;color:${INK}">
${text(p.label, 'margin:0 0 4px;font-size:16px;line-height:1.35;font-weight:700')}
${isPresent(p.big) ? `<p class="${size === 60 ? 'huge' : 'big'}" style="margin:0;font-family:${p.mono ? 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace' : FONT};font-size:${size}px;line-height:${size > 34 ? 1.05 : 1.15};font-weight:900;letter-spacing:${p.mono ? '6px;padding-left:6px' : size > 34 ? '-2px' : '-.8px'};color:${INK};word-break:break-word">${esc(p.big)}</p>` : ''}
${text(p.line, 'margin:8px 0 0;font-size:16px;line-height:1.4;font-weight:600')}
${qr}${isPresent(p.code) ? `${text(p.codeLabel || 'Reference', 'margin:20px 0 0;font-size:13px;line-height:1.4;font-weight:600')}${text(p.code, 'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:20px;line-height:1.35;font-weight:700;letter-spacing:1.5px')}` : ''}
</td></tr>`, 'margin:0 0 34px');
};

/* lm is for amounts like ₹12,34,567, which must stay on one line on a phone. */
const bigSize = (t) => (t.length > 30 ? 'sm' : t.length > 11 ? 'md' : t.length > 8 ? 'lm' : 'lg');

/* The one thing to know, set big straight on the base, ending in the green dot of "N.". No box around it. */
const figure = (f) => {
    const big = String(f.big || '').trim();
    const size = bigSize(big);
    const px = { sm: 36, md: 50, lm: 68, lg: 80 }[size];
    const chart = bars(f.bars, { bar: '#59616d', best: COLORS.green });
    return `<div style="margin:0 0 34px">
${isPresent(f.label) ? `<p class="soft" style="margin:0 0 ${size === 'lg' ? 2 : 6}px;font-size:17px;line-height:1.4;font-weight:600;color:#a3a9b3">${esc(f.label)}</p>` : ''}
${big ? `<p class="ink fig-${size}" style="margin:0;font-size:${px}px;line-height:1.06;font-weight:900;letter-spacing:${size[0] === 'l' ? '-2.5px' : '-1.2px'};color:#ffffff;word-break:break-word">${esc(big)}${/[.!?…]$/.test(big) ? '' : `<span class="dot" style="color:${COLORS.green}">.</span>`}</p>` : ''}
${isPresent(f.line) ? `<p class="ink" style="margin:8px 0 0;font-size:19px;line-height:1.4;font-weight:700;color:#ffffff">${esc(f.line)}</p>` : ''}
${chart}${chart && isPresent(f.barsNote) ? `<p class="soft" style="margin:10px 0 0;font-size:14px;line-height:1.4;color:#a3a9b3">${esc(f.barsNote)}</p>` : ''}</div>`;
};

/* An invoice or a proposal as a file: a white card with a PDF tile, what matters on it, and a link to open it. */
const documentCard = (d, { origin }) => {
    const href = safeUrl(d.url, origin);
    const meta = (d.meta || []).filter(isPresent).map(esc).join('&nbsp;&nbsp;·&nbsp;&nbsp;');
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="paper" bgcolor="#ffffff" style="margin:0 0 18px;border-collapse:separate;background:#ffffff;border:1px solid #ffffff;border-radius:22px;overflow:hidden">
<tr><td style="padding:20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="68" valign="middle" style="width:68px"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td align="center" valign="middle" bgcolor="${INK}" style="width:52px;height:64px;border-radius:10px 18px 10px 10px;background:${INK};border-bottom:4px solid ${COLORS.green};font-size:12px;font-weight:900;letter-spacing:1px;color:#ffffff">PDF</td></tr></table></td>
<td valign="middle"><p style="margin:0 0 2px;font-size:13px;line-height:1.4;font-weight:600;color:#6b7280">${esc(d.kind)}</p><p style="margin:0 0 3px;font-size:18px;line-height:1.3;font-weight:800;letter-spacing:-.2px;color:${INK};word-break:break-word">${esc(d.name)}</p>${meta ? `<p style="margin:0;font-size:14px;line-height:1.5;color:#565e6b">${meta}</p>` : ''}</td>
</tr></table></td></tr>
${href ? `<tr><td align="center" style="padding:0;border-top:1px solid #e5e7eb"><a href="${esc(href)}" target="_blank" style="display:block;padding:16px 18px;font-size:15px;font-weight:800;color:${INK};text-decoration:none">${esc(d.label)}&nbsp;&nbsp;&rarr;</a></td></tr>` : ''}
</table>`;
};

/* Who it's for, across from our logo: their logo and name. */
const forWhom = ({ name, logo }, { origin }) => {
    const src = sizedJpeg(safeUrl(logo, origin), 480);
    if (!src && !isPresent(name)) return '';
    return `<table role="presentation" align="right" cellpadding="0" cellspacing="0"><tr>${isPresent(name) ? `<td class="soft" align="right" valign="middle" style="font-size:15px;line-height:1.3;font-weight:600;color:#a3a9b3;word-break:break-word">${esc(name)}</td>` : ''}${src ? `<td valign="middle" style="padding-left:12px"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td class="line" align="center" valign="middle" bgcolor="#ffffff" style="width:44px;height:44px;background:#ffffff;border:1px solid #ffffff;border-radius:13px"><img src="${esc(src)}" alt="" width="34" style="display:block;width:34px;max-height:34px;height:auto;object-fit:contain;border:0;margin:0 auto" /></td></tr></table></td>` : ''}</tr></table>`;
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

/* A post: its picture, what it is and a link. Compact ones are a row with a small picture. */
const story = (st, { origin }) => {
    if (!isPresent(st.title)) return '';
    const href = safeUrl(st.url, origin);
    const img = safeUrl(st.image, origin);
    const link = (inner, style = '', cls = '') => (href ? `<a class="${cls}" href="${esc(href)}" target="_blank" style="text-decoration:none;${style}">${inner}</a>` : inner);
    const tag = isPresent(st.tag) ? `<p class="soft" style="margin:0 0 3px;font-size:14px;line-height:1.4;color:#a3a9b3">${esc(st.tag)}</p>` : '';
    if (st.compact) {
        return table(`<tr>${img ? `<td class="line" width="100" valign="middle" style="width:100px;border-top:1px solid #262b33;padding:16px 16px 16px 0">${link(`<img src="${esc(img)}" alt="" width="84" height="84" style="display:block;width:84px;height:84px;object-fit:cover;border-radius:20px;border:0" />`)}</td>` : ''}<td class="line" valign="middle" style="border-top:1px solid #262b33;padding:16px 0">${tag}<p class="ink" style="margin:0;font-size:17px;line-height:1.35;font-weight:800;color:#ffffff">${link(esc(st.title), 'color:#ffffff', 'ink')}</p></td></tr>`);
    }
    return `<div style="margin:0 0 36px">${img ? link(`<img src="${esc(img)}" alt="" width="560" style="display:block;width:100%;height:auto;border:0;border-radius:32px" />`) : ''}<div style="height:18px;font-size:0;line-height:0">&nbsp;</div>${tag}<p class="ink" style="margin:0 0 8px;font-size:26px;line-height:1.2;font-weight:800;letter-spacing:-.5px;color:#ffffff">${link(esc(st.title), 'color:#ffffff', 'ink')}</p>${isPresent(st.text) ? `<p class="txt" style="margin:0 0 12px;font-size:16px;line-height:1.55;color:#d4d7dc">${para(st.text)}</p>` : ''}${href ? link(esc(st.label || 'Read the story'), 'font-size:16px;font-weight:800;color:#ffffff;text-decoration:underline', 'ink') : ''}</div>`;
};

const block = (b, ctx) => {
    if (!b) return '';
    if (b.panel) return panel(b.panel, ctx);
    if (b.figure) return figure(b.figure);
    if (b.document) return documentCard(b.document, ctx);
    if (b.pics) return pics(b.pics, b.url, ctx);
    if (b.story) return story(b.story, ctx);
    if (b.heading) return heading(b.heading);
    if (b.html !== undefined) return isPresent(b.html) ? `<div class="txt" style="margin:0 0 30px;font-size:17px;line-height:1.6;color:#d4d7dc;word-break:break-word">${sanitizeHtml(b.html)}</div>` : '';
    if (b.file) return isPresent(b.file.name) ? table(`<tr><td width="70" valign="middle" style="width:70px;padding:0 0 30px"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td class="tint ink" align="center" valign="middle" bgcolor="#181b20" style="width:54px;height:54px;background:#181b20;border-radius:16px;font-size:14px;font-weight:800;color:#ffffff">PDF</td></tr></table></td><td valign="middle" style="padding:0 0 30px"><p class="ink" style="margin:0;font-size:17px;line-height:1.35;font-weight:800;color:#ffffff;word-break:break-word">${esc(b.file.name)}</p>${isPresent(b.file.line) ? `<p class="soft" style="margin:0;font-size:15px;line-height:1.5;color:#a3a9b3">${esc(b.file.line)}</p>` : ''}</td></tr>`) : '';
    if (b.button) {
        const href = safeUrl(b.button.url, ctx.origin);
        return href && isPresent(b.button.label) ? table(`<tr><td class="btn2" align="center" style="border:2px solid #3a414c;border-radius:999px"><a class="ink" href="${esc(href)}" target="_blank" style="display:block;padding:15px 22px;font-size:16px;line-height:1.2;font-weight:800;color:#ffffff;text-decoration:none">${esc(b.button.label)}</a></td></tr>`, 'margin:0 0 30px') : '';
    }
    if (b.bubble !== undefined) {
        return isPresent(b.bubble) ? `${table(`<tr><td class="tint ink" bgcolor="#181b20" style="padding:24px 26px;background:#181b20;border-radius:26px 26px 26px 6px;font-size:19px;line-height:1.55;font-weight:500;color:#ffffff;word-break:break-word">${para(b.bubble)}</td></tr>`)}${isPresent(b.from) ? `<p class="soft" style="margin:10px 0 32px 4px;font-size:14px;color:#a3a9b3">${esc(b.from)}</p>` : '<div style="height:30px"></div>'}` : '';
    }
    if (b.rows) {
        const rows = filled(b.rows);
        const total = filled([b.total]);
        // The amount that matters, set big as the last row.
        const sumRule = rows.length ? 'border-top:1px solid #262b33;' : '';
        const sum = filled([b.sum]).map(([l, v]) => `<tr><td class="ink line" valign="middle" style="${sumRule}padding:18px 16px 6px 0;font-size:17px;line-height:1.3;font-weight:800;color:#ffffff;white-space:nowrap">${esc(l)}</td><td class="ink line" align="right" valign="middle" style="${sumRule}padding:18px 0 6px;font-size:32px;line-height:1.1;font-weight:900;letter-spacing:-1px;color:#ffffff;text-align:right;white-space:nowrap">${esc(v)}<span class="dot" style="color:${COLORS.green}">.</span></td></tr>`);
        const row = ([l, v], i, strong) => `<tr><td class="${strong ? 'ink' : 'soft'} line" valign="top" style="${i ? 'border-top:1px solid #262b33;' : ''}padding:15px 16px 15px 0;font-size:${strong ? 18 : 16}px;line-height:1.4;color:${strong ? '#ffffff;font-weight:800' : '#a3a9b3'};${b.wrap ? 'word-break:break-word' : 'white-space:nowrap'}">${esc(l)}</td><td class="ink line" align="right" valign="top" style="${i ? 'border-top:1px solid #262b33;' : ''}padding:15px 0;font-size:${strong ? 18 : 16}px;line-height:1.4;font-weight:${strong ? 800 : 700};color:#ffffff;text-align:right;${b.wrap ? 'white-space:nowrap' : 'word-break:break-word'}">${para(v)}</td></tr>`;
        return rows.length || sum.length ? `${heading(b.title)}${table([...rows.map((r, i) => row(r, i)), ...total.map(r => row(r, rows.length, true)), ...sum].join(''), 'margin:0 0 30px')}` : '';
    }
    if (b.lines) {
        const rows = headed(b.lines);
        return rows.length ? `${heading(b.title)}${table(rows.map(([h, t], i) => {
            const rule = i ? 'border-top:1px solid #262b33;' : '';
            return `<tr>${b.numbered ? `<td class="soft line" width="30" valign="top" style="width:30px;${rule}padding:15px 0;font-size:17px;line-height:1.35;font-weight:800;color:#a3a9b3">${i + 1}</td>` : ''}<td class="line" valign="top" style="${rule}padding:15px 0"><p class="ink" style="margin:0 0 1px;font-size:17px;line-height:1.35;font-weight:800;color:#ffffff">${esc(h)}</p>${isPresent(t) ? `<p class="soft" style="margin:0;font-size:15px;line-height:1.5;color:#a3a9b3">${para(t)}</p>` : ''}</td></tr>`;
        }).join(''), 'margin:0 0 30px')}` : '';
    }
    if (isPresent(b.p)) return `<p class="txt" style="margin:0 0 30px;font-size:17px;line-height:1.6;color:#d4d7dc">${para(b.p)}</p>`;
    if (isPresent(b.note)) return `<p class="soft" style="margin:0 0 28px;font-size:14px;line-height:1.6;color:#a3a9b3">${para(b.note)}</p>`;
    return '';
};

/** The same block in the plain-text version (p, note, html, button and story are layout.js's). */
export const posterText = (b) => {
    if (b?.panel) {
        const p = b.panel;
        return [[p.label, p.big].filter(isPresent).join(': '), p.line, isPresent(p.code) ? `${p.codeLabel || 'Reference'}: ${p.code}` : ''].filter(isPresent).join('\n');
    }
    if (b?.document) return [[b.document.kind, b.document.name].filter(isPresent).join(': '), (b.document.meta || []).filter(isPresent).join(' · ')].filter(isPresent).join('\n');
    if (b?.figure) return [[b.figure.label, b.figure.big].filter(isPresent).join(': '), b.figure.line].filter(isPresent).join('\n');
    if (b?.pics) return b.pics.filter(c => isPresent(c?.title)).map(c => `- ${[c.title, c.tag].filter(isPresent).join(' · ')}`).join('\n');
    if (b?.bubble !== undefined) return isPresent(b.bubble) ? `"${b.bubble}"` : '';
    if (b?.file) return [b.file.name, b.file.line].filter(isPresent).join('\n');
    if (b?.heading) return String(b.heading);
    if (b?.rows) { const rows = [...filled(b.rows), ...filled([b.total]), ...filled([b.sum])]; return rows.length ? [b.title, ...rows.map(([l, v]) => `${l}: ${v}`)].filter(isPresent).join('\n') : ''; }
    if (b?.lines) { const rows = headed(b.lines); return rows.length ? [b.title, ...rows.map(([h, t], i) => `${b.numbered ? `${i + 1}. ` : ''}${h}${isPresent(t) ? `: ${t}` : ''}`)].filter(isPresent).join('\n') : ''; }
    return '';
};

/* The headline, with its key word as the green sticker. */
const headline = (title, word) => {
    const t = String(title || '');
    const at = isPresent(word) ? t.lastIndexOf(word) : -1;
    if (at < 0) return esc(t);
    return `${esc(t.slice(0, at))}<span style="padding:0 .16em .03em;border-radius:.2em;background:${COLORS.green};color:${INK};-webkit-box-decoration-break:clone;box-decoration-break:clone">${esc(word)}</span>${esc(t.slice(at + word.length))}`;
};

export const posterHtml = ({ model, blocks, origin, heroSrc, ctaHref, hasCta, preheader, preheaderPad = '', year, footLinks = [] }) => {
    const ctx = { origin };
    const base = `${origin}/brand/email/card-bg.png`;
    const paper = model.look === 'paper';
    const calm = model.look === 'client' || paper;
    const dark = model.look === 'client';
    const long = String(model.title || '').length > 60;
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
.txt a{color:#39FF14}.txt p{margin:0 0 16px}.txt h1,.txt h2,.txt h3{margin:26px 0 8px;line-height:1.25;letter-spacing:-.3px}.txt blockquote{margin:22px 0;padding:0 0 0 18px;border-left:3px solid #3a414c}
@media (prefers-color-scheme:light){
.dk{display:none!important}.lt{display:block!important}
body,.bg{background:#eef0f3!important}
.box{background:#ffffff!important;border-color:#e4e7ec!important}.hdr{background:#ffffff!important}
.pad{background-color:#ffffff!important;background-image:url('${origin}/brand/email/card-bg-light.png')!important}
.foot{background:#f6f7f9!important;border-color:#e4e7ec!important}
.ink{color:#0b0d12!important}.txt{color:#3a404a!important}.soft,.soft a{color:#646b76!important}
.line{border-color:#e6e8ec!important}.dot{color:#22c40f!important}
.paper{border-color:#e4e7ec!important}.btn2{border-color:#0b0d12!important}.txt a{color:#15803d!important}.txt blockquote{border-color:#d5d9df!important}.tint{background:#f2f3f5!important}
.plainbtn{background:#0b0d12!important}.plainbtn a{color:#ffffff!important}
}
@media (max-width:600px){
.wrap{padding:0!important}.box{border-radius:0!important;border-left:0!important;border-right:0!important}.hdr{padding:22px 20px 0!important}.pad{padding:34px 20px 6px!important}.foot{padding:28px 20px!important}.title{font-size:${calm ? 28 : 34}px!important}.title-s{font-size:27px!important}
.huge{font-size:${calm ? 46 : 52}px!important}.pic{max-height:130px!important}.mat{height:130px!important;padding:12px!important}
.panel{padding-left:18px!important;padding-right:18px!important}.fig-lg{font-size:62px!important;letter-spacing:-2px!important}.fig-lm{font-size:50px!important;letter-spacing:-2px!important}.fig-md{font-size:42px!important}.fig-sm{font-size:31px!important}
}
</style>
</head>
<body class="bg" style="margin:0;padding:0;background:#05070a;font-family:${FONT}">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${esc(preheader)}${preheaderPad}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg" bgcolor="#05070a" style="background:#05070a"><tr><td align="center" class="wrap" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="box" bgcolor="#0b0f17" style="max-width:600px;background:#0b0f17;border:1px solid #1f2630;border-radius:28px;border-collapse:separate;overflow:hidden">
<tr><td class="hdr" align="left" bgcolor="#0b0f17" style="padding:24px 32px 0;background:#0b0f17;text-align:left">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td valign="middle" style="padding:0"><a href="${esc(origin)}" target="_blank" style="display:inline-block;text-decoration:none">${logo('newbi-logo-email.png', 'dk')}<!--[if !mso]><!-->${logo('newbi-logo-email-light.png', 'lt', true)}<!--<![endif]--></a></td><td align="right" valign="middle" style="padding:0 0 0 16px">${forWhom({ name: model.client, logo: model.logo }, ctx)}</td></tr></table></td></tr>
<tr><td class="pad" align="left" valign="top" background="${esc(base)}" bgcolor="#0b0f17" style="padding:40px 32px 8px;background:#0b0f17 url('${esc(base)}') right bottom no-repeat;text-align:left">
${isPresent(model.title) || isPresent(model.before) ? `<h1 class="${long ? 'title-s' : 'title'} ink" style="margin:0 0 30px;font-size:${long ? 34 : calm ? 34 : 45}px;line-height:1.28;font-weight:800;letter-spacing:-.7px;word-spacing:.06em;color:#ffffff;word-break:break-word">${isPresent(model.before) ? `<span class="soft" style="color:#8f96a1">${esc(model.before)}</span><br>` : ''}${calm ? esc(model.title) : headline(model.title, model.word)}</h1>` : ''}
${heroSrc ? `<img src="${esc(sizedJpeg(heroSrc, 1200))}" alt="${esc(model.hero?.alt || '')}" width="560" style="display:block;width:100%;height:auto;margin:0 0 30px;border:0;border-radius:32px" />` : ''}
${blocks.map(b => block(b, ctx)).join('\n')}
${hasCta ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:2px 0 40px;border-collapse:separate"><tr><td align="center" class="${dark ? 'plainbtn' : ''}" bgcolor="${dark ? '#ffffff' : COLORS.green}" style="border-radius:${dark ? '18px' : '999px'};background:${dark ? '#ffffff' : COLORS.green};${calm ? '' : 'border-bottom:5px solid #1fa50a'}"><a href="${esc(ctaHref)}" target="_blank" style="display:block;padding:${calm ? '19px 24px' : '19px 24px 17px'};border-radius:${dark ? '18px' : '999px'};font-size:18px;line-height:1.2;font-weight:800;color:${INK};text-decoration:none">${esc(model.cta.label)}${paper ? '&nbsp;&nbsp;&rarr;' : ''}</a></td></tr></table>` : ''}
${paper ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:-12px 0 22px"><tr><td class="line" style="border-top:1px solid #262b33;padding:20px 0 0"><p class="ink" style="margin:0 0 2px;font-size:15px;font-weight:800;color:#ffffff">The newbi.live team</p><p style="margin:0;font-size:13px"><a class="soft" href="${esc(origin)}" target="_blank" style="color:#a3a9b3;text-decoration:none">newbi.live</a></p></td></tr></table>` : ''}
</td></tr>
<tr><td class="foot" align="center" bgcolor="#05070a" style="padding:30px 32px;background:#05070a;border-top:1px solid #1f2630;text-align:center">
<img class="dk" src="${esc(`${origin}/brand/email/n-mark.png`)}" alt="N." width="52" style="display:block;margin:0 auto 18px;width:52px;height:auto;border:0" /><!--[if !mso]><!--><img class="lt" src="${esc(`${origin}/brand/email/n-mark-light.png`)}" alt="N." width="52" style="display:none;margin:0 auto 18px;width:52px;height:auto;border:0" /><!--<![endif]-->
<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto 20px"><tr>${[['Instagram', 'instagram', 'https://www.instagram.com/newbi.live'], ['Website', 'website', origin], ['LinkedIn', 'linkedin', 'https://www.linkedin.com/company/newbi-ent']].map(([name, icon, href]) => `<td style="padding:0 6px"><a href="${esc(href)}" target="_blank" style="display:inline-block;text-decoration:none"><img src="${esc(`${origin}/brand/email/${icon}.png`)}" width="36" height="36" alt="${name}" style="display:block;width:36px;height:36px;border:0" /></a></td>`).join('')}</tr></table>
<p class="soft" style="margin:0 auto;max-width:440px;font-size:13px;line-height:1.65;color:#8f96a1">${isPresent(model.reason) ? `${esc(model.reason)}<br>` : ''}${footLinks.map(([l, h]) => `<a class="soft" href="${esc(h)}" target="_blank" style="color:#8f96a1;text-decoration:underline">${esc(l)}</a>`).join('&nbsp;&nbsp; ')}<br>© ${year} newbi.live. All rights reserved.</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`;
};
