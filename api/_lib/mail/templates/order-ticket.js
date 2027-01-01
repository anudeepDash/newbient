import { formatDate } from '../layout.js';
import { hi, top } from './shared.js';

/**
 * A ticket buyer's tickets from the event's ticketing partner (e.g. District), cut from the
 * sheet the team uploaded and attached as a PDF (Ticketing → Send passes → Ticket sheets).
 * data: { name, eventName, date, time, venue, mapUrl, tier, qty, ref, provider, ticketUrl, hasPdf, pdfFilename, image }
 */
export default (data = {}) => {
    const event = data.eventName || 'your event';
    const many = Number(data.qty) > 1;
    return {
        sender: 'tickets',
        kind: 'transactional',
        subject: `Your ${many ? 'tickets' : 'ticket'} for ${event}${data.tier ? ` · ${data.tier}` : ''}`,
        preheader: data.hasPdf ? `Your ${many ? 'tickets are' : 'ticket is'} attached. Show the QR code at the entrance.` : `Your ${many ? 'tickets are' : 'ticket is'} ready.`,
        before: hi(data.name),
        title: many ? 'Your tickets are here.' : 'Your ticket is here.',
        word: many ? 'tickets' : 'ticket',
        blocks: [
            { panel: { ...top(data.image, data.eventName, 'top-ticket'), label: [data.dateLabel || formatDate(data.date), data.time].filter(Boolean).join(', '), big: data.eventName || 'Your event', line: data.venue, code: data.ref, codeLabel: 'Booking reference' } },
            { p: `${data.hasPdf ? `${many ? 'They’re' : 'It’s'} attached to this email as a PDF.` : `Open ${many ? 'them' : 'it'} with the button below.`} Show the QR code on ${many ? 'each ticket' : 'it'} at the entrance.` },
            data.hasPdf ? { file: { name: data.pdfFilename || 'tickets.pdf', line: 'Attached to this email' } } : null,
            { rows: [['Ticket type', data.tier], ['Tickets', many ? data.qty : ''], ['From', data.provider]] },
            data.mapUrl ? { button: { label: 'Get directions', url: data.mapUrl } } : null,
            { note: 'Each ticket’s QR code gets one person in. Keep them to yourself until the show.' },
        ],
        cta: data.ticketUrl ? { label: many ? 'View tickets' : 'View ticket', url: data.ticketUrl } : null,
        reason: "You're getting this because you booked tickets with Newbi.",
    };
};
