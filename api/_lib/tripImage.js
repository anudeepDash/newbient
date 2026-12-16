/**
 * Ghumi Ghumi India's pictures, drawn for each trip in its own design (cobalt, lime,
 * bubblegum, ink and cream, lowercase headlines, sticker shapes), with satori and resvg
 * like the ticket picture (api/_lib/ticketImage.js).
 *
 *   renderTripCardPng(event, { kind })   1200×630: the link preview (og:image) of a trip's page and the
 *                                        picture on its WhatsApp messages. The trip's photo, name, dates,
 *                                        where it leaves from, what's included and the price.
 *                                        kind: 'listing' (default) | 'booked' ("you're in.") | 'due' ("one thing left.")
 *   renderTripPassPng(ticket)            1080×1350: a trip booking's QR pass (same data as a ticket picture).
 *
 * Served by /api/qr?trip=<event id>&kind=… and, for a trip's pass, /api/qr?ticket=<pass code>.
 */
import fs from 'node:fs';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import QRCode from 'qrcode';
import { fetchImageUri } from './ticketImage.js';
import { eventTiers, includedOf, carouselOf } from '../../src/lib/ticketing.js';
import { lowestBookingAmount } from '../../src/lib/trips.js';

const COBALT = '#3D3BF3';
const LIME = '#D4FF3F';
const PINK = '#FF6BB5';
const INK = '#0E0E12';
const CREAM = '#FFF6E8';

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
let lockup = null;
const lockupUri = () => {
    if (!lockup) lockup = `data:image/png;base64,${asset('ghumi-lockup.png').toString('base64')}`;
    return lockup;
};

const h = (type, style = {}, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.flat().filter(c => c !== null && c !== undefined && c !== false && c !== '') } });
const img = (src, style) => ({ type: 'img', props: { src, style } });
// Only what the fonts can draw (Latin). "→" becomes "to"; the rupee sign isn't in them, so prices say "Rs".
const clean = (s, max = 80) => {
    const v = String(s ?? '').replace(/→/g, 'to').replace(/[^\x20-\x7E -ſ–—‘’“”•…×]/g, '').replace(/\s+/g, ' ').trim();
    return v.length > max ? `${v.slice(0, max - 1).trimEnd()}…` : v;
};
const rs = (n) => `Rs ${Number(n || 0).toLocaleString('en-IN')}`;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dayOf = (v) => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };

/** "2–5 jan", "30 jan – 2 feb", or "2 jan" for a trip's dates. */
export const tripDatesLabel = (event) => {
    const a = dayOf(event?.date);
    const b = dayOf(event?.endDate);
    if (!a) return '';
    if (!b || (b.y === a.y && b.m === a.m && b.d === a.d)) return `${a.d} ${MONTHS[a.m - 1]}`;
    return a.m === b.m && a.y === b.y ? `${a.d}–${b.d} ${MONTHS[a.m - 1]}` : `${a.d} ${MONTHS[a.m - 1]} – ${b.d} ${MONTHS[b.m - 1]}`;
};
export const tripDays = (event) => {
    const a = dayOf(event?.date);
    const b = dayOf(event?.endDate);
    return a && b ? Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000) + 1 : 0;
};

// The one-liner for the card: whole sentences that fit in about two lines, never cut mid-word.
const oneLine = (text, max = 84) => {
    const v = clean(text, 400);
    if (v.length <= max) return v;
    let out = '';
    for (const part of v.split(/(?<=[.!?])\s+/)) {
        if ((out ? `${out} ${part}` : part).length > max) break;
        out = out ? `${out} ${part}` : part;
    }
    return out || `${v.slice(0, max).replace(/\s+\S*$/, '')}…`;
};

/** What a trip's card says, from its document. Exported for tests. */
export const tripCardFacts = (event = {}) => {
    const prices = eventTiers(event).filter(t => !t.hidden && t.price > 0).map(t => t.price);
    const days = tripDays(event);
    return {
        title: clean(event.title, 44).toLowerCase() || 'a ghumi ghumi trip',
        line: oneLine(event.description),
        dates: tripDatesLabel(event),
        from: clean(event.city, 20).toLowerCase(),
        to: clean(event.location || event.venue, 30).toLowerCase(),
        days: days > 1 ? `${days} days` : '',
        chips: includedOf(event).map(i => clean(i.title, 16).toLowerCase()).filter(Boolean).slice(0, 4),
        price: prices.length ? rs(Math.min(...prices)) : '',
        hold: lowestBookingAmount(event) ? rs(lowestBookingAmount(event)) : '',
        image: carouselOf(event)[0] && !event.hubImage && !event.image ? carouselOf(event)[0] : (event.hubImage || event.image || carouselOf(event)[0] || ''),
    };
};

const sticker = (text, { bg = LIME, fg = INK, size = 26, rotate = 0, pad = '10px 22px' } = {}) => h('div', {
    padding: pad, borderRadius: 999, background: bg, color: fg, border: `4px solid ${INK}`, fontFamily: 'Outfit', fontWeight: 800, fontSize: size, lineHeight: 1,
    ...(rotate ? { transform: `rotate(${rotate}deg)` } : {}),
}, text);
const chip = (text) => h('div', { padding: '8px 18px', borderRadius: 999, border: `3px solid ${CREAM}`, color: CREAM, fontFamily: 'Outfit', fontWeight: 700, fontSize: 22, lineHeight: 1 }, text);

// The headline in two colours, as on the slides: "manali" in lime, "× kasol" in cream.
const headline = (title, size) => {
    const parts = title.split(/\s+(?=×)/);
    return h('div', { flexDirection: 'column', fontFamily: 'Outfit', fontWeight: 800, fontSize: size, lineHeight: 0.95, letterSpacing: -size * 0.04 },
        h('div', { color: LIME }, parts[0]),
        parts.length > 1 ? h('div', { color: CREAM }, parts.slice(1).join(' ')) : null);
};

const HEAD = {
    listing: null,
    booked: { tag: 'trip booked', big: "you're in.", sub: 'your spot is confirmed. see you at the pickup point.' },
    due: { tag: 'to finish', big: 'one thing left.', sub: 'pay the balance and add traveller details to keep your spot.' },
};

/** The 1200×630 card's layout (satori tree). Exported for tests. */
export const tripCardTree = (f, { picture, kind = 'listing' } = {}) => {
    const W = 1200; const H = 630;
    const head = HEAD[kind] || null;
    // Smaller when the name runs over two lines ("manali" / "× kasol") or is long.
    const twoLines = /\s×/.test(f.title);
    const size = f.title.length > 26 ? 56 : f.title.length > 16 || twoLines ? 80 : 96;
    const PW = 430; const PH = 470;
    return h('div', { width: W, height: H, background: COBALT, position: 'relative', fontFamily: 'Inter' },
        // Two soft shapes from the kit, behind everything.
        h('div', { position: 'absolute', right: -90, top: -110, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.07)' }),
        h('div', { position: 'absolute', left: -70, bottom: -120, width: 260, height: 260, borderRadius: 130, background: 'rgba(255,255,255,0.06)' }),
        // The words.
        h('div', { flexDirection: 'column', justifyContent: 'space-between', position: 'absolute', left: 52, top: 36, width: 640, height: H - 74 },
            h('div', { alignItems: 'center', gap: 18 },
                img(lockupUri(), { width: 262, height: 56 }),
                head ? sticker(head.tag, { bg: PINK, size: 22, pad: '8px 18px' }) : null),
            h('div', { flexDirection: 'column' },
                head ? h('div', { fontFamily: 'Outfit', fontWeight: 800, fontSize: 34, color: CREAM, marginBottom: 6 }, head.big) : null,
                headline(f.title, head ? Math.min(size, 76) : size),
                h('div', { marginTop: 14, maxWidth: 600, fontFamily: 'Inter', fontWeight: 500, fontSize: 24, lineHeight: 1.3, color: CREAM }, head ? head.sub : (f.line || [f.to && `to ${f.to}`, f.from && `from ${f.from}`].filter(Boolean).join(' · ')))),
            h('div', { flexDirection: 'column', gap: 12 },
                !head && f.chips.length ? h('div', { gap: 10, flexWrap: 'wrap' }, f.chips.map(chip)) : null,
                h('div', { alignItems: 'center', gap: 16 },
                    !head && f.price ? sticker(`from ${f.price}`, { size: 28 }) : null,
                    !head && f.hold ? h('div', { fontFamily: 'Outfit', fontWeight: 700, fontSize: 24, color: CREAM }, `book with ${f.hold}`) : null,
                    head ? h('div', { fontFamily: 'Outfit', fontWeight: 700, fontSize: 24, color: CREAM }, [f.dates, f.from && `from ${f.from}`].filter(Boolean).join(' · ')) : null))),
        // The photo, as a tilted print with its stickers.
        h('div', { position: 'absolute', right: 56, top: 78, width: PW, height: PH, transform: 'rotate(3deg)' },
            h('div', { position: 'absolute', left: 10, top: 12, width: PW, height: PH, borderRadius: 34, background: INK }),
            h('div', { position: 'absolute', left: 0, top: 0, width: PW, height: PH, borderRadius: 34, background: CREAM, padding: 12 },
                picture
                    ? img(picture, { width: PW - 24, height: PH - 24, borderRadius: 24, objectFit: 'cover' })
                    : h('div', { width: PW - 24, height: PH - 24, borderRadius: 24, background: LIME, alignItems: 'center', justifyContent: 'center', fontFamily: 'Outfit', fontWeight: 800, fontSize: 44, color: INK, textAlign: 'center', padding: 30 }, "let's roam together"))),
        f.dates ? h('div', { position: 'absolute', right: 30, top: 40, flexDirection: 'column', alignItems: 'center', padding: '12px 22px', borderRadius: 26, background: LIME, border: `4px solid ${INK}`, transform: 'rotate(5deg)' },
            h('div', { fontFamily: 'Outfit', fontWeight: 800, fontSize: 38, lineHeight: 1, color: INK }, f.dates),
            f.from ? h('div', { marginTop: 4, fontFamily: 'Outfit', fontWeight: 700, fontSize: 18, color: INK }, `from ${f.from}`) : null) : null,
        f.days ? h('div', { position: 'absolute', right: 380, bottom: 52, transform: 'rotate(-6deg)' }, sticker(f.days, { bg: PINK, size: 24 })) : null);
};

const toPng = async (tree, width, height) => {
    const svg = await satori(tree, { width, height, fonts: loadFonts() });
    return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
};

export const renderTripCardPng = async (event, { kind = 'listing', fetchImpl } = {}) => {
    const f = tripCardFacts(event);
    const picture = await fetchImageUri(f.image, fetchImpl);
    return toPng(tripCardTree(f, { picture, kind: HEAD[kind] !== undefined ? kind : 'listing' }), 1200, 630);
};

/** A trip booking's QR pass (1080×1350). ticket: as ticketFromPass gives, plus dates (the trip's range). Exported for tests. */
export const tripPassTree = (t, { qr, picture }) => {
    const W = 1080; const H = 1350; const IN = W - 88;
    const tile = (label, value, { grow = 1, accent = false } = {}) => h('div', { flexDirection: 'column', flexGrow: grow, flexBasis: 0, padding: '16px 22px', borderRadius: 22, background: accent ? LIME : '#ffffff', border: `4px solid ${INK}` },
        h('div', { fontFamily: 'Outfit', fontWeight: 700, fontSize: 20, color: accent ? INK : COBALT }, label),
        h('div', { marginTop: 4, fontFamily: 'Outfit', fontWeight: 800, fontSize: 32, lineHeight: 1.1, color: INK }, value));
    return h('div', { width: W, height: H, background: COBALT, flexDirection: 'column', padding: '40px 44px 44px', fontFamily: 'Inter' },
        h('div', { alignItems: 'center', justifyContent: 'space-between', width: IN },
            img(lockupUri(), { width: 318, height: 68 }),
            sticker('trip booking', { bg: PINK, size: 24 })),
        h('div', { position: 'relative', marginTop: 26, width: IN, flexGrow: 1 },
            h('div', { position: 'absolute', left: 12, top: 14, width: IN, height: 1150, borderRadius: 44, background: INK }),
            h('div', { position: 'absolute', left: 0, top: 0, width: IN, height: 1150, borderRadius: 44, background: CREAM, border: `4px solid ${INK}`, flexDirection: 'column', overflow: 'hidden' },
                picture
                    ? img(picture, { width: IN - 8, height: 330, objectFit: 'cover' })
                    : h('div', { width: IN - 8, height: 330, background: LIME, alignItems: 'center', justifyContent: 'center', fontFamily: 'Outfit', fontWeight: 800, fontSize: 56, color: INK }, "let's roam together"),
                h('div', { flexDirection: 'column', padding: '26px 40px 0' },
                    h('div', { fontFamily: 'Outfit', fontWeight: 700, fontSize: 26, color: COBALT }, [t.dates || t.date, t.city && `from ${t.city.toLowerCase()}`].filter(Boolean).join(' · ')),
                    h('div', { marginTop: 4, fontFamily: 'Outfit', fontWeight: 800, fontSize: t.title.length > 22 ? 58 : 72, lineHeight: 0.98, letterSpacing: -2, color: INK }, t.title.toLowerCase()),
                    t.venue ? h('div', { marginTop: 8, fontFamily: 'Inter', fontWeight: 500, fontSize: 26, color: '#4b4858' }, `to ${t.venue}`) : null),
                h('div', { padding: '22px 40px 0', gap: 14 },
                    tile('package', t.tier || 'Trip', { grow: 2.2 }),
                    tile('travellers', String(t.people), { accent: true })),
                h('div', { marginTop: 26, width: IN, height: 4, borderTop: `4px dashed ${INK}` }),
                h('div', { flexGrow: 1, alignItems: 'center', padding: '0 40px', gap: 34 },
                    h('div', { padding: 14, borderRadius: 26, background: '#ffffff', border: `4px solid ${INK}` }, img(qr, { width: 250, height: 250 })),
                    h('div', { flexDirection: 'column', flexGrow: 1, flexBasis: 0 },
                        h('div', { fontFamily: 'Outfit', fontWeight: 700, fontSize: 22, color: COBALT }, 'booking reference'),
                        h('div', { marginTop: 8, alignSelf: 'flex-start', padding: '10px 20px', borderRadius: 18, background: INK, color: LIME, fontFamily: 'Outfit', fontWeight: 800, fontSize: t.ref.length > 10 ? 40 : 46, letterSpacing: 2 }, t.ref),
                        h('div', { marginTop: 18, fontFamily: 'Outfit', fontWeight: 800, fontSize: 30, color: INK }, t.holder || 'Traveller'),
                        h('div', { marginTop: 6, fontFamily: 'Inter', fontWeight: 500, fontSize: 24, lineHeight: 1.3, color: '#4b4858' }, 'Show this at the pickup point.'))))));
};

export const renderTripPassPng = async (t, { fetchImpl } = {}) => {
    const ticket = {
        ref: clean(t.ref, 16) || 'GHUMI', title: clean(t.title, 44) || 'Your trip', date: clean(t.date, 30), dates: clean(t.dates, 30),
        venue: clean(t.venue, 40).toLowerCase(), city: clean(t.city, 24), tier: clean(t.tier, 34), holder: clean(t.holder, 30),
        people: Math.max(1, Number(t.people) || 1),
    };
    const [qr, picture] = await Promise.all([
        QRCode.toDataURL(ticket.ref, { width: 600, margin: 0, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }),
        fetchImageUri(t.image, fetchImpl),
    ]);
    return toPng(tripPassTree(ticket, { qr, picture }), 1080, 1350);
};
