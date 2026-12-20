/**
 * A pass as a ticket picture, in the newbi.live style: the event's picture, its name, day,
 * time and venue, the ticket type, how many tickets and people, the holder, and the QR code
 * with the pass code on a tear-off stub. 1080×1350 PNG (4:5, how WhatsApp shows a tall
 * picture), drawn with satori (layout) and resvg (PNG), in Outfit and Inter.
 *
 * Served by /api/qr?ticket=<pass code> (api/qr.js), so it's the picture at the top of the
 * WhatsApp pass messages (pass_confirmed, pass_ticket_qr_v2, pass_ready) and in the email.
 *
 *   renderTicketPng(ticket) → Buffer
 *   ticket: { ref, title, day, date, time, venue, city, tier, tickets, people, holder, image, kind,
 *             presenters: [{ name, logo }] }  (logos on white tiles on the stub, beside the newbi.live mark)
 */
import fs from 'node:fs';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import QRCode from 'qrcode';
import { APP_ORIGIN, toOgImage } from '../../src/app/seo.js';
import { presentersOf } from '../../src/lib/ticketing.js';

const W = 1080;
const H = 1350;
const GREEN = '#3DF03D';
const INK = '#0b0d12';
const CARD = '#14171f';
const LINE = '#262b36';
const MUTED = '#9aa3b2';

const asset = (name) => fs.readFileSync(new URL(`./ticket-assets/${name}`, import.meta.url));
let fonts = null;
const loadFonts = () => {
    if (!fonts) {
        fonts = [
            { name: 'Outfit', data: asset('outfit-latin-800-normal.woff'), weight: 800, style: 'normal' },
            { name: 'Outfit', data: asset('outfit-latin-700-normal.woff'), weight: 700, style: 'normal' },
            { name: 'Inter', data: asset('inter-latin-500-normal.woff'), weight: 500, style: 'normal' },
            { name: 'Inter', data: asset('inter-latin-700-normal.woff'), weight: 700, style: 'normal' },
        ];
    }
    return fonts;
};
let logo = null;
const logoUri = () => {
    if (!logo) logo = `data:image/svg+xml;base64,${asset('newbi-logo.svg').toString('base64')}`;
    return logo;
};

// A tiny element builder for satori: h('div', style, ...children).
const h = (type, style = {}, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.flat().filter(c => c !== null && c !== undefined && c !== false && c !== '') } });
const img = (src, style) => ({ type: 'img', props: { src, style } });

// Only what the fonts can draw (Latin): anything else (emoji, ₹, other scripts) is dropped.
const clean = (s, max = 80) => {
    const v = String(s ?? '').replace(/[^\x20-\x7E -ſ–—‘’“”•…×]/g, '').replace(/\s+/g, ' ').trim();
    return v.length > max ? `${v.slice(0, max - 1).trimEnd()}…` : v;
};

/* The event picture as a data URI (JPEG or PNG only, under 4 MB), or null. */
export const fetchImageUri = async (rawUrl, fetchImpl = fetch, { jpegCopy = true } = {}) => {
    // Uploads are WebP, which the renderer can't read; their JPEG copy (email.jpg) can. Logos skip that (it has a
    // white background): they're uploaded as transparent PNGs, and an older WebP-only logo isn't drawn.
    const url = jpegCopy ? toOgImage(rawUrl, APP_ORIGIN)?.url || rawUrl : rawUrl;
    if (!/^https:\/\//i.test(String(url || ''))) return null;
    try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetchImpl(url, { signal: ctrl.signal });
        clearTimeout(timer);
        const type = String(res.headers.get('content-type') || '').split(';')[0];
        if (!res.ok || !['image/jpeg', 'image/png'].includes(type)) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        return buf.length && buf.length < 4 * 1024 * 1024 ? `data:${type};base64,${buf.toString('base64')}` : null;
    } catch {
        return null;
    }
};

const detail = (label, value, { accent = false, grow = 1 } = {}) => h('div', {
    flexDirection: 'column', flexGrow: grow, flexBasis: 0, padding: '18px 24px', borderRadius: 22,
    background: accent ? 'rgba(61,240,61,0.10)' : 'rgba(255,255,255,0.04)', border: `2px solid ${accent ? 'rgba(61,240,61,0.45)' : LINE}`,
}, h('div', { fontFamily: 'Inter', fontWeight: 700, fontSize: 20, letterSpacing: 3, color: MUTED }, label.toUpperCase()),
h('div', { marginTop: 6, fontFamily: 'Outfit', fontWeight: 800, fontSize: accent ? 40 : 32, lineHeight: 1.1, color: accent ? GREEN : '#ffffff' }, value));

/* "PRESENTED BY" with each presenter's logo as it is, on the dark ticket (their name when there's no logo). */
const presenterBlock = (presenters = [], logos = []) => {
    if (!presenters.length) return h('div', {});
    return h('div', { flexDirection: 'column', flexShrink: 1 },
        h('div', { fontFamily: 'Inter', fontWeight: 700, fontSize: 16, letterSpacing: 3, color: MUTED }, 'PRESENTED BY'),
        h('div', { marginTop: 14, gap: 10, alignItems: 'center', flexWrap: 'wrap' },
            presenters.map((p, i) => (logos[i]
                ? img(logos[i], { width: presenters.length > 2 ? 140 : presenters.length === 2 ? 200 : 330, height: presenters.length > 2 ? 66 : presenters.length === 2 ? 76 : 86, objectFit: 'contain', objectPosition: 'left top' })
                : h('div', { fontFamily: 'Outfit', fontWeight: 700, fontSize: 24, color: '#ffffff' }, clean(p.name, 24))))));
};

/** The ticket's layout (satori tree). Exported for tests. */
export const ticketTree = (t, { qr, picture, logos = [] }) => {
    const when = [t.day, t.date].filter(Boolean).join(' · ');
    const where = [t.venue, t.venue && t.city && !t.venue.toLowerCase().includes(t.city.toLowerCase()) ? t.city : (!t.venue ? t.city : '')].filter(Boolean).join(', ');
    const people = t.people > t.tickets ? `${t.people} people` : t.tickets === 1 ? '1 person' : `${t.tickets} people`;
    const notch = (side) => h('div', { position: 'absolute', top: -36, [side]: -36, width: 68, height: 68, borderRadius: 34, background: INK, border: `2px solid ${LINE}` });
    const IN = W - 72;
    const PH = Math.round((IN * 9) / 16); // the poster, whole (16:9, like every event banner)
    return h('div', { width: W, height: H, background: INK, padding: 36, fontFamily: 'Inter' },
        h('div', { flexDirection: 'column', width: IN, height: H - 72, borderRadius: 44, background: CARD, border: `2px solid ${LINE}`, overflow: 'hidden' },
            // The event's poster, uncropped, with the kind of ticket on a small label.
            h('div', { position: 'relative', width: IN, height: PH, background: '#0f2a1a' },
                picture ? img(picture, { position: 'absolute', top: 0, left: 0, width: IN, height: PH, objectFit: 'contain' })
                    // No poster: the newbi.live mark and "ENTRY TICKET" on the dark green panel.
                    : h('div', { position: 'absolute', top: 0, left: 0, width: IN, height: PH, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundImage: 'radial-gradient(circle at 30% 20%, rgba(61,240,61,0.22) 0%, rgba(15,42,26,0) 60%)' },
                        img(logoUri(), { width: 300, height: 146 }),
                        h('div', { marginTop: 22, fontFamily: 'Inter', fontWeight: 700, fontSize: 26, letterSpacing: 10, color: 'rgba(255,255,255,0.7)' }, 'ENTRY TICKET')),
                h('div', { position: 'absolute', bottom: 22, left: 28, padding: '10px 20px', borderRadius: 999, background: GREEN, color: INK, fontFamily: 'Inter', fontWeight: 700, fontSize: 20, letterSpacing: 3 }, clean(t.kind || 'Ticket', 20).toUpperCase())),
            // What, when, where.
            h('div', { flexDirection: 'column', padding: '26px 44px 0' },
                when ? h('div', { fontFamily: 'Inter', fontWeight: 700, fontSize: 23, letterSpacing: 3, color: GREEN }, when.toUpperCase()) : null,
                h('div', { marginTop: 6, fontFamily: 'Outfit', fontWeight: 800, fontSize: t.title.length > 26 ? 50 : 58, lineHeight: 1.02, color: '#ffffff' }, t.title),
                h('div', { marginTop: 8, fontFamily: 'Inter', fontWeight: 500, fontSize: 25, color: MUTED }, [t.time, where].filter(Boolean).join('  •  '))),
            // The ticket.
            h('div', { padding: '20px 44px 0', gap: 14 },
                detail('Category', t.tier || 'General', { grow: 2.2 }),
                detail('Tickets', String(t.tickets), { accent: true }),
                detail('Admits', people.replace(' people', '').replace(' person', ''), { grow: 1 })),
            // Tear here.
            h('div', { position: 'relative', marginTop: 28, width: IN, height: 3, borderTop: `3px dashed ${LINE}` }, notch('left'), notch('right')),
            // The stub: QR, pass code, holder and the newbi.live mark.
            h('div', { flexGrow: 1, alignItems: 'center', padding: '0 44px', gap: 36 },
                h('div', { padding: 14, borderRadius: 24, background: '#ffffff' }, img(qr, { width: 236, height: 236 })),
                h('div', { flexDirection: 'column', flexGrow: 1, flexBasis: 0 },
                    h('div', { fontFamily: 'Inter', fontWeight: 700, fontSize: 18, letterSpacing: 3, color: MUTED }, 'PASS CODE'),
                    h('div', { marginTop: 4, fontFamily: 'Outfit', fontWeight: 800, fontSize: t.ref.length > 10 ? 46 : 52, letterSpacing: 2, color: '#ffffff' }, t.ref),
                    h('div', { marginTop: 10, fontFamily: 'Inter', fontWeight: 500, fontSize: 24, color: MUTED }, `${t.holder || 'Ticket holder'}  •  Show this at the entrance`),
                    h('div', { marginTop: 30, alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 },
                        presenterBlock(t.presenters, logos),
                        h('div', { flexDirection: 'column', alignItems: 'flex-end' },
                            img(logoUri(), { width: 120, height: 58 }),
                            h('div', { marginTop: 4, fontFamily: 'Outfit', fontWeight: 700, fontSize: 20, color: MUTED }, 'newbi.live')))))));
};

export const renderTicketPng = async (t, { fetchImpl } = {}) => {
    const ticket = {
        ref: clean(t.ref, 16) || 'NEWBI',
        title: clean(t.title, 60) || 'Your event',
        day: clean(t.day, 20), date: clean(t.date, 30), time: clean(t.time, 30),
        venue: clean(t.venue, 60), city: clean(t.city, 30), tier: clean(t.tier, 40), holder: clean(t.holder, 30), kind: clean(t.kind, 20),
        tickets: Math.max(1, Number(t.tickets) || 1), people: Math.max(1, Number(t.people) || Number(t.tickets) || 1),
        presenters: (Array.isArray(t.presenters) ? t.presenters : []).slice(0, 4).map(p => ({ name: clean(p?.name, 40), logo: p?.logo || '' })).filter(p => p.name || p.logo),
    };
    const [qr, picture, logos] = await Promise.all([
        QRCode.toDataURL(ticket.ref, { width: 600, margin: 0, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }),
        fetchImageUri(t.image, fetchImpl),
        Promise.all(ticket.presenters.map(p => (p.logo ? fetchImageUri(p.logo, fetchImpl, { jpegCopy: false }) : null))),
    ]);
    // A presenter whose logo can't be read shows their name instead; one with neither is left out.
    const keep = ticket.presenters.map((p, i) => (logos[i] || p.name ? i : -1)).filter(i => i >= 0);
    ticket.presenters = keep.map(i => ticket.presenters[i]);
    const svg = await satori(ticketTree(ticket, { qr, picture, logos: keep.map(i => logos[i]) }), { width: W, height: H, fonts: loadFonts() });
    return new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
};

const dayLabelOf = (pass) => (pass.segment?.day && pass.segment.day !== 'All days' ? pass.segment.day : pass.multiDay ? 'All days' : '');
const dateLabel = (iso) => {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
};
const shortName = (name) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0] || '';
};

/** A pass document → what the ticket shows. Only QR passes have a ticket picture. */
export const ticketFromPass = (pass, event = null) => {
    const ev = pass.event || {};
    const lines = String(pass.tier || '').split(/,\s*/).filter(Boolean);
    const qty = Math.max(1, Number(pass.qty) || 1);
    // "2× GA – Day 1" (one type) → category GA – Day 1, 2 tickets; several types stay as written.
    const one = lines.length === 1 ? lines[0].match(/^(\d+)×\s*(.+)$/) : null;
    const tickets = Math.max(1, Number(pass.externalTicket?.qty) || (one ? Number(one[1]) : qty));
    return {
        ref: pass.ref,
        title: ev.title || pass.campaignTitle || 'Your event',
        // Sent again for another day of the show: that day's label ("Day 2").
        day: pass.reentry?.label || dayLabelOf(pass),
        date: pass.multiDay ? (pass.days || []).map(dateLabel).filter(Boolean).join(' – ') : dateLabel(ev.date),
        time: ev.time || '',
        venue: ev.venue || '',
        city: ev.city || '',
        tier: one ? one[2] : lines.join(', ') || (pass.source === 'guestlist' ? 'Guestlist' : pass.source === 'campaign' ? 'Creator pass' : 'General'),
        tickets: pass.segment ? Number(pass.segment.count) || tickets : one ? tickets : lines.length > 1 ? lines.length : 1,
        people: qty,
        holder: shortName(pass.holderName),
        kind: pass.source === 'guestlist' ? 'Guestlist' : pass.source === 'campaign' ? 'Creator pass' : pass.multiDay ? 'Season pass' : 'Ticket',
        image: ev.image || '',
        // Read from the event now, so a logo added later shows on passes already sent.
        presenters: event ? presentersOf(event) : [],
    };
};
