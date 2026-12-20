import QRCode from 'qrcode';
import { getDb } from './_lib/db.js';
import { renderTicketPng, ticketFromPass } from './_lib/ticketImage.js';
import { renderTripCardPng, renderTripPassPng, tripDatesLabel } from './_lib/tripImage.js';

/*
 * GET /api/qr?text=…&size=&margin=   a plain QR code (PNG)
 * GET /api/qr?ticket=<pass code>&v=  the pass as a designed ticket picture with its QR code
 *                                    (api/_lib/ticketImage.js): the WhatsApp pass messages' picture.
 *                                    Anyone with the code sees the same as on its pass page.
 *                                    If it can't be drawn, the plain QR code is sent instead, so a
 *                                    message's picture never breaks. A Ghumi Ghumi India trip's pass
 *                                    is drawn in its own design (api/_lib/tripImage.js).
 * GET /api/qr?trip=<event id>&kind=&v=  a trip's own card, 1200×630, in Ghumi Ghumi's design: its link
 *                                    preview (og:image) and the picture on its WhatsApp messages.
 *                                    kind: listing (default) | booked | due. Only public trip facts are on it.
 */
const sendTripCard = async (req, res) => {
    const id = String(req.query.trip || '').trim();
    if (!/^[\w-]{1,128}$/.test(id)) return res.status(400).json({ error: 'Bad trip' });
    const kind = ['booked', 'due'].includes(String(req.query.kind)) ? String(req.query.kind) : 'listing';
    try {
        const snap = await getDb().collection('upcoming_events').doc(id).get();
        const event = snap.exists ? snap.data() : null;
        // Drafts and hidden trips have no public card.
        if (!event || event.saleKind !== 'trip' || event.isHidden === true || event.draft === true) return res.status(404).json({ error: 'Trip not found' });
        const png = await renderTripCardPng(event, { kind });
        res.setHeader('Content-Type', 'image/png');
        // A new v in the link (the trip's last change) fetches a new picture; the same link is kept for a day.
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
        return res.send(png);
    } catch (err) {
        console.warn('[QR] trip card failed, sending the plain card:', id, err.message);
        res.setHeader('Cache-Control', 'no-store');
        return res.redirect(302, '/og/wa-ticket-v1.jpg');
    }
};

const sendTicket = async (req, res) => {
    const ref = String(req.query.ticket || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{5,16}$/.test(ref)) return res.status(400).json({ error: 'Bad pass code' });
    let png = null;
    try {
        let snap = await getDb().collection('passes').doc(ref).get();
        // A new QR code given for another day of the show (pass_codes/{code} → the pass).
        if (!snap.exists) {
            const alias = await getDb().collection('pass_codes').doc(ref).get();
            const target = alias.exists ? String(alias.data()?.ref || '') : '';
            if (/^[A-Z0-9-]{5,16}$/.test(target)) snap = await getDb().collection('passes').doc(target).get();
        }
        const data = snap.exists ? snap.data() : null;
        // Drawn with the code it was asked for: an old code (the pass has a newer one) gets only its plain QR.
        const pass = data && (!data.qrCode || data.qrCode === ref) ? { ...data, ref } : null;
        // No pass record (older guestlists) or no QR on it: the plain code, as these messages always had.
        if (!pass || pass.status === 'revoked' || pass.qr === false) throw new Error('no QR pass');
        // The event, for its presenters (and their logos) as they are now.
        const evSnap = /^[\w-]{1,128}$/.test(String(pass.eventId || '')) ? await getDb().collection('upcoming_events').doc(pass.eventId).get().catch(() => null) : null;
        const event = evSnap?.exists ? evSnap.data() : null;
        const ticket = ticketFromPass(pass, event);
        // A Ghumi Ghumi India trip: its pass in its own design, with the trip's dates as a range.
        png = pass.event?.trip === true
            ? await renderTripPassPng({ ...ticket, dates: tripDatesLabel({ date: pass.event?.date, endDate: pass.event?.lastDate }) })
            : await renderTicketPng(ticket);
    } catch (err) {
        console.warn('[QR] ticket picture failed, sending the plain code:', ref, err.message);
        png = await QRCode.toBuffer(ref, { width: 1080, margin: 6 });
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
    return res.send(png);
};

export default async function handler(req, res) {
    const allowedOrigins = ['https://www.newbi.live', 'https://newbi.live', 'https://app.newbi.live', 'https://newbi-ent.vercel.app', 'http://localhost:5173'];
    const origin = req.headers.origin;
    if (allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    if (req.query.ticket) return sendTicket(req, res);
    if (req.query.trip) return sendTripCard(req, res);

    const { text, size = 300, margin = 2 } = req.query;

    if (!text) {
        return res.status(400).json({ error: 'Missing text parameter' });
    }
    if (String(text).length > 2000) {
        return res.status(400).json({ error: 'Text too long' });
    }
    // Emails, passes and invoices link here now, so keep requests to sane sizes.
    const width = Math.min(1200, Math.max(64, parseInt(size, 10) || 300));
    const quiet = Math.min(8, Math.max(0, parseInt(margin, 10) || 0));

    try {
        const qrImage = await QRCode.toBuffer(String(text), {
            width,
            margin: quiet,
            color: {
                dark: '#000000',
                light: '#ffffff',
            },
        });

        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        return res.send(qrImage);
    } catch (error) {
        const correlationId = Math.random().toString(36).substring(2, 15);
        console.error(`[QR] Error [Correlation ID: ${correlationId}]:`, error);
        return res.status(500).json({ error: 'Failed to generate QR code', correlationId });
    }
}
