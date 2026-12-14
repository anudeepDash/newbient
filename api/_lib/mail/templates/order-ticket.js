import { firstName, formatDate } from '../layout.js';

/**
 * A ticket buyer's tickets from the event's ticketing partner (e.g. District), cut from the
 * sheet the team uploaded and attached as a PDF (Ticketing → Send passes → Ticket sheets).
 * data: { name, eventName, date, time, venue, mapUrl, tier, qty, ref, provider, ticketUrl, hasPdf, pdfFilename, image }
 */
export default (data = {}) => {
    const event = data.eventName || 'your event';
    const from = data.provider ? ` from ${data.provider}` : '';
    const many = Number(data.qty) > 1;
    return {
        sender: 'tickets',
        kind: 'transactional',
        subject: `Your ${many ? 'tickets' : 'ticket'} for ${event}${data.tier ? ` · ${data.tier}` : ''}`,
        preheader: data.hasPdf ? `Your ${many ? 'tickets are' : 'ticket is'} attached. Show the QR code at the entrance.` : `Your ${many ? 'tickets are' : 'ticket is'} ready.`,
        eyebrow: 'Tickets',
        title: many ? 'Your tickets are here' : 'Your ticket is here',
        hero: data.image ? { url: data.image, alt: data.eventName || '' } : null,
        blocks: [
            { p: `Hi ${firstName(data.name)}, here ${many ? `are your ${data.qty} tickets` : 'is your ticket'}${from} for ${event}. ${data.hasPdf ? 'They’re attached to this email as a PDF.' : 'Open them with the button below.'} Show the QR code on each ticket at the entrance.` },
            { details: [['Event', data.eventName], ['Date', data.dateLabel || formatDate(data.date)], ['Time', data.time], ['Venue', data.venue], ['Ticket type', data.tier], ['Tickets', many ? data.qty : ''], ['Booking reference', data.ref]] },
            data.hasPdf ? { document: { kind: 'PDF', name: data.pdfFilename || 'tickets.pdf', meta: ['Attached to this email', data.eventName] } } : null,
            data.mapUrl ? { button: { label: 'Get directions', url: data.mapUrl } } : null,
            { note: 'Each ticket’s QR code gets one person in. Keep them to yourself until the show.' },
        ],
        cta: data.ticketUrl ? { label: many ? 'View tickets' : 'View ticket', url: data.ticketUrl } : null,
        reason: "You're getting this because you booked tickets with Newbi.",
    };
};
