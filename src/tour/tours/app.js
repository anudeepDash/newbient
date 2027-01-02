/*
 * The app's live tours: for people going out, for creators and for students. Each step
 * lights up a real part of the page (see TourLayer.jsx for what a step can say) and the
 * words in *stars* are the green sticker. Buttons and labels named here are the app's own;
 * keep them in step when the app changes. A step whose part isn't there for someone is
 * either passed over (`optional`) or shown with its `missing` line.
 */

const TABS = 'nav[aria-label="App sections"]';
const tab = (text) => ({ text, within: TABS });
const section = (text) => ({ text, on: 'h2', up: 'section' });
const SHEET = '[role="dialog"]';
const SHOW_CARD = 'main a[href*="/shows/"], main a[href*="/tickets/"]';
const ASK = 'button.nb-ask';

export const APP_TOURS = {
    /* ── Going out ── */
    basics: {
        id: 'basics', title: 'Find your way around', where: 'Home', next: 'home',
        steps: [
            { path: '/', target: tab('Home'), title: 'Home is your *day.*', body: 'Your ticket for tonight, what’s waiting on you, and shows picked for you. You’re on it now.' },
            { target: tab('Explore'), title: 'Explore is every show near *you.*', body: 'Shows with tickets, trips, guestlists and giveaways, all in one list.' },
            { target: tab('Creator'), tab: 'creator', optional: true, title: 'Creator is for brand *work.*', body: 'Join campaigns with brands and shows, send your posts, get your ticket and get paid.' },
            { target: tab('Campus'), tab: 'campus', optional: true, title: 'Campus is for *students.*', body: 'Verify your college once for tasks, brand programmes, student prices and certificates.' },
            { target: tab('You'), title: 'You holds what’s *yours.*', body: 'Every pass and ticket, your points, your details and your settings.' },
            { target: '[data-tour="streak"]', optional: true, title: 'The flame is your daily *streak.*', body: 'Tap it once a day to claim +10 NB points. Every seventh day in a row adds 50 more.' },
            { target: 'header button[aria-label^="Notifications"]', title: 'The bell keeps what *happened.*', body: 'Tickets, campaigns, payouts and tasks all land here, grouped by day. You can look around without signing in; we only ask when you do something.' },
            { target: ASK, optional: true, title: 'And this is where I *live.*', body: 'I’m Ask Newbi. Tap me any time and ask for a show, a trip, a campaign or what’s waiting on you. I answer with cards you can tap, not paragraphs.' },
        ],
    },
    /* Ask Newbi, the chat (src/app/ask). Listed only where its button is on the page (`needs`). */
    ask: {
        id: 'ask', title: 'Ask Newbi', where: 'Home', needs: ASK,
        steps: [
            { path: '/', target: ASK, title: 'This is where I *live.*', body: 'I’m Ask Newbi, and my button sits beside the tabs on every page. Once this tour ends, tap it to open the chat.', missing: 'Ask Newbi isn’t switched on for you yet.' },
            { title: 'Ask for *anything.*', body: 'Type or speak: “hip-hop this weekend”, “a trip in February”, “what’s waiting on me?”. You get cards back that open the real thing.' },
            { title: 'I can’t make things *up.*', body: 'I only pick from what’s really listed, and the app fills in every title, date and price itself.' },
            { title: 'Your details stay with *us.*', body: 'Your name, number, passes and payouts never go to the AI. It gets your question, what’s listed, your city and today’s date.' },
        ],
    },
    home: {
        id: 'home', title: 'Home, your day', where: 'Home', next: 'explore',
        steps: [
            { path: '/', target: 'main h1', title: 'It opens with a *hello.*', body: 'The line changes with the day and the hour. The green word always takes you somewhere useful; here, to Explore.' },
            { target: '[data-tour="home-lead"]', title: 'The big card is what matters *now.*', body: 'A ticket for tonight comes first, then a task that’s due. Otherwise it turns through the featured shows every few seconds.', missing: 'It shows once there’s a show to feature.' },
            { target: 'section[aria-label="Your move"]', title: 'Your move is your *to-do list.*', body: 'Today’s points, a balance to pay, travellers to add, your city. Each card is sorted in one tap, then it’s gone.', missing: 'Nothing is waiting on you right now, so it’s hidden.' },
            { target: '[data-tour="home-week"]', title: 'Your week, at a *glance.*', body: 'Green is a night you’re going out. Amber is a task that’s due. A number is how many shows are on near you that day. Tap a day to open it.' },
            { target: '[data-tour="home-foryou"]', title: 'For you learns what you *like.*', body: 'It goes by the types you pick, your passes and the shows you open, and each card says why it’s there. Paid spots are always marked Promoted.', missing: 'It fills in once there are shows to suggest.' },
            { target: { text: 'Your picks', starts: true }, optional: true, title: 'And you can switch it *off.*', body: 'Your picks sets your city and what you like. Untick “Learn from the shows I open” there and what Home learned is deleted.' },
        ],
    },
    explore: {
        id: 'explore', title: 'Find a show', where: 'Explore', next: 'book',
        steps: [
            { path: '/explore', target: 'main h1 button', title: 'Start with your *city.*', body: 'Tap the green city name to change it, or use your location. We ask for it only when you tap, and your exact location stays on your phone.', missing: 'The city shows in the headline once shows are listed.' },
            { target: 'main form[role="search"]', optional: true, title: 'Or just ask *Newbi.*', body: 'Type or say what you’re in the mood for, like “hip-hop this weekend”. Newbi picks from the shows listed here and says why each one fits.' },
            { target: 'section[aria-label="Featured"]', optional: true, title: 'Swipe the *posters.*', body: 'The deck on top is the pick of what’s on near you. Swipe through it, or tap one to open it.' },
            { target: '[aria-label="What to show"]', optional: true, title: 'Narrow it *down.*', body: 'This weekend, Free, Under ₹500, a day you pick, or a kind of show. A filtered page has its own link, so you can send it to a friend.' },
            { target: SHOW_CARD, title: 'Four kinds of *night out.*', body: 'Shows with tickets, trips, guestlists and giveaways sit in one list. Each card opens its own page with everything else you need.', missing: 'Nothing is listed near you right now. New shows appear here as soon as they open.' },
        ],
    },
    book: {
        id: 'book', title: 'Book a ticket', where: 'Explore', next: 'pass',
        steps: [
            { path: '/explore', target: SHOW_CARD, click: true, go: 'Open this show', title: 'Pick a *show.*', body: 'Every card opens its own page. Tap this one.', missing: 'Nothing is listed near you right now, so there’s no show to open. The steps are the same when there is.' },
            { inside: true, target: [{ text: 'Book tickets' }, { text: 'Book this trip' }, { text: 'Get tickets', starts: true }, { text: 'Get on the list', starts: true }, { text: 'Reserve my spot' }], title: 'One button *books it.*', body: 'Book tickets is for shows sold on Newbi: pick how many, check the total, then pay by UPI, card, netbanking or wallet. Shows have no booking fee.', missing: 'This one isn’t taking bookings right now. When it is, the button is at the bottom of the page.' },
            { inside: true, target: { text: 'Going with friends?', on: 'span', up: 'button, a, div' }, optional: true, title: 'Going with *friends?*', body: 'Start a squad and send its link on WhatsApp. Friends tap I’m in and everyone sees who’s coming. Each person still books their own ticket.' },
            { inside: true, title: 'Some shows sell on *another app.*', body: 'Then the button says Get tickets on that app and you pay there. Tap I’m going and Remind me, and we nudge you the day before.' },
            { title: 'Your pass arrives in *three places.*', body: 'In the app under You, in your email and on WhatsApp. If a payment is still confirming, it usually takes a few minutes.' },
        ],
    },
    pass: {
        id: 'pass', title: 'Your pass at the gate', where: 'You', next: 'points',
        steps: [
            { path: '/profile', target: 'section[aria-label="Your passes"]', title: 'Every pass lives *here.*', body: 'Tickets, guestlist passes and campaign tickets, soonest first.', missing: 'Sign in and your passes show here.' },
            { target: 'section[aria-label="Your passes"] a[href*="/p/"]', optional: true, title: 'Open it and show the *QR.*', body: 'Tap a pass, turn your brightness up and hold it to the scanner. Open it once with signal and a copy is saved on your phone for a venue with none.' },
            { target: section('Been there'), optional: true, title: 'After the scan, the QR switches *off.*', body: 'A used pass can’t be shown twice. Shows that are over move down here, greyed out.' },
        ],
    },
    points: {
        id: 'points', title: 'Streak and NB points', where: 'Home', next: 'alerts',
        steps: [
            { path: '/', target: '[data-tour="streak"]', click: true, go: 'Open it', title: 'Tap the flame once a *day.*', body: 'It holds your streak and your NB points. Tap it.', missing: 'Sign in and the flame shows at the top of every page.' },
            { inside: true, target: `${SHEET} [aria-label$="days this week"]`, title: 'Seven days, one *row.*', body: 'Claim +10 each day. You have to tap: nothing is added by itself. Day seven in a row pays 50 more; miss a day and the streak starts again at 1.', missing: 'The week shows here once you’re signed in.' },
            { inside: true, target: SHEET, title: 'What points are *for.*', body: 'Spending them on vouchers from partner brands is coming soon. NB points aren’t money: they can’t be cashed out, bought or moved to another account.' },
        ],
    },
    alerts: {
        id: 'alerts', title: 'The bell and reminders', where: 'Home', next: 'you',
        steps: [
            { path: '/', target: 'header button[aria-label^="Notifications"]', click: true, go: 'Open it', title: 'Everything lands in the *bell.*', body: 'Tickets, guestlists, campaigns, payouts, Campus and giveaways. Tap it.' },
            { inside: true, target: SHEET, title: 'Grouped by *day.*', body: 'Filter by kind, or mark them all read. To get them on your phone, tap Turn on here: we never pop up a permission box on our own.' },
            { title: 'The weekend, on *WhatsApp.*', body: 'Ask for it on You and you get up to three shows that match your picks, on a Thursday when there’s a good match. It’s off until you ask, and STOP ends it.' },
        ],
    },
    you: {
        id: 'you', title: 'You and your privacy', where: 'You',
        steps: [
            { path: '/profile', target: '[data-tour="you-details"]', title: 'Your details, in one *place.*', body: 'Edit your name, city and what you’re into. Booking a ticket needs your name and a verified phone, asked once.', missing: 'Sign in and your details show here.' },
            { target: '[data-tour="you-more"]', optional: true, title: 'More ways *in.*', body: 'Your creator profile, the weekend note on WhatsApp, the community group, and this guide whenever you want it again.' },
            { target: '[data-tour="you-settings"]', title: 'You choose what’s *on.*', body: 'Light or dark, and Cookie settings: there’s no cookie banner, and embedded videos stay off until you allow them.' },
            { target: { text: 'Get a copy or delete your data', starts: true }, optional: true, title: 'Your data stays *yours.*', body: 'Write to privacy@newbi.live for a copy or to have it deleted; we reply within 7 days. We never sell your data.' },
        ],
    },

    /* ── Creators ── */
    join: {
        id: 'join', title: 'Become a creator', where: 'Creator', next: 'campaigns',
        steps: [
            { path: '/creator', target: 'main h1', title: 'This tab is for *creators.*', body: 'People who post for brands and shows: you join a campaign, post, send your work, get your ticket and get paid.' },
            { target: { text: 'Apply as a creator' }, optional: true, title: 'Apply in *30 seconds.*', body: 'Your Instagram, your city, up to three things you post about, and your gender, which only the Newbi team sees. Connecting Instagram is optional.' },
            { title: 'In at once, or in *review.*', body: 'If we can read your followers and you meet the minimum, you’re approved straight away. Otherwise the team checks, and you can still look at campaigns and apply.' },
            { target: { text: 'Profile', within: 'main nav' }, optional: true, title: 'Your creator *profile.*', body: 'It carries your Newbi ID, which is also your invite code. Rates, bio and what you post are edited here.' },
        ],
    },
    campaigns: {
        id: 'campaigns', title: 'Find a campaign', where: 'Creator', next: 'tasks',
        steps: [
            { path: '/creator', target: [section('Open campaigns'), { text: 'Openings', starts: true, within: 'main nav' }], title: 'Openings are campaigns you can *join.*', body: 'You see the ones for your city and the ones open everywhere. With a few open, search and filters show up: All, Not applied, In your city.', missing: 'Nothing is open right now. New campaigns appear here.' },
            { target: 'main a[href*="/c/"]', optional: true, title: 'Read what’s *asked.*', body: 'Open a campaign for the reward, the tasks, how many spots, and the brief. Brief files open right in the app.' },
            { title: '*1-click* apply.', body: 'Your profile is your application. Applying doesn’t mean you’re picked: if you are, you hear by email and in the app, and on WhatsApp where that’s on.' },
            { title: 'Not every campaign is for *everyone.*', body: 'A campaign can be for a city, a college or a follower count. The button tells you plainly when one isn’t open to you.' },
        ],
    },
    tasks: {
        id: 'tasks', title: 'Send your work', where: 'Creator', next: 'ticket',
        steps: [
            { path: '/creator/deliverables', target: { text: 'Deliverables', starts: true, within: 'main nav' }, title: 'Deliverables is your *work.*', body: 'Every campaign you’re on, grouped as In progress, Waiting to hear back and Completed.', missing: 'This tab shows once you’re a creator.' },
            { target: 'main a[href*="/c/"]', click: true, go: 'Open this campaign', title: 'Open the campaign, read the *task.*', body: 'A task is a reel, a story, a feed post or an event visit. It may come with a caption, a link, a picture or a choice of scripts. Tap one of yours.', missing: 'You’re not on a campaign yet. Once you apply to one, it shows here.' },
            { inside: true, target: [{ text: 'Submit', starts: true }, { text: 'Resubmit', starts: true }, { text: 'Update submission', starts: true }, { text: 'Send for review', starts: true }], title: 'Post, then send the *proof.*', body: 'A reel needs its link. A story needs a screenshot, so take it while the story is still up. Then tap Send for review.', missing: 'The buttons to send your work show here once you’re picked and the task is open.' },
            { inside: true, title: 'In review, then *Approved.*', body: 'If something needs changing, the task shows why: fix it and tap Resubmit. A due date is a target; the task stays open until the team closes it.' },
        ],
    },
    ticket: {
        id: 'ticket', title: 'Your ticket and getting paid', where: 'Creator', next: 'grow',
        steps: [
            { path: '/creator/deliverables', target: 'main a[href*="/c/"]', click: true, go: 'Open this campaign', title: 'Picked creators get a *ticket.*', body: 'It shows on the campaign itself, and in You. Applying alone never gives a ticket. Tap one of your campaigns.', missing: 'You’re not on a campaign yet. When you’re picked for one, its ticket shows on the campaign.' },
            { inside: true, target: [{ text: 'Show my pass', starts: true }, { text: 'Your ticket', starts: true, on: 'h2, h3, p, span' }], title: 'Show my pass at the *gate.*', body: 'It can be a Newbi pass with a QR, your name on the guestlist, or the organiser’s own ticket. Some are released once your before-the-show posts are approved.', missing: 'This campaign has no ticket yet. It shows here when the team releases it.' },
            { title: 'We ask where to pay you when it’s *time.*', body: 'The team sends “Add your payout details” by email, WhatsApp and in the app. Choose UPI or a bank account; you can change it until you’re paid.' },
            { title: 'We never ask for a PIN or an *OTP.*', body: 'If a message asks for your UPI PIN, a password or a code, it isn’t from us.' },
        ],
    },
    grow: {
        id: 'grow', title: 'Referrals, badges and your profile', where: 'Creator',
        steps: [
            { path: '/creator/referrals', target: { text: 'Referrals', starts: true, within: 'main nav' }, title: 'Bring creators *in.*', body: 'Share your link. It counts when the creator you invited is approved. Inviting yourself or a second account doesn’t count.', missing: 'This tab shows once you’re a creator.' },
            { title: 'Four tiers, better *odds.*', body: 'Scout at 1, Connector at 3, Ambassador at 5, Partner at 10. Referrals earn priority when creators are picked, not cash or points.' },
            { path: '/creator/badges', target: { text: 'Badges', starts: true, within: 'main nav' }, optional: true, title: 'Badges mark what you’ve *done.*', body: 'Day One for joining, First Pitch for your first application, Clean Sweep for getting every task approved. One badge is a secret.' },
            { path: '/creator/profile', target: { text: 'Profile', within: 'main nav' }, optional: true, title: 'Keep your profile *fresh.*', body: 'Rates, bio and what you post. Delete creator profile is at the bottom: your Newbi account, passes and tickets stay.' },
        ],
    },

    /* ── Campus ── */
    verify: {
        id: 'verify', title: 'Verify your college', where: 'Campus', next: 'campustasks',
        steps: [
            { path: '/campus', target: 'main h1', title: 'Campus is for college *students.*', body: 'Tasks that earn points, brand programmes, student prices on shows, and certificates. It opens once you verify.' },
            { target: { text: 'Verify my college' }, optional: true, title: 'Verify once. Campus *opens.*', body: 'Your name as on your student ID, your college and the year you finish. Then prove it one of two ways.' },
            { title: 'College email: done in a *minute.*', body: 'We send a six-digit code that lasts 10 minutes. It has to be a college address; Gmail won’t work. We don’t keep the address.' },
            { title: 'Or send a photo of your *ID.*', body: 'A person on our team checks it, then the photo is deleted. If it comes back with “We need another look”, it says why: send it again.' },
            { target: { text: 'My ID' }, optional: true, title: 'My ID is your student *card.*', body: 'It shows your college, your brands and up to four badges. It’s good for a year, or until 31 July of the year you finish.' },
        ],
    },
    campustasks: {
        id: 'campustasks', title: 'Tasks and programmes', where: 'Campus', next: 'campusmore',
        steps: [
            { path: '/campus', target: 'section[aria-label="Your move"]', title: 'Your move shows what’s *open.*', body: 'A task is one job: do it, send proof, get it checked. It can have limited places, a last day and a city.', missing: 'Nothing is open for you right now. The next one goes to the top of this page.' },
            { title: 'Follow the steps, add *one proof.*', body: 'The task asks for a photo or screenshot, a link, or a few lines on how it went. Tap Send it and a person on the team checks it.' },
            { title: 'Points come when it’s *approved.*', body: 'If it’s sent back it comes with a note: tap Fix it and send again. Each task can be done once.' },
            { target: [section('Be a brand’s ambassador'), section('Internships'), section('Work at a show')], title: 'A programme is a *role.*', body: 'It runs for weeks: a brand’s campus ambassador, an internship, or crew at a show. Tap I want this and say why you.', missing: 'No programme is open right now. New ones appear here.' },
            { title: 'Stay to the end for the *certificate.*', body: 'If you’re picked you get what’s listed, the brand’s badge and its own tasks. Posts about the brand must be marked as an ad.' },
        ],
    },
    campusmore: {
        id: 'campusmore', title: 'Student prices, badges and certificates', where: 'Campus',
        steps: [
            { path: '/campus', target: section('Student prices'), title: 'Some shows have a student *price.*', body: 'Tap Get the code, copy it, and type it in on the ticket site. It’s counted once per student and it can run out.', missing: 'No student price is on right now. They show here, and on the show’s own page.' },
            { target: [{ text: 'Your badges', starts: true }, section('Your badges')], optional: true, title: 'Badges for showing *up.*', body: 'Enrolled for verifying, First Submission for your first approved task, Front Row when your Newbi pass is scanned at a show. One is a secret.' },
            { target: section('Your certificates'), title: 'Finish a programme, get a *certificate.*', body: 'It’s ready when the programme ends, for everyone still on it. Save it as a PDF or as a picture.', missing: 'Your certificates show here once you finish a programme.' },
            { target: { text: 'Campus news', starts: true }, optional: true, title: 'One alert a day, at *most.*', body: 'Switch on Campus news for new tasks, brands and prices, sent between 10am and 8pm. Off, you still hear back about what you send.' },
            { title: 'Share it with your *class.*', body: 'Share on any task or programme sends a link. A friend who hasn’t verified sees what it is, then Verify to do it.' },
        ],
    },
};

/* Where each part starts for this person: a creator already in goes to campaigns, a verified student to tasks. */
export const firstTours = (who) => [
    who.creator && (who.creator === 'is' ? 'campaigns' : 'join'),
    who.campus && (who.campus === 'is' ? 'campustasks' : 'verify'),
].filter(Boolean);

/*
 * What to offer when a tour ends. `who` is app/guide/who.js, `seen` the ids already finished.
 *   after the first tour   the part they came for, else Home
 *   here for both parts    the start of one, then the start of the other, then deeper into each
 *   a part is finished     what's left of their other part, then the first tour if they skipped it
 */
export const nextTour = (id, who, seen = new Set()) => {
    const starts = firstTours(who);
    const fresh = (list) => list.find(t => t !== id && !seen.has(t)) || null;
    if (id === 'basics') return fresh(starts) || 'home';
    if (starts.length > 1 && starts.includes(id) && fresh(starts)) return fresh(starts);
    const own = APP_TOURS[id]?.next;
    if (own) return own;
    const mine = APP_TRACKS.filter(t => t.tab && who[t.tab] && !t.tours.includes(id)).flatMap(t => t.tours)
        .filter(t => !(t === 'join' && who.creator === 'is') && !(t === 'verify' && who.campus === 'is'));
    return fresh(mine) || fresh(['basics']);
};

// `tab`: the tours are offered to people who have that tab. `also` names them for everyone else.
export const APP_TRACKS = [
    { id: 'everyone', label: 'Going out', line: 'Find a show, book it and walk in, plus points, alerts and your privacy.', tours: ['basics', 'home', 'explore', 'book', 'pass', 'points', 'alerts', 'ask', 'you'] },
    { id: 'creator', label: 'Creators', tab: 'creator', also: 'for creators', line: 'Work with brands and shows: apply, post, send your work, get your ticket and get paid.', tours: ['join', 'campaigns', 'tasks', 'ticket', 'grow'] },
    { id: 'campus', label: 'Campus', tab: 'campus', also: 'for college students', line: 'For college students: verify once, then tasks, brand programmes, student prices and certificates.', tours: ['verify', 'campustasks', 'campusmore'] },
];
