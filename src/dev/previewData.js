/*
 * Dev server only (loaded by ./preview.js, which main.jsx loads only when
 * import.meta.env.DEV is true).
 *
 * Sample data for the stand-in account, so the signed-in screens (creator
 * home, passes, points, referrals) can be looked at filled in. It is switched
 * on by "sample": true in the tab's nb-preview-account. Nothing here is read
 * from or written to the database: the app's own listeners for this account
 * are replaced with the made-up records below, and the few server calls those
 * screens make are answered here.
 */
import { useAppStore } from '../lib/store/appStore';
import { toProfile } from '../lib/store/profile';
import { learn } from '../lib/taste';
import { sampleTripPass, sampleTrips } from './sampleTrip';

export const SAMPLE_UID = 'preview-user';

const DAY = 86400000;
const iso = (offsetDays = 0, time = null) => {
    const d = new Date(Date.now() + offsetDays * DAY);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return time ? `${day}T${time}:00` : day;
};
const istDay = (offsetDays = 0) => new Date(Date.now() + offsetDays * DAY + 330 * 60000).toISOString().slice(0, 10);

/* A drawn poster, so no sample picture comes from anywhere else. */
const poster = (a, b, word) => `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="960" height="540" fill="url(#g)"/><circle cx="760" cy="130" r="210" fill="#fff" opacity=".12"/><circle cx="170" cy="470" r="260" fill="#000" opacity=".14"/><text x="60" y="320" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="120" fill="#fff" opacity=".92">${word}</text></svg>`
)}`;

const POSTERS = {
    rooftop: poster('#ff5f6d', '#ffc371', 'ROOFTOP'),
    arena: poster('#7f00ff', '#e100ff', 'ARENA'),
    live: poster('#11998e', '#38ef7d', 'LIVE'),
    mic: poster('#1e3c72', '#2a5298', 'OPEN MIC'),
    brand: poster('#f7971e', '#ffd200', 'CREW'),
};

const profileDoc = (name) => ({
    name,
    displayName: name,
    email: 'preview@newbi.local',
    phone: '+919000000000',
    phoneVerified: true,
    city: 'Hyderabad',
    college: 'Osmania University',
    isStudent: true,
    gender: 'Female',
    interests: [],
    instagram: { handle: 'preview.creator', followers: 18400, verifiedVia: 'oauth' },
    capabilities: { member: true, creator: true },
    onboarding: {},
});

const creatorDoc = (name) => ({
    id: SAMPLE_UID,
    uid: SAMPLE_UID,
    creatorId: 'NB7K2Q',
    name,
    email: 'preview@newbi.local',
    phone: '+919000000000',
    city: 'Hyderabad',
    collegeName: 'Osmania University',
    instagram: 'preview.creator',
    instagramFollowers: 18400,
    instagramVerified: true,
    instagramVerifiedVia: 'oauth',
    profileStatus: 'approved',
    gender: 'Female',
    doBarter: 'both',
    commercials: '₹2,000 – ₹8,000 / Deliverable',
    bio: 'Gigs, food and late-night Hyderabad. I post what I actually go to.',
    youtube: 'previewcreator',
    joinedCampaigns: ['sample-campaign-active', 'sample-campaign-applied', 'sample-campaign-done'],
    shortlistedCampaigns: ['sample-campaign-active', 'sample-campaign-done'],
});

const task = (id, title, taskType, extra = {}) => ({ id, title, taskType, priority: 'required', submissionsOpen: true, deadline: iso(6), ...extra });

const BRIEF = `
<p><strong>Rooftop Sessions</strong> is back on the terrace this January, and we want ten Hyderabad creators to bring their people along.</p>
<p>What we need from you, in order:</p>
<ul>
<li>An announcement story the week before, with the booking link on the link sticker.</li>
<li>A reel from the night: the crowd, the skyline, one song. Keep it under 30 seconds.</li>
<li>A feed post with the line-up poster, tagged <strong>@theterrace.hyd</strong> and <strong>@newbi.live</strong>.</li>
</ul>
<p>Tone: like you're telling a friend where you're going on Saturday. No voice-overs reading the poster out, no stock music. If you bring someone who shoots, even better.</p>
<p>Passes are for you and one guest. Doors open at 6:00 PM and the first act is on at 7:30 PM, so be there by 7 if you want the golden-hour shots. Payment goes out within seven days of your last deliverable being approved.</p>
<p>Questions go in the WhatsApp group, not in DMs, so everyone sees the answer.</p>`;

const SCRIPTS = [
    { no: 1, title: 'The plan', text: 'Open on your outfit check. "Saturday plan sorted." Cut to the poster, then the skyline. End on the booking link.' },
    { no: 2, title: 'Bring a friend', text: 'Text-on-screen: "Me convincing my friend to come to a rooftop gig." Three quick cuts of you two getting ready, the lift, the terrace. Last frame: date, venue and "link in bio". Keep the audio as the original sound from the night, and hold the last frame for a full two seconds so the date can be read.' },
    { no: 3, title: '', text: 'Just the crowd singing along, no text, with the date in the caption.' },
];

const CAMPAIGNS = {
    'sample-campaign-active': {
        id: 'sample-campaign-active',
        title: 'Rooftop Sessions: creator crew (sample)',
        brand: 'Newbi Live',
        description: BRIEF,
        thumbnail: POSTERS.rooftop,
        targetCity: 'Hyderabad',
        reward: '2 passes + ₹1,500',
        minInstagramFollowers: 5000,
        totalSpots: 10,
        status: 'open',
        createdAt: iso(-4),
        deadline: iso(9),
        whatsappLink: 'https://chat.whatsapp.com/sample',
        briefFiles: [
            { url: 'https://newbi.live/sample/rooftop-sessions-brief.pdf', name: 'Rooftop Sessions creator brief and shot list.pdf', type: 'application/pdf', size: 2400000 },
            { url: 'https://newbi.live/sample/line-up-poster.jpg', name: 'Line-up poster.jpg', type: 'image/jpeg', size: 640000 },
        ],
        scriptPick: true,
        scripts: SCRIPTS,
        tasks: [
            task('t1', 'Announcement story', 'story', { description: '<p>Post the poster as a story with the booking link on the link sticker.</p>', ticketLink: 'https://newbi.live/app/tickets/sample-rooftop-sessions' }),
            task('t2', 'Reel from the show', 'reel', { description: '<p>Under 30 seconds, original sound.</p>' }),
            task('t3', 'Feed post with the line-up poster and venue tags', 'content_post', {
                description: '<p>Use the line-up poster as the first slide and two of your own photos after it. Tag the venue and Newbi in the picture, not only in the caption.</p>',
                captionScript: 'Saturday is sorted ☀️ Rooftop Sessions at The Terrace, 4 January, doors 6 PM.\n\nTickets at the link in my bio. @theterrace.hyd @newbi.live',
                ticketLink: 'https://newbi.live/app/tickets/sample-rooftop-sessions',
                referencePostUrl: 'https://www.instagram.com/p/sample/',
                creativeLink: 'https://drive.google.com/drive/folders/sample',
                briefFiles: [{ url: 'https://newbi.live/sample/feed-post-guide.pdf', name: 'Feed post guide.pdf', type: 'application/pdf', size: 410000 }],
            }),
            task('t4', 'Be at the show', 'visit_event', { priority: 'optional', description: '<p>Come by 7 PM and say hi at the Newbi desk.</p>' }),
            task('t5', 'Thank-you story', 'story', { submissionsOpen: false, deadline: iso(11), description: '<p>One story the morning after, with your favourite clip.</p>' }),
            task('t6', 'Teaser story', 'story', { submissionsClosed: true, deadline: iso(-2) }),
            task('t7', 'Send your reel insights', 'content_post', { deadline: iso(14), googleFormLink: 'https://docs.google.com/forms/d/e/sample/viewform', description: '<p>A week after the reel goes up, send its reach and saves through the form.</p>' }),
        ],
    },
    'sample-campaign-applied': {
        id: 'sample-campaign-applied',
        title: 'Arena weekend: campus ambassadors needed across Hyderabad colleges (sample)',
        brand: 'Arena Weekender',
        description: '<p>Spread the word on campus and bring your friends along. Picked ambassadors get a weekend pass and a code their friends can use.</p>',
        thumbnail: POSTERS.arena,
        targetCity: 'Hyderabad',
        reward: 'Weekend pass for both days, plus a guest pass for one friend',
        minInstagramFollowers: 1000,
        totalSpots: 25,
        status: 'open',
        createdAt: iso(-2),
        deadline: iso(10),
        scriptPick: true,
        scripts: SCRIPTS.slice(0, 2),
        tasks: [task('t1', 'Share the poster', 'story'), task('t2', 'Post a reel', 'reel')],
    },
    // Not applied to yet: /app/c/sample-campaign-open shows the apply bar (Newbi ID, or the Google Form).
    'sample-campaign-open': {
        id: 'sample-campaign-open',
        title: 'Sundowner by the lake: food and music creators (sample)',
        brand: 'Lakeside Deck',
        description: '<p>An evening by the lake with three acts and a tasting menu. We want creators who post food and live music.</p>',
        thumbnail: POSTERS.brand,
        targetCity: 'Hyderabad',
        reward: 'Dinner for two + ₹2,000',
        minInstagramFollowers: 5000,
        totalSpots: 8,
        status: 'open',
        createdAt: iso(-1),
        deadline: iso(12),
        applyMethod: 'both',
        applyFormUrl: 'https://docs.google.com/forms/d/e/sample/viewform',
        tasks: [task('t1', 'Reel from the evening', 'reel'), task('t2', 'Two stories on the day', 'story')],
    },
    'sample-campaign-done': {
        id: 'sample-campaign-done',
        title: 'Open Mic Night (sample)',
        brand: 'The Terrace',
        description: '<p>One story before, one after.</p>',
        thumbnail: POSTERS.mic,
        targetCity: 'Hyderabad',
        reward: 'Entry + dinner',
        status: 'closed',
        createdAt: iso(-30),
        tasks: [task('t1', 'Story before the show', 'story'), task('t2', 'Story after the show', 'story')],
    },
};

const sub = (status, extra = {}) => ({ status, submittedAt: iso(-1, '18:30'), contentLink: 'https://instagram.com/reel/sample', ...extra });

const SUBMISSIONS = {
    'sample-campaign-active': {
        uid: SAMPLE_UID,
        campaignId: 'sample-campaign-active',
        script: { no: 2, title: 'Bring a friend' },
        tasks: {
            t1: sub('approved', { reviewedAt: iso(-1, '21:00') }),
            t2: sub('submitted'),
            t3: sub('rejected', { reviewedAt: iso(0, '09:10'), rejectionReason: 'Please tag @theterrace.hyd in the picture itself and add the date to the caption, then send it again.' }),
            t6: sub('submitted', { contentLink: 'https://www.instagram.com/stories/preview.creator/3141592653589793238/', note: 'Posted at 7 PM, 1.2K views in the first hour.' }),
        },
    },
    'sample-campaign-applied': null,
    'sample-campaign-done': {
        uid: SAMPLE_UID,
        campaignId: 'sample-campaign-done',
        tasks: { t1: sub('approved'), t2: sub('approved') },
    },
};

const samplePasses = (name) => [
    {
        ref: 'SMPL7K2QXA', docRef: 'SMPL7K2QXA', source: 'order', status: 'issued', qty: 2, tier: 'Early Bird',
        holderUid: SAMPLE_UID, holderName: name, plusOneNames: ['Riya Sharma'], issuedAt: iso(-1, '12:00'),
        event: { title: 'Rooftop Sessions (sample)', date: iso(5, '19:30'), venue: 'The Terrace', city: 'Hyderabad', mapUrl: 'https://maps.google.com/?q=Hyderabad', image: POSTERS.rooftop, entry: 'tickets', boxOffice: 'Opens 6:00 PM' },
    },
    {
        ref: 'SMPL4W9MTB', docRef: 'SMPL4W9MTB', source: 'guestlist', status: 'issued', qty: 2, tier: 'Guestlist · Couple', entryLabel: 'Day 1 & 2',
        holderUid: SAMPLE_UID, holderName: name, issuedAt: iso(-2, '10:00'),
        note: 'Couple entry closes at 9:30 PM. Carry a government photo ID for both of you.',
        event: { title: 'Arena Weekender ft. three headliners: the Hyderabad edition (sample)', date: iso(12), lastDate: iso(13), time: '4:00 PM onwards', venue: 'GMR Arena, Airport Approach Road, Shamshabad', city: 'Hyderabad', mapUrl: 'https://maps.google.com/?q=Shamshabad', image: POSTERS.arena, entry: 'guestlist' },
    },
    {
        ref: 'SMPL2H8RDC', docRef: 'SMPL2H8RDC', source: 'campaign', sourceId: 'sample-campaign-active', status: 'checked_in', qty: 2,
        holderUid: SAMPLE_UID, holderName: name, issuedAt: iso(-3, '10:00'), campaignTitle: 'Rooftop Sessions: creator crew (sample)',
        tier: 'Creator · Plus one', note: 'Collect your wristband at the Newbi desk, left of the main gate.',
        event: { title: 'Newbi Live: creators night (sample)', date: iso(0, '20:00'), venue: 'Prism Club, Road No. 36, Jubilee Hills', city: 'Hyderabad', image: POSTERS.live, boxOffice: 'Opens 6:00 PM', entry: 'guestlist' },
    },
    {
        ref: 'SMPL9P3LFD', docRef: 'SMPL9P3LFD', source: 'guestlist', mode: 'rsvp', qr: false, status: 'issued', qty: 1,
        holderUid: SAMPLE_UID, holderName: name, issuedAt: iso(-4, '10:00'),
        event: { title: 'Open Mic Night (sample)', date: iso(8, '18:00'), venue: 'The Terrace', city: 'Hyderabad', image: POSTERS.mic, entry: 'guestlist' },
    },
    {
        ref: 'SMPL6N5VGE', docRef: 'SMPL6N5VGE', source: 'guestlist', status: 'pending', qty: 1,
        holderUid: SAMPLE_UID, holderName: name, issuedAt: iso(-1, '09:00'),
        // No picture, to show the ticket without one.
        event: { title: 'Sundowner by the lake (sample)', date: iso(15, '17:00'), venue: 'Lakeside Deck', city: 'Hyderabad' },
    },
    {
        ref: 'SMPL1C7YHF', docRef: 'SMPL1C7YHF', source: 'campaign', sourceId: 'sample-campaign-done', qr: false, status: 'issued', qty: 1,
        holderUid: SAMPLE_UID, holderName: name, issuedAt: iso(-5, '10:00'), isHolder: true,
        externalTicket: { kind: 'pdf', provider: 'the box office', tier: 'Gold' },
        event: { title: 'Brand crew day out (sample)', date: iso(20, '11:00'), venue: 'HITEX Exhibition Centre', city: 'Hyderabad', image: POSTERS.brand },
    },
    {
        ref: 'SMPL8T4ZJG', docRef: 'SMPL8T4ZJG', source: 'order', status: 'checked_in', qty: 1, tier: 'General',
        holderUid: SAMPLE_UID, holderName: name, issuedAt: iso(-40, '10:00'),
        event: { title: 'Last month’s gig (sample)', date: iso(-20, '20:00'), venue: 'Prism Club', city: 'Hyderabad', image: POSTERS.live },
    },
    // Not listed anywhere (cancelled passes aren't): open them by address.
    {
        ref: 'SMPL5B6XKH', docRef: 'SMPL5B6XKH', source: 'guestlist', status: 'revoked', qty: 1,
        holderUid: SAMPLE_UID, holderName: name, issuedAt: iso(-6, '10:00'),
        event: { title: 'Cancelled pass (sample)', date: iso(3, '20:00'), venue: 'Prism Club', city: 'Hyderabad', image: POSTERS.mic },
    },
];

/* Passes reached only by address: /app/p/SMPLOVER01, /app/p/SMPLVOID01 and /app/p/SMPLREPL01. */
const extraPasses = (name) => [
    {
        ref: 'SMPLOVER01', source: 'order', status: 'issued', qty: 2, tier: '2× Fanpit Season Pass', entryLabel: 'Day 2', holderName: name,
        event: { title: 'Arena Weekender (sample)', date: iso(-14), lastDate: iso(-13), time: '16:00', venue: 'GMR Arena', city: 'Hyderabad', image: POSTERS.arena },
    },
    {
        ref: 'SMPLVOID01', source: 'order', status: 'issued', qty: 1, voided: 'Sunday 21 Dec', holderName: name,
        event: { title: 'Arena Weekender (sample)', date: iso(13), venue: 'GMR Arena', city: 'Hyderabad', image: POSTERS.arena },
    },
    {
        ref: 'SMPLREPL01', source: 'order', status: 'issued', qty: 1, replaced: true, holderName: name,
        event: { title: 'Arena Weekender (sample)', date: iso(12), venue: 'GMR Arena', city: 'Hyderabad', image: POSTERS.arena },
    },
];

const person = (uid, name, instagram, score, tier, rank) => ({ uid, name, instagram, score, tier, rank, profilePicture: null });

const sampleReferrals = (name) => {
    const leaderboard = [
        person('r1', 'Aarav Mehta', 'aarav.shoots', 14, 'partner', 1),
        person('r2', 'Sana Khan', 'sanaeats', 9, 'ambassador', 2),
        person('r3', 'Vikram Rao', 'vik.on.stage', 7, 'ambassador', 3),
        person('r4', 'Meghana Reddy Kondapalli', 'meghana.in.hyd', 5, 'ambassador', 4),
        person('r5', 'Zoya', 'zoya.frames', 4, 'connector', 5),
        person(SAMPLE_UID, name, 'preview.creator', 3, 'connector', 6),
        person('r7', '', 'nightowl.hyd', 2, 'scout', 7),
    ];
    const monthLeaderboard = [
        person('r2', 'Sana Khan', 'sanaeats', 4, 'ambassador', 1),
        person('r1', 'Aarav Mehta', 'aarav.shoots', 3, 'partner', 2),
        person('r5', 'Zoya', 'zoya.frames', 2, 'connector', 3),
        person(SAMPLE_UID, name, 'preview.creator', 2, 'connector', 4),
    ];
    return {
        list: [
            { uid: 'a1', name: 'Ishaan Verma', instagram: 'ishaan.v', profileStatus: 'approved', counts: true },
            { uid: 'a2', name: 'Priyanka Subramaniam Iyer', instagram: 'priyanka.subramaniam.iyer', profileStatus: 'approved', counts: true },
            { uid: 'a3', name: 'Kabir', instagram: 'kabir.clicks', profileStatus: 'approved', counts: true },
            { uid: 'a4', name: '', instagram: 'hyd.foodwalks', profileStatus: 'pending' },
            { uid: 'a5', name: 'Tara Nair', instagram: 'tara.n', profileStatus: 'approved', voided: true },
        ],
        leaderboard,
        monthLeaderboard,
        me: { approved: 3, pending: 1, month: 2, rank: 6, monthRank: 4, row: leaderboard[5], monthRow: monthLeaderboard[3] },
        myRank: 6,
        referrers: 41,
    };
};

const samplePoints = () => ({
    balance: 1240,
    welcomeGranted: true,
    // Claimed yesterday, six days in: today's claim is the 7th day, with its bonus.
    streak: { current: 6, best: 12, lastDay: istDay(-1) },
    recent: [
        { reason: 'Day 6 streak', delta: 10, at: iso(-1, '09:12') },
        { reason: 'Day 5 streak', delta: 10, at: iso(-2, '08:40') },
        { reason: '7 days in a row', delta: 50, at: iso(-9, '10:05') },
        { reason: 'Creator welcome points', delta: 500, at: iso(-20, '16:30') },
    ],
});

/*
 * Sample ticket sales (read by src/app/tickets/useTicketedEvents.js from this tab's
 * nb-sample-events; ./preview.js answers their booking calls). A paid one, which stops
 * at the pay screen, and a free one, which goes through to the booked screen:
 *   /app/tickets/sample-rooftop-sessions   /app/tickets/sample-open-mic
 */
const sampleEvents = () => {
    const base = {
        isTicketed: true, time: '19:00', endTime: '23:30', doorsOpen: '18:00', city: 'Hyderabad', location: 'The Terrace', venueAddress: 'Road No. 36, Jubilee Hills',
        genres: ['Indie', 'Electronic', 'Live'], artists: ['Sample Artist One', 'Sample Artist Two'],
        info: { ageLimit: '18+', languages: 'Hindi, English', seating: 'mixed', venueType: 'outdoor', petFriendly: true, accessible: true, parking: true, dressCode: 'Smart casual' },
        thingsToKnow: ['Carry a valid photo ID.', 'No outside food or drinks.', 'Re-entry is not allowed.'],
        faqs: [{ q: 'Is there parking?', a: 'Yes, paid parking at the venue.' }, { q: 'Can I get a refund?', a: 'Tickets are non-refundable.' }],
        ticketingRules: 'Tickets are non-refundable\nEntry only with a valid QR pass\nThe organiser can refuse entry',
    };
    return [
        {
            ...base, id: 'sample-rooftop-sessions', title: 'Rooftop Sessions (sample)', date: iso(24), image: POSTERS.rooftop,
            description: 'A sample show for previewing the ticket screens. An open-air evening of live sets and DJs on the roof.',
            ticketCategories: [
                { id: 'ga', name: 'General', price: 799, originalPrice: 999, capacity: 300, description: 'Standing. Entry from 6 PM.', badge: 'Early bird' },
                { id: 'vip', name: 'VIP', price: 1999, capacity: 60, description: 'Raised deck with a view and a fast entry lane.', badge: 'Popular' },
                { id: 'group', name: 'Group of 4', price: 2799, admits: 4, description: 'Four general tickets in one booking.' },
                { id: 'late', name: 'Phase 2', price: 999, salesStart: iso(10), description: 'Opens when General sells out.' },
            ],
        },
        {
            ...base, id: 'sample-open-mic', title: 'Open Mic Night (free sample)', date: iso(31), city: 'Bengaluru', location: 'The Loft', venueAddress: '12th Main, Indiranagar', image: POSTERS.mic,
            description: 'A free sample show, to preview the booked screen without paying.',
            payments: { free: true },
            ticketCategories: [{ id: 'entry', name: 'Entry', price: 0, capacity: 120, description: 'Free entry. One QR pass per person.' }],
        },
    ];
};

/*
 * A sample guestlist in each state, picked by its address:
 *   /app/community/g/sample-gl             open, needs approval, up to 3 people, with a task
 *   …/sample-gl-rsvp  -full  -closed       name on the list · full with a waitlist · closed
 *   …/sample-gl-in  -pending  -waitlisted  -offered  -fix  -declined    your place, in each state
 */
const GL_TASK = { title: 'Follow and share', description: 'Follow @newbi.live and share the poster on your story, then send a screenshot.', allowText: true, textPrompt: 'Your Instagram username', requireText: true, allowLink: true, linkPlaceholder: 'Link to your story', allowFileUpload: true, requireFileUpload: true, fileTypeHint: 'A screenshot of your story' };
const guestlistFor = (id) => {
    if (!id.startsWith('sample-gl')) return null;
    const state = id.slice('sample-gl'.length).replace(/^-/, '');
    const base = {
        id, title: 'Friday Night Guestlist at The Terrace (sample)', city: 'Hyderabad', venue: 'The Terrace', mapUrl: 'https://maps.google.com/?q=Hyderabad',
        date: iso(6), time: '21:00', image: POSTERS.arena, artists: ['Sample DJ One', 'Sample DJ Two'],
        description: 'A sample guestlist for previewing the page. Free entry before 10 PM for everyone on the list.',
        open: true, closed: false, full: false, past: false, needsApproval: true, perUserLimit: 3, spotsLeft: 40, waitlistOpen: false, task: GL_TASK, me: null,
    };
    const byState = {
        '': {},
        rsvp: { mode: 'rsvp', task: null, perUserLimit: 1, needsApproval: false },
        full: { open: false, full: true, waitlistOpen: true, spotsLeft: 0, task: null },
        closed: { open: false, closed: true, task: null },
        in: { me: { ref: 'SMPL4W9MTB', status: 'issued' } },
        pending: { me: { status: 'pending' } },
        waitlisted: { open: false, full: true, waitlistOpen: true, me: { status: 'waitlisted', position: 4 } },
        offered: { open: false, full: true, waitlistOpen: true, me: { status: 'offered', offerExpiresAt: new Date(Date.now() + 20 * 3600000).toISOString() } },
        fix: { me: { status: 'changes', fix: 'The screenshot doesn’t show the poster. Please share it on your story and send a new one.' } },
        declined: { me: { status: 'declined' } },
    };
    return byState[state] ? { ...base, ...byState[state] } : null;
};

/*
 * A sample giveaway:  /app/community/giveaways/sample-giveaway  (not entered yet)
 *   …-in (entered, with quests, the daily bonus, the wheel and invites)   …-won   …-ended
 */
const GW_TASKS = [
    { id: 'q1', type: 'instagram', label: 'Follow @newbi.live on Instagram', url: 'https://instagram.com/newbi.live', points: 5 },
    { id: 'q2', type: 'youtube', label: 'Watch the aftermovie and subscribe to the channel', url: 'https://youtube.com/@newbi', points: 5 },
    { id: 'q3', type: 'quiz', label: 'Quiz: which city did the tour open in?', points: 10, question: 'Which city did the tour open in?', options: ['Hyderabad', 'Mumbai', 'Bengaluru', 'Delhi'] },
    { id: 'q4', type: 'code', label: 'Find the secret code', points: 15, hint: 'It’s in the caption of our latest reel.', url: 'https://instagram.com/newbi.live' },
    { id: 'q5', type: 'custom', label: 'Tell a friend about the show', points: 3 },
];
const giveawayFor = (slug, name) => {
    if (!slug.startsWith('sample-giveaway')) return null;
    const state = slug.slice('sample-giveaway'.length).replace(/^-/, '');
    const today = istDay(0);
    const me = {
        id: 'me', name, entryScore: 46, rank: 7, referralCode: 'PREVIEW7', referralCount: 2, createdAt: iso(-3, '12:00'),
        completedTasks: { q1: true, q5: true }, quizAnswers: {}, codeTries: { q4: 2 },
        spinsAllowed: 2, spinsUsed: 1, spins: [{ points: 5, label: '+5', at: iso(-1, '10:00') }], streak: 2, checkins: [istDay(-1)], isWinner: false,
    };
    const base = {
        id: `sample-gw${state ? `-${state}` : ''}`, slug, name: 'Win 2 VIP passes to Rooftop Sessions (sample)', city: 'Hyderabad', prize: '2 VIP passes',
        description: 'A sample giveaway for previewing the page. Enter once, then do the quests for more chances.',
        posterUrl: POSTERS.rooftop, ended: false, winnerCount: 2, endsAt: new Date(Date.now() + 4 * DAY).toISOString(), winnersOn: iso(5), today,
        tasks: GW_TASKS, askInstagram: true, question: 'Who would you bring along?',
        showSpinWheel: true, wheel: [{ points: 2, label: '+2' }, { points: 5, label: '+5' }, { points: 10, label: '+10' }], bonusSpinEvery: 3,
        dailyBonus: { enabled: true, points: 2 }, referralPoints: 5, referralMilestones: [{ at: 3, bonus: 5 }, { at: 5, bonus: 10 }, { at: 10, bonus: 25 }],
        me: null,
    };
    const byState = { '': {}, in: { me }, won: { ended: true, me: { ...me, isWinner: true, prize: '2 VIP passes', rank: 1 } }, ended: { ended: true } };
    return byState[state] ? { ...base, ...byState[state] } : null;
};
const giveawayBoard = (name) => ({
    success: true, totalEntries: 328, totalPoints: 5210, joinedLastHour: 12,
    leaderboard: [
        { id: 'a', name: 'Aarav Mehta', entryScore: 131 }, { id: 'b', name: 'Sana Khan', entryScore: 118 }, { id: 'c', name: 'Meghana Reddy Kondapalli', entryScore: 97 },
        { id: 'd', name: 'Zoya', entryScore: 80 }, { id: 'e', name: 'Vikram Rao', entryScore: 71 }, { id: 'f', name: 'Kabir', entryScore: 55 }, { id: 'me', name, entryScore: 46 },
    ],
});

/* A sample form with one of each kind of question:  /app/forms/sample-form */
const SAMPLE_FORM = {
    id: 'sample-form', title: 'Volunteer sign-up for the weekend crew (sample)', city: 'Hyderabad', image: POSTERS.brand, status: 'open',
    description: 'A sample form for previewing the page.',
    fields: [
        { id: 'f1', type: 'short', label: 'Your name', required: true },
        { id: 'f2', type: 'email', label: 'Email', required: true },
        { id: 'f3', type: 'radio', label: 'Which day can you make it?', options: ['Saturday', 'Sunday', 'Both days'], required: true },
        { id: 'f4', type: 'checkbox', label: 'What would you like to help with?', options: ['Entry and wristbands', 'Stage and artists', 'Food stalls', 'Social media'] },
        { id: 'f5', type: 'select', label: 'T-shirt size', options: ['S', 'M', 'L', 'XL'] },
        { id: 'f6', type: 'long', label: 'Anything we should know?' },
        { id: 'f7', type: 'file', label: 'A photo of your ID' },
    ],
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/* Answers the server calls the sample screens make; everything else goes through untouched. */
const sampleServer = (name, { signedOut = false } = {}) => {
    if (window.__nbSampleAccountFetch) return;
    window.__nbSampleAccountFetch = true;
    const real = window.fetch.bind(window);
    const passes = [...samplePasses(name), ...extraPasses(name)];
    window.fetch = async (input, init) => {
        const raw = typeof input === 'string' ? input : input?.url || '';
        if (!raw.includes('/api/')) return real(input, init);
        const url = new URL(raw, window.location.origin);
        const action = url.searchParams.get('action');
        if (url.pathname === '/api/forms') {
            const type = url.searchParams.get('type');
            const sampleId = url.searchParams.get('id') || url.searchParams.get('slug') || '';
            // Picks and "I'm going", kept in this tab: change them with sessionStorage 'nb-sample-picks' / 'nb-sample-going' / 'nb-sample-taste'.
            if (type === 'shows' && !signedOut && ['picks', 'mine', 'taste'].includes(action)) {
                const kept = (key, empty) => { try { return JSON.parse(sessionStorage.getItem(key)) || empty; } catch { return empty; } };
                if (action === 'mine') return json({ success: true, ids: kept('nb-sample-going', []), remind: [] });
                const taste = kept('nb-sample-taste', { on: true, told: false, tags: {}, seen: {} });
                if (action === 'taste') {
                    const body = JSON.parse(init?.body || '{}');
                    if (body.told || body.on === true) taste.told = true;
                    if (typeof body.on === 'boolean') taste.on = body.on;
                    if (body.forget || body.on === false) Object.assign(taste, { tags: {}, seen: {} });
                    const next = (body.opened || []).reduce((log, item) => learn(log, item), taste);
                    sessionStorage.setItem('nb-sample-taste', JSON.stringify(next));
                    return json({ success: true, taste: next });
                }
                if (init?.method === 'POST') sessionStorage.setItem('nb-sample-picks', JSON.stringify({ ...JSON.parse(init.body || '{}'), saved: true }));
                return json({ success: true, picks: kept('nb-sample-picks', { city: 'Hyderabad', types: [], note: false, saved: false }), phone: '••0000', stopped: false, taste });
            }
            if (type === 'passes' && action === 'guestlist' && sampleId.startsWith('sample-gl')) {
                const guestlist = guestlistFor(sampleId);
                return guestlist ? json({ success: true, guestlist }) : json({ success: false, error: 'We couldn’t find this guestlist.' }, 404);
            }
            if (type === 'community' && action === 'giveaway' && sampleId.startsWith('sample-giveaway')) {
                const giveaway = giveawayFor(sampleId, name);
                return giveaway ? json({ success: true, giveaway }) : json({ success: false, error: 'We couldn’t find this giveaway.' }, 404);
            }
            if (type === 'giveaway-board' && sampleId.startsWith('sample-gw')) return json(giveawayBoard(name));
            if (!type && sampleId === 'sample-form') return json({ success: true, form: SAMPLE_FORM });
            // A place on a sample guestlist without an account: answered as if it went through.
            if (action === 'register-guestlist-guest' && /"guestlistId":"sample-gl/.test(String(init?.body || ''))) return json({ success: true, ref: null, status: 'pending' });
            // Anything sent for a sample guestlist, giveaway or form stops here: nothing is saved.
            if (init?.method === 'POST' && /"(guestlistId|giveawayId|formId|id)":"sample-/.test(String(init.body || ''))) {
                return json({ success: false, code: 'SAMPLE', error: 'This is a sample, so nothing is saved here.' }, 400);
            }
        }
        if (url.pathname === '/api/forms' && url.searchParams.get('type') === 'passes' && action === 'get') {
            const ref = String(url.searchParams.get('ref') || '').toUpperCase();
            if (!ref.startsWith('SMPL')) return real(input, init);
            const pass = sampleTripPass(ref, name, POSTERS.live) || passes.find(p => p.ref === ref);
            return pass ? json({ success: true, pass: { ...pass, isHolder: !signedOut } }) : json({ success: false, code: 'NOT_FOUND', error: 'We couldn’t find this pass.' }, 404);
        }
        if (url.pathname === '/api/creator-join') {
            if (action === 'outreach-mine') {
                return json({
                    success: true,
                    items: [
                        { campaignId: 'sample-campaign-active', appId: 'app1', title: 'Rooftop Sessions: creator crew (sample)', image: POSTERS.rooftop, status: 'message_sent', hubUrl: 'https://app.newbi.live/c/sample-campaign-active' },
                        { campaignId: 'sample-campaign-applied', appId: 'app2', title: 'Arena weekend: campus ambassadors needed across Hyderabad colleges (sample)', image: POSTERS.arena, status: 'applied', hubUrl: null },
                        { campaignId: 'sample-campaign-done', appId: 'app3', title: 'Newbi Live: creators night (sample)', image: POSTERS.live, status: 'paid', hubUrl: 'https://app.newbi.live/c/sample-campaign-done' },
                    ],
                });
            }
            // Sign-in codes: never sent, and never right.
            if (action === 'otp-send') return json({ success: true, resendIn: 30 });
            if (action === 'otp-verify') return json({ success: false, code: 'wrong_code', error: 'That code isn’t right. Check it and try again.' }, 400);
            if (action === 'nb-streak-claim') {
                const now = window.__nbPreviewPoints || samplePoints();
                const streak = { current: (now.streak?.current || 0) + 1, best: Math.max(now.streak?.best || 0, (now.streak?.current || 0) + 1), lastDay: istDay(0) };
                const gained = 10 + (streak.current % 7 === 0 ? 50 : 0);
                window.__nbPreviewPoints = { ...now, balance: now.balance + gained, streak, recent: [{ reason: `Day ${streak.current} streak`, delta: gained, at: new Date().toISOString() }, ...now.recent] };
                return json({ success: true, balance: window.__nbPreviewPoints.balance, streak, gained });
            }
            // Sending a deliverable or picking a script: answered as if it went through, and kept only in this tab.
            if (action === 'campaign-submit' || action === 'campaign-script') {
                let body = {};
                try { body = JSON.parse(init?.body || '{}'); } catch { /* not JSON */ }
                if (action === 'campaign-submit') {
                    return json({ success: true, submission: { status: 'submitted', contentLink: body.contentLink || '', proofUrl: body.proofUrl || '', note: body.note || '', via: body.via || 'app', submittedAt: new Date().toISOString() } });
                }
                const picked = SCRIPTS.find(sc => sc.no === Number(body.scriptNo));
                return picked ? json({ success: true, script: { no: picked.no, title: picked.title } }) : json({ success: false, error: 'There’s no script with that number.' }, 400);
            }
            // Saving is off for the sample account.
            if (init?.method === 'POST' || !init?.method) {
                return json({ success: false, code: 'SAMPLE', error: 'This is a sample account, so nothing is saved here.' }, 400);
            }
        }
        return real(input, init);
    };
};

/*
 * Puts the sample records where the app's own listeners would have put them.
 * Call before the stand-in account is set, so the session opens on these.
 */
/* The bell's list: every look it has, across the days. Marking one read stays in this tab. */
const sampleNotifications = () => {
    const ago = (hours) => new Date(Date.now() - hours * 3600000).toISOString();
    const card = `${window.location.origin}/brand/newbi-icon-app-180.png`;
    return [
        { type: 'ticket', title: 'Pass ready: Rooftop Sessions', message: 'Sat 9 Jan, 7 pm at The Terrace. Show the QR code at the entrance.', link: 'https://app.newbi.live/p/SMPLPASS01', createdAt: ago(0.1) },
        { type: 'campaign', title: 'Changes requested: Reel for the Crew launch', message: 'The brand name is cut off in the first three seconds. Trim the start, then send the new link from the campaign page before Sunday evening so it can still go out on time.', link: '/c/sample-campaign-active', createdAt: ago(0.9) },
        { type: 'ticket', title: 'Order received: Open Mic Night', message: 'Free entry before 8 pm.', link: '/tickets/sample-open-mic', image: card, createdAt: ago(2), isRead: true },
        { type: 'info', title: '+50 NB points', message: 'Poster on your hostel board. New badge: First task', link: '/campus/badges', createdAt: ago(26) },
        { type: 'campaign', title: 'Payout details: Crew launch', message: 'Add your UPI ID or bank account so we can pay you for this campaign.', link: 'https://app.newbi.live/pay/sample', createdAt: ago(27), isRead: true },
        { type: 'ticket', title: 'Cancelled: Warehouse Night', message: 'Your pass has been cancelled. Refund: the full ₹799 goes back to the way you paid, within 5 to 7 working days. Reply to the email we sent if it hasn’t arrived by then.', link: '', createdAt: ago(75), isRead: true },
        { type: 'giveaway', title: 'You won: two passes to Arena Live', message: 'Claim them before Friday.', link: '/community/giveaways/sample-giveaway-won', createdAt: ago(98), isRead: true },
        { type: 'campaign', title: '🔥 New Campaign Live: Monsoon Crew', message: 'New creator brief is now open for applications.', link: '/campaign/sample-campaign-open', createdAt: ago(400), isRead: true },
        { type: 'admin_message', title: 'Message from the Newbi team', message: 'Thanks for helping at the gate on Saturday.', createdAt: ago(700), isRead: true },
    ].map((n, i) => ({ id: `sample-note-${i}`, userId: SAMPLE_UID, isRead: false, ...n }));
};

export const applySampleData = (name, { signedOut = false } = {}) => {
    const doc = profileDoc(name);
    const off = () => () => {};
    // Read by rewards/useNbPoints.js in place of the live balance.
    if (!signedOut) window.__nbPreviewPoints = window.__nbPreviewPoints || samplePoints();
    // Sample ticket sales and trips, added to whatever this tab already has.
    try {
        const have = JSON.parse(sessionStorage.getItem('nb-sample-events') || '[]');
        const missing = [...sampleEvents(), ...sampleTrips(POSTERS.live)].filter(e => !have.some(h => h.id === e.id));
        if (missing.length) sessionStorage.setItem('nb-sample-events', JSON.stringify([...have, ...missing]));
    } catch { /* storage blocked */ }
    sampleServer(name, { signedOut });
    if (signedOut) {
        useAppStore.setState({ campaignsById: { ...useAppStore.getState().campaignsById, ...CAMPAIGNS } });
        window.__nbPreview = { appStore: useAppStore };
        return;
    }
    useAppStore.setState({
        subscribeProfile: (uid) => {
            if (uid) useAppStore.setState({ profileDoc: doc, profile: toProfile(doc, useAppStore.getState().authUser), profileLoaded: true });
            return off();
        },
        subscribeCreator: (uid) => {
            if (uid) useAppStore.setState({ creatorProfile: creatorDoc(name), creatorLoaded: true });
            return off();
        },
        subscribePasses: (uid) => {
            if (uid) useAppStore.setState({ passes: [...samplePasses(name), sampleTripPass('SMPLTRIP01', name, POSTERS.live)], passesLoaded: true });
            return off();
        },
        subscribeMySubmission: (campaignId) => {
            useAppStore.setState(state => ({ mySubmissions: { ...state.mySubmissions, [campaignId]: SUBMISSIONS[campaignId] ?? null } }));
            return off();
        },
        loadReferrals: async () => { useAppStore.setState({ referrals: sampleReferrals(name) }); },
        campaignsById: { ...useAppStore.getState().campaignsById, ...CAMPAIGNS },
        notifications: sampleNotifications(),
        _syncNotifications: () => {},
        markNotificationRead: (id) => useAppStore.setState(s => ({ notifications: s.notifications.map(n => (n.id === id ? { ...n, isRead: true } : n)) })),
        markAllNotificationsRead: () => useAppStore.setState(s => ({ notifications: s.notifications.map(n => ({ ...n, isRead: true })) })),
        // Nothing is saved for the sample account.
        updateProfile: async () => {},
        setOnboardingFlag: async () => {},
        savePhoneVerified: async () => {},
        _syncCreatorProfile: () => {},
    });
    // For looking at other states from the console: __nbPreview.appStore.setState({ ... }).
    window.__nbPreview = { appStore: useAppStore };
};
