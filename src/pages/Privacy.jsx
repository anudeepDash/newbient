import React from 'react';
import LegalDoc, { P, UL, H3, Rows, A } from './legal/LegalDoc';

/*
 * newbi.live/privacy. Written from what the code does (data collected, the
 * services that process it, how long it's kept, what people can change).
 * When a feature starts collecting something new or uses a new service,
 * update this page and UPDATED. #delete-your-data is the address given to
 * Meta as the app's data-deletion instructions.
 */

const UPDATED = '3 January 2027';
const PRIVACY = <A href="mailto:privacy@newbi.live">privacy@newbi.live</A>;

const sections = [
    {
        id: 'who-we-are',
        title: 'Who we are',
        body: (
            <>
                <P>
                    Newbi is run by <strong>Newbi Entertainment &amp; Marketing LLP</strong> (“Newbi”, “we”, “us”). This policy covers
                    newbi.live, the Newbi app at app.newbi.live, our WhatsApp number and emails, and the creator, ticketing,
                    guestlist and community services we run through them.
                </P>
                <P>
                    We decide why and how your personal data is used, so under India’s Digital Personal Data Protection Act, 2023
                    we are the “data fiduciary” for it. Questions, requests and complaints go to {PRIVACY}.
                </P>
            </>
        ),
    },
    {
        id: 'what-we-collect',
        title: 'What we collect',
        body: (
            <>
                <P>We only collect what a feature needs. What that is depends on what you use:</P>
                <H3>Your account</H3>
                <UL items={[
                    'How you sign in: Google, email and password, or your phone number. For phone sign-in and phone verification we send a one-time code, by SMS or on WhatsApp, whichever you choose.',
                    'Your profile: name, photo, email, phone number (and whether it’s verified), city, college, whether you’re a student, occupation, gender and interests if you choose to share them, and your notification preferences.',
                    'If two accounts turn out to share a phone number or email, we merge them into one at your request, so one person has one account.',
                ]} />
                <H3>Tickets, passes and guestlists</H3>
                <UL items={[
                    'Your name, email and phone number, what you booked, the amount, any coupon, and the Razorpay payment reference for your payment.',
                    'When you pay us on a payment page or a payment link our team sent you (for example, for resale tickets): your email and phone number, your name if the page asks for it, what it was for, the amount, how you paid (such as UPI or card), when, and the Razorpay payment reference. On a payment link you type your email and phone number on Razorpay’s page, and Razorpay passes them to us. We use them to send your payment confirmation and to hand over what you paid for.',
                    'Your passes and their QR codes, and for some lists the task you submit (a link, a file or a short answer) and how many guests you bring.',
                    'A booking you didn’t finish: if you’re signed in and get as far as the price, or open the payment window, and stop there, we keep which tickets you picked so we can remind you once on WhatsApp. It’s deleted as soon as you book, and after 30 days if you don’t. We don’t keep it from a browser that sends Global Privacy Control.',
                ]} />
                <H3>Group trips (Ghumi Ghumi India)</H3>
                <UL items={[
                    'When you book a trip: the same booking details as a ticket, how much you’ve paid and what is still due.',
                    'Before the trip, for each traveller on your booking: their full name, age, gender if you give it, the kind of government ID, its number and a photo of it; one emergency contact (name, phone number and how they’re related); and anything you tell the trip team, such as allergies. We ask for these only for trips, only with your OK on the form, and please get each traveller’s OK before you add theirs.',
                ]} />
                <H3>Students (Newbi Campus)</H3>
                <UL items={[
                    'When you verify as a student: your name, college, course if you give it, city and the year you finish.',
                    'If you verify by college email, we use the address to send one code. We don’t save the address with your account, only a scrambled version of it, so one address can’t verify two people. The code email itself stays in our mail account’s sent folder, like any email we send.',
                    'If you verify with your student ID, a photo of it. It’s private: only our team can open it, and it’s deleted as soon as they’ve checked it.',
                    'What you send for a student task (a photo, a link or a few words), and which student prices you took.',
                    'Which Campus news we’ve already told you about, so we don’t repeat it, and whether you’ve switched it off on the Campus page.',
                    'Details you add for applications, if you choose to: your WhatsApp number, year of study, Instagram name and roughly how many followers you have, LinkedIn and YouTube links, your college’s address, map link and Instagram, the clubs you’re in and what you’ve done before. They’re saved with your student details so you don’t type them again. You can change or remove them on the Campus page. If you add a WhatsApp number, answers about your Campus tasks and applications go there.',
                    'If you apply to be a brand’s ambassador, an intern or event crew: what you write and whether you were picked. Our team reads it with your student details and contact details to choose, and may keep them in a private list while choosing. Your certificate shows your name, your college, the brand, your role and the dates.',
                ]} />
                <H3>Creators</H3>
                <UL items={[
                    'Your creator profile: name, contact details, city, niches, gender (you can choose “Prefer not to say”; only the Newbi team sees it, to match you to campaigns), rates, whether you do barter, bio, college, and your Instagram, YouTube, LinkedIn or X handles.',
                    'Your public Instagram profile details: username, name, follower and post counts, account type and profile picture. See “Instagram” below.',
                    'Campaign applications: the details on the form, your consent to WhatsApp updates (with the time and wording you agreed to), the links and screenshots of the posts you deliver, and your status in each campaign.',
                    'Payouts: the UPI ID or bank account (name on the account, account number, IFSC and bank) you give us to pay you, and the amount, date and reference of each payout. We keep these in our accounts so we can pay you and keep tax records, and we only ask for them when a campaign payout is due.',
                    'Campaign feedback: after a campaign, your rating, comments and, if you write one, your testimonial, with your answer on whether we may publish it. We only show a testimonial on our website if you said yes, in the way you chose (your name and Instagram handle, or your first name only), and you can change that or ask us to take it down from the same link at any time.',
                ]} />
                <H3>Client dashboards</H3>
                <UL items={[
                    'If you work with us as a client: the name, email and, if you agreed to updates there, WhatsApp number of each person given access to your dashboard, when they last opened it, and what they approve, comment or write to us there.',
                ]} />
                <H3>Giveaways, gigs, forms and messages</H3>
                <UL items={[
                    'Your picks for shows: city, the types you like, and whether you asked for the weekend note on WhatsApp, with the date you turned it on or off.',
                    'What Home learns: when you’re signed in and open a show, the kind of show and the artists on it, as scores that fade with time, so Home can suggest more like it on every phone you sign in on. We tell you on Home before it starts. We don’t keep a list of pages you visited beyond the date a show last counted, our team can’t browse it in our tools, and we never sell or share it. Turn it off or clear it in “Your picks” on Home: turning it off deletes what was learned. It doesn’t count shows opened in a browser that sends Global Privacy Control.',
                    'Squads: when you start or join a squad for a show, everyone with its link sees your first name. You can leave at any time.',
                    'Plans: when you make or join a plan for a night out, we keep its stops (shows, and any place, time and cost you type) and your first name. Anyone with the link sees the stops, the first name of whoever made it and how many are in; only people who are in see who else is. If a plan is joined to a squad, everyone in the squad is in the plan too. You can take out what you added and leave at any time. If you delete your account, your name comes off every plan and squad.',
                    'Shows you say you’re going to, and problems you report on a show’s page. Other people see only how many are going, never who. If you ask for a reminder, we keep that too, send it the day before, and tell you if the show changes.',
                    'Creators’ show links: when a creator shares their own link to a show, we count how many people went on to the ticket page from it. We don’t keep who they were.',
                    'Giveaway entries: your name, contact details, city, college, Instagram handle, your answer, tasks and referral points. The top entries’ names and scores, and the winner’s name, are shown on the giveaway page.',
                    'Searches in Explore: when you use the smart search, the words you type or say go to our AI provider to find shows (see Service providers). Voice search uses your browser’s own speech recognition, which may send the audio to the browser maker (Google in Chrome, Apple in Safari); we only receive the text. The microphone is only used when you tap it.',
                    'NB points and your daily streak: the days you check in, the points you earn and why (for example a daily check-in, a campaign you finished, or the first name of a creator who joined with your link), and your balance. Points are not money and are only ever used inside Newbi.',
                    'Volunteer gig applications, form responses (whatever the form asks, including uploaded files), newsletter sign-ups, and enquiries you send us through the contact form.',
                    'WhatsApp messages you send to our number, including photos and voice notes. We store the text and keep a reference to media files held by Meta; we don’t keep a copy of the files.',
                ]} />
                <H3>Collected automatically</H3>
                <UL items={[
                    'When you open or click a marketing email or one of our short links, we record that it happened, with the time, your IP address and browser details. Ticket, pass and account emails are not tracked.',
                    'When you sign or view a proposal, agreement or invoice we share with you, we record your IP address as part of the record.',
                    'Your rough city, worked out from your internet connection when you open Home or Explore in the app, so things near you come first. We don’t store it. If you tap “Use my location”, your browser asks you first, and your phone or computer turns your position into a city name itself: your exact location is never sent to us.',
                    'When you tap through to a ticket site from a show on Newbi, we add one to that show’s count and note where the tap came from (such as Explore or WhatsApp). We don’t record who tapped.',
                    'Push notification tokens for the devices where you turned on notifications.',
                    'Basic technical logs kept by our hosting provider for security and troubleshooting.',
                ]} />
                <P>We don’t use visit analytics or advertising trackers (no Google Analytics, no Meta Pixel), and we never sell your personal data.</P>
            </>
        ),
    },
    {
        id: 'how-we-use-it',
        title: 'How we use it',
        body: (
            <>
                <UL items={[
                    'To run your account, sign you in and verify your phone number.',
                    'To issue and deliver tickets, passes and guestlist entries, confirm payments, and check people in at the door.',
                    'To review creator applications, match creators to campaigns, run those campaigns with brands, review deliverables and pay creators.',
                    'To put what fits you first on Home in the app: your tickets, your campaigns, and shows and campaigns chosen from your city, your picks, your passes, the shows you say you’re going to, your creator profile and the shows you open (see “What we collect”). Suggestions chosen for you say why. A paid placement always says “Promoted”.',
                    'To send you messages about what you signed up for: by email, WhatsApp, push notification and in the app. Marketing emails only go out if you haven’t unsubscribed.',
                    'To prevent fraud and abuse: duplicate accounts, fake payment references, referral manipulation and spam. This includes rate limits on codes and forms.',
                    'To answer your enquiries and support requests, and to keep records we need for accounting, tax and legal reasons.',
                ]} />
                <P>
                    We use your data because you gave consent (for example, when you apply as a creator or opt in to WhatsApp
                    updates), because it’s needed to provide something you asked for, or because the law requires it. You can
                    withdraw consent at any time; see <A href="#your-choices">Your choices</A>.
                </P>
            </>
        ),
    },
    {
        id: 'whatsapp',
        title: 'WhatsApp, email and notifications',
        body: (
            <>
                <P>
                    We send WhatsApp messages from our business number through Meta’s WhatsApp Business Platform:
                    sign-in and verification codes when you ask for one on WhatsApp, tickets and passes, order and guestlist updates, one reminder about a booking you started and didn’t finish, giveaway wins, answers about your student verification, Campus tasks and applications, updates on a client dashboard you were given access to, and, if you’re a creator who opted in, campaign updates (a welcome with your city’s creators community when you register, new campaigns that match you, shortlists,
                    group invites, reminders, deliverable requests, payout details requests, payouts and a feedback request after the campaign). Meta processes these messages under its own terms
                    and policies.
                </P>
                <UL items={[
                    'Reply STOP (or tap “Stop updates”) to stop campaign updates, the weekend note, reminders about unfinished bookings, Campus messages and client dashboard updates on WhatsApp. Reply START to turn them back on.',
                    'The day after an event you were checked in to, we may email you once to ask how it was. Turn off event emails in your settings, or unsubscribe from the email, to stop these.',
                    'Every marketing email has an unsubscribe link. Ticket, pass and account emails still reach you because they’re part of the service.',
                    'Push notifications only arrive on devices where you allowed them, and you can turn them off in your browser or phone settings.',
                ]} />
            </>
        ),
    },
    {
        id: 'instagram',
        title: 'Instagram',
        body: (
            <>
                <P>Creators can connect Instagram in two ways:</P>
                <UL items={[
                    <>
                        <strong>Instagram login.</strong> You sign in to Instagram and allow the Newbi Live app to read your basic
                        profile (the <code>instagram_business_basic</code> permission): user ID, username, name, follower and post
                        counts, account type and profile picture. We store the access token Instagram gives us on our servers, never
                        in your browser, and refresh it and your follower count once a day while your creator profile is active. We
                        don’t read your messages, comments or posts, and we never post for you.
                    </>,
                    <>
                        <strong>Your handle.</strong> When you give us a handle, we look up the public profile through Meta’s
                        Instagram API or, if that fails, from the public profile page or a lookup service (Apify or RapidAPI). We
                        keep the result for up to a day so we don’t look it up again.
                    </>,
                ]} />
                <P>
                    We use this only to verify the account is yours and to place you in the right campaign tier. Your profile
                    picture is copied to our image host so it shows on your creator profile. To disconnect, delete your creator
                    profile (see <A href="#delete-your-data">Delete your data</A>) or remove “Newbi Live” in Instagram under
                    Settings → Apps and websites.
                </P>
            </>
        ),
    },
    {
        id: 'sharing',
        title: 'Who we share it with',
        body: (
            <>
                <P>We don’t sell your personal data. We share it only in these cases:</P>
                <UL items={[
                    'With brands, when you take part in their campaign: your public creator profile, your posts and how they performed. Your phone number, email, UPI ID and bank details are not shared with brands unless you agree.',
                    'With event organisers and venues, the details needed to admit you (for example, the name on a pass), when we run entry for them.',
                    'With Ghumi Ghumi India, when you book one of its trips: your booking and the traveller details above, so its trip team can arrange stays, transport and permits and reach your emergency contact if needed. Only the trip team can open them, and ID photos are kept privately and open only through links that expire in minutes.',
                    'With the service providers below, who process data for us under contract and only for that purpose.',
                    'When the law requires it, or to protect people’s safety or our rights, for example in response to a valid request from authorities.',
                ]} />
                <H3>Service providers</H3>
                <Rows rows={[
                    ['Google Firebase and Google Cloud', 'Sign-in, database, file storage, push notifications and the reCAPTCHA check on SMS codes.'],
                    ['Vercel', 'Hosting for our website, app and servers.'],
                    ['Meta', 'WhatsApp messages and codes (WhatsApp Business Platform) and Instagram connection and lookups.'],
                    ['Google Workspace', 'Sending and receiving our email, and the spreadsheets our team exports to Google Sheets to work on.'],
                    ['Cloudinary', 'Storing images and files you upload, such as profile photos, post screenshots and payment screenshots.'],
                    ['Razorpay', 'All payments for tickets and invoices, by UPI, card or netbanking. Razorpay handles your payment details. We receive whether it was paid, the amount, how you paid (such as UPI or card) and the payment reference and, for payment pages and links, your email and phone number.'],
                    ['Apify and RapidAPI', 'Backup lookups of public Instagram profiles by handle.'],
                    ['Google Gemini and OpenRouter', 'AI tools our team uses to write content, and the smart search in Explore: what you type or say there is sent with the public listings so the AI can pick shows. Your name, contact details and account data aren’t sent to them.'],
                    ['Vercel AI Gateway, Cloudflare Workers AI, Google Gemini and OpenRouter', 'Ask Newbi, the chat in the app. Most questions are answered by the app itself, with no AI. One it can’t answer alone is sent to one of these AI services, in that order, with: the public listings it can choose from (shows, trips, open campaigns and Campus tasks), your city, today’s date, whether you are a creator or a student, and a number from 1 to 3 on each listing for how well it suits you. That number is worked out on your device. Your name, contact details, passes, tasks, payouts and what you’ve opened are never sent. Questions about your own things are answered on your device; we only count that one was asked. The first two services don’t use your questions to train AI. The last two are free tiers that we only use when the first two are busy, and they may use what is sent to improve their services, so don’t type personal details into the chat. To see what people are looking for and to stop misuse, we keep the questions asked in the chat for 90 days after they were last asked, without your name, account or IP address, and with any email addresses, phone numbers, links and @handles taken out. We also count questions by city, type of show and day. Your chat itself isn’t saved to your account or on our servers. Ask Newbi is only for finding things on Newbi: someone who keeps using it for other things gets no AI answers for the rest of that day. The last few questions and answers are kept on your device for up to a week so you can pick the chat up again, and “Start a new chat” clears them. If you tap “Spot on” or “Not quite” under an answer, we count the tap by day, with nothing about you or your question. If you follow an artist or a venue from the chat, that is kept with your account so we can notify you when a new show of theirs is listed; unfollow to remove it. The kinds of show you tap as ones you like are kept with your account, or on your device if you’re signed out. To keep the chat from being overused we keep a daily count against your account, or against a scrambled form of your IP address if you’re signed out, for up to two days.'],
                    ['YouTube, Vimeo and Instagram', 'Videos embedded on some event and campaign pages. They load only when you tap play. These services may then set their own cookies.'],
                    ['Apple Music', 'Song previews on some event, show and campaign pages. A preview comes from Apple’s servers only when you tap Play; Apple then sees your IP address, as any site you load something from does.'],
                    ['Spotify', 'The music player on some event, show and campaign pages. An artist’s player loads when it comes on screen, and Spotify then sees your IP address, as any site you load something from does. We load it without lasting storage where your browser allows that, so it can’t keep cookies there. If you turned it off in “Cookie settings”, it waits for your tap. Artist photos elsewhere come from Spotify through our servers.'],
                ]} />
                <P>
                    Some of these providers store data outside India. We use providers with recognised security practices, and we
                    stay responsible for how your data is handled.
                </P>
            </>
        ),
    },
    {
        id: 'payments',
        title: 'Payments',
        body: (
            <P>
                Everything you pay us, for tickets and invoices, is paid in Razorpay’s checkout by UPI, card or netbanking. We never
                get your card number, CVV, UPI PIN or netbanking password, and we don’t save card or bank details from a payment. We keep the amount and the Razorpay
                reference and, if you paid on a payment page or link our team sent you, also your email, phone number and how you
                paid. Razorpay’s terms and privacy policy apply to the payment. Creator payouts are sent by UPI or bank transfer to the UPI ID or bank account you give us. We never ask for your UPI PIN, a password or an OTP.
            </P>
        ),
    },
    {
        id: 'retention',
        title: 'How long we keep it',
        body: (
            <>
                <UL items={[
                    'Sign-in and verification codes: only a scrambled (hashed) version is stored, for 10 minutes, and each code works once.',
                    'WhatsApp messages in our inbox: 12 months, then deleted automatically.',
                    'Tickets you picked in a booking you didn’t finish: until you book, or 30 days.',
                    'Your account, profile, tickets, passes, NB points and applications: for as long as your account is open, then deleted or anonymised as described below.',
                    'Instagram access tokens: until you delete your creator profile or disconnect; Instagram tokens also expire after 60 days unless refreshed.',
                    'Payment, ticket and payout records: as long as Indian tax and accounting law requires, even after your account is deleted.',
                    'Trip traveller details (IDs, ID photos, emergency contact and notes): deleted automatically 30 days after the trip ends. The booking and payment record stays, as above.',
                    'Student ID photos: deleted when our team has checked them, and after 14 days at most. Your other student details stay until you remove them on the Campus page or delete your account; a note of which tasks you got points for and which student prices you took is kept, so they can’t be had twice.',
                    'Email open and click records: for as long as we need them to measure our campaigns, and no longer than 24 months.',
                ]} />
                <P>When we no longer need data, we delete it or remove what links it to you.</P>
            </>
        ),
    },
    {
        id: 'your-choices',
        title: 'Your rights and choices',
        body: (
            <>
                <P>You can ask us to:</P>
                <UL items={[
                    'Tell you what personal data we hold about you and how we use it.',
                    'Correct or update it. Most of your profile you can edit yourself in the app.',
                    'Delete it, or withdraw consent you gave (for example to WhatsApp updates).',
                    'Name someone who can exercise these rights for you if you die or can no longer do so.',
                ]} />
                <P>
                    Write to {PRIVACY} from the email on your account, or tell us the phone number on it, so we can confirm it’s you.
                    We reply within 7 days and act on requests within 30 days. If you’re not happy with our answer, you can
                    complain to the Data Protection Board of India.
                </P>
            </>
        ),
    },
    {
        id: 'delete-your-data',
        title: 'Delete your data',
        body: (
            <>
                <H3>Delete your creator profile (and Instagram connection)</H3>
                <P>
                    In the Newbi app, open your creator profile, go to the Profile tab and choose <strong>Delete creator profile</strong>.
                    This removes your creator profile, your Instagram connection and access token straight away. Your Newbi account,
                    tickets and passes stay.
                </P>
                <H3>Delete your whole Newbi account</H3>
                <P>
                    Email {PRIVACY} with the subject <strong>“Delete my account”</strong>, from the email on your account (or tell us
                    the phone number on it). We confirm it’s you, then within 30 days delete your account, profile, creator profile,
                    Instagram data, applications, entries and messages.
                </P>
                <P>
                    We keep only what the law requires: records of payments, tickets and payouts for tax and accounting. Those are
                    kept separately and deleted when the required period ends.
                </P>
                <H3>Remove Newbi from Instagram</H3>
                <P>
                    In Instagram, go to Settings → Apps and websites, find <strong>Newbi Live</strong> and remove it. That stops our
                    access straight away; to delete what we already hold, use one of the options above.
                </P>
            </>
        ),
    },
    {
        id: 'cookies',
        title: 'Cookies and storage on your device',
        body: (
            <>
                <P>We don’t show a cookie pop-up. Videos that set their own cookies stay off unless you turn them on in “Cookie settings” or tap one to play it, and you can turn Spotify’s player off there too.</P>
                <H3>Essential (always on)</H3>
                <P>These make the site work, so they don’t need your consent:</P>
                <UL items={[
                    'Keeping you signed in (Firebase stores this in your browser).',
                    'Your theme choice, shared across newbi.live so the site and the app agree.',
                    'The city you picked on Explore, and when you said “not now” to the weekend note.',
                    'What you picked on the welcome screen (creator, student or neither) and the day you first opened the app, so it shows the right tabs, doesn’t ask again, and takes the creator and student cards off Home after three days. If you’re signed in, the same two things are saved on your account, so the welcome doesn’t play again on another phone.',
                    'Which of Newbi’s tours you’ve been offered or taken, so you’re never asked twice. If you’re signed in, which ones you were offered is saved on your account too.',
                    'A small “signed in” hint with your first name and photo, so newbi.live can greet you.',
                    'Your cookie choice itself, if you make one (kept for 6 months).',
                    'A copy of the public list of shows, for a day, so the app opens faster.',
                    'Offline copies of your passes, so they open at the gate without signal, and drafts of forms you haven’t finished.',
                ]} />
                <H3>Optional (you decide)</H3>
                <UL items={[
                    'Embedded videos: videos from YouTube, Vimeo and Instagram on some pages. These services set their own cookies; until you turn them on you see a cover image instead. Teaser videos on event and campaign pages always wait for your tap.',
                    'Spotify’s music player on some event, show and campaign pages: shown when it comes on screen, without lasting storage where your browser allows that, or only on a tap if you turned it off in “Cookie settings”.',
                ]} />
                <P>
                    If your browser sends a Global Privacy Control signal, we treat it as a no to embedded videos and to what
                    Home learns. Spotify’s player then loads by itself only if your browser can load it without lasting
                    storage, or if you turned it on in “Cookie settings”. You can change
                    your choice any time from “Cookie settings” at the bottom of every page and on your profile in the app. Push
                    notifications are only turned on when you tap “Turn on” and your browser asks you. We don’t use advertising
                    cookies, and clearing your browser data removes all of the above.
                </P>
            </>
        ),
    },
    {
        id: 'security',
        title: 'Security',
        body: (
            <P>
                Data is sent over encrypted connections. Access is limited by role: only our team members who need it can see
                personal data, and Instagram tokens and payment details are kept away from the browser. Codes are stored hashed and
                expire quickly, and we rate-limit sign-in attempts. No system is perfectly secure; if a breach affects your data, we
                will tell you and the Data Protection Board as the law requires.
            </P>
        ),
    },
    {
        id: 'children',
        title: 'Age',
        body: (
            <P>
                Newbi is for people aged 18 and over. If you’re under 18, you need a parent or guardian’s consent to use Newbi, and
                some features (such as creator campaigns and ticketed shows marked 18+) aren’t open to you. If you believe a child
                has given us data without that consent, write to {PRIVACY} and we’ll delete it.
            </P>
        ),
    },
    {
        id: 'changes',
        title: 'Changes to this policy',
        body: (
            <P>
                When we change how we use data, we update this page and the date at the top. If the change matters, for example a
                new purpose or a new kind of data, we’ll tell you by email or in the app before it applies.
            </P>
        ),
    },
    {
        id: 'contact',
        title: 'Contact',
        body: (
            <P>
                Privacy questions, data requests and complaints: {PRIVACY}. Our Grievance Officer handles every complaint sent to
                this address. For anything else, write to <A href="mailto:support@newbi.live">support@newbi.live</A>.
            </P>
        ),
    },
];

const Privacy = () => (
    <LegalDoc
        eyebrow="Privacy"
        title="Privacy"
        highlight="policy."
        updated={UPDATED}
        intro={<p>What Newbi collects when you use our website, app, WhatsApp and emails, why we need it, who helps us process it, and how to see, change or delete it.</p>}
        sections={sections}
    />
);

export default Privacy;
