/**
 * One call to reach a person on every channel they use:
 *
 *   const delivery = await notify('campaign-ticket', uid, data, { ref: { collection: 'passes', id } });
 *   // → { email: {status, id, error}, whatsapp: {status, messageId}, push: {...}, inApp: {...} }
 *
 * Email, WhatsApp, push and the in-app feed go out in parallel; one failing
 * never stops the others. Preferences:
 *   users/{uid}.emailPrefs   { product, events, creator, newsletter }  (false = off)
 *   users/{uid}.channelPrefs { whatsapp, push }                      (false = off)
 * Tickets and passes are transactional: they ignore emailPrefs, and WhatsApp
 * is only skipped when the person turned it off.
 *
 * WhatsApp goes out once the template is approved in Meta and the owner sets
 * WHATSAPP_TEMPLATE_<NAME> (e.g. WHATSAPP_TEMPLATE_PASS_CONFIRMED=pass_confirmed).
 * campaign-ticket and pass-confirmed always use it; creator-approved and
 * campaign-invite only if those optional templates are set up too.
 */
import { programWords } from '../../src/lib/campusRoles.js';
import { getDb, nowIso, SITE_URL, APP_URL } from './db.js';
import { sendTransactional } from './mail/send.js';
import { sendTemplate, toE164, isTemplateLive, loadApprovedTemplates } from './whatsapp.js';
import { sendPush } from './push.js';
import { formatDate, firstName } from './mail/layout.js';

const short = (s, n = 60) => {
    const v = String(s || '').trim();
    return v.length > n ? `${v.slice(0, n - 1).trimEnd()}…` : v;
};

// Passes open in the app (app.newbi.live/p/REF); PUBLIC_APP_URL overrides the host.
const PASS_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://app.newbi.live').replace(/\/+$/, '');
const passLink = (d) => d.passUrl || (d.ref ? `${PASS_ORIGIN}/p/${encodeURIComponent(d.ref)}` : `${PASS_ORIGIN}/`);

/*
 * Copy rules for push and in-app (keep new events to them):
 * - Say what happened and name it: the event, the campaign, the task.
 * - The body is the one next step or the one detail that matters.
 * - Plain words. No emoji, no "waiting for you", no "in a tap", no "Good news".
 * - Push titles stay under ~45 characters so phones don't cut them.
 * `tag` groups alerts about one thing: a newer push replaces the older one.
 */
const eventOf = (d) => d.eventName || d.campaignTitle || 'your event';
// A pass good on several days carries its dates as one label ("Sat, 19 Dec – Sun, 20 Dec 2026").
const passDate = (d) => d.dateLabel || formatDate(d.date);
const when = (d) => passDate(d).replace(/^\w+,\s*/, '');
const join = (...parts) => parts.filter(Boolean).join(' · ');
// '20:00' → '8:00 PM'; blank when there's no time.
const clock12 = (t) => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? `${((Number(m[1]) + 11) % 12) + 1}:${m[2]} ${Number(m[1]) >= 12 ? 'PM' : 'AM'}` : ''; };
const rupees = (n) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString('en-IN') : String(n || '-'));
// RSVP lists and tickets sold as "name on the guestlist" have no QR code: "You're on the list" once it's approved.
const rsvpTemplate = (d) => (d.mode === 'rsvp' || d.mode === 'guestlist') && isTemplateLive('guestlist_rsvp_confirmed');
// Ticket orders sold as a confirmation or a guestlist place: no QR code anywhere.
const noQr = (d) => ['rsvp', 'confirmation', 'guestlist'].includes(d.mode);
// "2× GA – Day 1", "GA – Day 1, Fan Pit – Day 1", else how many people.
const ticketLine = (d) => {
    const items = (Array.isArray(d.items) ? d.items : []).filter(i => i?.name);
    if (items.length) return items.map(i => `${Number(i.count) > 1 ? `${i.count}× ` : ''}${i.name}`).join(', ');
    if (d.tier) return `${Number(d.qty) > 1 ? `${d.qty}× ` : ''}${d.tier}`;
    return Number(d.qty) > 1 ? `${d.qty} people` : '1 person';
};
// "Ekana Football Stadium, Lucknow" (the city only when the venue doesn't already say it).
// What a trip booking still has to do: "Pay the balance of ₹8,998 and add traveller details".
const tripToDo = (d) => [d.needsPay ? `Pay the balance of ₹${rupees(d.balance)}` : '', d.needsDetails ? `${d.needsPay ? 'add' : 'Add'} traveller IDs and an emergency contact` : ''].filter(Boolean).join(' and ') || 'Check your booking';
const placeLine = (d) => {
    const venue = String(d.venue || '').trim();
    const city = String(d.city || '').trim();
    // A trip: where it goes, and the city it leaves from.
    if (d.trip) return venue && city ? `${venue} · leaves from ${city}` : venue || (city ? `Leaves from ${city}` : '');
    return venue && city && !venue.toLowerCase().includes(city.toLowerCase()) ? `${venue}, ${city}` : venue || city;
};
// The pass drawn as a ticket (api/qr.js?ticket=): picture, details and QR. A new v each send, so WhatsApp fetches it fresh.
// A Ghumi Ghumi India trip's own card (api/qr.js?trip=): the picture on its WhatsApp messages. null without the trip's id.
const tripPicture = (d, kind) => (d.eventId ? `${PASS_ORIGIN}/api/qr?trip=${encodeURIComponent(d.eventId)}&kind=${kind}&v=${Date.now().toString(36)}` : null);
const ticketPicture = (d) => `${PASS_ORIGIN}/api/qr?ticket=${encodeURIComponent(d.ref)}&v=${Date.now().toString(36)}`;
const passTemplate = (d) => {
    // A Ghumi Ghumi India trip has its own messages, once Meta approves them; until then, the event ones.
    if (d.trip && d.mode === 'confirmation' && isTemplateLive('trip_booking_details')) return 'trip_booking_details';
    if (d.trip && d.mode === 'qr' && isTemplateLive('trip_booking_qr')) return 'trip_booking_qr';
    if (d.mode === 'rsvp' || d.mode === 'guestlist') return rsvpTemplate(d) ? 'guestlist_rsvp_confirmed' : 'pass_confirmed';
    if (d.mode === 'confirmation') return isTemplateLive('booking_confirmed') ? 'booking_confirmed' : isTemplateLive('guestlist_rsvp_confirmed') ? 'guestlist_rsvp_confirmed' : 'pass_confirmed';
    if (isTemplateLive('ticket_qr_confirmed')) return 'ticket_qr_confirmed';
    if (isTemplateLive('ticket_booking_qr')) return 'ticket_booking_qr';
    return isTemplateLive('pass_ready') ? 'pass_ready' : isTemplateLive('pass_ticket_qr_v2') ? 'pass_ticket_qr_v2' : 'pass_confirmed';
};
// A campaign's own QR pass (not a partner's PDF or link, not a confirmation or guestlist place) goes out as the
// same QR ticket a ticket order gets: asQrTicket is what 'pass-confirmed' is given. No such template live yet →
// null, and campaign_ticket_link goes instead.
const asQrTicket = (d) => ({ ...d, mode: 'qr', eventName: eventOf(d), tier: d.tier || 'Creator pass', items: undefined });
const campaignQrTemplate = (d) => {
    if (!d.ownQr || !d.ref) return null;
    const t = passTemplate(asQrTicket(d));
    return isTemplateLive(t) ? t : null;
};
const atTheDoor = (d) => (d.trip ? (noQr(d) ? 'Give your name or booking reference at the pickup point.' : 'Show the QR code at the pickup point.') : d.mode === 'confirmation' ? 'Give your name or booking reference at the entrance.' : noQr(d) ? 'Give your name at the entrance.' : 'Show the QR code at the entrance.');
const extraGuests = (d) => Math.max(0, (Number(d.qty) || 1) - 1);
// "Riya Sharma + 1": the name the door checks on an RSVP list.
const doorName = (d) => `${String(d.name || '').trim() || 'Your name'}${extraGuests(d) ? ` + ${extraGuests(d)}` : ''}`;
const comingLine = (d) => (extraGuests(d) ? `You + ${extraGuests(d)} ${extraGuests(d) === 1 ? 'guest' : 'guests'}` : 'Just you');
const listLink = (d) => (d.guestlistId ? `${PASS_ORIGIN}/community/g/${encodeURIComponent(d.guestlistId)}` : `${PASS_ORIGIN}/community`);
const listButton = (d) => (d.guestlistId ? [{ index: 0, param: d.guestlistId }] : []);
const passButton = (d) => (d.ref ? [{ index: 0, param: d.ref }] : []);

// A pass sent again for another day of the show (passes.js reentryAction): the same QR, or a new one (newCode).
const reentry = (d) => Boolean(d.reentryLabel || d.newCode);
const reentryTitle = (d, n) => `Your ${d.reentryLabel ? `${short(d.reentryLabel, 12)} ` : ''}pass: ${short(eventOf(d), n)}`;
const reentryBody = (d) => (d.newCode ? 'A new QR code. Your earlier one no longer works. Show this one at the entrance.' : 'Show the same QR code at the entrance again.');
const reentryPush = (d) => ({ title: reentryTitle(d, 26), body: reentryBody(d), link: passLink(d), tag: `pass-${d.ref || d.eventName || ''}` });
const reentryInApp = (d) => ({ title: reentryTitle(d, 60), message: reentryBody(d), type: 'ticket', link: passLink(d) });

/* Campus programmes: "You're in: Design intern at Fizz", or for an ambassador "You're Fizz's ambassador". */
const yoursIs = (d, cut = (v) => v) => { const w = programWords({ ...d, brand: cut(d.brand, 30), role: cut(d.role || '', 30) }); return w.tag === 'Ambassador' ? `You’re ${w.is}` : `You’re in: ${w.is}`; };
const aRole = (d) => ({ Ambassador: 'an ambassador', Intern: 'an intern', Crew: 'on the crew' })[programWords(d).tag];
const campusTaskButton = (d) => (d.task ? [{ index: 0, param: d.task }] : [{ index: 0, param: 'all' }]);
// '2027-01-20' → '20 Jan 2027'.
const plainDay = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const thanksFor = (d) => { const w = programWords(d); return w.tag === 'Ambassador' ? `Thank you for being ${w.is}.` : `Thank you for your work: ${w.is}.`; };

export const EVENTS = {
    'pass-confirmed': {
        email: 'always',
        whatsapp: {
            mode: 'always',
            // Which message, newest approved first:
            //   guestlist / RSVP  → guestlist_rsvp_confirmed ("You're on the list", no QR)
            //   confirmation      → booking_confirmed (event picture, booking reference, no QR), else
            //                       guestlist_rsvp_confirmed (it already says there's no QR code), else pass_confirmed
            //   QR pass           → ticket_qr_confirmed, else ticket_booking_qr, else pass_ready
            //                       (all with the ticket picture), else
            //                       pass_ticket_qr_v2, else pass_confirmed (with the ticket picture as its header)
            template: (d) => passTemplate(d),
            build: (d) => {
                const t = passTemplate(d);
                if (['ticket_qr_confirmed', 'ticket_booking_qr', 'pass_ready', 'booking_confirmed', 'trip_booking_details', 'trip_booking_qr'].includes(t)) {
                    // The QR tickets carry the ticket picture (QR and all); booking_confirmed and trip_booking_details the event's or trip's picture.
                    return { ...(!['booking_confirmed', 'trip_booking_details'].includes(t) && d.ref ? { header: { type: 'image', link: ticketPicture(d) } } : {}),
                        // A trip booking carries the trip's own "you're in." card.
                        ...(t === 'trip_booking_details' && tripPicture(d, 'booked') ? { header: { type: 'image', link: tripPicture(d, 'booked') } } : {}), bodyParams: [firstName(d.name), short(d.eventName || 'your event'), short(join(passDate(d), d.time) || 'See pass', 60), short(placeLine(d) || 'See pass', 80), short(ticketLine(d), 60), d.ref || '-'], buttons: passButton(d) };
                }
                if (t === 'guestlist_rsvp_confirmed') return { bodyParams: [firstName(d.name), short(d.eventName || 'your event'), passDate(d) || 'See the guestlist', short(doorName(d), 80)] };
                return { softHeader: d.ref && !noQr(d) ? { type: 'image', link: ticketPicture(d) } : undefined, bodyParams: [firstName(d.name), short(d.eventName || 'your event'), passDate(d) || 'See pass', d.ref || '-'], buttons: passButton(d) };
            },
        },
        push: (d) => (reentry(d) ? reentryPush(d) : {
            title: d.trip ? `Trip booked: ${short(eventOf(d), 30)}` : d.mode === 'guestlist' || d.mode === 'rsvp' ? `On the list: ${short(eventOf(d), 32)}` : d.mode === 'confirmation' ? `Booked: ${short(eventOf(d), 36)}` : `Your pass for ${short(eventOf(d), 30)}`,
            body: `${join(when(d), d.venue) || 'Saved in the app'}. ${atTheDoor(d)}`,
            link: passLink(d),
            tag: `pass-${d.ref || d.eventName || ''}`,
        }),
        inApp: (d) => (reentry(d) ? reentryInApp(d) : {
            title: `${d.trip ? 'Trip booked' : d.mode === 'guestlist' || d.mode === 'rsvp' ? 'On the guestlist' : d.mode === 'confirmation' ? 'Booking confirmed' : 'Pass ready'}: ${eventOf(d)}`,
            message: `${join(when(d), d.venue) ? `${join(when(d), d.venue)}. ` : ''}${atTheDoor(d)}`,
            type: 'ticket',
            link: passLink(d),
        }),
    },
    // A buyer's tickets from the ticketing partner's sheet (Ticketing → Send passes), the PDF attached.
    'order-ticket': {
        email: 'always',
        whatsapp: {
            mode: 'always',
            // The PDF as the message's document; "Open ticket" opens app.newbi.live/t/<token>. Sent once
            // WHATSAPP_TEMPLATE_ORDER_TICKET_PDF is set (Meta approved it); email goes out regardless.
            template: () => 'order_ticket_pdf',
            build: (d) => ({
                header: d.whatsappDocumentUrl ? { type: 'document', link: d.whatsappDocumentUrl, filename: d.pdfFilename || 'tickets.pdf' } : null,
                bodyParams: [firstName(d.name), short(d.eventName || 'your event'), passDate(d) || 'See ticket', short(`${Number(d.qty) > 1 ? `${d.qty}× ` : ''}${d.tier || 'Ticket'}`, 60)],
                buttons: d.ticketToken ? [{ index: 0, param: d.ticketToken }] : [],
            }),
        },
        push: (d) => ({ title: `Your tickets for ${short(eventOf(d), 30)}`, body: `${join(when(d), d.tier) || 'In your email'}. Show the QR code on each ticket at the entrance.`, link: d.ticketUrl || passLink(d), tag: `ticket-${d.ref || eventOf(d)}` }),
        inApp: (d) => ({ title: `Tickets ready: ${eventOf(d)}`, message: `${d.tier ? `${d.tier}. ` : ''}Your tickets are in your email. Show the QR code on each one at the entrance.`, type: 'ticket', link: d.ticketUrl || passLink(d) }),
    },
    'campaign-ticket': {
        email: 'always',
        whatsapp: {
            mode: 'always',
            // PDF tickets go as the template's document header; links use the URL button.
            // Guestlist: the approved "You're on the list" template (name on the list, no QR code).
            // A Newbi QR pass: the same QR ticket message as a ticket order (the ticket picture with its QR code,
            // the details, Open pass), once one of those templates is live; until then the link message.
            template: (d) => (d.guestlist ? 'guestlist_rsvp_confirmed' : d.whatsappDocumentUrl ? 'campaign_ticket' : campaignQrTemplate(d) || 'campaign_ticket_link'),
            build: (d) => (d.guestlist
                ? { bodyParams: [firstName(d.name), short(d.eventName || d.campaignTitle || 'your event'), passDate(d) || 'See your campaign', short(doorName(d), 80)] }
                : !d.whatsappDocumentUrl && campaignQrTemplate(d) ? EVENTS['pass-confirmed'].whatsapp.build(asQrTicket(d))
                : {
                    header: d.whatsappDocumentUrl ? { type: 'document', link: d.whatsappDocumentUrl, filename: d.pdfFilename || 'ticket.pdf' } : null,
                    bodyParams: [firstName(d.name), short(d.campaignTitle || 'your campaign'), short(d.eventName || d.campaignTitle || 'the event'), passDate(d) || 'See ticket'],
                    buttons: d.ticketToken ? [{ index: 0, param: d.ticketToken }] : [],
                }),
        },
        push: (d) => {
            const link = d.campaignUrl || d.ticketUrl;
            const tag = `ticket-${d.campaignId || d.ref || eventOf(d)}`;
            if (reentry(d)) return { ...reentryPush(d), link, tag };
            if (d.upgradedTo) return { title: `Upgraded to ${short(d.upgradedTo, 30)}`, body: `${eventOf(d)}: same pass, new category. Nothing else to do.`, link, tag };
            if (d.confirmation) return { title: `Confirmed for ${short(eventOf(d), 30)}`, body: `${join(when(d), d.venue) ? `${join(when(d), d.venue)}. ` : ''}Your confirmation is in the campaign.`, link, tag };
            if (d.guestlist) return { title: `On the guestlist: ${short(eventOf(d), 28)}`, body: `Thanks for completing ${short(d.campaignTitle || 'the campaign', 40)}. ${join(when(d), d.venue) ? `${join(when(d), d.venue)}. ` : ''}Give your name at the guestlist counter.`, link, tag };
            if (d.inPerson) return { title: `Your QR pass for ${short(eventOf(d), 28)}`, body: `For ${Number(d.qty) || 1} more, on top of the ${d.inPerson} you collected in person. It's in the campaign in the app.`, link, tag };
            return { title: `Your ticket for ${short(eventOf(d), 30)}`, body: `${join(when(d), d.venue) ? `${join(when(d), d.venue)}. ` : ''}It's in the campaign in the app.`, link, tag };
        },
        inApp: (d) => {
            const link = d.campaignUrl || d.ticketUrl || '';
            if (reentry(d)) return { ...reentryInApp(d), link };
            if (d.upgradedTo) return { title: `Upgraded to ${d.upgradedTo}: ${eventOf(d)}`, message: 'Same pass, new category. Nothing else to do.', type: 'ticket', link };
            if (d.confirmation) return { title: `Confirmed: ${eventOf(d)}`, message: `${join(when(d), d.venue) ? `${join(when(d), d.venue)}. ` : ''}Your confirmation is in the campaign.`, type: 'ticket', link };
            if (d.guestlist) return { title: `On the guestlist: ${eventOf(d)}`, message: `Thanks for completing ${d.campaignTitle || 'the campaign'}. ${join(when(d), d.venue) ? `${join(when(d), d.venue)}. ` : ''}Your name is on the list as ${doorName(d)}. Give it at the guestlist counter.`, type: 'ticket', link };
            return { title: `Ticket ready: ${eventOf(d)}`, message: `${join(when(d), d.venue) ? `${join(when(d), d.venue)}. ` : ''}${d.inPerson ? `This QR pass is for ${Number(d.qty) || 1} more, on top of the ${d.inPerson} you collected in person. ` : ''}Open the campaign to see it.`, type: 'ticket', link };
        },
    },
    'trip-balance-due': {
        email: 'always',
        whatsapp: {
            mode: 'always',
            // Goes out once Meta approves trip_balance_due; until then email, push and the app carry it.
            template: () => (isTemplateLive('trip_balance_due') ? 'trip_balance_due' : null),
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'your trip', 60), tripToDo(d), d.dueLabel || 'before the trip', d.ref || '-'], buttons: passButton(d) }),
        },
        push: (d) => ({ title: `${d.daysLeft < 0 ? 'Overdue' : 'To finish'}: ${short(eventOf(d), 30)}`, body: `${tripToDo(d)}${d.dueLabel ? ` by ${d.dueLabel.replace(/^\w+,\s*/, '')}` : ''} to keep your spot.`, link: passLink(d), tag: `trip-due-${d.ref || ''}` }),
        inApp: (d) => ({ title: `Finish your booking: ${eventOf(d)}`, message: `${tripToDo(d)}${d.dueLabel ? ` by ${d.dueLabel}` : ''}. Bookings that aren't complete by then can be cancelled.`, type: 'ticket', link: passLink(d) }),
    },
    'trip-balance-paid': {
        email: 'always',
        push: (d) => ({ title: `Paid in full: ${short(eventOf(d), 30)}`, body: d.needsDetails ? 'Thanks. Add every traveller’s ID and emergency contact to finish.' : 'Thanks. Your booking is complete.', link: passLink(d), tag: `trip-paid-${d.ref || ''}` }),
        inApp: (d) => ({ title: `Balance received: ${eventOf(d)}`, message: d.needsDetails ? 'Your trip is paid in full. Add every traveller’s ID and emergency contact to finish.' : 'Your trip is paid in full and your booking is complete.', type: 'ticket', link: passLink(d) }),
    },
    'trip-booking-cancelled': {
        email: 'always',
        push: (d) => ({ title: `Booking cancelled: ${short(eventOf(d), 28)}`, body: short(d.reason || 'The team cancelled this booking.', 110), link: passLink(d), tag: `trip-cancel-${d.ref || ''}` }),
        inApp: (d) => ({ title: `Booking cancelled: ${eventOf(d)}`, message: `${d.reason || 'The team cancelled this booking.'} Reply to the email we sent if this is a mistake.`, type: 'ticket', link: passLink(d) }),
    },
    // A ticket order the team couldn't match to a payment (rejected in Ticket sales). No email yet.
    // A ticket order the team cancelled (Ticket sales). `refund` is the line the team chose; never a guess about money.
    'order-cancelled': {
        email: 'always',
        whatsapp: {
            mode: 'always',
            template: () => 'order_cancelled',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'your event', 80), d.ref || 'Not given', short(d.refund || 'Nothing to refund', 200)] }),
        },
        push: (d) => ({ title: `Order cancelled: ${short(d.eventName || 'your tickets', 30)}`, body: `These tickets no longer work. ${short(d.refund, 100)}`.trim(), link: '/', tag: `order-${d.orderId || ''}` }),
        inApp: (d) => ({ title: `Order cancelled: ${d.eventName || 'your tickets'}`, message: `These tickets no longer work at the entrance. ${short(d.refund, 200)}`.trim(), type: 'ticket', link: '/' }),
    },
    'creator-application-received': { email: 'always' },
    'creator-approved': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'creator_approved', build: (d) => ({ bodyParams: [firstName(d.name)] }) },
        push: () => ({ title: 'Your creator profile is approved', body: 'You can now apply to brand campaigns. New ones in your city show up on your dashboard.', link: '/creator', tag: 'creator-status' }),
        inApp: () => ({ title: 'Creator profile approved', message: 'You can apply to campaigns now. New ones in your city show up on your dashboard.', type: 'creator', link: '/creator' }),
    },
    'creator-rejected': {
        email: 'always',
        inApp: () => ({ title: 'Update on your creator application', message: "We couldn't approve your profile this time. We've emailed you the reason and how to apply again.", type: 'creator', link: '/creator' }),
    },
    'campaign-invite': {
        email: 'pref:creator',
        whatsapp: { mode: 'optional', template: () => 'campaign_invite', build: (d) => ({ bodyParams: [firstName(d.name), short(d.campaignTitle)], buttons: d.campaignId ? [{ index: 0, param: d.campaignId }] : [] }) },
        push: (d) => campaignInvitePush(d),
        inApp: (d) => ({ title: `New campaign: ${d.campaignTitle || ''}`, message: `${d.reward ? `Reward: ${d.reward}. ` : ''}Read the brief and apply from the campaign page.`, type: 'campaign', link: d.campaignUrl || '' }),
    },
    // Sent when the team shortlists a creator: the campaign link, the WhatsApp group and what's next.
    // WhatsApp template `campaign_shortlisted` (see docs/campaign-flow.md): body {{1}} name, {{2}} campaign,
    // {{3}} group link (or the campaign link), URL button suffix = campaign id.
    'campaign-shortlisted': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: () => 'campaign_shortlisted',
            build: (d) => ({
                bodyParams: [firstName(d.name), short(d.campaignTitle || 'the campaign', 80), d.groupLink || d.campaignUrl || '-'],
                buttons: d.campaignId ? [{ index: 0, param: d.campaignId }] : [],
            }),
        },
        push: (d) => ({ title: `Shortlisted for ${short(d.campaignTitle || 'a campaign', 30)}`, body: d.groupLink ? 'Join the campaign WhatsApp group first. The brief and dates are shared there.' : 'Your deliverables and dates are in the campaign.', link: d.campaignUrl, tag: `campaign-${d.campaignId || d.campaignTitle || ''}` }),
        inApp: (d) => ({ title: `Shortlisted: ${d.campaignTitle || 'campaign'}`, message: d.groupLink ? 'Join the campaign WhatsApp group, then submit your deliverables in the campaign.' : 'Your deliverables and dates are in the campaign.', type: 'campaign', link: d.campaignUrl || '' }),
    },
    // Campaign outreach (api/_lib/outreach.js): in the app and as push only. WhatsApp for these goes
    // through the outreach send queue (rate limit, opt-outs), never from here; there's no email.
    'outreach-city-group': {
        push: (d) => ({ title: `${short(d.city || 'Your city', 24)} creators group`, body: 'Local campaigns, guestlist passes and meetups are posted here first. Join on WhatsApp.', link: d.groupUrl, tag: `city-group-${d.city || ''}` }),
        inApp: (d) => ({ title: `${d.city || 'Your city'} creators group on WhatsApp`, message: `${d.campaignTitle ? `Thanks for applying to ${d.campaignTitle}. ` : ''}Join ${d.groupTitle || 'the Newbi creators group'} for local campaigns, passes and meetups.`, type: 'creator', link: d.groupUrl || '' }),
    },
    'outreach-shortlisted': {
        push: (d) => ({ title: `Shortlisted for ${short(d.campaignTitle || 'a campaign', 30)}`, body: d.groupLink ? 'Join the creators group, then check what to post.' : 'See what to post, your ticket and payout on the campaign page.', link: d.hubUrl, tag: `campaign-${d.campaignId || d.campaignTitle || ''}` }),
        inApp: (d) => ({ title: `Shortlisted: ${d.campaignTitle || 'campaign'}`, message: d.groupLink ? 'Join the campaign WhatsApp group, then tap “I’ve joined”. What to post, your ticket and payout are on the same page.' : 'What to post, your ticket and payout are on your campaign page.', type: 'campaign', link: d.hubUrl || '' }),
    },
    'submission-reviewed': {
        email: 'pref:creator',
        // WhatsApp only when something needs fixing; an approved post waits for campaign-all-approved.
        whatsapp: {
            mode: 'optional',
            template: (d) => (d.status === 'approved' ? null : 'submission_changes'),
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.campaignTitle || 'your campaign', 80), short(d.feedback || 'See the note in the campaign', 300)], buttons: d.campaignId ? [{ index: 0, param: d.campaignId }] : [] }),
        },
        push: (d) => {
            const task = d.taskTitle || 'Your submission';
            const copy = {
                approved: [`${short(task, 32)} approved`, `${d.campaignTitle || 'Your campaign'}. Nothing else to do for this one.`],
                rejected: [`${short(task, 28)} not approved`, `${d.campaignTitle || 'Your campaign'}. Open it to see why.`],
            }[d.status] || [`Changes requested: ${short(task, 24)}`, `${d.campaignTitle || 'Your campaign'}. See what to change and resubmit.`];
            return { title: copy[0], body: copy[1], link: d.campaignUrl, tag: `submission-${d.campaignId || ''}-${d.taskId || d.taskTitle || ''}` };
        },
        inApp: (d) => ({
            title: d.status === 'approved' ? `Approved: ${d.taskTitle || 'your submission'}` : d.status === 'rejected' ? `Not approved: ${d.taskTitle || 'your submission'}` : `Changes requested: ${d.taskTitle || 'your submission'}`,
            message: `${d.campaignTitle || 'Campaign'}. ${d.status === 'approved' ? 'Nothing else to do for this one.' : d.status === 'rejected' ? 'Open the campaign to see why.' : 'Open the campaign to see what to change.'}`,
            type: 'campaign',
            link: d.campaignUrl || '',
        }),
    },
    // Once, when every required post a creator owes a campaign is approved (app and outreach campaigns).
    'campaign-all-approved': {
        whatsapp: {
            mode: 'optional',
            template: () => 'all_posts_approved',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.campaignTitle || 'your campaign', 80), d.summary || 'All your posts'] }),
        },
        push: (d) => ({ title: `All posts approved: ${short(d.campaignTitle || 'campaign', 26)}`, body: 'That’s everything for this campaign. We’ll update you about your reward.', link: d.campaignUrl || '', tag: `campaign-${d.campaignId || ''}` }),
        inApp: (d) => ({ title: `All posts approved: ${d.campaignTitle || 'campaign'}`, message: 'That’s everything for this campaign. We’ll update you about your reward.', type: 'campaign', link: d.campaignUrl || '' }),
    },
    'giveaway-entry': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: () => 'giveaway_entry',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.giveawayName || 'the giveaway', 80), formatDate(d.endsAt) || 'Soon'] }),
        },
    },
    // A volunteer marked confirmed for a gig (the in-app note is sent by the admin page).
    // Winners the team confirmed (Giveaways → Draw winners).
    'giveaway-won': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: () => 'giveaway_winner',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.giveawayName || 'the giveaway', 80), short(d.prize || 'See the giveaway', 120)], buttons: d.slug ? [{ index: 0, param: d.slug }] : [] }),
        },
        push: (d) => ({ title: 'You won!', body: `${d.prize ? `${short(d.prize, 60)}, ` : ''}${short(d.giveawayName || 'Newbi giveaway', 60)}. Open it for the details.`, link: d.giveawayUrl || '', tag: `giveaway-${d.slug || ''}` }),
        inApp: (d) => ({ title: 'You won!', message: `You’ve won${d.prize ? ` ${d.prize}` : ''} in ${d.giveawayName || 'a Newbi giveaway'}. Open the giveaway for the details.`, type: 'giveaway', link: d.giveawayUrl || '' }),
    },
    // A creator shortlisted in the app was marked paid (Campaigns → Payouts). Creators on an outreach list get theirs from outreachDeliver.js.
    'campaign-paid': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: (d) => (Number(d.amount) > 0 ? 'campaign_payout_sent' : null),
            build: (d) => ({ bodyParams: [firstName(d.name), rupees(d.amount), short(d.campaignTitle || 'your campaign', 80), short(d.reference || 'shared separately', 60)] }),
        },
        push: (d) => ({ title: Number(d.amount) > 0 ? `₹${rupees(d.amount)} sent` : 'Payment sent', body: `For ${short(d.campaignTitle || 'your campaign', 80)}. Thanks for creating with Newbi.`, link: d.campaignUrl || '', tag: `paid-${d.campaignId || ''}` }),
        inApp: (d) => ({ title: Number(d.amount) > 0 ? `₹${rupees(d.amount)} sent` : 'Payment sent', message: `For ${d.campaignTitle || 'your campaign'}.${d.reference ? ` Reference: ${d.reference}.` : ''} Thanks for creating with Newbi.`, type: 'campaign', link: d.campaignUrl || '' }),
    },
    // The day after an event, to people who were checked in (eventFeedback.js). Email only, and only if event emails are on.
    'event-feedback': { email: 'pref:events' },
    'gig-selected': {
        whatsapp: {
            mode: 'optional',
            template: () => 'gig_selected',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.gigTitle || 'the gig', 80), short(d.reportAt || 'See the briefing group', 80), short(d.location || 'Shared in the briefing group', 80)] }),
        },
    },
    // The day before an event, for every issued pass (api/mail.js daily worker).
    // The email goes only to people WhatsApp didn't reach (eventReminders.js).
    'event-reminder': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: () => 'event_reminder',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'your event', 80), short(d.doors || 'See your pass', 60), short(d.venue || 'See your pass', 80)], buttons: d.ref ? [{ index: 0, param: d.ref }] : [] }),
        },
        push: (d) => ({ title: `Tomorrow: ${short(d.eventName || 'your event', 34)}`, body: `${join(d.doors, d.venue) || 'Your pass is ready'}. Show the QR code at the entrance.`, link: d.passUrl || '', tag: `pass-${d.ref || ''}` }),
    },
    // Shows sold on other apps (showListings.js): only for people who said they're going and asked. No WhatsApp or email.
    'show-reminder': {
        push: (d) => ({ title: `Tomorrow: ${short(d.eventName || 'your show', 34)}`, body: `${join(clock12(d.time), d.venue) || 'See the details'}.`, link: `/shows/${d.showId}`, tag: `show-${d.showId}`, image: d.image }),
        inApp: (d) => ({ title: `Tomorrow: ${d.eventName || 'your show'}`, message: `${join(clock12(d.time), d.venue) || 'See the details'}. You asked us to remind you.`, type: 'ticket', link: `/shows/${d.showId}` }),
    },
    // An artist or venue someone follows has a new show listed (showFollows.js). In the app and as a push only.
    'follow-show': {
        push: (d) => ({ title: d.kind === 'venue' ? `New at ${short(d.who || 'a venue you follow', 30)}` : `${short(d.who || 'An artist you follow', 30)} just announced`, body: `${join(d.eventName, when(d)) || 'A new show'}${d.venue && d.kind !== 'venue' ? ` at ${d.venue}` : ''}.`, link: d.link || '', tag: `follow-${d.link || ''}`, image: d.image }),
        inApp: (d) => ({ title: d.kind === 'venue' ? `New at ${d.who || 'a venue you follow'}` : `${d.who || 'An artist you follow'} just announced`, message: `${join(d.eventName, when(d), d.venue) || 'A new show'}. You follow ${d.kind === 'venue' ? 'this venue' : 'them'}.`, type: 'event', link: d.link || '' }),
    },
    // Newbi Campus (api/_lib/campus.js): in the app, as a push and, once Meta approves each template, on WhatsApp.
    // campus-news and a "not this time" stay off WhatsApp: news is marketing, and a no is quieter in the app.
    // Emails are in mail/templates/campus.js; the daily news and a "not this time" stay out of them.
    'campus-id-received': { email: 'always' },
    'campus-applied': { email: 'always' },
    'campus-verified': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'campus_verified', build: (d) => ({ bodyParams: [firstName(d.name), short(d.college || 'Your college', 80), plainDay(d.until) || 'See Campus'] }) },
        push: () => ({ title: 'You’re verified', body: 'Your Campus tab is open.', link: '/campus', tag: 'campus' }),
        inApp: (d) => ({ title: 'You’re verified', message: `${d.college || 'Your college'} is confirmed. Your Campus tab is open.`, type: 'info', link: '/campus' }),
    },
    'campus-again': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'campus_id_again', build: (d) => ({ bodyParams: [firstName(d.name), short(d.reason || 'See the note in Campus', 300)] }) },
        push: (d) => ({ title: 'About your student ID', body: short(d.reason, 120), link: '/campus', tag: 'campus' }),
        inApp: (d) => ({ title: 'About your student ID', message: d.reason, type: 'info', link: '/campus' }),
    },
    'campus-task-done': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'campus_task_approved', build: (d) => ({ bodyParams: [firstName(d.name), short(d.title || 'Your task', 80), join(d.points ? `${d.points} NB points added` : '', d.badge ? `New badge: ${d.badge}` : '') || 'Approved'] }) },
        push: (d) => ({ title: d.points ? `+${d.points} NB points` : 'Task approved', body: join(short(d.title, 90), d.badge ? `New badge: ${d.badge}` : ''), link: d.badge ? '/campus/badges' : '/campus', tag: 'campus-task' }),
        inApp: (d) => ({ title: d.points ? `+${d.points} NB points` : 'Task approved', message: join(d.title, d.badge ? `New badge: ${d.badge}` : ''), type: 'info', link: d.badge ? '/campus/badges' : '/campus' }),
    },
    'campus-task-again': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'campus_task_changes', build: (d) => ({ bodyParams: [firstName(d.name), short(d.title || 'Your task', 80), short(d.note || 'See the note in Campus', 300)], buttons: campusTaskButton(d) }) },
        push: (d) => ({ title: `Send it again: ${short(d.title, 30)}`, body: short(d.note, 120), link: '/campus', tag: 'campus-task' }),
        inApp: (d) => ({ title: `Send it again: ${d.title}`, message: d.note, type: 'info', link: '/campus' }),
    },
    // The one a day about what's new or closing (api/_lib/campusNews.js, words in src/lib/campusNews.js).
    'campus-news': {
        push: (d) => ({ title: short(d.title, 60), body: join(short(d.body, 110), d.more), link: d.link, tag: 'campus-news' }),
        inApp: (d) => ({ title: d.title, message: [d.body, d.more].filter(Boolean).join(/[.!?]$/.test(d.body || '') ? ' ' : '. '), type: 'info', link: d.link }),
    },
    // Ambassadors, interns and event crew (words in src/lib/campusRoles.js).
    'campus-ambassador-yes': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'campus_selected', build: (d) => ({ bodyParams: [firstName(d.name), short(programWords(d).is, 80), plainDay(d.ends) || 'See Campus', short(d.note || 'See what’s first in Campus.', 300)] }) },
        push: (d) => ({ title: yoursIs(d, short), body: 'See what’s first in Campus.', link: '/campus', tag: 'campus-ambassador' }),
        inApp: (d) => ({ title: yoursIs(d), message: d.note || 'Their logo is on your Campus ID, and their tasks show up in Campus.', type: 'info', link: '/campus' }),
    },
    'campus-ambassador-no': {
        inApp: (d) => ({ title: `${d.brand}: not this time`, message: d.note || 'The places went to others. New ones open in Campus.', type: 'info', link: '/campus' }),
    },
    'campus-ambassador-off': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'campus_role_ended', build: (d) => ({ bodyParams: [firstName(d.name), short(programWords(d).is, 80), short(d.note || 'See the note in Campus', 300)] }) },
        push: (d) => ({ title: `${short(d.brand, 30)}: you’re no longer ${aRole(d)}`, body: short(d.note, 120), link: '/campus', tag: 'campus-ambassador' }),
        inApp: (d) => ({ title: `${d.brand}: you’re no longer ${aRole(d)}`, message: d.note, type: 'info', link: '/campus' }),
    },
    'campus-ambassador-task': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'campus_new_task', build: (d) => ({ bodyParams: [firstName(d.name), short(d.brand, 60), short(d.title || 'New task', 80), plainDay(d.ends) || 'See the task'], buttons: campusTaskButton(d) }) },
        push: (d) => ({ title: `New from ${short(d.brand, 40)}`, body: short(d.title, 90), link: '/campus', tag: 'campus-task' }),
        inApp: (d) => ({ title: `New from ${d.brand}`, message: d.title, type: 'info', link: '/campus' }),
    },
    'campus-certificate': {
        email: 'always',
        whatsapp: { mode: 'optional', template: () => 'campus_certificate_ready', build: (d) => ({ bodyParams: [firstName(d.name), short(programWords(d).is, 80), plainDay(d.ends) || 'See the certificate'], buttons: [{ index: 0, param: d.program }] }) },
        push: (d) => ({ title: 'Your certificate is ready', body: thanksFor(d), link: `/campus/certificate/${d.program}`, tag: 'campus-certificate' }),
        inApp: (d) => ({ title: 'Your certificate is ready', message: thanksFor(d), type: 'info', link: `/campus/certificate/${d.program}` }),
    },
    'show-changed': {
        push: (d) => ({ title: `Changed: ${short(d.eventName || 'your show', 34)}`, body: `Now ${join(formatDate(d.date), clock12(d.time), d.venue)}.`, link: `/shows/${d.showId}`, tag: `show-${d.showId}`, image: d.image }),
        inApp: (d) => ({ title: `Changed: ${d.eventName || 'your show'}`, message: `It’s now ${join(formatDate(d.date), clock12(d.time), d.venue)}. Check your ticket with whoever sold it.`, type: 'ticket', link: `/shows/${d.showId}` }),
    },
    // Guestlists (api/_lib/passes.js, mail/events.js, passHolders.js). WhatsApp only once each template is approved.
    // Signed up on a list the team reviews.
    'guestlist-pending': {
        whatsapp: {
            mode: 'optional',
            template: () => 'guestlist_pending',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'the guestlist', 80), passDate(d) || 'See the guestlist', comingLine(d)] }),
        },
    },
    // The team asked for a fix on the task sent to get on the list.
    'guestlist-task-changes': {
        whatsapp: {
            mode: 'optional',
            template: () => 'guestlist_task_changes',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'the guestlist', 80), short(d.feedback || 'See the note on the guestlist page', 300)], buttons: listButton(d) }),
        },
        push: (d) => ({ title: `Fix your task: ${short(d.eventName || 'guestlist', 28)}`, body: short(d.feedback || 'See what to change and send it again.', 120), link: listLink(d), tag: `guestlist-${d.guestlistId || ''}` }),
        inApp: (d) => ({ title: `Task needs a fix: ${d.eventName || 'guestlist'}`, message: `${d.feedback ? `${short(d.feedback, 200)}. ` : ''}Send it again from the guestlist page to keep your place.`, type: 'ticket', link: listLink(d) }),
    },
    // Declined, when the admin ticks "tell them".
    'guestlist-declined': {
        whatsapp: {
            mode: 'optional',
            template: () => 'guestlist_not_confirmed',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'the guestlist', 80), short(d.reason || 'The list filled up before we reached your sign-up', 120)] }),
        },
        inApp: (d) => ({ title: `Not this time: ${d.eventName || 'guestlist'}`, message: `${short(d.reason || 'The list filled up before we reached your sign-up', 120)}. Your other passes aren’t affected.`, type: 'ticket', link: '/community' }),
    },
    // A place came free for someone on the waitlist (passes.js advanceWaitlist). The button and links carry
    // a signed claim (claimParam: "<list id>?claim=<token>") that confirms the place without signing in.
    'guestlist-spot-opened': {
        whatsapp: {
            mode: 'optional',
            template: () => 'guestlist_spot_opened',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'the guestlist', 80), short(d.claimBy || 'Soon', 60)], buttons: d.claimParam ? [{ index: 0, param: d.claimParam }] : listButton(d) }),
        },
        push: (d) => ({ title: `A place is free: ${short(d.eventName || 'guestlist', 30)}`, body: `Confirm it before ${short(d.claimBy || 'the time runs out', 40)} or it goes to the next person.`, link: d.claimParam ? `${PASS_ORIGIN}/community/g/${d.claimParam}` : listLink(d), tag: `guestlist-${d.guestlistId || ''}` }),
        inApp: (d) => ({ title: `A place is free: ${d.eventName || 'guestlist'}`, message: `Confirm it before ${d.claimBy || 'the time runs out'} or it goes to the next person on the waitlist.`, type: 'ticket', link: d.claimParam ? `${PASS_ORIGIN}/community/g/${d.claimParam}` : listLink(d) }),
    },
    // The morning of an event whose guestlist has an entry cutoff (eventReminders.js).
    'guestlist-entry-cutoff': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: () => 'guestlist_entry_cutoff',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'your event', 80), short(d.entryUntil, 40), short(d.venue || 'See your pass', 80)], buttons: passButton(d) }),
        },
        push: (d) => ({ title: `Tonight: ${short(d.eventName || 'your event', 34)}`, body: `Guestlist entry until ${short(d.entryUntil, 40)}${d.venue ? ` at ${short(d.venue, 60)}` : ''}.`, link: d.passUrl || '', tag: `pass-${d.ref || ''}` }),
    },
    // An admin told pass holders about a change (time, date, venue).
    'event-changed': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: () => 'event_changed',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'your event', 80), short(d.change, 300)], buttons: passButton(d) }),
        },
        push: (d) => ({ title: `Change: ${short(d.eventName || 'your event', 34)}`, body: short(d.change, 140), link: d.passUrl || '', tag: `pass-${d.ref || ''}` }),
        inApp: (d) => ({ title: `Change to ${d.eventName || 'your event'}`, message: `${short(d.change, 300)}. Your pass still works.`, type: 'ticket', link: d.passUrl || '' }),
    },
    // A pass for another day of the show was sent by mistake and cancelled (passes.js reentry-void).
    // WhatsApp goes as event_changed (its free-text line carries the message) once that template is live.
    'pass-day-void': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: () => 'event_changed',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'your event', 80), short(d.change, 300)], buttons: passButton(d) }),
        },
        push: (d) => ({ title: `Not valid: your ${d.day ? `${short(d.day, 12)} ` : ''}pass`, body: short(d.change, 140), link: d.passUrl || '', tag: `pass-${d.ref || ''}` }),
        inApp: (d) => ({ title: `Your ${d.day ? `${d.day} ` : ''}pass for ${d.eventName || 'the event'} is not valid`, message: short(d.change, 300), type: 'ticket', link: d.passUrl || '' }),
    },
    // An admin cancelled the event: the pass is cancelled with it.
    'event-cancelled': {
        email: 'always',
        whatsapp: {
            mode: 'optional',
            template: () => 'event_cancelled',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.eventName || 'your event', 80), passDate(d) || 'The planned date', short(d.refund || 'Nothing to refund', 120)] }),
        },
        push: (d) => ({ title: `Cancelled: ${short(d.eventName || 'your event', 32)}`, body: `Your pass has been cancelled. ${short(d.refund || 'Nothing to refund', 100)}.`, link: '', tag: `pass-${d.ref || ''}` }),
        inApp: (d) => ({ title: `Cancelled: ${d.eventName || 'your event'}`, message: `Your pass has been cancelled. Refund: ${short(d.refund || 'nothing to refund', 200)}.`, type: 'ticket', link: '' }),
    },
    // The gate checked a pass in: the holder hears at once, so a copied QR gets noticed.
    'new-sign-in': {
        whatsapp: {
            mode: 'optional',
            template: () => 'new_sign_in',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.device || 'A new device', 80), short(d.when || 'Just now', 40)] }),
        },
    },
    // Goes to the old number, so its owner hears even if someone else made the change.
    'phone-number-changed': {
        whatsapp: {
            mode: 'optional',
            template: () => 'phone_number_changed',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.last4 || '----', 8), short(d.when || 'Just now', 40)] }),
        },
    },
    'accounts-merged': {
        whatsapp: {
            mode: 'optional',
            template: () => 'accounts_merged',
            build: (d) => ({ bodyParams: [firstName(d.name), short(d.mergedIn || 'Another account', 80), short(d.summary || 'Your account details', 120)] }),
        },
    },
    // Only when the team asks from a campaign's Payouts. WhatsApp goes through the outreach queue
    // (campaign_payout_details, with the campaign's picture and their link), so it isn't here.
    'campaign-payout-details': {
        email: 'always',
        push: (d) => ({ title: 'Add your payout details', body: `${short(d.campaignTitle || 'Your campaign', 50)}. Your UPI ID or bank account, so we can pay you.`, link: d.payUrl, tag: `payout-details-${d.campaignId || ''}` }),
        inApp: (d) => ({ title: `Payout details: ${d.campaignTitle || 'your campaign'}`, message: 'Add your UPI ID or bank account so we can pay you for this campaign.', type: 'campaign', link: d.payUrl || '' }),
    },
    'payee-registered': { email: 'always' },
    welcome: { email: 'always' },
};

/** The new-campaign push, also sent in bulk when a campaign opens (mail/events.js). */
export const campaignInvitePush = (d) => ({
    title: d.brand ? `New campaign from ${short(d.brand, 26)}` : 'New campaign for creators',
    body: `${short(d.campaignTitle, 60)}${d.reward ? `. Reward: ${short(d.reward, 50)}` : ''}. Read the brief and apply.`,
    link: d.campaignUrl,
    tag: `campaign-${d.campaignId || d.campaignTitle || ''}`,
});

/** Loads what we need about a person: users/{uid}, with creators/{uid} as a fallback. */
export const loadRecipient = async (uid, override = {}) => {
    const db = getDb();
    let user = {};
    let creator = {};
    if (uid) {
        const [u, c] = await Promise.all([
            db.collection('users').doc(uid).get().catch(() => null),
            db.collection('creators').doc(uid).get().catch(() => null),
        ]);
        user = u?.exists ? u.data() : {};
        creator = c?.exists ? c.data() : {};
    }
    const verifiedCreatorPhone = creator.isPhoneVerified ? (creator.whatsapp || creator.phone) : '';
    return {
        uid: uid || null,
        user,
        email: override.email || user.email || creator.email || '',
        phone: override.phone || user.phoneNumber || user.phone || verifiedCreatorPhone || '',
        name: override.name || user.displayName || user.name || creator.displayName || creator.name || '',
        emailPrefs: user.emailPrefs || {},
        channelPrefs: { ...(creator.channelPrefs || {}), ...(user.channelPrefs || {}) },
    };
};

// Security alerts stay out of the team's Inbox chats; every other WhatsApp sent from here gets a copy there.
const NOT_IN_INBOX = new Set(['new-sign-in', 'phone-number-changed', 'accounts-merged']);

const skipped = (reason) => ({ status: 'skipped', reason });

/**
 * notify(event, uid, data, opts)
 * opts: { to: {email, phone, name}, ref: {collection, id}, attachments, skip: ['whatsapp'], idempotencyKey }
 */
export const notify = async (event, uid, data = {}, opts = {}) => {
    const config = EVENTS[event];
    if (!config) throw new Error(`Unknown notify event: ${event}`);
    // Which templates Meta has approved, so a newly approved one is used without a Vercel change.
    const [person] = await Promise.all([
        loadRecipient(uid, opts.to || {}),
        config.whatsapp && !(opts.skip || []).includes('whatsapp') ? loadApprovedTemplates().catch(() => null) : null,
    ]);
    const payload = { ...data, name: data.name || person.name };
    const skip = new Set(opts.skip || []);
    const results = {};
    const jobs = [];

    // Email
    if (config.email && !skip.has('email')) {
        const prefKey = String(config.email).startsWith('pref:') ? config.email.slice(5) : null;
        if (!person.email) results.email = skipped('No email address');
        else if (prefKey && person.emailPrefs[prefKey] === false) results.email = skipped('Turned off in email preferences');
        else {
            jobs.push(sendTransactional(event, person.email, payload, {
                uid, ref: opts.ref, attachments: opts.attachments, idempotencyKey: opts.idempotencyKey ? `${opts.idempotencyKey}_email` : undefined,
            }).then(r => { results.email = { status: r.status, id: r.id || null, ...(r.error ? { error: r.error } : {}) }; }));
        }
    }

    // WhatsApp (an event can return no template for some cases, e.g. an approved post)
    const waTemplate = config.whatsapp && !skip.has('whatsapp') ? config.whatsapp.template(payload) : null;
    if (waTemplate) {
        const optedOut = person.channelPrefs.whatsapp === false;
        // A template is only used once the owner marks it approved in Meta by
        // setting WHATSAPP_TEMPLATE_<NAME> (its approved name), so nothing fails
        // while templates are still in review.
        if (optedOut) results.whatsapp = skipped('Turned off WhatsApp');
        else if (!isTemplateLive(waTemplate)) results.whatsapp = skipped('WhatsApp template not approved yet');
        else if (!toE164(person.phone)) results.whatsapp = skipped('No WhatsApp number');
        else {
            jobs.push(sendTemplate({ to: person.phone, template: waTemplate, image: payload.image, ...config.whatsapp.build(payload), event, uid, ref: opts.ref, inbox: NOT_IN_INBOX.has(event) ? null : { name: person.name || null, campaignId: payload.campaignId || null } })
                .then(r => { results.whatsapp = { status: r.status, ...(r.messageId ? { messageId: r.messageId } : {}), ...(r.droppedHeader ? { droppedHeader: true } : {}), ...(r.error ? { error: r.error } : {}) }; }));
        }
    }

    // Push
    if (config.push && !skip.has('push') && uid) {
        if (person.channelPrefs.push === false) results.push = skipped('Turned off push');
        else jobs.push(sendPush(uid, config.push(payload), { user: person.user }).then(r => { results.push = { status: r.status, ...(r.error ? { error: r.error } : {}) }; }));
    }

    // In-app feed
    if (config.inApp && !skip.has('inApp') && uid) {
        const n = config.inApp(payload);
        jobs.push(getDb().collection('notifications').add({
            userId: uid, title: n.title, message: n.message, content: n.message, type: n.type || 'info', link: n.link || '', image: payload.image || '', isRead: false, createdAt: nowIso(), event,
        }).then(ref => { results.inApp = { status: 'sent', id: ref.id }; }, err => { results.inApp = { status: 'failed', error: err.message }; }));
    }

    await Promise.allSettled(jobs);

    // Keep a per-channel record on the thing this was about (e.g. a pass).
    if (opts.ref?.collection && opts.ref?.id) {
        const at = nowIso();
        const delivery = {};
        if (results.email) delivery.email = { status: results.email.status, at, error: results.email.error || null, logId: results.email.id || null };
        if (results.push) delivery.push = { status: results.push.status, at };
        if (results.inApp) delivery.inApp = { status: results.inApp.status, at };
        // WhatsApp writes its own entry (and later receipts) from whatsapp.js.
        if (results.whatsapp?.status === 'skipped') delivery.whatsapp = { status: 'skipped', at, error: results.whatsapp.reason };
        if (Object.keys(delivery).length) {
            await getDb().collection(opts.ref.collection).doc(opts.ref.id).set({ delivery }, { merge: true }).catch(e => console.warn('[NOTIFY] delivery not saved:', e.message));
        }
    }
    return results;
};

export { SITE_URL, APP_URL };
