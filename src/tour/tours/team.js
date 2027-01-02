/*
 * The team's live tours of the admin: one per area, each step on the real page with its
 * tab or main button lit. Area, tab and button names are the admin's own
 * (constants/adminNavigation.js). Every page step is `optional`: a role that can't open a
 * page just isn't walked through it.
 */

const AREAS = 'nav[aria-label="Admin areas"]';
const area = (text) => ({ text, starts: true, within: AREAS });
const tabOf = (text) => ({ text, starts: true, within: 'nav[aria-label$=" pages"]' });
const button = (text) => ({ text, starts: true, on: 'main button, main a' });
const heading = (text) => ({ text, starts: true, on: 'main h2, main h3', up: 'section' });

export const TEAM_TOURS = {
    around: {
        id: 'around', title: 'Find your way around', where: 'the dashboard', next: 'day',
        steps: [
            { path: '/admin', target: AREAS, title: 'Nine areas along the *top.*', body: 'Each one opens its pages in a row of tabs underneath. You only see the areas your role can use. On a phone the first four sit in the bottom bar and More opens the rest.' },
            { target: 'header [aria-label="Search"]', title: 'Search jumps *anywhere.*', body: 'Press Ctrl K, or ⌘K on a Mac, and type a page or a job. It takes you straight there.' },
            { target: 'header [aria-label="New"]', title: 'The plus starts *something.*', body: 'New invoice, New ticket sale, New campaign, Scan tickets, Send notification. It lists only what your role can do.' },
            { target: 'header [aria-label="Your account, team and system"]', title: 'Your photo holds the *rest.*', body: 'Team, System, light or dark, and this guide. “Open the app” shows you what people see.' },
            { title: 'Close a panel while it *works.*', body: 'Long jobs, like sending tickets or importing a sheet, carry on in a tray in the corner, with Try again if one fails. Keep the browser tab open: reloading stops the work.' },
        ],
    },
    day: {
        id: 'day', title: 'Start your day', where: 'the dashboard', next: 'campaigns',
        steps: [
            { path: '/admin', target: heading('Your move'), title: 'Your move is what’s *waiting.*', body: 'Creators and payments to verify, overdue invoices, unread messages. Each line opens the right page.', missing: 'Nothing is waiting on you right now.' },
            { target: heading('Start something'), optional: true, title: 'Shortcuts to the usual *jobs.*', body: 'The same jobs as the plus at the top, one tap away.' },
            { target: heading('Coming up'), optional: true, title: 'The next shows, with their *sales.*', body: 'Tap one to open its ticket sale.' },
            { target: heading('In numbers'), optional: true, title: 'Pick the four numbers you *watch.*', body: 'Choose sets which numbers show here.' },
        ],
    },
    campaigns: {
        id: 'campaigns', title: 'Run a campaign', where: 'Creators', next: 'creators',
        steps: [
            { path: '/admin/campaigns', target: area('Creators'), title: 'Campaigns live under *Creators.*', body: 'Campaigns, All creators, Leaderboard, Groups and Settings are its tabs.' },
            { target: button('New campaign'), optional: true, title: 'Build it, or *Fill from a format.*', body: 'Fill each step by hand, or paste a filled format and the whole campaign is written for you. Save draft keeps it private until you publish.' },
            { title: 'Shortlist tells them at *once.*', body: 'Inside a campaign, Considering is private: nobody is told. Shortlist sends the welcome by email, WhatsApp and the app, unless you switch that off.' },
            { title: 'Approve the work, or ask for *changes.*', body: 'Under Deliverables, View opens what a creator sent. Nudge reminds people who still owe a post. Add completed work records something done outside the app.' },
            { title: 'Send tickets from the *campaign.*', body: 'Choose a Newbi pass or the organiser’s official tickets. Link the ticket sale so they take its seats and show in Issued and at check-in. Ticket sheet makes bulk QR links.' },
            { title: 'Mark paid, and it reaches *Spends.*', body: 'Enter the amount, date, how and what it was paid from. With an amount it lands in Spends and on the Finance board; without one, nothing is added.' },
            { title: 'Outreach brings new creators *in.*', body: 'In a campaign’s Outreach tab: Import a sheet of up to 1,000 rows, Send on WhatsApp with an approved template, then ask for payout details and Mark paid.' },
            { title: 'Ask how it *went.*', body: 'Feedback goes out the day after the event. Publish to site puts a testimonial on the creator page, only where the creator said yes.' },
        ],
    },
    creators: {
        id: 'creators', title: 'Look after creators', where: 'Creators', next: 'tickets',
        steps: [
            { path: '/admin/creators', target: tabOf('All creators'), optional: true, title: 'Verify who’s *real.*', body: 'Open a pending profile, check the Instagram, then Verify or Reject. Tick several rows to verify, email or invite them together.' },
            { path: '/admin/creators/leaderboard', target: tabOf('Leaderboard'), title: 'Who brought creators *in.*', body: 'Ranked by referrals. A referral that shouldn’t count can be voided.', missing: 'Your role doesn’t open this page, so there’s nothing to light up.' },
            { path: '/admin/creators/groups', target: tabOf('Groups'), optional: true, title: 'City groups, in one *list.*', body: 'Add group, Invite creators and Email groups. A hidden group stays out of the app until you show it again.' },
            { path: '/admin/creators/settings', target: tabOf('Settings'), optional: true, title: 'The rules are *yours.*', body: 'Pause applications, set the follower minimum and the welcome and referral points. Testimonials and Brand partners are here too.' },
        ],
    },
    tickets: {
        id: 'tickets', title: 'Sell tickets and run the gate', where: 'Shows', next: 'listed',
        steps: [
            { path: '/admin/ticketing', target: area('Shows'), title: 'Everything for a show is under *Shows.*', body: 'Ticket sales, Gate scanner, Guestlists, Listed shows and Resale links.' },
            { target: button('New ticket sale'), optional: true, title: 'A ticket sale in seven *steps.*', body: 'Add type makes each ticket. On Venue map, draw zones or upload a floor plan and link each zone to a type. Fill from a format writes it all for you.' },
            { title: 'Orders that need a *look.*', body: 'Open a sale for its Orders. Check Razorpay looks a payment up, and Verify & send issues the ticket. Rejecting frees the seats but doesn’t refund: refunds are done in Razorpay.' },
            { title: 'Issued isn’t *sold.*', body: 'Free tickets, ticket sheets and creator tickets take seats but aren’t sales, so they sit on their own tab and stay out of the money.' },
            { title: 'A sheet of QR links to *hand out.*', body: 'New ticket sheet, add the rows, then Make tickets downloads one link per row. Nothing is sent to anyone: you pass the links on yourself.' },
            { target: tabOf('Gate scanner'), optional: true, title: 'Scan, read the answer, *next.*', body: 'Pick the event and point the camera. Green says Let them in; amber says why not. Type code and Find by name are the backups, and scans without signal are sent later.' },
        ],
    },
    listed: {
        id: 'listed', title: 'Listed shows, guestlists and links', where: 'Shows', next: 'trips',
        steps: [
            { path: '/admin/shows', target: [button('Add a show'), tabOf('Listed shows')], optional: true, title: 'List a show sold *elsewhere.*', body: 'Paste its ticket link and Read the page fills in the rest. Check it and publish. Add with Claude does many at once from a copied prompt.' },
            { target: tabOf('Listed shows'), title: 'Most publish *themselves.*', body: 'Automatic publishes the sure matches; the rest wait in To check. Student prices are set on each show here. Ticket taps show interest, not sales.', missing: 'Your role doesn’t open this page, so there’s nothing to light up.' },
            { path: '/admin/guestlists', target: [button('New guestlist'), tabOf('Guestlists')], optional: true, title: 'Guestlists: say yes or *no.*', body: 'Approve or decline requests, review any task you asked for, and check people in at the door.' },
            { path: '/admin/ticket-resale', target: [button('New payment link'), tabOf('Resale links')], optional: true, title: 'Resale links take the *money.*', body: 'Set the amount yourself, or let the buyer type it on a Newbi payment page. Check payment confirms it, then send the tickets by hand.' },
        ],
    },
    trips: {
        id: 'trips', title: 'Trips', where: 'Trips', next: 'campus',
        steps: [
            { path: '/admin/ghumi', target: [button('New trip'), area('Trips')], optional: true, title: 'A trip, with its *packages.*', body: 'Photos, what’s included, the plan day by day, and packages with prices. Fill from a format writes it from a filled sheet.' },
            { title: 'Chase what’s *unfinished.*', body: 'Open a trip for its bookings. Remind nudges one, More time moves its due date, and Balance received is only for money taken outside the app. Traveller list exports everyone.' },
        ],
    },
    campus: {
        id: 'campus', title: 'Campus', where: 'Campus', next: 'community',
        steps: [
            { path: '/admin/campus', target: tabOf('To check'), optional: true, title: 'Three things to *check.*', body: 'Student IDs: Verify or Send back. Finished tasks: Approve or Send back. Applications: Pick them or Not this time.' },
            { path: '/admin/campus/programmes', target: [button('New programme'), tabOf('Programmes')], title: 'Programmes run for *weeks.*', body: 'Brand ambassador, Internship or Event crew. Inside one: Give a task, Download everyone, or End it early.', missing: 'Your role doesn’t open this page, so there’s nothing to light up.' },
            { path: '/admin/campus/tasks', target: [button('New task'), tabOf('Tasks')], optional: true, title: 'Give students a *task.*', body: 'Say who sees it, the steps, the one proof you want, the NB points and the last day. Save draft keeps it to yourself.' },
            { path: '/admin/campus/students', target: tabOf('Students'), optional: true, title: 'Everyone who’s *verified.*', body: 'Filter by college. College emails sets which email endings count as a college address.' },
        ],
    },
    community: {
        id: 'community', title: 'Giveaways, gigs and forms', where: 'Community', next: 'messages',
        steps: [
            { path: '/admin/giveaways', target: [button('New giveaway'), tabOf('Giveaways')], optional: true, title: 'Draw the *winners.*', body: 'A giveaway sets the tasks that earn points. Under Participants, Draw winners picks by chance, with more points meaning more chances, or equal odds.' },
            { path: '/admin/volunteer-gigs', target: [button('New gig'), tabOf('Volunteer gigs')], title: 'Volunteer gigs by *link.*', body: 'Share a gig’s link: gigs aren’t listed in the app. Under Applicants: Shortlist, Confirm, Waitlist or Decline.', missing: 'Your role doesn’t open this page, so there’s nothing to light up.' },
            { path: '/admin/forms', target: [button('New form'), tabOf('Forms')], optional: true, title: 'Forms, with *answers.*', body: 'Add the questions and Publish form. Responses collects the answers, and Export gives Excel or CSV.' },
            { path: '/admin/users', target: tabOf('App users'), optional: true, title: 'Everyone with an *account.*', body: 'Suspend or restore someone, sign them out everywhere, or fix a duplicate account.' },
        ],
    },
    messages: {
        id: 'messages', title: 'Talk to people', where: 'Messages', next: 'money',
        steps: [
            { path: '/admin/messages', target: tabOf('Inbox'), optional: true, title: 'The inbox is the contact *form.*', body: 'Messages from the website land here. Reply by email, mark read, or Archive.' },
            { path: '/admin/whatsapp', target: [button('New message'), tabOf('WhatsApp')], title: 'WhatsApp has a 24-hour *rule.*', body: 'Within 24 hours of someone’s last message you can reply freely. After that, only a template Meta has approved can be sent, and Meta bills each one.', missing: 'Your role doesn’t open this page, so there’s nothing to light up.' },
            { path: '/admin/announcements', target: [button('Send notification'), button('New announcement'), tabOf('Announcements')], optional: true, title: 'Announcements and the *bell.*', body: 'New announcement with Pin puts a line in the website banner. Send notification reaches everyone’s bell, or creators only.' },
            { path: '/admin/mailing', target: tabOf('Mailing'), optional: true, title: 'Email, with a test *first.*', body: 'Write it, pick the audience, Send me a test, then Review & send now or on a schedule. The server sends it, so this window can be closed.' },
        ],
    },
    money: {
        id: 'money', title: 'Money, clients and documents', where: 'Money', next: 'site',
        steps: [
            { path: '/admin/finance', target: tabOf('Finance board'), optional: true, title: 'The whole picture, for any *period.*', body: 'Money in, money out, net and still to collect. Razorpay payments, refunds and fees come in live. Log spend and Add income from here.' },
            { path: '/admin/invoices', target: [button('New invoice'), tabOf('Invoices')], title: 'Check the bank, then *confirm.*', body: 'When a client says they paid, Review claim opens it. Look at the bank first, then Confirm payment or Decline. Record payment is for money you saw arrive.', missing: 'Your role doesn’t open this page, so there’s nothing to light up.' },
            { path: '/admin/spends', target: tabOf('Spends'), optional: true, title: 'Every payout leaves a *trail.*', body: 'Log payout, then Pay or mark paid with the UTR for a receipt. Check creator payouts finds paid creators that are missing here.' },
            { path: '/admin/clients', target: [button('New client'), tabOf('Clients')], optional: true, title: 'Give a client a *dashboard.*', body: 'Choose what to share, add people by email with Can approve and Sees money, then See what they see. Ad reports are made from a Meta or Google Ads file.' },
            { path: '/admin/proposals', target: [button('New proposal'), tabOf('Proposals')], optional: true, title: 'Proposal, contract, *invoice.*', body: 'New proposal, Add PDF or Draft with AI, then Review & send. Contracts work the same and lock once signed. An accepted proposal becomes an invoice in one tap.' },
        ],
    },
    site: {
        id: 'site', title: 'Site, team and system', where: 'Site',
        steps: [
            { path: '/admin/site', target: tabOf('Website'), optional: true, title: 'Change the site without *code.*', body: 'Home page numbers, sections and contact details. Work is the portfolio, where past events move, and Brands & quotes holds the logos and testimonials.' },
            { path: '/admin/manage-admins', target: [button('Invite teammate'), tabOf('Team')], optional: true, title: 'Invite the *team.*', body: 'Invite by email with a role. The role decides which areas that person sees.' },
            { path: '/admin/system-command', target: tabOf('System'), optional: true, title: 'Switches for the whole *site.*', body: 'Turn public pages, admin modules and home sections on or off. The danger zone puts the whole site into maintenance.' },
            { path: '/admin/guide', title: 'That’s the *admin.*', body: 'Every tour stays here, under your photo, whenever you need one again.' },
        ],
    },
};

export const TEAM_TRACKS = [
    { id: 'team', label: 'Team', line: 'Each tour walks one part of the admin on its real pages. You’re only shown the pages your role can open.', tours: ['around', 'day', 'campaigns', 'creators', 'tickets', 'listed', 'trips', 'campus', 'community', 'messages', 'money', 'site'] },
];
