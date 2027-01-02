import React, { useState } from 'react';
import LayoutTemplate from '../../../icons/layout-template';
import RefreshCw from '../../../icons/refresh-cw';
import Search from '../../../icons/search';
import Send from '../../../icons/send';
import { cn } from '../../../lib/utils';
import { useStore } from '../../../lib/store';
import { callOutreach } from '../campaigns/outreach/outreachApi';
import { Badge, Button, EmptyState } from '../ui';
import { LINE, MUTED } from '../campaigns/outreach/InboxPanel';
import { PaneHeader, Pills, PreviewWell, STATUS_TONE, TemplateBubble, statusLabel, templateTitle } from './centerParts';

/*
 * The templates in WhatsApp Manager and their review status. A template goes
 * out automatically once Meta approves it and its WHATSAPP_TEMPLATE_* setting
 * is on in Vercel; approved ones can also be sent by hand from here.
 */

const GROUPS = {
    all: () => true,
    approved: (t) => t.status === 'APPROVED',
    review: (t) => t.status === 'PENDING' || t.status === 'IN_APPEAL',
    off: (t) => ['REJECTED', 'PAUSED', 'DISABLED'].includes(t.status),
};

// Ours that Meta doesn't have yet, so they can be sent for review from here when WhatsApp Manager won't open.
const SUBMITTABLE = [
    { name: 'order_cancelled', title: 'Order cancelled', note: 'Sent when you cancel a ticket order and choose to tell the buyer, with what happens to their money. The email goes too. Switches on by itself once Meta approves it.' },
    { name: 'giveaway_winner', title: 'Giveaway: you’re a winner', note: 'Sent when you confirm winners, to numbers they’ve verified. The email and app notification go too. Switches on by itself once Meta approves it.' },
    { name: 'team_sales_summary', title: 'Team: yesterday’s ticket sales', note: 'Sent to the ticketing team each morning after a day with sales. Switches on by itself once Meta approves it.' },
    { name: 'campus_verified', title: 'Campus: you’re verified', note: 'Sent when you approve a student ID: the college and how long it lasts. Switches on by itself once Meta approves it.' },
    { name: 'campus_id_again', title: 'Campus: about your student ID', note: 'Sent when you ask for the student ID again or take a verification off, with your note. Switches on by itself once Meta approves it.' },
    { name: 'campus_task_approved', title: 'Campus: task approved', note: 'Sent when you approve a task, with the points and any new badge. Switches on by itself once Meta approves it.' },
    { name: 'campus_task_changes', title: 'Campus: task needs a fix', note: 'Sent when you send a task back, with what to fix and a button to the task. Switches on by itself once Meta approves it.' },
    { name: 'campus_selected', title: 'Campus: you’re selected', note: 'Sent when you pick someone as an ambassador, intern or event crew. Switches on by itself once Meta approves it.' },
    { name: 'campus_role_ended', title: 'Campus: role ended', note: 'Sent when you take someone off a programme, with your reason. Switches on by itself once Meta approves it.' },
    { name: 'campus_new_task', title: 'Campus: a new task from the brand', note: 'Sent to everyone picked for a programme when its task goes live. Switches on by itself once Meta approves it.' },
    { name: 'campus_certificate_ready', title: 'Campus: certificate ready', note: 'Sent when a programme ends, with a button to the certificate. Switches on by itself once Meta approves it.' },
    { name: 'client_dashboard_ready', title: 'Client: your dashboard is ready', note: 'Sent when you add someone to a client dashboard with their WhatsApp number. The email still goes. Switches on by itself once Meta approves it.' },
    { name: 'client_approval_needed', title: 'Client: ready for approval', note: 'Sent with the email when you add creatives or a new version and choose to tell them. Switches on by itself once Meta approves it.' },
    { name: 'client_report_ready', title: 'Client: ads report is in', note: 'Sent with the email when you add an ads report and choose to tell them. Switches on by itself once Meta approves it.' },
    { name: 'client_message', title: 'Client: message from the team', note: 'Sent with the email when you write on a client’s dashboard. Switches on by itself once Meta approves it.' },
    { name: 'client_invoice_ready', title: 'Client: new invoice', note: 'Sent to people who see money, when you share an invoice that still has something to pay. Switches on by itself once Meta approves it.' },
    { name: 'ticket_qr_confirmed', title: 'QR ticket: “You’re going!”, with the ticket picture', note: 'The livelier QR ticket message: “Hi Riya, you’re going to …!”, the buyer’s ticket picture with its QR code on top, the details and View ticket. Used ahead of the plainer “booking confirmed” one. Switches on by itself once Meta approves it.' },
    { name: 'ticket_booking_qr', title: 'QR ticket: booking confirmed, with the ticket picture', note: 'The QR ticket message for every QR pass, worded as a booking confirmation so Meta keeps it as Utility: the buyer’s ticket picture with its QR code on top, then the event, date, venue, ticket and booking reference, with View ticket. Switches on by itself once Meta approves it.' },
    { name: 'pass_ready', title: 'QR ticket with the ticket picture', note: 'Every QR pass (ticket orders, guestlists, Send passes): the designed ticket picture with its QR code on top, then when, where, which ticket and the pass code, with Open pass. Replaces pass_confirmed by itself once Meta approves it.' },
    { name: 'booking_confirmed', title: 'Booking confirmed, no QR code', note: 'Ticket sales set to Confirmation: the event’s picture, the details and the booking reference. Switches on by itself once Meta approves it.' },
    { name: 'pass_ticket_qr_v2', title: 'Ticket with QR code', note: 'The ticket message with the QR code as its picture. Switch it on with WHATSAPP_TEMPLATE_PASS_TICKET_QR_V2 once Meta approves it.' },
    { name: 'campaign_task_live', title: 'Task is live (with the brief)', note: 'Sent when you open a campaign task: what to do, its links and due date, with the creator’s task link. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_TASK_LIVE once Meta approves it.' },
    { name: 'campaign_task_brief', title: 'Task is live (shorter)', note: 'Replaces “Task is live”: task, due date and the brief in one line, with the creator’s task link for the full brief and links. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_TASK_BRIEF once Meta approves it.' },
    { name: 'campaign_task_reminder', title: 'Task reminder', note: 'Reminds approved creators who haven’t sent a live task, at the times set in Outreach → Send on WhatsApp → Task reminder (or by hand). Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_TASK_REMINDER once Meta approves it.' },
    { name: 'campaign_group_link', title: 'Campaign group link', note: 'Sent from Outreach → Send on WhatsApp to approved creators, with a Joined button. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_GROUP_LINK once Meta approves it.' },
    { name: 'campaign_update', title: 'Campaign update with a link', note: 'Sent from Outreach → Send on WhatsApp: a short note and a link. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_UPDATE once Meta approves it.' },
    { name: 'campaign_group_join', title: 'Group invite (new wording)', note: 'Replaces the old group link message: what the group is for and a join-by date, with a Joined button. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_GROUP_JOIN once Meta approves it.' },
    { name: 'campaign_group_invite', title: 'Group invite with a Join button', note: 'Replaces the group link messages: the group opens from a “Join the group” button instead of a pasted link, then Joined and Stop updates. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_GROUP_INVITE once Meta approves it.' },
    { name: 'creator_welcome_city', title: 'Welcome with the city community', note: 'Sent once when someone registers on the creator portal: their city’s creators community, with a “Join the community” button. Switch it on with WHATSAPP_TEMPLATE_CREATOR_WELCOME_CITY once Meta approves it.' },
    { name: 'campaign_live_brief', title: 'Campaign is live, with a View the brief button', note: 'Outreach → WhatsApp → Campaign open: tells registered creators who match the campaign’s criteria that it’s live, with a button to its brief in the app. Marketing category. Replaces campaign_invite there once you switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_LIVE_BRIEF.' },
    { name: 'campaign_creator_invite', title: 'First message to an imported number', note: 'Outreach → WhatsApp → First reach-out: for numbers imported from a sheet, with an “I’m interested” button. Marketing category. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_CREATOR_INVITE once Meta approves it.' },
    { name: 'campaign_event_day', title: 'Event-day details', note: 'Outreach → WhatsApp → Event day: when, where and a note, with the creator’s page link. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_EVENT_DAY once Meta approves it.' },
    { name: 'campaign_brief_updated', title: 'The brief changed', note: 'Outreach → WhatsApp → Brief changed, with the creator’s task link. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_BRIEF_UPDATED once Meta approves it.' },
    { name: 'campaign_not_selected', title: 'Not picked this time', note: 'Outreach → WhatsApp → Not picked: closes the loop for applicants who weren’t shortlisted. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_NOT_SELECTED once Meta approves it.' },
    { name: 'order_ticket_pdf', title: 'Buyer’s tickets as a PDF', note: 'Ticketing → Send passes → Ticket sheets: each buyer’s tickets from the partner’s sheet (e.g. District) as a PDF, with an Open ticket button. Email goes out without it. Switches on by itself once Meta approves it.' },
    ...[1, 2, 3].map(n => ({ name: `weekend_note_${n}`, title: `Weekend note, ${n === 1 ? 'one show' : `${n} shows`}`, note: `Ticket sales → Listed shows → Weekend note: ${n === 1 ? 'one show' : `${n} shows`} picked for each person’s city and taste, sent only to people who asked for it in the app. Marketing. Submit all three; each switches on by itself once Meta approves it.` })),
    { name: 'event_new_listing', title: 'New show in your city, with Get tickets', note: 'Ticketing → an event → Promote on WhatsApp → New show: tells people in the event’s city that it’s on sale, with the event’s picture and a Get tickets button. Marketing category. Switches on by itself once Meta approves it.' },
    { name: 'event_ticket_offer', title: 'Ticket offer or update, with Get tickets', note: 'Ticketing → an event → Promote on WhatsApp → Ticket offer: your own line (an offer, a code, “last few left”) with when and where, and a Get tickets button. Marketing category. Switches on by itself once Meta approves it.' },
    { name: 'booking_left_reminder', title: 'Booking not finished, with Finish booking', note: 'Ticketing → an event → Left before paying: one reminder to someone who saw the price or opened the payment window and didn’t book, with what they picked and a Finish booking button. Goes when you press Send, or by itself an hour later for events where you switch that on. Marketing category. Switches on by itself once Meta approves it.' },
    { name: 'trip_booking_details', title: 'Ghumi Ghumi: trip booking confirmed (plain)', note: 'Submit this one: it replaces “Trip booking confirmed”, which Meta rejected as the wrong category. The same booking details, worded as a plain confirmation and reviewed with a neutral sample picture. Sent when someone books a trip; the trip’s own picture goes with it. Switches on by itself once Meta approves it.' },
    { name: 'trip_booking_qr', title: 'Ghumi Ghumi: trip booked, with a QR pass', note: 'The same, for a trip set to give a QR ticket: the pass picture with its QR code, shown at the pickup point. Switches on by itself once Meta approves it.' },
    { name: 'trip_balance_due', title: 'Ghumi Ghumi: balance or traveller details due', note: 'Reminds a trip booking that still owes the balance or the travellers’ IDs: 7, 3 and 1 days before the due date and on it, and when you press Remind on a booking. Email and the app carry the reminder until Meta approves this. Switches on by itself once approved.' },
    { name: 'trip_new_listing', title: 'Ghumi Ghumi: new trip from your city', note: 'Ghumi Ghumi India → a trip → Promote on WhatsApp → New trip: tells people in the city the trip leaves from that booking is open, with the trip’s picture and a See the trip button. Marketing category. Switches on by itself once Meta approves it.' },
    { name: 'trip_offer', title: 'Ghumi Ghumi: trip offer or update', note: 'Ghumi Ghumi India → a trip → Promote on WhatsApp → Trip offer: your own line (an offer, a code, “4 spots left”) with the dates and where, and a See the trip button. Marketing category. Switches on by itself once Meta approves it.' },
    { name: 'campaign_payout_details', title: 'Ask for payout details', note: 'Sent from a campaign’s Payouts with the creator’s link to add a UPI ID or bank account. Switch it on with WHATSAPP_TEMPLATE_CAMPAIGN_PAYOUT_DETAILS once Meta approves it.' },
];

const TemplatesPane = ({ state, reload, onUse, onClose }) => {
    const addToast = useStore(s => s.addToast);
    const [submitting, setSubmitting] = useState('');
    const submit = async (name) => {
        setSubmitting(name);
        const r = await callOutreach('wa-submit-template', { name });
        setSubmitting('');
        if (r.ok) addToast(r.data.already ? `Already in Meta (${r.data.status}).` : 'Sent to Meta for review. It usually takes a few minutes to a day.', 'success');
        else addToast(r.error || 'Meta didn’t accept it.', 'warning', { title: 'Template not submitted' });
        reload();
    };
    const missing = state.loading || state.error ? [] : SUBMITTABLE.filter(m => !state.templates.some(t => t.name === m.name));
    const [filter, setFilter] = useState('all');
    const [query, setQuery] = useState('');
    const q = query.trim().toLowerCase();
    const list = state.templates.filter(t => GROUPS[filter](t) && (!q || [t.name, t.body, t.category].some(v => String(v || '').toLowerCase().includes(q))));
    const count = (k) => state.templates.filter(GROUPS[k]).length;

    return (
        <div className="flex h-full min-h-0 flex-col">
            <PaneHeader icon={LayoutTemplate} title="Templates" subtitle="From WhatsApp Manager, with Meta’s review status" onClose={onClose}>
                <Button size="sm" variant="ghost" onClick={reload} disabled={state.loading} aria-label="Refresh"><RefreshCw size={14} className={state.loading ? 'animate-spin' : undefined} /></Button>
            </PaneHeader>
            <div className={cn('shrink-0 space-y-2.5 border-b px-4 py-3', LINE)}>
                <label className="flex h-10 items-center gap-2.5 rounded-xl bg-black/[0.04] px-3 dark:bg-white/[0.05]">
                    <Search size={16} className="shrink-0 text-gray-400" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search templates" className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] outline-none placeholder:text-gray-500 focus:ring-0 dark:text-white dark:placeholder:text-zinc-400" aria-label="Search templates" />
                </label>
                <Pills
                    value={filter}
                    onChange={setFilter}
                    items={[
                        { value: 'all', label: 'All', count: count('all') },
                        { value: 'approved', label: 'Approved', count: count('approved') },
                        { value: 'review', label: 'In review', count: count('review') },
                        { value: 'off', label: 'Rejected or paused', count: count('off') },
                    ]}
                />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {missing.map(m => (
                    <div key={m.name} className={cn('mb-3 flex items-center gap-3 rounded-2xl border p-3.5', LINE)}>
                        <div className="min-w-0 flex-1">
                            <p className="font-heading text-[14px] font-bold text-gray-900 dark:text-white">{m.title}</p>
                            <p className={cn('text-[12px]', MUTED)}>{m.note}</p>
                        </div>
                        <Button size="sm" variant="primary" onClick={() => submit(m.name)} disabled={Boolean(submitting)}>{submitting === m.name ? 'Sending…' : 'Submit to Meta'}</Button>
                    </div>
                ))}
                {state.loading && !state.templates.length && <p className={cn('p-2 text-[13px]', MUTED)}>Loading…</p>}
                {state.error && <p className="p-2 text-[13px] text-rose-700 dark:text-rose-400">{state.error}</p>}
                {!state.loading && !list.length && <EmptyState icon={LayoutTemplate} title={state.templates.length ? 'Nothing matches' : 'No templates yet'} description={state.templates.length ? 'Try another filter or search.' : 'Create them in WhatsApp Manager; they show up here with Meta’s review status.'} />}
                <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                    {list.map(t => (
                        <article key={`${t.name}|${t.language}`} className={cn('flex flex-col rounded-2xl border p-3', LINE)}>
                            <div className="flex items-start gap-2 px-1 pb-2.5 pt-1">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-heading text-[15px] font-bold text-gray-900 dark:text-white" title={t.name}>{templateTitle(t.name)}</p>
                                    <p className={cn('truncate text-[12px]', MUTED)}>{statusLabel(t.category)} · {t.language}{t.header ? ` · ${statusLabel(t.header.format).toLowerCase()} header` : ''}</p>
                                </div>
                                <Badge tone={STATUS_TONE[t.status] || 'gray'}>{statusLabel(t.status)}</Badge>
                            </div>
                            {t.rejectedReason && <p className="mx-1 mb-2 rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">Meta’s reason: {statusLabel(t.rejectedReason)}</p>}
                            <PreviewWell className="flex-1">
                                <TemplateBubble tpl={t} clamp />
                            </PreviewWell>
                            <div className="flex items-center justify-between gap-2 px-1 pt-3">
                                <code className={cn('truncate text-[12px]', MUTED)}>{t.name}</code>
                                {t.status === 'APPROVED' && <Button size="sm" variant="primary" onClick={() => onUse(t)}><Send size={13} /> Use</Button>}
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default TemplatesPane;
