/*
 * The app's tours. There are few on purpose (owner, 2027-01-02: "too much tutorials, and too
 * many things"): one way around that touches everything once, in a line each, and a short
 * guide for each tab that the N. offers the first time someone opens it. A guide opens the
 * real thing (a show, a campaign, the application, a pass) and never just describes it.
 *
 * Words in *stars* are the green sticker. What a step can say is in TourLayer.jsx; besides:
 *   tab    left out without that tab (so nobody is shown a tab they don't have)
 *   who    'new': left out for someone already in (an approved creator, a verified student); 'in': only for them
 * Buttons and labels named here are the app's own; keep them in step when the app changes.
 */

const SHEET = '[role="dialog"]:not([data-tour-layer] *)';
const ASK = 'button.nb-ask';
// A tab in the bar, lit along with what's on its page, so people see where to find it again.
const TAB = (id) => `[data-tab="${id}"]`;
const PASSES = 'section[aria-label="Your passes"]';
const section = (text) => ({ text, on: 'h2', up: 'section' });
const inSheet = (text, more) => ({ text, within: SHEET, ...more });
// One sold on another app first: its page has the ticket button, I'm going and squads, all three.
const SHOW_CARD = ['main a[href*="/shows/"]', 'main a[href*="/tickets/"]'];
// An open campaign first, then any they're on. It opens as a sheet, or as a page of its own.
const CAMPAIGN = [{ text: 'Open campaigns', on: 'h2', up: 'section', down: 'a[href*="/c/"]' }, 'main a[href*="/c/"]'];
const onCampaign = (text, more) => ({ text, within: `${SHEET}, main`, ...more });

export const APP_TOURS = {
    around: {
        id: 'around', title: 'The way around',
        steps: [
            { also: TAB('home'), path: '/', target: ['[data-tour="home-lead"]', 'main h1'], title: 'Home is your *night.*', body: 'Your next ticket, anything waiting on you, and shows picked for you.' },
            { also: TAB('explore'), path: '/explore', target: ['section[aria-label="Featured"]', ...SHOW_CARD, 'main h1'], title: 'Explore is every *show.*', body: 'Shows and guestlists near you. Book one, say you’re going, or bring a squad.' },
            { tab: 'creator', also: TAB('creator'), path: '/creator', target: [...CAMPAIGN, 'main h1'], title: 'Creator is paid *work.*', body: 'Join a campaign, post about it, get your pass and get paid.' },
            { tab: 'campus', also: TAB('campus'), path: '/campus', target: [{ text: 'Verify my college' }, 'section[aria-label="Your move"]', 'main h1'], title: 'Campus makes it *cheaper.*', body: 'Student prices, tasks that earn points, and certificates. Verify your college once.' },
            { also: TAB('profile'), path: '/profile', target: [`${PASSES} a[href*="/p/"]`, PASSES, 'main h1'], title: 'Your passes live in *You.*', body: 'Show the QR at the gate. Open it once and it works without signal too.' },
            { target: '[data-tour="streak"]', optional: true, title: 'Tap the flame *daily.*', body: '+10 points a day, and 50 more every seventh day in a row.' },
            { target: 'header button[aria-label^="Notifications"]', title: 'The bell tells you *first.*', body: 'Tickets, campaigns and payouts, as they happen.' },
            { target: ASK, home: true, click: true, optional: true, go: 'Open it', title: 'And this is *me.*', body: 'I’m Ask Newbi. I’m on every page, right here. Tap me.' },
            { inside: true, needs: ASK, act: 'askDemo', target: `${SHEET} section[aria-live]`, optional: true, title: 'Ask like you’d *text a friend.*', body: 'I answer with the real thing: shows, trips and campaigns you can tap, book or save.' },
            { inside: true, needs: ASK, target: `${SHEET} form`, optional: true, title: 'Type it, or *say it.*', body: 'Try “hip-hop under 1000 this weekend”, “plan my Saturday” or “what’s waiting on me?”' },
        ],
    },
    home: {
        id: 'home', title: 'What’s on your Home',
        steps: [
            { path: '/', target: ['[data-tour="home-lead"]', 'main h1'], title: 'This is *up next.*', body: 'Your next ticket or task, on one big card. Nothing booked? It’s a show worth a look.' },
            { target: 'section[aria-label="Your move"]', optional: true, title: 'Waiting on *you.*', body: 'A payment, a post, points to claim. Each card says what to do, and goes once it’s done.' },
            { target: '[data-tour="home-week"]', optional: true, title: 'See your *week.*', body: 'Green is your plan, amber is a task due, and the number is how many shows. Tap a day.' },
            { target: '[data-tour="home-foryou"] section', optional: true, title: 'Picked *for you.*', body: 'Shows that fit what you like. Tap Your picks to tell me, and these get better.' },
        ],
    },
    explore: {
        id: 'explore', title: 'Find and book a show',
        steps: [
            { path: '/explore', target: 'main h1 button', optional: true, title: 'Set your *city.*', body: 'Everything here is near it. Tap the green word to change it.' },
            { target: '[aria-label="What to show"]', optional: true, title: 'Narrow it *down.*', body: 'This weekend, free, under ₹500, or the day you’re free.' },
            { target: SHOW_CARD, click: true, go: 'Open it', title: 'Open a *show.*', body: 'Tap this one.', missing: 'Nothing is listed near you right now. New shows land here as they open.' },
            { inside: true, target: [inSheet('Book tickets'), inSheet('Book this trip'), inSheet('Get tickets', { starts: true }), inSheet('Get on the list', { starts: true }), inSheet('Reserve my spot')], title: 'This button *books it.*', body: 'Sold on Newbi, you pay here and get your pass. Sold elsewhere, it takes you to that app.', missing: 'This one isn’t taking bookings now. When it is, the button is at the bottom.' },
            { inside: true, target: [inSheet('I’m going'), inSheet('You’re going')], optional: true, title: 'Already sure? *I’m going.*', body: 'It’s saved on your Home, and you can turn on a reminder for the day before.' },
            { inside: true, target: [{ text: 'Going with friends?', on: 'span', up: 'button, a' }, { text: 'Your squad', on: 'span', up: 'button, a' }], optional: true, title: 'Friends? Start a *squad.*', body: 'One link for the group chat. They tap I’m in, you see who’s coming. Everyone books their own.' },
        ],
    },
    creator: {
        id: 'creator', title: 'Get into a campaign', tab: 'creator',
        steps: [
            { who: 'new', path: '/creator', target: { text: 'Apply as a creator' }, click: true, optional: true, go: 'Open it', title: 'First, *join.*', body: 'This takes 30 seconds. Tap it, I’ll show you what it asks.' },
            { who: 'new', inside: true, target: ['label:has(input[placeholder="yourhandle"])', `${SHEET} h1`], optional: true, title: 'Your Instagram, then three *taps.*', body: 'Your city, what you post and your gender. Then Apply, and you’re in or in review.' },
            { path: '/creator', target: CAMPAIGN, click: true, go: 'Open it', title: 'Now a *campaign.*', body: 'Each card is one brand or show looking for creators. Tap this one.', missing: 'No campaign is open right now. New ones land here first.' },
            { inside: true, target: onCampaign('The brief', { on: 'h2', up: 'section' }), optional: true, title: 'Start with the *brief.*', body: 'What it’s for, what you get, and the files to work from.' },
            { inside: true, target: onCampaign('Deliverables', { on: 'h2', up: 'section' }), optional: true, title: 'These are your *posts.*', body: 'Each one says what to make. Once it’s up, you send the link or screenshot right here.' },
            { inside: true, target: [onCampaign('Apply with Newbi ID'), onCampaign('1-click apply'), onCampaign('Apply', { starts: true }), onCampaign('Show my pass', { starts: true })], optional: true, title: 'One tap to *apply.*', body: 'If you’re picked we tell you. Your pass shows on this same page, and we ask where to pay you.' },
            { who: 'in', path: '/creator/deliverables', target: { text: 'Deliverables', starts: true, within: 'main nav' }, optional: true, title: 'Your work lives *here.*', body: 'Every campaign you’re on, and what each one still needs from you.' },
        ],
    },
    campus: {
        id: 'campus', title: 'Use your student perks', tab: 'campus',
        steps: [
            { who: 'new', path: '/campus', target: { text: 'Verify my college' }, optional: true, title: 'Verify once, and it *opens.*', body: 'A code to your college email takes a minute. No college email? Send a photo of your ID.' },
            { path: '/campus', target: 'section[aria-label="Your move"]', optional: true, title: 'Tasks earn *points.*', body: 'Do one, send a photo or a link, and the points land when we’ve checked it.' },
            { target: [section('Be a brand’s ambassador'), section('Internships'), section('Work at a show')], optional: true, title: 'Or take a *role.*', body: 'Brand ambassador, intern or show crew. Finish it and you get a certificate.' },
            { target: section('Student prices'), title: 'And pay *less.*', body: 'Tap Get the code on a show, then type it in when you pay.', missing: 'No student price is on right now. They show here when one is.' },
        ],
    },
    you: {
        id: 'you', title: 'Your passes and settings',
        steps: [
            { path: '/profile', target: `${PASSES} a[href*="/p/"]`, click: true, optional: true, go: 'Open it', title: 'Open a *pass.*', body: 'Tap this one.' },
            { inside: true, whole: true, target: ['[data-tour="pass-qr"]', `${SHEET} h1`], optional: true, title: 'Show this at the *gate.*', body: 'That’s all they need. It’s saved on this phone now, so it opens with no signal.' },
            { path: '/profile', target: '[data-tour="you-details"]', optional: true, title: 'Keep these *right.*', body: 'Booking needs your name and a verified number. We ask once.' },
            { target: '[data-tour="you-settings"]', title: 'You’re in *charge.*', body: 'Light or dark, cookies, and a copy of your data or its deletion. We never sell it.' },
        ],
    },
};

/* The guides a tab's first visit offers, by the tab's path. */
export const TAB_GUIDES = { '/': 'home', '/explore': 'explore', '/creator': 'creator', '/campus': 'campus', '/profile': 'you' };
