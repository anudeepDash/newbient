/**
 * Submits our WhatsApp templates to Meta for approval (guestlists and account
 * security alerts). On 23 Oct 2026 they were created by hand in WhatsApp
 * Manager with exactly this text, so this is the record of what Meta has.
 * The same day the 9 guestlist and event templates got an IMAGE header (each
 * with its card from public/og as the sample; the code sends the event's own
 * picture, else that card: api/_lib/whatsapp.js IMAGE_HEADERS). This script
 * doesn't add headers to those; templates with `header: { image }` (pass_ticket_qr_v2)
 * get their image header, with the sample uploaded, when submitted. The code only uses each one once WHATSAPP_TEMPLATE_<NAME>
 * is set, after Meta approves it.
 *
 *   node scripts/submit-wa-templates.mjs            checks every template, sends nothing
 *   node scripts/submit-wa-templates.mjs --submit   submits the ones Meta doesn't have yet
 *
 * Needs WHATSAPP_ACCESS_TOKEN (with whatsapp_business_management) and
 * WHATSAPP_WABA_ID, from the environment or .env. Templates that already exist
 * in Meta (any status) are skipped, so running it twice is safe.
 */
import fs from 'node:fs';

const APP = 'https://app.newbi.live';
const MEMBER_FOOTER = 'Newbi · app.newbi.live';
const CAMPUS_FOOTER = 'Newbi Campus · app.newbi.live';
const CLIENT_FOOTER = 'Newbi · newbi.live';
const TRIP_FOOTER = 'Ghumi Ghumi India · on Newbi';

const pass = (example) => ({ type: 'URL', text: 'Open pass', url: `${APP}/p/{{1}}`, example: [`${APP}/p/${example}`] });
const list = (text, example) => ({ type: 'URL', text, url: `${APP}/community/g/{{1}}`, example: [`${APP}/community/g/${example}`] });

const campus = (text = 'Open Campus') => ({ type: 'URL', text, url: `${APP}/campus` });
const campusTask = (text) => ({ type: 'URL', text, url: `${APP}/campus?task={{1}}`, example: [`${APP}/campus?task=sample-task`] });
// {{1}} is the dashboard's id, and the page on it where there is one ("w1/invoices").
const dashboard = (text, page = '') => ({ type: 'URL', text, url: 'https://www.newbi.live/client/{{1}}', example: [`https://www.newbi.live/client/sample-client${page}`] });

export const TEMPLATES = [
    {
        // The ticket itself: carries the ticket's QR code as its image header (api/_lib/notify.js
        // sends https://app.newbi.live/api/qr?text=<pass code>). Used instead of pass_confirmed
        // once WHATSAPP_TEMPLATE_PASS_TICKET_QR_V2 is set.
        name: 'pass_ticket_qr_v2',
        // v1 was rejected by Meta as "Incorrect category"; v2 reads as a plain booking confirmation.
        body: "✅ *Booking confirmed, {{1}}*\n\n*Event:* {{2}}\n*Date:* {{3}}\n*Booking reference:* {{4}}\n\nYour ticket QR code is above. Show it at the entrance. The button below opens your ticket any time.",
        samples: ['Riya', 'NH7 Weekender Pune', 'Sat, 5 Dec', 'NB7K2QXM'],
        header: { image: 'public/og/wa-pass-v1.jpg' },
        buttons: [pass('NB7K2QXM')],
    },
    {
        name: 'guestlist_pending',
        body: "📝 *You're signed up, {{1}}*\n\n*Guestlist:* {{2}}\n*Date:* {{3}}\n*Coming:* {{4}}\n\nThe team checks every sign-up on this list. We'll message you here as soon as you're in.",
        samples: ['Riya', 'Techno Tuesdays at Kitty Su', 'Tue, 10 Nov', 'You + 1 guest'],
    },
    {
        name: 'guestlist_rsvp_confirmed',
        // Meta's pre-check read "carry a photo ID" as Authentication; this is the wording that was submitted.
        body: "✅ *You're on the list, {{1}}*\n\n*Event:* {{2}}\n*Date:* {{3}}\n*Name on the list:* {{4}}\n\nThere's no QR code for this event. Give the name above at the entrance and the team will let you in.",
        samples: ['Riya', 'Techno Tuesdays at Kitty Su', 'Tue, 10 Nov', 'Riya Sharma + 1'],
    },
    {
        name: 'guestlist_task_changes',
        // Reworded after Meta's pre-check read the first version as Marketing.
        body: "✏️ *Your guestlist request needs a change, {{1}}*\n\n*Guestlist:* {{2}}\n*What to change:* {{3}}\n\nUpdate it on the guestlist page and we'll review your request again.",
        samples: ['Riya', 'Techno Tuesdays at Kitty Su', 'The screenshot is blurry, please upload a clearer one'],
        buttons: [list('Open guestlist', 'techno-tuesdays')],
    },
    {
        name: 'guestlist_not_confirmed',
        body: "🙏 *We couldn't fit you in this time, {{1}}*\n\n*Guestlist:* {{2}}\n*Why:* {{3}}\n\nYour account and your other passes aren't affected. Reply here if you think this is a mistake.",
        samples: ['Riya', 'Techno Tuesdays at Kitty Su', 'The list filled up before we reached your sign-up'],
    },
    {
        name: 'guestlist_spot_opened',
        // Reworded after Meta's pre-check read the first version as Marketing.
        body: "📋 *Update on your waitlist request, {{1}}*\n\n*Guestlist:* {{2}}\n*Confirm by:* {{3}}\n\nA place is now available on this guestlist for your waitlist request. Confirm it in the Newbi app before the time above. If it isn't confirmed by then, it's released to the next request.",
        samples: ['Riya', 'Techno Tuesdays at Kitty Su', 'Today, 6:00 PM'],
        buttons: [list('Confirm my place', 'techno-tuesdays')],
    },
    {
        name: 'guestlist_entry_cutoff',
        // Written plainer before submitting, so Meta's pre-check doesn't read it as Marketing.
        body: "🕚 *Guestlist entry time for today, {{1}}*\n\n*Event:* {{2}}\n*Guestlist entry until:* {{3}}\n*Venue:* {{4}}\n\nYour guestlist pass is valid for entry until the time above. After that, the venue's regular entry terms apply. Your pass is in the Newbi app.",
        samples: ['Riya', 'Techno Tuesdays', '11:00 PM', 'Kitty Su, The Lalit, Delhi'],
        buttons: [pass('NB7K2QX4M9')],
    },
    {
        name: 'event_changed',
        body: "📣 *A change to your event, {{1}}*\n\n*Event:* {{2}}\n*What changed:* {{3}}\n\nYour pass still works, so there's nothing to do. If the new plan doesn't work for you, reply here and we'll cancel it.",
        samples: ['Riya', 'NH7 Weekender Pune', 'Doors now open at 5:00 PM (was 4:00 PM)'],
        buttons: [pass('NB7K2QX4M9')],
    },
    {
        name: 'event_cancelled',
        body: "❌ *Event cancelled, {{1}}*\n\n*Event:* {{2}}\n*Was on:* {{3}}\n*Refund:* {{4}}\n\nWe're sorry about this. Your pass has been cancelled. Reply here if you have any questions.",
        samples: ['Riya', 'NH7 Weekender Pune', 'Sat, 5 Dec', '₹1,499 back to your UPI in 5–7 working days'],
    },
    {
        name: 'pass_checked_in',
        body: "🚪 *Your pass was scanned, {{1}}*\n\n*Event:* {{2}}\n*Scanned at:* {{3}}\n\nEnjoy the show! If this wasn't you, reply here now so the gate team can check.",
        samples: ['Riya', 'NH7 Weekender Pune', '5:42 PM'],
    },
    {
        name: 'new_sign_in',
        body: "🔐 *New sign-in to your Newbi account, {{1}}*\n\n*Device:* {{2}}\n*When:* {{3}}\n\nIf this was you, there's nothing to do. If it wasn't, reply here now and we'll lock the account.",
        samples: ['Riya', 'Chrome on Android, Pune', '23 Oct, 9:42 PM'],
    },
    {
        name: 'phone_number_changed',
        body: "📱 *The phone number on your Newbi account changed, {{1}}*\n\n*New number ends in:* {{2}}\n*When:* {{3}}\n\nIf you made this change, there's nothing to do. If you didn't, reply here now.",
        samples: ['Riya', '4321', '23 Oct, 9:42 PM'],
    },
    {
        name: 'accounts_merged',
        body: "🔗 *Your Newbi accounts are now one, {{1}}*\n\n*Merged in:* {{2}}\n*Moved over:* {{3}}\n\nEverything is in this account now. Reply here if you didn't ask for this.",
        samples: ['Riya', 'r•••••@example.com', '3 passes and your creator profile'],
    },
    // Added with the automation work (campaign creators and the team). The two post reminders have an IMAGE
    // header (sample: public/og/wa-deliverables-v1.jpg) added in WhatsApp Manager, like the guestlist ones.
    {
        name: 'campaign_post_due',
        body: "⏳ *Your post is due tomorrow, {{1}}*\n\n*Campaign:* {{2}}\n*Due:* {{3}}\n*Still to send:* {{4}}\n\nPost it, then tap *Send my posts* so we can check it. Reply here if you need more time.",
        samples: ['Riya', 'Bacardi NH7 Hype', 'Thursday, 12 November', 'Reel and Story'],
        buttons: [{ type: 'URL', text: 'Send my posts', url: `${APP}/d/{{1}}`, example: [`${APP}/d/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        name: 'campaign_post_overdue',
        body: "⚠️ *We haven't got your post yet, {{1}}*\n\n*Campaign:* {{2}}\n*Was due:* {{3}}\n\nSend it today to stay on the campaign. If something came up, reply here and tell us.",
        samples: ['Riya', 'Bacardi NH7 Hype', 'Tuesday, 10 November'],
        buttons: [{ type: 'URL', text: 'Send my posts', url: `${APP}/d/{{1}}`, example: [`${APP}/d/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // Worded as an update on a post they already owe: "posting opens" was flagged as Marketing.
        name: 'campaign_posts_open',
        body: "🗓️ *Your post date is set, {{1}}*\n\nYour post for *{{2}}* can go up from {{3}}.\n\n*Post:* {{4}}\n*Due:* {{5}}\n\nOnce it's up, tap *Send my posts* so we can check it. Reply here if you need to change anything.",
        samples: ['Riya', 'Bacardi NH7 Hype', 'tomorrow, Thursday, 12 November', 'Reel and Story', 'Sunday, 15 November'],
        buttons: [{ type: 'URL', text: 'Send my posts', url: `${APP}/d/{{1}}`, example: [`${APP}/d/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // When the team opens (makes live) a deliverable: its brief and links, so creators don't have to find it in the
        // group (api/_lib/postsOpen.js, and Outreach → Send on WhatsApp). Image header: the deliverables card; the code
        // sends the campaign's own picture when it has one.
        name: 'campaign_task_live',
        body: "📌 *A new task is live, {{1}}*\n\n*Campaign:* {{2}}\n*Task:* {{3}}\n\n*What to do:* {{4}}\n\n*Links:* {{5}}\n\n*Due:* {{6}}\n\nTap *Open my task* for the full brief. Once your post is up, send it to us from the same page so we can check it.",
        samples: ['Riya', 'Pinnaca 2026', 'Instagram story 1', 'Repost the festival poster on your story · Visible tags: @pinnaca.in @newbi.live · Add the ticket link as a link sticker', 'Repost this poster: https://www.instagram.com/p/De1pFFnMQCG/ · Ticket link (story sticker): https://link.district.in/DSTRKT/t711e1bi', 'Sunday, 15 November'],
        header: { image: 'public/og/wa-deliverables-v1.jpg' },
        buttons: [{ type: 'URL', text: 'Open my task', url: `${APP}/d/{{1}}`, example: [`${APP}/d/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // The task message, shorter (replaces campaign_task_live once approved): task, due date and the brief in a
        // line; the full brief and links are behind "Open my task".
        name: 'campaign_task_brief',
        body: "📌 *New task for you, {{1}}*\n\n*Campaign:* {{2}}\n*Task:* {{3}}\n*Due:* {{4}}\n\n*In short:* {{5}}\n\nTap *Open my task* for the full brief and links. Once your post is up, send it from the same page.",
        samples: ['Riya', 'Pinnaca 2026', 'Instagram story 1', 'Sunday, 15 November', 'Repost the festival poster on your story · Visible tags: @pinnaca.in @newbi.live'],
        header: { image: 'public/og/wa-deliverables-v1.jpg' },
        buttons: [{ type: 'URL', text: 'Open my task', url: `${APP}/d/{{1}}`, example: [`${APP}/d/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // A reminder to approved creators who haven't sent a live task in, at the times the team set (or by hand).
        name: 'campaign_task_reminder',
        body: "⏰ *Quick reminder, {{1}}*\n\nWe haven't got your *{{2}}* for *{{3}}* yet.\n\n*Due:* {{4}}\n\nTap *Open my task* for the brief, and send your post from the same page once it's up. Need more time? Reply here.",
        samples: ['Riya', 'Instagram story 1', 'Pinnaca 2026', 'Sunday, 15 November'],
        header: { image: 'public/og/wa-reminder-v1.jpg' },
        buttons: [{ type: 'URL', text: 'Open my task', url: `${APP}/d/{{1}}`, example: [`${APP}/d/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // Sent by the team (Outreach → Send on WhatsApp) to approved creators. "Joined" carries a signed payload
        // that marks them joined; "Stop updates" opts the number out.
        name: 'campaign_group_link',
        body: "👥 *Your creators group, {{1}}*\n\nYou're on the creator list for *{{2}}*. Briefs, passes and updates for the campaign are shared in this WhatsApp group:\n{{3}}\n\nTap *Joined* once you're in.",
        samples: ['Riya', 'Pinnaca 2026', 'https://chat.whatsapp.com/AbCdEfGhIjK123'],
        header: { image: 'public/og/wa-shortlist-v1.jpg' },
        buttons: [{ type: 'QUICK_REPLY', text: 'Joined' }, { type: 'QUICK_REPLY', text: 'Stop updates' }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // Sent by the team (Outreach → Send on WhatsApp) to approved creators: a note about their campaign and a link.
        name: 'campaign_update',
        body: "📣 *An update on your campaign, {{1}}*\n\n*Campaign:* {{2}}\n*Update:* {{3}}\n\n*Link:* {{4}}\n\nThis is about a campaign you’re on with Newbi. Reply here if you have any questions.",
        samples: ['Riya', 'Pinnaca 2026', 'Your passes are ready to collect at the box office on 19 December from 3 PM. Carry a photo ID.', 'https://maps.app.goo.gl/ekanaStadium'],
        header: { image: 'public/og/wa-invite-v1.jpg' },
        buttons: [{ type: 'QUICK_REPLY', text: 'Stop updates' }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // The first message to a number imported from a sheet (Outreach → Import), from people who shared it with
        // Newbi for creator collaborations. "I'm interested" carries a signed payload; an invitation, so Marketing.
        name: 'campaign_creator_invite',
        category: 'MARKETING',
        body: "👋 *Hi {{1}}, it's the Newbi team*\n\nWe're picking creators for *{{2}}* in {{3}}.\n\n*What you get:* {{4}}\n\nYou're getting this because you shared your number with Newbi for creator collaborations. Tap *I'm interested* and we'll send you the details here.",
        samples: ['Riya', 'Pinnaca 2026', 'Lucknow', 'Free passes for you and a friend, and ₹2,000 per reel'],
        header: { image: 'public/og/wa-invite-v1.jpg' },
        buttons: [{ type: 'QUICK_REPLY', text: "I'm interested" }, { type: 'QUICK_REPLY', text: 'Stop updates' }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // The group invite, reworded (what the group is for, and a join-by date). Replaces campaign_group_link.
        name: 'campaign_group_join',
        body: "👥 *Hi {{1}}, join the {{2}} creators group*\n\nEverything for this campaign happens in the group: the brief, task dates, passes and quick updates from the Newbi team.\n\n*Group link:* {{3}}\n*Join by:* {{4}}\n\nTap *Joined* once you're in, so we know you've got it.",
        samples: ['Riya', 'Pinnaca 2026', 'https://chat.whatsapp.com/AbCdEfGhIjK123', 'Sat, 14 Nov'],
        header: { image: 'public/og/wa-shortlist-v1.jpg' },
        buttons: [{ type: 'QUICK_REPLY', text: 'Joined' }, { type: 'QUICK_REPLY', text: 'Stop updates' }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // The group invite with a real button: the link isn't pasted in the text. "Join the group" opens
        // app.newbi.live/wa/g/<invite code>, which redirects to chat.whatsapp.com/<code> (vercel.json). Then
        // "Joined" (signed payload, marks them joined) and "Stop updates". Replaces campaign_group_join.
        name: 'campaign_group_invite',
        body: "👥 *Hi {{1}}, join the {{2}} creators group*\n\nEverything for this campaign happens in the group: the brief, task dates, passes and quick updates from the Newbi team.\n\n*Join by:* {{3}}\n\nTap *Join the group* below, then tap *Joined* so we know you're in.",
        samples: ['Riya', 'Pinnaca 2026', 'Sat, 14 Nov'],
        header: { image: 'public/og/wa-shortlist-v1.jpg' },
        buttons: [
            { type: 'URL', text: 'Join the group', url: `${APP}/wa/g/{{1}}`, example: [`${APP}/wa/g/AbCdEfGhIjK123`] },
            { type: 'QUICK_REPLY', text: 'Joined' },
            { type: 'QUICK_REPLY', text: 'Stop updates' },
        ],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // Once, when someone registers on the creator portal (api/creator-join.js): their city's creators community.
        // Same redirect as campaign_group_invite for the button.
        name: 'creator_welcome_city',
        body: "👋 *Welcome to Newbi Creators, {{1}}!*\n\nYour creator profile is set up. Paid gigs, guestlist passes and meetups in {{2}} are posted first in our city creators community on WhatsApp.\n\nTap *Join the community* below to get in.",
        samples: ['Riya', 'Lucknow'],
        header: { image: 'public/og/wa-city-v1.jpg' },
        buttons: [
            { type: 'URL', text: 'Join the community', url: `${APP}/wa/g/{{1}}`, example: [`${APP}/wa/g/AbCdEfGhIjK123`] },
            { type: 'QUICK_REPLY', text: 'Stop updates' },
        ],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // A campaign is live: sent from Outreach → WhatsApp → Campaign open to registered creators who match its
        // criteria (and by the announcement from Campaigns). "View the brief" opens the campaign's page in the app.
        // An invitation, so Marketing. Same variables as campaign_invite, which it replaces once approved.
        name: 'campaign_live_brief',
        category: 'MARKETING',
        body: "📣 *A new campaign is live, {{1}}*\n\n*Campaign:* {{2}}\n\nThe brief has what to post, what you get and how to apply. Tap *View the brief* to open it in the Newbi app.",
        samples: ['Riya', 'Pinnaca 2026'],
        header: { image: 'public/og/wa-invite-v1.jpg' },
        buttons: [
            { type: 'URL', text: 'View the brief', url: `${APP}/c/{{1}}`, example: [`${APP}/c/sample-campaign`] },
            { type: 'QUICK_REPLY', text: 'Stop updates' },
        ],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // Event day for approved creators: when, where, anything to bring. URL button: their creator page.
        name: 'campaign_event_day',
        body: "🎬 *Hi {{1}}, see you at {{2}}*\n\n*When:* {{3}}\n*Where:* {{4}}\n*Note:* {{5}}\n\nShow your pass at the gate and ask for the Newbi crew. Tap *Open my page* for your pass and tasks.",
        samples: ['Riya', 'Pinnaca 2026', 'Sat, 19 Dec, 2:00 PM', 'Ekana Football Stadium, Gate 3', 'Carry a photo ID and come with your phone charged'],
        header: { image: 'public/og/wa-pass-v1.jpg' },
        buttons: [{ type: 'URL', text: 'Open my page', url: `${APP}/d/{{1}}`, example: [`${APP}/d/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // The brief changed. URL button: their task page.
        name: 'campaign_brief_updated',
        body: "📋 *The brief changed, {{1}}*\n\n*Campaign:* {{2}}\n*What's new:* {{3}}\n\nRead the full brief before you post. Already posted? Reply here and we'll tell you if anything needs changing.",
        samples: ['Riya', 'Pinnaca 2026', 'Use the new audio from the group, and tag @pinnaca.in in the caption'],
        header: { image: 'public/og/wa-changes-v1.jpg' },
        buttons: [{ type: 'URL', text: 'Open my task', url: `${APP}/d/{{1}}`, example: [`${APP}/d/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // Applicants who weren't picked, so nobody is left waiting.
        name: 'campaign_not_selected',
        body: "🙏 *Thanks for applying, {{1}}*\n\n*Campaign:* {{2}}\n\nThis one is full and we couldn't shortlist everyone. Your profile stays with us, and we'll message you when a campaign fits.",
        samples: ['Riya', 'Pinnaca 2026'],
        buttons: [{ type: 'QUICK_REPLY', text: 'Stop updates' }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    {
        // Asked per campaign from Payouts in the admin (outreach-ask-payout). Image header: the payout card,
        // like campaign_payout_sent; the code sends the campaign's own picture when it has one.
        name: 'campaign_payout_details',
        body: "💳 *Payout details needed, {{1}}*\n\n*Campaign:* {{2}}\n\nTo pay you for this campaign, we need your UPI ID or bank account. Tap *Add payout details* to share them securely.\n\nWe will never ask for your PIN, password or OTP.",
        samples: ['Riya', 'Bacardi NH7 Hype'],
        header: { image: 'public/og/wa-payout-v1.jpg' },
        buttons: [{ type: 'URL', text: 'Add payout details', url: `${APP}/pay/{{1}}`, example: [`${APP}/pay/sample-token`] }],
        footer: 'Newbi Creators · app.newbi.live',
    },
    // The Thursday "This weekend" note (Listed shows → Weekend note), for people who asked for it in the app: one, two or
    // three shows picked for their city and taste. One template per count, because a WhatsApp variable can't be left
    // empty or hold a line break. They switch themselves on once Meta approves them. Marketing.
    ...[1, 2, 3].map((n) => ({
        name: `weekend_note_${n}`,
        category: 'MARKETING',
        body: `*This weekend near {{2}}*\n\nHi {{1}}, ${n === 1 ? 'we picked one show for you' : `we picked ${n === 2 ? 'two' : 'three'} shows for you`}:\n\n${Array.from({ length: n }, (_, i) => `*${i + 1}.* {{${i + 3}}}`).join('\n\n')}\n\nYou get this once a week because you asked for it on Newbi.`,
        samples: ['Riya', 'Delhi', 'Nightshift: Hip-hop Live, Sat 13 Feb, The Warehouse, from ₹799', 'Bars & Beats, Sat 13 Feb, Fandom, free entry', 'Cypher Sundays, Sun 14 Feb, The Courtyard, from ₹299'].slice(0, n + 2),
        header: { image: 'public/og/wa-ticket-v1.jpg' },
        buttons: [
            { type: 'URL', text: 'See these shows', url: `${APP}/explore?when=week` },
            { type: 'URL', text: 'Change what I get', url: `${APP}/profile?picks=1` },
            { type: 'QUICK_REPLY', text: 'Stop updates' },
        ],
        footer: MEMBER_FOOTER,
    })),
    {
        // Ticketing → an event → Promote on WhatsApp → New show: people in the event's city (app accounts, creators,
        // earlier buyers there) and numbers the team adds. "Get tickets" opens the event in the app. An announcement,
        // so Marketing. The event's own picture is sent as the header (the ticket card when it has none).
        name: 'event_new_listing',
        category: 'MARKETING',
        body: "🎟️ *Hi {{1}}, a new show is coming to {{2}}*\n\n*Event:* {{3}}\n*When:* {{4}}\n*Where:* {{5}}\n*Tickets:* {{6}}\n\nTickets are on sale now on Newbi. Tap *Get tickets* to see the line-up and book your spot.",
        samples: ['Riya', 'Lucknow', 'Pinnaca Music Festival', 'Sat, 19 Dec, 4:00 PM', 'Ekana Football Stadium, Lucknow', 'From ₹2,199'],
        header: { image: 'public/og/wa-ticket-v1.jpg' },
        buttons: [
            { type: 'URL', text: 'Get tickets', url: `${APP}/tickets/{{1}}`, example: [`${APP}/tickets/sample-event`] },
            { type: 'QUICK_REPLY', text: 'Stop updates' },
        ],
        footer: MEMBER_FOOTER,
    },
    {
        // Ghumi Ghumi India trips (Ticket sales → a trip, saleKind 'trip'), added 15 Dec 2026. A booked trip without
        // a QR code (the default for trips): the trip's picture, dates, where it goes and leaves from, the package
        // and the booking reference. Takes over from booking_confirmed for trips once Meta approves it. Utility.
        // REJECTED by Meta on 16 Dec 2026 as "Incorrect category" (its sample was the green brand card, and the body
        // named the company in a sentence of its own): replaced by trip_booking_details below. Kept as the record.
        name: 'trip_booking_confirmed',
        body: "✅ *Trip booked, {{1}}*\n\n*Trip:* {{2}}\n*Dates:* {{3}}\n*Where:* {{4}}\n*Package:* {{5}}\n*Booking reference:* {{6}}\n\nYour spot with Ghumi Ghumi India is confirmed. Give your name or this booking reference at the pickup point. The button below opens your booking any time.",
        samples: ['Riya', 'Coorg Monsoon Weekend', 'Fri, 8 Jan – Sun, 10 Jan 2027 · 06:00', 'Coorg · leaves from Bengaluru', '2× Triple sharing', 'NB-7K2QXM'],
        header: { image: 'public/og/wa-pass-v1.jpg' },
        buttons: [{ type: 'URL', text: 'View booking', url: `${APP}/p/{{1}}`, example: [`${APP}/p/NB-7K2QXM`] }],
        footer: TRIP_FOOTER,
    },
    {
        // The trip booking confirmation, after trip_booking_confirmed was rejected as "Incorrect category". Written
        // like ticket_booking_qr, which came out of the same rejection for tickets: a plain confirmation of the
        // booking the person made (nothing about the company, no offers), reviewed with the neutral sample picture.
        // At send time the header is the trip's own picture. Switches on by itself once Meta approves it. Utility.
        name: 'trip_booking_details',
        body: "✅ *Booking confirmed, {{1}}*\n\n*Trip:* {{2}}\n*Dates:* {{3}}\n*Where:* {{4}}\n*Package:* {{5}}\n*Booking reference:* {{6}}\n\nGive your name or this booking reference at the pickup point. The button below opens your booking any time.",
        samples: ['Riya', 'Coorg Weekend Trip', 'Fri, 8 Jan – Sun, 10 Jan 2027 · 06:00', 'Coorg · leaves from Bengaluru', '2× Triple sharing', 'NB-7K2QXM'],
        header: { image: 'public/og/wa-ticket-booking-sample.png' },
        buttons: [{ type: 'URL', text: 'View booking', url: `${APP}/p/{{1}}`, example: [`${APP}/p/NB-7K2QXM`] }],
        footer: 'Ghumi Ghumi India',
    },
    {
        // A booked trip with a QR pass (the trip's "What travellers get" is QR ticket): the pass picture with its QR
        // code as the header, scanned at the pickup point. Takes over from ticket_qr_confirmed for trips. Utility.
        name: 'trip_booking_qr',
        body: "✅ *Trip booked, {{1}}*\n\n*Trip:* {{2}}\n*Dates:* {{3}}\n*Where:* {{4}}\n*Package:* {{5}}\n*Booking reference:* {{6}}\n\nYour spot with Ghumi Ghumi India is confirmed. Your pass with its QR code is attached above. Show it at the pickup point. The button below opens it any time.",
        samples: ['Riya', 'Coorg Monsoon Weekend', 'Fri, 8 Jan – Sun, 10 Jan 2027 · 06:00', 'Coorg · leaves from Bengaluru', '2× Triple sharing', 'NB-7K2QXM'],
        header: { image: 'public/og/wa-ticket-booking-sample.png' },
        buttons: [pass('NB-7K2QXM')],
        footer: TRIP_FOOTER,
    },
    {
        // A trip booking that still owes the balance or the traveller details (api/_lib/trips.js): sent 7, 3 and 1
        // days before the due date and on it, and from Ghumi Ghumi → a booking → Remind. {{3}} is what's left to do.
        // About a booking the person made, so Utility.
        name: 'trip_balance_due',
        body: "⏳ *A reminder about your trip, {{1}}*\n\n*Trip:* {{2}}\n*To do:* {{3}}\n*Due by:* {{4}}\n*Booking reference:* {{5}}\n\nYour spot with Ghumi Ghumi India is held until the due date. Bookings that aren't complete by then can be cancelled. The button below opens your booking.",
        samples: ['Riya', 'Coorg Monsoon Weekend', 'Pay the balance of ₹8,998 and add traveller IDs and an emergency contact', 'Fri, 1 Jan, 2027', 'NB-7K2QXM'],
        buttons: [{ type: 'URL', text: 'Finish booking', url: `${APP}/p/{{1}}`, example: [`${APP}/p/NB-7K2QXM`] }],
        footer: TRIP_FOOTER,
    },
    {
        // Ticket sales → a trip → Promote on WhatsApp → New trip: people in the city the trip leaves from (and numbers
        // the team adds). "See the trip" opens its page (photos and packages). An announcement, so Marketing.
        name: 'trip_new_listing',
        category: 'MARKETING',
        body: "🧳 *Hi {{1}}, a new group trip is leaving from {{2}}*\n\n*Trip:* {{3}}\n*Dates:* {{4}}\n*Where:* {{5}}\n*Packages:* {{6}}\n\nGhumi Ghumi India is taking bookings now on Newbi. Tap *See the trip* for the photos, the packages and what each one includes.",
        samples: ['Riya', 'Bengaluru', 'Coorg Monsoon Weekend', 'Fri, 8 Jan – Sun, 10 Jan 2027', 'Coorg · leaves from Bengaluru', 'From ₹6,499 per person'],
        header: { image: 'public/og/wa-ticket-v1.jpg' },
        buttons: [
            { type: 'URL', text: 'See the trip', url: `${APP}/tickets/{{1}}`, example: [`${APP}/tickets/sample-trip`] },
            { type: 'QUICK_REPLY', text: 'Stop updates' },
        ],
        footer: TRIP_FOOTER,
    },
    {
        // Ticket sales → a trip → Promote on WhatsApp → Trip offer: the team's own line ({{3}}: an offer, a code,
        // "4 spots left"), then the dates and where. Same audience and buttons as trip_new_listing. Marketing.
        name: 'trip_offer',
        category: 'MARKETING',
        body: "🌄 *Hi {{1}}, news about {{2}}*\n\n{{3}}\n\n*Dates:* {{4}}\n*Where:* {{5}}\n\nTap *See the trip* to book your spot with Ghumi Ghumi India on Newbi.",
        samples: ['Riya', 'Coorg Monsoon Weekend', 'Only 4 spots left on triple sharing. Book by Friday to hold yours.', 'Fri, 8 Jan – Sun, 10 Jan 2027', 'Coorg · leaves from Bengaluru'],
        header: { image: 'public/og/wa-ticket-v1.jpg' },
        buttons: [
            { type: 'URL', text: 'See the trip', url: `${APP}/tickets/{{1}}`, example: [`${APP}/tickets/sample-trip`] },
            { type: 'QUICK_REPLY', text: 'Stop updates' },
        ],
        footer: TRIP_FOOTER,
    },
    {
        // Ticketing → an event → Promote on WhatsApp → Ticket offer: the team's own line ({{3}}: an offer, a code,
        // "last few left"), then when and where. Same audience and buttons as event_new_listing. Marketing.
        name: 'event_ticket_offer',
        category: 'MARKETING',
        body: "🔥 *Hi {{1}}, don't miss {{2}}*\n\n{{3}}\n\n*When:* {{4}}\n*Where:* {{5}}\n\nTap *Get tickets* to book on Newbi before they're gone.",
        samples: ['Riya', 'Pinnaca Music Festival', 'Early bird tickets end on Friday. Use code NEWBI10 for 10% off.', 'Sat, 19 Dec, 4:00 PM', 'Ekana Football Stadium, Lucknow'],
        header: { image: 'public/og/wa-ticket-v1.jpg' },
        buttons: [
            { type: 'URL', text: 'Get tickets', url: `${APP}/tickets/{{1}}`, example: [`${APP}/tickets/sample-event`] },
            { type: 'QUICK_REPLY', text: 'Stop updates' },
        ],
        footer: MEMBER_FOOTER,
    },
    {
        // A buyer's tickets from the ticketing partner (e.g. District), cut from the sheet the team uploaded
        // (Ticketing → Send passes → Ticket sheets): the PDF as the document header, "Open ticket" to the
        // ticket page (app.newbi.live/t/<signed token>). A booking the person made, so Utility.
        name: 'order_ticket_pdf',
        body: "🎟️ *Your tickets are here, {{1}}*\n\n*Event:* {{2}}\n*Date:* {{3}}\n*Ticket:* {{4}}\n\nYour tickets are in the PDF above. Show the QR code on each ticket at the entrance. Tap *Open ticket* to see them any time.",
        samples: ['Riya', 'Pinnaca Music Festival', 'Sat, 19 Dec', '2× GA – Day 1'],
        header: { document: 'public/og/wa-ticket-sample.pdf' },
        buttons: [{ type: 'URL', text: 'Open ticket', url: `${APP}/t/{{1}}`, example: [`${APP}/t/sample-token`] }],
        footer: MEMBER_FOOTER,
    },
    {
        // A pass with a QR code is ready (pass-confirmed in api/_lib/notify.js): the ticket picture as the header
        // (api/qr.js?ticket=: poster, details and the QR code), what, when, where and which ticket, and "Open pass"
        // (app.newbi.live/p/<code>).
        // Replaces pass_confirmed and pass_ticket_qr_v2 once WHATSAPP_TEMPLATE_PASS_READY is set. Utility.
        name: 'pass_ready',
        body: "✅ *You're in, {{1}}!*\n\n🎟️ *{{2}}*\n📅 {{3}}\n📍 {{4}}\n🎫 {{5}}\n🔖 Pass code: {{6}}\n\nYour ticket is above. Show its QR code at the entrance. Tap *Open pass* to see it any time, even without internet.",
        samples: ['Riya', 'Pinnaca Music Festival', 'Sat, 19 Dec · 4:00 PM', 'Ekana Football Stadium, Lucknow', '2× GA – Day 1', 'NB-7K2QXM'],
        // The sample is a real ticket picture (api/_lib/ticketImage.js), so Meta reviews what people get.
        header: { image: 'public/og/wa-ticket-sample.png' },
        buttons: [pass('NB-7K2QXM')],
    },
    {
        // A booking confirmed without a QR code (the sale's "What buyers get" is Confirmation): the event's
        // picture, the booking reference, and what to do at the door. Used instead of pass_confirmed (which
        // talks about a QR code) once WHATSAPP_TEMPLATE_BOOKING_CONFIRMED is set. Utility.
        name: 'booking_confirmed',
        body: "✅ *Booking confirmed, {{1}}*\n\n🎟️ *{{2}}*\n📅 {{3}}\n📍 {{4}}\n🎫 {{5}}\n🔖 Booking reference: {{6}}\n\nSee you at the show!",
        samples: ['Riya', 'Pinnaca Music Festival', 'Sat, 19 Dec · 4:00 PM', 'Ekana Football Stadium, Lucknow', '2× GA – Day 1', 'NB-7K2QXM'],
        header: { image: 'public/og/wa-pass-v1.jpg' },
        buttons: [{ type: 'URL', text: 'View booking', url: `${APP}/p/{{1}}`, example: [`${APP}/p/NB-7K2QXM`] }],
    },
    {
        // REJECTED by Meta on 9 Dec 2026 as "Incorrect category" (its sample was a promotional event poster):
        // replaced by ticket_booking_qr below. Kept as the record of what was submitted.
        // The QR ticket (pass-confirmed in api/_lib/notify.js), made new on 9 Dec 2026 under a fresh name: the
        // ticket picture as the header (api/qr.js?ticket=: poster, day, category, tickets, name, presenters, QR
        // and pass code), the details, and "Open pass" (app.newbi.live/p/<code>). Takes over from pass_ready and
        // pass_confirmed once WHATSAPP_TEMPLATE_QR_TICKET_READY is set. A booking the person made, so Utility.
        name: 'qr_ticket_ready',
        body: "🎟️ *Your ticket is here, {{1}}*\n\n*Event:* {{2}}\n*Date:* {{3}}\n*Venue:* {{4}}\n*Ticket:* {{5}}\n*Pass code:* {{6}}\n\nYour ticket with its QR code is in the picture above. Show it at the entrance; each QR code lets in the people on the ticket. Tap *Open pass* to see it any time, even without internet.",
        samples: ['Riya', 'Pinnaca Music Festival', 'Sat, 19 Dec · 4:00 PM', 'Ekana Football Stadium, Lucknow', '2× GA – Day 1', 'NB-7K2QXM'],
        header: { image: 'public/og/wa-ticket-sample.png' },
        buttons: [pass('NB-7K2QXM')],
    },
    {
        // The QR ticket (pass-confirmed in api/_lib/notify.js), after qr_ticket_ready was rejected as "Incorrect
        // category". Written as a plain booking confirmation (like the approved pass_ticket_qr_v2), and reviewed
        // with a neutral sample ticket (no event poster, nothing promotional). At send time the header is the
        // buyer's own ticket picture (api/qr.js?ticket=). Switch on with WHATSAPP_TEMPLATE_TICKET_BOOKING_QR. Utility.
        name: 'ticket_booking_qr',
        body: "✅ *Booking confirmed, {{1}}*\n\n*Event:* {{2}}\n*Date:* {{3}}\n*Venue:* {{4}}\n*Ticket:* {{5}}\n*Booking reference:* {{6}}\n\nYour ticket with its QR code is attached above. Show it at the entrance. The button below opens your ticket any time.",
        samples: ['Riya', 'Newbi Live Night', 'Sat, 19 Dec · 8:00 PM', 'The Grand Hall, Pune', '2× General Admission', 'NB-7K2QXM'],
        header: { image: 'public/og/wa-ticket-booking-sample.png' },
        buttons: [{ type: 'URL', text: 'View ticket', url: `${APP}/p/{{1}}`, example: [`${APP}/p/NB-7K2QXM`] }],
    },
    {
        // The QR ticket, livelier: still only about the booking the person made (Utility: no offers, no "book
        // now"), with the buyer's ticket picture as the header (api/qr.js?ticket=). Preferred over the plainer
        // ticket_booking_qr when Meta approves both; switches on by itself once approved.
        name: 'ticket_qr_confirmed',
        body: "🎉 *Hi {{1}}, you're going to {{2}}!*\n\nYour booking is confirmed and your ticket is right above.\n\n📅 {{3}}\n📍 {{4}}\n🎟️ {{5}}\n🔖 Booking reference: {{6}}\n\nShow the QR code at the entrance and enjoy the show! Tap *View ticket* to open it any time, even without internet.",
        samples: ['Riya', 'Newbi Live Night', 'Sat, 19 Dec · 8:00 PM', 'The Grand Hall, Pune', '2× General Admission', 'NB-7K2QXM'],
        header: { image: 'public/og/wa-ticket-booking-sample.png' },
        buttons: [{ type: 'URL', text: 'View ticket', url: `${APP}/p/{{1}}`, example: [`${APP}/p/NB-7K2QXM`] }],
    },
    /*
     * Newbi Campus: answers to something a student sent us (api/_lib/campus.js, EVENTS in api/_lib/notify.js), so
     * Utility. Each switches on by itself once Meta approves it. The two at the end are only ever sent by hand.
     */
    {
        name: 'campus_verified',
        body: "🎓 *You're verified, {{1}}*\n\n*College:* {{2}}\n*Valid until:* {{3}}\n\nYour student status on Newbi is confirmed. Your Newbi ID and student tasks are in the Campus tab.",
        samples: ['Riya', 'North City College', '31 Dec 2027'],
        header: { image: 'public/og/wa-campus-verified-v1.jpg' },
        buttons: [campus()],
        footer: CAMPUS_FOOTER,
    },
    {
        name: 'campus_id_again',
        body: "🪪 *About your student verification, {{1}}*\n\n*Note from the team:* {{2}}\n\nOpen Campus to verify again. Reply here if you need help.",
        samples: ['Riya', 'The college name is cut off in the photo. Please send one that shows the whole card.'],
        header: { image: 'public/og/wa-campus-change-v1.jpg' },
        buttons: [campus('Verify again')],
        footer: CAMPUS_FOOTER,
    },
    {
        name: 'campus_task_approved',
        body: "✅ *Your task is approved, {{1}}*\n\n*Task:* {{2}}\n*Result:* {{3}}\n\nThere's nothing else to do for this one. Your tasks and badges are in the Campus tab.",
        samples: ['Riya', 'Share your college fest dates', '50 NB points added'],
        header: { image: 'public/og/wa-campus-task-v1.jpg' },
        buttons: [campus()],
        footer: CAMPUS_FOOTER,
    },
    {
        name: 'campus_task_changes',
        body: "✏️ *Your task needs one fix, {{1}}*\n\n*Task:* {{2}}\n*What to fix:* {{3}}\n\nOpen the task to send it again. Reply here if you have a question.",
        samples: ['Riya', 'Share your college fest dates', 'The link doesn’t open. Please paste the full address.'],
        header: { image: 'public/og/wa-campus-change-v1.jpg' },
        buttons: [campusTask('Open my task')],
        footer: CAMPUS_FOOTER,
    },
    {
        // Ambassadors, interns and event crew alike: {{2}} is the role in words (src/lib/campusRoles.js).
        name: 'campus_selected',
        body: "🙌 *You're selected, {{1}}*\n\n*Role:* {{2}}\n*Until:* {{3}}\n*Note from the team:* {{4}}\n\nThe role is now on your Newbi ID, and its tasks show up in the Campus tab. Reply here if you can't take it up.",
        samples: ['Riya', 'Design intern at Newbi', '31 Mar 2027', 'Your first task is in Campus.'],
        header: { image: 'public/og/wa-campus-picked-v1.jpg' },
        buttons: [campus()],
        footer: CAMPUS_FOOTER,
    },
    {
        name: 'campus_role_ended',
        body: "📋 *A change to your role, {{1}}*\n\n*Role:* {{2}}\n*Status:* Ended\n*Reason:* {{3}}\n\nIt's no longer on your Newbi ID. Your student account isn't affected. Reply here if you think this is a mistake.",
        samples: ['Riya', 'Design intern at Newbi', 'You told us you can’t continue this term.'],
        header: { image: 'public/og/wa-campus-v1.jpg' },
        footer: CAMPUS_FOOTER,
    },
    {
        name: 'campus_new_task',
        body: "📌 *A task for your role, {{1}}*\n\n*From:* {{2}}\n*Task:* {{3}}\n*Last day:* {{4}}\n\nYou're getting this because you hold a role in this programme on Newbi Campus. Open the task for the steps, and send your proof from the same page.",
        samples: ['Riya', 'Newbi', 'Put up the fest poster on your notice board', '20 Jan 2027'],
        header: { image: 'public/og/wa-campus-new-task-v1.jpg' },
        buttons: [campusTask('Open my task')],
        footer: CAMPUS_FOOTER,
    },
    {
        name: 'campus_certificate_ready',
        body: "📜 *Your certificate is ready, {{1}}*\n\n*Role:* {{2}}\n*Finished on:* {{3}}\n\nThank you for your work. Open it to save it as a PDF or a picture.",
        samples: ['Riya', 'Design intern at Newbi', '31 Mar 2027'],
        header: { image: 'public/og/wa-campus-certificate-v1.jpg' },
        buttons: [{ type: 'URL', text: 'Open certificate', url: `${APP}/campus/certificate/{{1}}`, example: [`${APP}/campus/certificate/sample-programme`] }],
        footer: CAMPUS_FOOTER,
    },
    {
        // By hand only (WhatsApp → Templates → Use): a "no" otherwise stays in the app, without a push.
        name: 'campus_not_selected',
        body: "🙏 *About your application, {{1}}*\n\n*Applied for:* {{2}}\n*Status:* Not selected this time\n\nThe places went to other applicants. Your student account and your other applications aren't affected. Thank you for applying.",
        samples: ['Riya', 'Design intern at Newbi'],
        header: { image: 'public/og/wa-campus-v1.jpg' },
        buttons: [campus()],
        footer: CAMPUS_FOOTER,
    },
    {
        // By hand only, and only to students who asked for news on WhatsApp. Marketing.
        name: 'campus_news',
        category: 'MARKETING',
        body: "🎒 *New on Newbi Campus, {{1}}*\n\n*What's new:* {{2}}\n*Details:* {{3}}\n\nIt's in the Campus tab of the Newbi app. Tap *Stop updates* if you'd rather not get these.",
        samples: ['Riya', 'Newbi is looking for a design intern', 'Work from home, apply by 15 Jan'],
        header: { image: 'public/og/wa-campus-v1.jpg' },
        buttons: [campus(), { type: 'QUICK_REPLY', text: 'Stop updates' }],
        footer: CAMPUS_FOOTER,
    },
    /*
     * Client dashboards (api/_lib/clientWhatsApp.js): beside the email, to the people on a dashboard whose WhatsApp
     * number the team has added. About work the client ordered, so Utility. Each switches on once Meta approves it.
     */
    {
        name: 'client_dashboard_ready',
        body: "📊 *Your dashboard is ready, {{1}}*\n\n*Account:* {{2}}\n*Sign in with:* {{3}}\n\nThe work Newbi is doing for you is there, with anything that needs your answer at the top. Reply here if you weren't expecting this.",
        samples: ['Priya', 'Sample Brand', 'priya@example.com'],
        header: { image: 'public/og/wa-client-v1.jpg' },
        buttons: [dashboard('Open dashboard')],
        footer: CLIENT_FOOTER,
    },
    {
        name: 'client_approval_needed',
        body: "👀 *Ready for your approval, {{1}}*\n\n*Account:* {{2}}\n*To review:* {{3}}\n\nOpen your dashboard to approve it or ask for a change.",
        samples: ['Priya', 'Sample Brand', 'Launch reel and 2 more'],
        header: { image: 'public/og/wa-client-approval-v1.jpg' },
        buttons: [dashboard('Review it', '/creatives')],
        footer: CLIENT_FOOTER,
    },
    {
        name: 'client_report_ready',
        body: "📈 *Your ads report is in, {{1}}*\n\n*Account:* {{2}}\n*Report:* {{3}}\n*In short:* {{4}}\n\nThe full report is on your dashboard. Reply here if you have a question about it.",
        samples: ['Priya', 'Sample Brand', 'Instagram ads, December', 'We spent ₹20,000 on ads.'],
        header: { image: 'public/og/wa-client-report-v1.jpg' },
        buttons: [dashboard('See the report', '/ads')],
        footer: CLIENT_FOOTER,
    },
    {
        name: 'client_message',
        body: "💬 *A message from the Newbi team, {{1}}*\n\n*Account:* {{2}}\n*Message:* {{3}}\n\nAnswer on your dashboard, so everyone on your side can follow it.",
        samples: ['Priya', 'Sample Brand', 'The venue is confirmed for 20 January. Can you send us your logo?'],
        header: { image: 'public/og/wa-client-message-v1.jpg' },
        buttons: [dashboard('Read and answer', '/messages')],
        footer: CLIENT_FOOTER,
    },
    {
        name: 'client_invoice_ready',
        body: "🧾 *A new invoice from Newbi, {{1}}*\n\n*Account:* {{2}}\n*Invoice:* {{3}}\n*To pay:* ₹{{4}}\n\nYou can see it and pay online from your dashboard. Reply here if something doesn't look right.",
        samples: ['Priya', 'Sample Brand', 'NB-INV-104', '45,000'],
        header: { image: 'public/og/wa-client-invoice-v1.jpg' },
        buttons: [dashboard('See the invoice', '/invoices')],
        footer: CLIENT_FOOTER,
    },
];

/* What Meta checks before review: numbered variables in order, one sample each, none at the edges or touching. */
export const problemsWith = (t) => {
    const out = [];
    const nums = [...t.body.matchAll(/\{\{(\d+)\}\}/g)].map(m => Number(m[1]));
    const unique = [...new Set(nums)];
    if (unique.some((n, i) => n !== i + 1)) out.push('variables must be {{1}}, {{2}}… in order');
    if (unique.length !== t.samples.length) out.push(`${unique.length} variables but ${t.samples.length} samples`);
    if (/^\W*\{\{/.test(t.body) || /\{\{\d+\}\}\W*$/.test(t.body)) out.push('starts or ends with a variable');
    if (/\}\}\s*\{\{/.test(t.body)) out.push('two variables touch');
    if (t.body.length > 1024) out.push('body over 1024 characters');
    if (!/^[a-z0-9_]{1,512}$/.test(t.name)) out.push('name must be lowercase letters, digits and _');
    (t.buttons || []).forEach(b => { if (b.text.length > 25) out.push(`button "${b.text}" over 25 characters`); });
    return out;
};

// headerHandle: the uploaded sample picture's handle, for templates with an image header.
export const payloadFor = (t, headerHandle = null) => ({
    name: t.name,
    language: 'en',
    category: t.category || 'UTILITY',
    components: [
        ...(t.header?.image ? [{ type: 'HEADER', format: 'IMAGE', example: { header_handle: [headerHandle || 'HANDLE'] } }] : []),
        ...(t.header?.document ? [{ type: 'HEADER', format: 'DOCUMENT', example: { header_handle: [headerHandle || 'HANDLE'] } }] : []),
        { type: 'BODY', text: t.body, example: { body_text: [t.samples] } },
        { type: 'FOOTER', text: t.footer || MEMBER_FOOTER },
        ...(t.buttons?.length ? [{ type: 'BUTTONS', buttons: t.buttons }] : []),
    ],
});

const readEnv = () => {
    const file = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
    const fromFile = Object.fromEntries(file.split('\n').filter(l => /^[A-Z_]+=/.test(l)).map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1).trim().replace(/^"|"$/g, '')];
    }));
    const pick = (k) => process.env[k] || fromFile[k] || '';
    return { token: pick('WHATSAPP_ACCESS_TOKEN'), waba: pick('WHATSAPP_WABA_ID'), version: pick('WHATSAPP_API_VERSION') || 'v23.0' };
};

/* Meta wants a sample picture for an image header, uploaded through its resumable-upload API.
   Used by this script and by the admin's "Submit to Meta" button (api/_lib/whatsappCenter.js). */
export const uploadHeaderSample = async ({ token, version }, { bytes, type, fileName }) => {
    // The app id comes from the token itself, so there's nothing more to set.
    const dbg = await (await fetch(`https://graph.facebook.com/${version}/debug_token?input_token=${encodeURIComponent(token)}`, { headers: { Authorization: `Bearer ${token}` } })).json();
    const appId = dbg?.data?.app_id || process.env.WHATSAPP_APP_ID;
    if (!appId) throw new Error('Could not find the Meta app id (set WHATSAPP_APP_ID).');
    const session = await (await fetch(`https://graph.facebook.com/${version}/${appId}/uploads?file_length=${bytes.length}&file_type=${encodeURIComponent(type)}&file_name=${encodeURIComponent(fileName)}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })).json();
    if (!session.id) throw new Error(`Upload not started: ${session.error?.message || 'no session'}`);
    const done = await (await fetch(`https://graph.facebook.com/${version}/${session.id}`, { method: 'POST', headers: { Authorization: `OAuth ${token}`, file_offset: '0', 'Content-Type': type }, body: bytes })).json();
    if (!done.h) throw new Error(`Upload failed: ${done.error?.message || 'no handle'}`);
    return done.h;
};

const uploadSample = (auth, file) => uploadHeaderSample(auth, {
    bytes: fs.readFileSync(file),
    type: /\.pdf$/i.test(file) ? 'application/pdf' : /\.png$/i.test(file) ? 'image/png' : 'image/jpeg',
    fileName: file.split('/').pop(),
});

const main = async () => {
    const submit = process.argv.includes('--submit');
    let bad = 0;
    for (const t of TEMPLATES) {
        const problems = problemsWith(t);
        if (problems.length) { bad += 1; console.log(`✗ ${t.name}: ${problems.join('; ')}`); }
    }
    if (bad) { console.log(`${bad} template(s) need fixing first.`); process.exit(1); }
    console.log(`All ${TEMPLATES.length} templates pass the checks.`);
    if (!submit) {
        console.log('Nothing sent. Run with --submit to send them to Meta.');
        return;
    }

    const { token, waba: wabaFromEnv, version } = readEnv();
    let waba = wabaFromEnv;
    if (!token) {
        console.log('Set WHATSAPP_ACCESS_TOKEN (environment or .env) first.');
        process.exit(1);
    }
    // No WHATSAPP_WABA_ID set: the token knows which WhatsApp account it was granted.
    if (!waba) {
        const dbg = await (await fetch(`https://graph.facebook.com/${version}/debug_token?input_token=${encodeURIComponent(token)}`, { headers: { Authorization: `Bearer ${token}` } })).json();
        const scope = (dbg?.data?.granular_scopes || []).find(g => g.scope === 'whatsapp_business_management');
        waba = scope?.target_ids?.[0] || '';
        if (!waba) { console.log('Could not work out the WhatsApp account from the token. Set WHATSAPP_WABA_ID.'); process.exit(1); }
        console.log(`Using WhatsApp account ${waba} (from the token).`);
    }
    const base = `https://graph.facebook.com/${version}/${encodeURIComponent(waba)}/message_templates`;
    const auth = { Authorization: `Bearer ${token}` };
    const existing = await (await fetch(`${base}?fields=name,status&limit=500`, { headers: auth })).json();
    if (existing.error) {
        console.log(`Meta refused the token or account: ${existing.error.message}`);
        process.exit(1);
    }
    const have = new Map((existing.data || []).map(x => [x.name, x.status]));
    // --only=pass_ticket_qr_v2 sends just that one.
    const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
    for (const t of TEMPLATES.filter(x => !only || x.name === only)) {
        if (have.has(t.name)) { console.log(`– ${t.name}: already in Meta (${have.get(t.name)}), skipped`); continue; }
        let handle = null;
        if (t.header?.image || t.header?.document) {
            try { handle = await uploadSample({ token, version }, t.header.image || t.header.document); } catch (err) { console.log(`✗ ${t.name}: ${err.message}`); continue; }
        }
        const res = await fetch(base, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(payloadFor(t, handle)) });
        const out = await res.json();
        console.log(res.ok ? `✓ ${t.name}: submitted (${out.status || 'PENDING'}, ${out.category || 'UTILITY'})` : `✗ ${t.name}: ${out.error?.error_user_msg || out.error?.message || res.status}`);
    }
    console.log('Once one is approved, set WHATSAPP_TEMPLATE_<NAME>=<its name> in Vercel to switch it on.');
};

if (import.meta.url === `file://${process.argv[1]}`) main();
