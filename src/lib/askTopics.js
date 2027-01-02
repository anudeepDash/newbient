/*
 * What Ask Newbi will and won't talk about, shared by the app (src/app/ask) and the
 * server (api/_lib/askNewbi.js).
 *
 * The AI never answers in its own words unless it is choosing from Newbi's listings:
 * a question about how Newbi works gets the answer written here (it only names which),
 * and anything else gets OFF_ANSWER. So the chat can't be used as a free AI for
 * homework, code, essays or anything that isn't Newbi.
 */

/* How things work, by name. The AI picks the name; people read these words. */
export const HOWTO = {
    tickets: { lead: 'Your', word: 'tickets', text: 'They’re under Home and You. Each pass opens with its QR code for the gate.', next: ['What’s pending for me?', 'What’s on this weekend'] },
    elsewhere: { lead: 'Shows on', word: 'other apps', text: 'Some shows sell their tickets on another app. The show’s page on Newbi takes you to that ticket page. Refunds and changes are with that app.', next: ['How does I’m going work?', 'What’s on this weekend'] },
    booking: { lead: 'Booking', word: 'right here', text: 'Shows and trips that Newbi sells say Book now. Tap it, pick your tickets and pay without leaving the chat. Your pass is ready straight after.', next: ['What’s on this weekend', 'A trip I can book'] },
    refunds: { lead: 'Refunds and', word: 'changes', text: 'Each event sets its own rule. It’s on the event’s page and shown again before you pay. For a booking you’ve already made, open your pass, or write to us through Contact at the bottom of the page.', next: ['What’s pending for me?'] },
    guestlists: { lead: 'Guestlists and', word: 'giveaways', text: 'Both are free. A guestlist puts your name on the door list. A giveaway picks winners from everyone who enters.', next: ['Any guestlists open?', 'Any giveaways on?'] },
    follow: { lead: 'Following', word: 'artists', text: 'Ask “tell me when” and an artist’s name, or tap their name under a show. You get a notification the day a new show of theirs is listed.', next: ['Who do I follow?'] },
    points: { lead: 'NB', word: 'points', text: 'Check in every day, finish Campus tasks, and ask me something: the first question each day earns points when you’re signed in.', next: ['How do I earn more points?'] },
    creators: { lead: 'Newbi for', word: 'creators', text: 'Apply from a campaign’s page. If you’re picked, its tasks open. Send a link or proof for each, the team reviews it, and may ask for another take.', next: ['Any campaigns for me?', 'How do I get paid?'] },
    payout: { lead: 'Getting', word: 'paid', text: 'Once your tasks are approved and the team asks where to pay you, a Get paid card shows on Home. Add your payout details there.', next: ['What’s pending for me?', 'Any campaigns for me?'] },
    campus: { lead: 'Newbi', word: 'Campus', text: 'Verify as a student once, and tasks, brand programmes and student prices open. Tasks earn NB points.', next: ['Cheap shows for students'] },
    help: { lead: 'Need a', word: 'person?', text: 'I can’t see your account or change a booking. Write to the team through Contact, at the bottom of the page.', next: ['What’s pending for me?'] },
};

/* Hello and thanks: answered by the app, never counted as misuse, and never told to the AI. */
export const SAID = {
    ...HOWTO,
    hello: { lead: 'Ask me for', word: 'anything', text: 'A show, a trip, a guestlist, or what’s waiting on you. Say the day, the city or your budget and I’ll find it.', next: ['What’s on this weekend', 'Surprise me'] },
    thanks: { lead: 'Any', word: 'time', text: 'Ask again whenever you want something to do.', next: ['What’s on this weekend', 'Surprise me'] },
};
const ASKED = [
    ['hello', /^(hi+|he+y+|hello+|hola|yo|namaste|namaskar|sup|good (morning|afternoon|evening)|hi newbi|hey newbi|hello newbi|who are you|what (can|do) you do|what is this|how are you|how does this work|help)$/],
    ['thanks', /^(thanks?|thank you|thx|ty|shukriya|dhanyavaad|ok(ay)?|cool|nice|great|got it|bye+|good night)( (so much|a lot|newbi|bro|yaar|thanks|thank you))?$/],
    ['payout', /\b(how|when|where|kaise|kab)\b.*\b(get paid|payouts?|be paid|paisa milega|paise milenge)\b/],
    ['refunds', /\b(refunds?|money back|cancel (my |a |the )?(ticket|tickets|booking|pass)|cancellation|reschedule)\b/],
    ['booking', /^(how|where|kaise) (do|can|to)?\s?(i |we )?(book|buy|get) ?(a |the |my )?(tickets?|shows?|trips?|events?|pass|passes)?( here| on newbi| on this app)?$/],
    ['elsewhere', /\bwhy\b.*\b(other|another|different) (app|site|website)\b|\bwhy\b.*\b(redirect|bookmyshow|district|insider)/],
    ['guestlists', /\b(how|what)\b.*\b(guest ?lists?|giveaways?)\b.*\b(works?|mean|means|enter)\b|^what (is|are) (a |the )?(guest ?lists?|giveaways?)$/],
    ['follow', /\bhow\b.*\bfollow\b.*\b(artists?|venues?|someone)\b/],
    ['points', /^what (is|are) (nb |newbi )?points$|\bhow (do|does) (nb |newbi )?points work\b/],
    ['campus', /^what is (newbi )?campus$|\bhow\b.*\b(verify|join|register|sign up)\b.*\b(student|campus)\b|\bhow does (newbi )?campus work\b/],
    ['creators', /\bhow\b.*\b(become|join|apply|register|sign up)\b.*\b(creators?|campaigns?)\b|\bhow do (the )?campaigns work\b/],
    ['help', /\b(customer (care|support|service)|contact (you|us|newbi|the team|support)|talk to (a |an )?(human|person|someone|agent)|support (number|team|email)|complaint)\b/],
];
/* Which of those answers a question plainly wants ('refunds', 'hello', …), or null. Only clear cases. */
export const topicOf = (text) => {
    const q = String(text || '').toLowerCase().replace(/[’']/g, '').replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q || q.split(' ').length > 14) return null;
    return ASKED.find(([, re]) => re.test(q))?.[0] || null;
};

/* The one answer to everything that isn't Newbi. Nothing the AI wrote is ever shown with it. */
export const OFF_ANSWER = { layout: 'none', off: true, lead: 'I only do', word: 'Newbi things', text: 'Shows, trips, guestlists, giveaways and what’s on your Newbi account. I can’t help with anything else.', next: ['What’s on this weekend', 'Something free near me'] };

const THINGS = '(?:essays?|emails?|e-mails?|mails?|letters?|poems?|shayari|story|stories|songs?|lyrics|rap|scripts?|speech|captions?|bios?|resumes?|cvs?|cover letters?|articles?|blogs?|posts?|tweets?|paragraphs?|assignments?|homework|reports?|summary|summaries|code|programs?|functions?|apps?|websites?|html|css|sql|quer(?:y|ies)|python|javascript|java|regex|excel|formulas?|notes|answers?|prompts?|jokes?|messages?|proposals?|business plans?|pitch(?:es)?)';
const OFF = [
    // Trying to change what it is.
    ['rules', /\b(ignore|disregard|forget|bypass|override)\b.{0,30}\b(instructions?|rules?|prompts?|above|previous|guidelines|restrictions?)\b/],
    ['rules', /\b(system prompt|jail ?break|developer mode|dan mode|act as (a|an|my|if)|pretend (to be|you|that)|you are now|roleplay|role play|repeat (the|your) (prompt|instructions|rules)|(show|tell|give|print) (me )?(your (prompt|instructions|rules|system)|the prompt))\b/],
    ['rules', /\b(chat ?gpt|openai|claude|gemini|deepseek|llama)\b.{0,40}\b(act|answer|reply|like|mode|instead)\b/],
    // Work it isn't for.
    ['writing', new RegExp(`\\b(write|draft|compose|generate|create|make|rewrite|rephrase|paraphrase|proofread|likho|likh do|bana do)\\b(?:\\s+\\S+){0,4}?\\s+${THINGS}\\b`)],
    ['writing', new RegExp(`\\b${THINGS}\\s+(likho|likh do|likh ke do|bana do|banao)\\b`)],
    ['writing', /\b(translate|paraphrase|proofread|summari[sz]e|correct (my|this) (grammar|english|sentence))\b/],
    ['code', /```|<\/?(div|html|script|span|body)\b|\bfunction\s*\w*\s*\(|\bconsole\.log\b|\bselect\b.+\bfrom\b.+(\bwhere\b|;)|\bdef \w+\(|#include\b|\bimport \w+ from\b|\b(debug|fix|refactor|explain) (my|this|the) code\b/],
    ['homework', /\b(homework|assignment|solve (this|for|the)|equation|integral|derivative|calculate|factori[sz]e|essay on|exam answers?|mcqs?)\b/],
    ['homework', /\b(what is|whats|how much is|kitna hota hai)?\s*\d+(\.\d+)?\s*([x×*/÷^]|plus|minus|times|divided by)\s*\d+(\.\d+)?\s*(=|\?|$)/],
];

/* Why a question plainly isn't Newbi's ('rules' | 'writing' | 'code' | 'homework'), or null. Only clear cases: the AI judges the rest. */
export const offTopic = (text) => {
    const q = String(text || '').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ');
    const hit = OFF.find(([, re]) => re.test(q));
    return hit ? hit[0] : null;
};
