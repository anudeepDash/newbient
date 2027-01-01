/**
 * The one branded email layout. Pure JS (no Node imports) so the admin can
 * import the same templates for live previews.
 *
 * Templates describe an email as blocks; everything they pass is text and is
 * escaped here. Only `{ html }` blocks carry markup, and those are only used
 * for messages staff wrote in the editor (sanitised below).
 *
 * kind 'transactional': no marketing footer, no unsubscribe, no tracking.
 * kind 'marketing': adds the unsubscribe and preferences links; the sender
 * adds List-Unsubscribe headers and tracking.
 */

import { ghumiHtml } from './ghumiLayout.js';
import { posterHtml, posterText } from './posterLayout.js';

const COMPANY_NAME = 'newbi.live';
const SOCIALS = [
    { name: 'Instagram', icon: 'instagram', url: () => 'https://www.instagram.com/newbi.live' },
    { name: 'Website', icon: 'website', url: (origin) => origin },
    { name: 'LinkedIn', icon: 'linkedin', url: () => 'https://www.linkedin.com/company/newbi-ent' },
];
const DEFAULT_ORIGIN = 'https://www.newbi.live';

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/** Values that mean "nothing to show": '', null, '—', 'TBD', 'N/A', [], NaN. */
export const isPresent = (v) => {
    if (v === null || v === undefined) return false;
    if (typeof v === 'number') return Number.isFinite(v);
    if (Array.isArray(v)) return v.length > 0;
    const s = String(v).trim();
    return s !== '' && !['—', '-', 'tbd', 'n/a', 'na', 'null', 'undefined', 'to be announced'].includes(s.toLowerCase());
};

/** http(s), mailto and tel links only; site-relative paths get the origin. */
export const safeUrl = (url, origin = DEFAULT_ORIGIN) => {
    const u = String(url || '').trim();
    if (!u) return '';
    if (u.startsWith('/') && !u.startsWith('//')) return `${origin.replace(/\/+$/, '')}${u}`;
    if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return '';
    return `https://${u}`;
};

// Pasted text carries its source's colours and sizes (black on black in dark mode).
const PASTED_STYLE_PROPS = /^(color|background|background-color|caret-color|font-size|font-family|line-height)$/i;

/**
 * Staff-written editor HTML: drop scripts, frames, event handlers, javascript:
 * links and pasted colours/sizes; keep images inside the column.
 */
export const sanitizeHtml = (html) => String(html || '')
    .replace(/<(script|style|iframe|object|embed|form|textarea)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|iframe|object|embed|form|textarea|meta|link|base)\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\sstyle\s*=\s*("([^"]*)"|'([^']*)')/gi, (match, _q, dq, sq) => {
        const kept = String(dq ?? sq ?? '').split(';').map(d => d.trim()).filter(d => d && !PASTED_STYLE_PROPS.test(d.split(':')[0].trim()));
        return kept.length ? ` style="${kept.join('; ').replace(/"/g, '&quot;')}"` : '';
    })
    .replace(/<font\b[^>]*>/gi, tag => tag.replace(/\s(color|face|size)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, ''))
    .replace(/(href|src)\s*=\s*(["'])\s*(javascript|vbscript|data:text)[^"']*\2/gi, '$1="#"')
    .replace(/(href|src)\s*=\s*(javascript|vbscript):[^\s>]*/gi, '$1="#"')
    .replace(/<img\b([^>]*)>/gi, (m, attrs) => {
        const clean = attrs.replace(/\s(width|height|style)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/\/\s*$/, '');
        return `<img${clean} style="width:100%;max-width:100%;height:auto;display:block;margin:16px 0;border-radius:12px" />`;
    });

const textOf = (html) => String(html || '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ')
    .replace(/&(rsquo|lsquo|rdquo|ldquo|hellip|mdash|ndash);/g, (m, n) => ({ rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', mdash: '—', ndash: '–' }[n]))
    .replace(/&#(\d+);/g, (m, n) => (Number(n) <= 0x10FFFF ? String.fromCodePoint(Number(n)) : m)).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

/** HTML that was stored entity-escaped (&lt;p&gt;…, even twice over) → real markup, so it can be stripped. */
const unescapeMarkup = (value) => {
    let s = String(value || '');
    for (let i = 0; i < 3 && /&(amp;)*lt;\s*\/?[a-z]/i.test(s); i += 1) {
        s = s.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#0*39;/g, "'").replace(/&amp;/gi, '&');
    }
    return s;
};

/** Editor HTML or plain text → a plain-text teaser of at most `max` chars, cut at a word. */
export const excerpt = (value, max = 360) => {
    const text = textOf(sanitizeHtml(unescapeMarkup(value)).replace(/<\/p>/gi, '</p>\n')).replace(/[ \t]*\n[ \t]*/g, '\n');
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const space = cut.search(/\s\S*$/);
    return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
};

// Invisible filler after the preheader, so inbox previews stop there instead of
// running on into the header and title ("Approved You're approved, Anu…").
const PREHEADER_PAD = '&#847;&zwnj;&nbsp;'.repeat(110);

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/* ---------- Plain text ---------- */

const blockText = (block, ctx) => {
    if (!block) return '';
    if (block.p !== undefined) return isPresent(block.p) ? String(block.p) : '';
    if (block.note !== undefined) return isPresent(block.note) ? String(block.note) : '';
    if (block.story) {
        const st = block.story;
        if (!isPresent(st.title)) return '';
        const href = safeUrl(st.url, ctx.origin);
        return [st.tag, st.title, st.compact ? '' : st.text, href ? `${st.label || 'Read the story'}: ${href}` : ''].filter(isPresent).join('\n');
    }
    if (block.html !== undefined) return textOf(sanitizeHtml(block.html));
    if (block.list) return block.list.filter(isPresent).map(i => `- ${i}`).join('\n');
    if (block.details) return block.details.filter(r => Array.isArray(r) && isPresent(r[1])).map(([l, v]) => `${l}: ${v}`).join('\n');
    if (block.items) {
        const lines = block.items.filter(i => i && isPresent(i.name)).map(i => `${i.name}${Number(i.count) > 1 ? ` x ${i.count}` : ''}`);
        if (isPresent(block.total) && block.items.some(i => Number(i.price) > 0)) lines.push(`${block.totalLabel || 'Total'}: ${money(block.total)}`);
        return lines.join('\n');
    }
    if (block.code) return isPresent(block.code) ? `${block.label || 'Reference'}: ${block.code}` : '';
    if (block.button) { const href = safeUrl(block.button.url, ctx.origin); return href ? `${block.button.label}: ${href}` : ''; }
    if (block.image) return '';
    return posterText(block);
};

/* ---------- Layout ---------- */

/**
 * renderEmail(model, { origin, unsubscribeUrl, preferencesUrl })
 * model = { subject, preheader, client, before, title, word, hero, blocks, cta: {label,url}, kind, reason, brand }
 * Drawn by posterLayout.js, or by ghumiLayout.js for brand 'ghumi' (Ghumi Ghumi India's trips, in its own colours).
 * → { subject, html, text }
 */
export const renderEmail = (model, opts = {}) => {
    const origin = String(opts.origin || DEFAULT_ORIGIN).replace(/\/+$/, '');
    const ctx = { origin };
    const ghumi = model.brand === 'ghumi';
    const kind = model.kind === 'marketing' ? 'marketing' : 'transactional';
    const blocks = (model.blocks || []).filter(Boolean);
    const heroSrc = model.hero ? safeUrl(model.hero.url, origin) : '';
    const ctaHref = model.cta ? safeUrl(model.cta.url, origin) : '';
    const hasCta = Boolean(ctaHref && isPresent(model.cta?.label));
    const preheader = isPresent(model.preheader) ? String(model.preheader) : textOf(blocks.map(b => blockText(b, ctx)).join(' ')).slice(0, 140);
    const unsubscribeUrl = kind === 'marketing' ? (opts.unsubscribeUrl || `${origin}/unsubscribe`) : '';
    const preferencesUrl = kind === 'marketing' && opts.preferencesUrl ? opts.preferencesUrl : '';
    const year = new Date().getFullYear();
    const socials = SOCIALS.map(s => ({ ...s, href: s.url(origin) }));
    const footLinks = [
        kind === 'marketing' ? ['Unsubscribe', unsubscribeUrl] : null,
        preferencesUrl ? ['Email preferences', preferencesUrl] : null,
        ['Privacy', `${origin}/privacy`],
        ['Terms', `${origin}/terms`],
    ].filter(Boolean);
    const html = (ghumi ? ghumiHtml : posterHtml)({ model, blocks, origin, heroSrc, ctaHref, hasCta, preheader, preheaderPad: PREHEADER_PAD, year, footLinks });

    const textParts = [
        ghumi ? '' : model.before,
        model.title,
        ...blocks.map(b => blockText(b, ctx)),
        hasCta ? `${model.cta.label}: ${ctaHref}` : '',
        '—',
        model.reason || '',
        ghumi ? 'Ghumi Ghumi India trips are booked and paid for through Newbi (newbi.live).' : '',
        socials.map(s => `${s.name}: ${s.href}`).join('\n'),
        kind === 'marketing' ? `Unsubscribe: ${unsubscribeUrl}` : '',
        `© ${year} ${COMPANY_NAME}. All rights reserved.`,
    ].filter(isPresent);

    return { subject: String(model.subject || 'Newbi').replace(/[\r\n]+/g, ' ').trim(), html, text: textParts.join('\n\n') };
};

/* Small helpers templates share. */
export const firstName = (name, fallback = 'there') => {
    const n = String(name || '').trim().split(/\s+/)[0];
    return n || fallback;
};

export const formatDate = (value, { withTime = false } = {}) => {
    if (!isPresent(value)) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
        ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
    });
};

export const formatMoney = money;
