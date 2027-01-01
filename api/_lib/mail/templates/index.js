/**
 * Every server email, by event name. Each template is (data, ctx) => model,
 * rendered by layout.js into { subject, html, text }. Pure JS so the admin can
 * import it for previews.
 */
import { renderEmail } from '../layout.js';
import welcome from './welcome.js';
import passwordReset from './password-reset.js';
import sessionsRevoked from './sessions-revoked.js';
import passConfirmed from './pass-confirmed.js';
import campaignTicket from './campaign-ticket.js';
import orderTicket from './order-ticket.js';
import passDayVoid from './pass-day-void.js';
import campaignFeedback from './campaign-feedback.js';
import campaignPayoutDetails from './campaign-payout-details.js';
import orderCancelled from './order-cancelled.js';
import { eventCancelled, eventChanged, eventReminder } from './event-notices.js';
import eventFeedback from './event-feedback.js';
import { tripBalanceDue, tripBalancePaid, tripBookingCancelled } from './trip-booking.js';
import creatorApplicationReceived from './creator-application-received.js';
import creatorApproved from './creator-approved.js';
import creatorRejected from './creator-rejected.js';
import campaignInvite from './campaign-invite.js';
import submissionReviewed from './submission-reviewed.js';
import campaignShortlisted from './campaign-shortlisted.js';
import campaignDetails from './campaign-details.js';
import giveawayEntry from './giveaway-entry.js';
import enquiryAutoreply from './enquiry-autoreply.js';
import payeeRegistered from './payee-registered.js';
import staffAuthorized from './staff-authorized.js';
import campaignReviewAccess from './campaign-review-access.js';
import clientDashboard from './client-dashboard.js';
import giveawayWon from './giveaway-won.js';
import campaignPaid from './campaign-paid.js';
import creatorMessage from './creator-message.js';
import creatorGenderAsk from './creator-gender-ask.js';
import creatorGroupInvite from './creator-group-invite.js';
import messageReply from './message-reply.js';
import officialMessage from './official-message.js';
import weeklyNewsletter from './weekly-newsletter.js';
import subscribeConfirm from './subscribe-confirm.js';
import campusCode from './campus-code.js';
import { campusIdReceived, campusVerified, campusAgain, campusTaskDone, campusTaskAgain, campusApplied, campusPicked, campusRoleEnded, campusNewTask, campusCertificate } from './campus.js';
import invoice from './invoice.js';
import proposal from './proposal.js';
import agreement from './agreement.js';
import receipt from './receipt.js';
import resalePaymentReceived from './resale-payment-received.js';

export const TEMPLATES = {
    welcome,
    'password-reset': passwordReset,
    'sessions-revoked': sessionsRevoked,
    'pass-confirmed': passConfirmed,
    'campaign-ticket': campaignTicket,
    'order-ticket': orderTicket,
    'pass-day-void': passDayVoid,
    'campaign-feedback': campaignFeedback,
    'campaign-payout-details': campaignPayoutDetails,
    'order-cancelled': orderCancelled,
    'event-reminder': eventReminder,
    'guestlist-entry-cutoff': eventReminder,
    'event-changed': eventChanged,
    'event-cancelled': eventCancelled,
    'event-feedback': eventFeedback,
    'trip-balance-due': tripBalanceDue,
    'trip-balance-paid': tripBalancePaid,
    'trip-booking-cancelled': tripBookingCancelled,
    'creator-application-received': creatorApplicationReceived,
    'creator-approved': creatorApproved,
    'creator-rejected': creatorRejected,
    'campaign-invite': campaignInvite,
    'submission-reviewed': submissionReviewed,
    'campaign-shortlisted': campaignShortlisted,
    'campaign-details': campaignDetails,
    'giveaway-entry': giveawayEntry,
    'enquiry-autoreply': enquiryAutoreply,
    'payee-registered': payeeRegistered,
    'staff-authorized': staffAuthorized,
    'campaign-review-access': campaignReviewAccess,
    'client-dashboard': clientDashboard,
    'giveaway-won': giveawayWon,
    'campaign-paid': campaignPaid,
    'creator-message': creatorMessage,
    'creator-gender-ask': creatorGenderAsk,
    'creator-group-invite': creatorGroupInvite,
    'message-reply': messageReply,
    'official-message': officialMessage,
    'weekly-newsletter': weeklyNewsletter,
    'subscribe-confirm': subscribeConfirm,
    'campus-code': campusCode,
    // Named after their events in api/_lib/notify.js.
    'campus-id-received': campusIdReceived,
    'campus-verified': campusVerified,
    'campus-again': campusAgain,
    'campus-task-done': campusTaskDone,
    'campus-task-again': campusTaskAgain,
    'campus-applied': campusApplied,
    'campus-ambassador-yes': campusPicked,
    'campus-ambassador-off': campusRoleEnded,
    'campus-ambassador-task': campusNewTask,
    'campus-certificate': campusCertificate,
    invoice,
    proposal,
    agreement,
    receipt,
    'resale-payment-received': resalePaymentReceived,
};

/** Templates staff may send from the admin with their own data. */
export const STAFF_TEMPLATES = new Set(['invoice', 'proposal', 'agreement', 'receipt', 'creator-message', 'message-reply', 'creator-gender-ask', 'staff-authorized']);

export const hasTemplate = (name) => Object.prototype.hasOwnProperty.call(TEMPLATES, name);

/**
 * render('pass-confirmed', data, { origin, appOrigin, unsubscribeUrl })
 * → { subject, html, text, sender, kind }
 */
export const render = (name, data = {}, opts = {}) => {
    if (!hasTemplate(name)) throw new Error(`Unknown email template: ${name}`);
    const model = TEMPLATES[name](data || {}, opts);
    const out = renderEmail(model, opts);
    return { ...out, sender: model.sender || 'official', kind: model.kind === 'marketing' ? 'marketing' : 'transactional' };
};
