import QRCode from 'qrcode';
import { getDb } from './_lib/db.js';
import { renderTicketPng, ticketFromPass } from './_lib/ticketImage.js';

/*
 * GET /api/qr?text=…&size=&margin=   a plain QR code (PNG)
 * GET /api/qr?ticket=<pass code>&v=  the pass as a designed ticket picture with its QR code
 *                                    (api/_lib/ticketImage.js): the WhatsApp pass messages' picture.
 *                                    Anyone with the code sees the same as on its pass page.
 *                                    If it can't be drawn, the plain QR code is sent instead, so a
 *                                    message's picture never breaks.
 */
const sendTicket = async (req, res) => {
    const ref = String(req.query.ticket || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{5,16}$/.test(ref)) return res.status(400).json({ error: 'Bad pass code' });
    let png = null;
    try {
        const snap = await getDb().collection('passes').doc(ref).get();
        const pass = snap.exists ? { ...snap.data(), ref } : null;
        // No pass record (older guestlists) or no QR on it: the plain code, as these messages always had.
        if (!pass || pass.status === 'revoked' || pass.qr === false) throw new Error('no QR pass');
        // The event, for its presenters (and their logos) as they are now.
        const evSnap = /^[\w-]{1,128}$/.test(String(pass.eventId || '')) ? await getDb().collection('upcoming_events').doc(pass.eventId).get().catch(() => null) : null;
        png = await renderTicketPng(ticketFromPass(pass, evSnap?.exists ? evSnap.data() : null));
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
