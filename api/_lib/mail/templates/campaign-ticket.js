import { formatDate } from '../layout.js';
import { hi, top } from './shared.js';

/**
 * A ticket sent to a creator for their campaign (Newbi QR pass, a link from
 * the ticketing partner, or an attached PDF), or a confirmation of their place
 * without a QR code (data.confirmation), or that their name was added to the
 * event's guestlist (data.guestlist, no QR code either). data.upgradedTo: their
 * pass moved to another category (an upgrade); same details, new heading.
 * data.inPerson: how many passes they already collected in person; this one is for the rest.
 * data.reentryLabel / data.newCode: sent again for another day of the show ("Day 2"), the same QR or a new one.
 * data: { name, campaignTitle, eventName, date, time, venue, boxOffice, entry, tier, qty, note,
 *         ticketUrl, hasPdf, ref, confirmation, guestlist, upgradedTo, previousTier, reentryLabel, newCode }
 */

// Where to go at the venue (editor → Event passes → Entry).
const ENTRY = {
    guestlist: { label: 'Guestlist counter', how: (pass) => `At the venue, go to the guestlist counter${pass ? ' and show your pass' : ' and give your name'}.` },
    tickets: { label: 'Ticket counter', how: (pass) => `At the venue, join the regular ticket holders' entry${pass ? ' and show your pass' : ''}.` },
};

// "Riya Sharma + 1": the name the door looks for on the guestlist.
const listName = (data) => {
    const extra = Math.max(0, (Number(data.qty) || 1) - 1);
    return `${String(data.name || '').trim() || 'Your name'}${extra ? ` + ${extra}` : ''}`;
};

/* The bright block: the event, or the name to give when it's a guestlist place. */
const ticket = (data, line) => ({
    panel: {
        ...top(data.image, data.eventName || data.campaignTitle, data.guestlist ? 'top-list' : 'top-ticket'),
        ...(data.guestlist
            ? { label: 'Name on the list', big: listName(data), line: data.eventName }
            : { label: [data.dateLabel || formatDate(data.date, { withTime: !data.time && /T\d\d:/.test(String(data.date || '')) }), data.time].filter(Boolean).join(', '), big: data.eventName || data.campaignTitle || 'Your event', line }),
        code: data.ref,
        codeLabel: 'Pass code',
    },
});

const facts = (data) => [
    ['Date', data.guestlist ? data.dateLabel || formatDate(data.date, { withTime: !data.time && /T\d\d:/.test(String(data.date || '')) }) : ''],
    ['Time', data.guestlist ? data.time : ''],
    ['Box office', data.boxOffice],
    ['Venue', data.venue],
    ['Entry', ENTRY[data.entry]?.label],
    ['Category', data.upgradedTo || data.tier],
    ['Tickets', !data.guestlist && Number(data.qty) > 1 ? data.qty : ''],
];

export default (data = {}) => {
    const noPass = data.confirmation || data.guestlist;
    const what = data.guestlist ? 'guestlist place' : data.confirmation ? 'confirmation' : 'ticket';
    const entry = ENTRY[data.entry] ? { p: ENTRY[data.entry].how(!noPass) }
        : data.guestlist ? { p: 'At the venue, give your name at the guestlist counter. There’s no QR code or ticket to show.' } : null;
    const more = Number(data.qty) || 1;
    const shared = [
        Number(data.inPerson) > 0 && !noPass ? { p: `You already collected ${data.inPerson} ${Number(data.inPerson) === 1 ? 'pass' : 'passes'} in person. This QR pass is for ${more} more ${more === 1 ? 'person' : 'people'}.` } : null,
        { rows: facts(data) },
        entry,
        { bubble: data.note, from: 'The Newbi team' },
        data.hasPdf ? { file: { name: data.pdfFilename || 'ticket.pdf', line: 'Attached to this email' } } : null,
    ];
    const base = {
        sender: 'creators',
        kind: 'transactional',
        client: 'Creators',
        before: hi(data.name),
        cta: data.ticketUrl ? { label: data.guestlist ? 'View details' : data.confirmation ? 'View confirmation' : 'View ticket', url: data.ticketUrl } : null,
        reason: "You're getting this because you're part of a Newbi creator campaign.",
    };
    // Sent again for another day of the show (Ticketing → Another day): the same QR again, or a new one.
    if (data.reentryLabel || data.newCode) {
        const day = data.reentryLabel || '';
        return {
            ...base,
            subject: `Your ${day ? `${day} ` : ''}pass${data.eventName ? ` for ${data.eventName}` : ''}`,
            preheader: data.newCode ? 'A new QR code: your earlier one no longer works.' : 'Show your pass at the entrance again.',
            title: `Your ${day ? `${day} ` : ''}pass is ready.`,
            word: 'pass',
            blocks: [
                ticket(data, day),
                {
                    p: data.newCode
                        ? `This is a new pass${day ? ` for ${day}` : ''}. Show its QR code at the entrance to get in. Your earlier QR code no longer works, so use this one.`
                        : `Your pass works again${day ? ` for ${day}` : ''}. Show the same QR code at the entrance to get in.`,
                },
                ...shared,
            ],
        };
    }
    if (data.upgradedTo) {
        return {
            ...base,
            subject: `You've been upgraded to ${data.upgradedTo}${data.eventName ? ` · ${data.eventName}` : ''}`,
            preheader: `Your ${what} is now ${data.upgradedTo}. All the details inside.`,
            title: `You’re upgraded to ${data.upgradedTo}.`,
            word: data.upgradedTo,
            blocks: [
                ticket(data, `Now ${data.upgradedTo}`),
                { p: `Your ${what}${data.campaignTitle ? ` for the ${data.campaignTitle} campaign` : ''} is now ${data.upgradedTo}${data.previousTier ? ` (was ${data.previousTier})` : ''}. ${noPass ? 'Nothing else to do' : 'Same pass and code, nothing else to do'}.` },
                ...shared,
            ],
        };
    }
    if (data.guestlist) {
        return {
            ...base,
            subject: `You're on the guestlist${data.eventName ? ` for ${data.eventName}` : ''}${data.campaignTitle && data.campaignTitle !== data.eventName ? ` · ${data.campaignTitle}` : ''}`,
            preheader: `Thanks for completing the campaign. Your name is on the guestlist as ${listName(data)}.`,
            title: 'You’re on the guestlist.',
            word: 'guestlist',
            blocks: [
                ticket(data),
                { p: `Thank you for completing ${data.campaignTitle ? `the ${data.campaignTitle} campaign` : 'the campaign'}! As a thank-you, your name has been added to the guestlist${data.eventName ? ` for ${data.eventName}` : ''}.` },
                { p: "There's no ticket to download. You'll also find these details inside the campaign in the Newbi app." },
                ...shared,
            ],
        };
    }
    return {
        ...base,
        subject: data.confirmation
            ? `You're confirmed${data.eventName ? ` for ${data.eventName}` : ''}${data.campaignTitle && data.campaignTitle !== data.eventName ? ` · ${data.campaignTitle}` : ''}`
            : `Your ticket${data.eventName ? ` for ${data.eventName}` : ''}${data.campaignTitle ? ` · ${data.campaignTitle}` : ''}`,
        preheader: data.hasPdf ? 'Your ticket is attached and in your campaign.' : `Your ${what} is ready in your campaign.`,
        title: data.confirmation ? 'Your place is confirmed.' : 'Your ticket is ready.',
        word: data.confirmation ? 'confirmed' : 'ticket',
        blocks: [
            ticket(data, data.confirmation ? 'Confirmed' : data.hasPdf ? 'Attached to this email' : data.ticketUrl ? 'Open it with the button below' : ''),
            {
                p: data.confirmation
                    ? `Your place${data.campaignTitle ? ` for the ${data.campaignTitle} campaign` : ''} is confirmed. You'll find it inside the campaign in the Newbi app.`
                    : `This is for ${data.campaignTitle ? `the ${data.campaignTitle} campaign` : 'your campaign'}. It's also inside the campaign in the Newbi app.`,
            },
            ...shared,
        ],
    };
};
