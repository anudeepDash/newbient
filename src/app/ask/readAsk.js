import { ALL_CITIES, cityLabelOf } from '../../lib/cityGeo.js';
import { TYPE_WORDS, typesIn } from '../../lib/showListings.js';

/*
 * What a question to Ask Newbi is asking for, read on the phone before anything is
 * sent: which days, which city, what budget, what kind of thing, and whether it is
 * about the person's own things. It decides what goes on the short list the AI
 * chooses from (./shortlist), and it is all there is when the AI can't answer
 * (./localAnswer). Pure, so it can be tested.
 *
 *   readAsk('kuch loud this weekend under 1000 in pune')
 *   → { about: 'find', range: [Sat, Mon), rangeWords: 'this weekend', city: 'Pune',
 *       budget: 1000, free: false, people: null, time: null, wants: [], surprise: false,
 *       kinds: null, types: [], moods: ['loud'], plan: false, compare: false, words: ['loud'] }
 * about: 'find' (look something up), or one the phone answers itself: 'guide', 'brief', 'points',
 * 'knows', 'tune' (choosing what they like), 'follow' (being told when an artist or venue announces), and 'squads' and 'going' (how those two work).
 */

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/* The Saturday and Sunday coming (today counts, if it is one of them). */
const weekend = (today) => {
    const dow = today.getDay();
    const sat = dow === 0 ? addDays(today, -1) : addDays(today, 6 - dow);
    return [dow === 0 ? today : sat, addDays(sat, 2)];
};

/* → { range: [from, to), words } or null. The words are how the answer names the days. */
export const readDays = (text, now = new Date()) => {
    const q = ` ${String(text || '').toLowerCase()} `;
    const today = startOfDay(now);
    const has = (re) => re.test(q);
    if (has(/\b(next|agle|agla)\s+(weekend|wknd)\b/)) { const [, to] = weekend(today); return { range: [addDays(to, 5), addDays(to, 7)], words: 'next weekend' }; }
    if (has(/\b(weekend|wknd|sat(urday)?\s*(and|&|,|\/|-)\s*sun(day)?)\b/)) return { range: weekend(today), words: 'this weekend' };
    if (has(/\b(day after tomorrow|parso|parson)\b/)) return { range: [addDays(today, 2), addDays(today, 3)], words: 'the day after tomorrow' };
    if (has(/\b(tomorrow|tmrw|tmw|2moro)\b/) || has(/\bkal\b/)) return { range: [addDays(today, 1), addDays(today, 2)], words: 'tomorrow' };
    if (has(/\b(tonight|today|aaj|2nite|tonite|right now|abhi)\b/)) return { range: [today, addDays(today, 1)], words: has(/\b(tonight|2nite|tonite|raat)\b/) ? 'tonight' : 'today' };
    if (has(/\b(next|agle|agla)\s+(week|hafte|hafta)\b/)) { const [, to] = weekend(today); return { range: [to, addDays(to, 7)], words: 'next week' }; }
    if (has(/\b(this|is)\s+(week|hafte|hafta)\b/)) return { range: [today, weekend(today)[1]], words: 'this week' };
    if (has(/\b(next|agle|agla)\s+(month|mahine|mahina)\b/)) return { range: [new Date(today.getFullYear(), today.getMonth() + 1, 1), new Date(today.getFullYear(), today.getMonth() + 2, 1)], words: 'next month' };
    if (has(/\b(this|is)\s+(month|mahine|mahina)\b/)) return { range: [today, new Date(today.getFullYear(), today.getMonth() + 1, 1)], words: 'this month' };
    // "friday", "fri night", "next saturday": the next such day, today included.
    const day = DAYS.findIndex(d => new RegExp(`\\b(${d}|${d.slice(0, 3)}${d === 'tuesday' ? '|tues' : d === 'thursday' ? '|thu|thur|thurs' : ''})\\b`).test(q));
    if (day >= 0) {
        const ahead = (day - today.getDay() + 7) % 7;
        // "next saturday" said on a Saturday (or the day before) means the one after.
        const from = addDays(today, ahead + (has(new RegExp(`\\bnext\\s+${DAYS[day].slice(0, 3)}`)) && ahead <= 1 ? 7 : 0));
        return { range: [from, addDays(from, 1)], words: `on ${DAYS[day][0].toUpperCase()}${DAYS[day].slice(1)}` };
    }
    // "in february", "feb": that month, next year's when it has gone by.
    const month = MONTHS.findIndex(m => new RegExp(`\\b(${m}|${m.slice(0, 3)})\\b`).test(q) && m !== 'may');
    if (month >= 0) {
        const year = today.getFullYear() + (month < today.getMonth() ? 1 : 0);
        const from = new Date(year, month, 1);
        return { range: [from < today ? today : from, new Date(year, month + 1, 1)], words: `in ${MONTHS[month][0].toUpperCase()}${MONTHS[month].slice(1)}` };
    }
    return null;
};

const amount = (raw, k) => {
    const n = Number(String(raw).replace(/,/g, ''));
    return Number.isFinite(n) ? Math.round(n * (k ? 1000 : 1)) : null;
};

/* "under 1000", "₹500 tak", "2k ke andar", "below rs. 1,500" → rupees, or null. */
export const readBudget = (text) => {
    const q = String(text || '').toLowerCase();
    const num = '(?:₹|rs\\.?|inr)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k\\b)?';
    const before = q.match(new RegExp(`(?:under|below|less than|upto|up to|within|max(?:imum)?|budget(?: of| is)?|not more than|cheaper than)\\s*${num}`));
    if (before) return amount(before[1], before[2]);
    const after = q.match(new RegExp(`${num}\\s*(?:rupees|rs\\.?|bucks)?\\s*(?:tak|ke andar|se kam|or less|or under|max|budget|total|in all|altogether|for (?:all|everyone))`));
    if (after) return amount(after[1], after[2]);
    return null;
};

const OLD_NAMES = { bombay: 'Mumbai', bangalore: 'Bengaluru', blr: 'Bengaluru', ncr: 'Delhi', 'new delhi': 'Delhi', calcutta: 'Kolkata', madras: 'Chennai', hyd: 'Hyderabad', cochin: 'Kochi' };
/* A city named in the question ("in pune", "bangalore mein"), by its usual name; null when none is. */
export const readCity = (text, cities = ALL_CITIES) => {
    const known = new Map(cities.map(c => [String(c).toLowerCase(), c]));
    const words = String(text || '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    const spans = [...words.map((w, i) => (words[i + 1] ? `${w} ${words[i + 1]}` : null)).filter(Boolean), ...words];
    for (const span of spans) {
        if (span.length < 3) continue;
        const label = cityLabelOf(span);
        if (known.has(String(label).toLowerCase())) return known.get(String(label).toLowerCase());
        if (known.has(span)) return known.get(span);
    }
    const hit = spans.find(s => OLD_NAMES[s]);
    return hit ? OLD_NAMES[hit] : null;
};

/* Moods that aren't a type of show, and the words in a listing that carry them. */
export const MOODS = {
    loud: /rock|metal|techno|edm|hip.?hop|\brap\b|punk|bass|\bdj\b|rave|dance|party|club night|nightclub|punjabi|festival/i,
    chill: /acoustic|indie|jazz|sufi|ghazal|unplugged|open mic|lo-?fi|folk|classical|sundowner|poetry/i,
    dance: /party|\bdj\b|techno|house|bollywood|edm|club night|nightclub|dance|disco|punjabi|garba/i,
    funny: /comed|stand-?up|open mic|improv|roast/i,
    date: /jazz|acoustic|sufi|ghazal|indie|unplugged|theatre|play|sundowner|rooftop/i,
    family: /kids|family|theatre|play|circus|magic|carnival|fair|classical/i,
};
const MOOD_WORDS = [
    ['loud', /\b(loud|heavy|wild|crazy|bang(ing|er)?|energetic|high energy|dhamaal|dhamakedar|rave)\b/],
    ['chill', /\b(chill|calm|quiet|relax(ed|ing)?|laid.?back|cozy|cosy|sukoon|slow|easy|unwind|after work|solo|alone|akele)\b/],
    // An occasion says a mood too: a birthday wants a party, a team outing wants a laugh.
    ['dance', /\b(danc(e|ing)|party|parties|club(bing)?|nach(na)?|groove|birthday|bday|celebrat\w*|bachelor\w*|new year)\b/],
    ['funny', /\b(funny|laugh|hasna|hasi|comedy|stand.?up|team outing|office|colleagues|cheer (me )?up)\b/],
    ['date', /\b(date( night)?|romantic|anniversary|valentine\w*|with (my )?(gf|bf|girlfriend|boyfriend|partner|wife|husband))\b/],
    ['family', /\b(family|kids|parents|children|mom|dad)\b/],
];

const KIND_WORDS = [
    ['trips', /\b(trip|trips|getaway|trek|travel|vacation|holiday|ghum(ne|na)|road ?trip)\b/],
    ['guestlist', /\b(guest ?lists?)\b/],
    ['giveaway', /\b(giveaway|giveaways|win (a |free )?(pass|passes|ticket|tickets)|contest|lucky draw)\b/],
    ['campaign', /\b(campaign|campaigns|collab|collabs|collaboration|brand deal|brand deals|barter|paid work|promotion work|creator work|gigs? for creators)\b/],
    ['campus', /\b(campus|college|student|students|ambassador|internship|nb points)\b/],
];

// Words that say nothing about which show.
const FILLER = new Set(['the', 'and', 'for', 'with', 'this', 'that', 'some', 'something', 'anything', 'show', 'shows', 'near', 'any', 'want', 'looking', 'what', 'whats', 'which', 'where',
    'when', 'under', 'below', 'weekend', 'today', 'tonight', 'tomorrow', 'free', 'night', 'week', 'next', 'month', 'friends', 'good', 'best', 'event', 'events', 'find', 'give', 'tell', 'about',
    'there', 'have', 'you', 'can', 'please', 'plan', 'compare', 'more', 'only', 'from', 'are', 'how', 'happening', 'going', 'things', 'thing', 'stuff', 'around', 'city', 'ticket', 'tickets',
    'time', 'does', 'open', 'gates', 'much', 'many', 'people', 'surprise', 'pick', 'different', 'ones', 'birthday', 'tell', 'details', 'start', 'starts', 'who', 'playing',
    'kuch', 'mein', 'koi', 'hai', 'chahiye', 'wala', 'wali', 'aaj', 'kal', 'kya', 'kahan', 'batao', 'dikhao', 'mere', 'liye', 'aur', 'rupees', 'budget', 'less', 'than', 'cheap', 'cheaper']);

const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, do: 2, teen: 3, char: 4, paanch: 5 };
const num = (v) => (NUMBERS[v] || Number(v) || null);

/* How many are going: "for 4", "me and 3 friends", "a couple", "solo". Null when it doesn't say. */
export const readPeople = (text) => {
    const q = ` ${String(text || '').toLowerCase()} `;
    const n = '(\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)';
    const plus = q.match(new RegExp(`\\b(?:me|i|us|mere|main) (?:and|with|\\+|aur) ${n} (?:friends?|people|others|dost|log)`)) || q.match(new RegExp(`\\bwith (?:my )?${n} (?:friends?|dost)`));
    if (plus) return Math.min(50, num(plus[1]) + 1);
    const all = q.match(new RegExp(`\\b${n} (?:of us|people|persons|pax|log|tickets|passes|friends|adults)\\b`)) || q.match(new RegExp(`\\b(?:for|group of|party of|table for) ${n}\\b(?! (?:hundred|thousand|k\\b|rupees|rs|bucks|days?|hours?|nights?|pm|am))`));
    if (all) return Math.min(50, num(all[1]));
    if (/\b(couple|two of us|date( night)?|with (my )?(gf|bf|girlfriend|boyfriend|partner|wife|husband))\b/.test(q)) return 2;
    if (/\b(solo|alone|by myself|akele|just me)\b/.test(q)) return 1;
    return null;
};

/*
 * Which live guide they're asking for (src/tour/tours/app.js), or null. Either they ask to be
 * shown around, or they ask how to do something a guide opens for them. "Show me shows around
 * me" and "the Arijit tour" are searches, so a bare "tour" or "around" isn't enough.
 */
const GUIDE_TOPICS = [
    ['home', /\b(home ?(page|screen|tab)|your move)\b/],
    ['creator', /\b(campaigns?|creators?|deliverables?|collabs?|paid work|brand work)\b/],
    ['campus', /\b(campus|students?|college|student (price|id)|certificates?|ambassador)\b/],
    ['you', /\b(qr|gate|settings?|my (pass|passes|ticket|tickets)|dark mode|delete my)\b/],
    ['explore', /\b(book|buy|tickets?|find (a |some )?(shows?|events?|gigs?))\b/],
];
export const guideIn = (text) => {
    const q = ` ${String(text || '').toLowerCase().replace(/[’']/g, '').replace(/[?.!,]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
    const topic = GUIDE_TOPICS.find(([, re]) => re.test(q))?.[0] || null;
    if (/\b(tutorial|walk ?through|guide me|(take|give me|want|start|play|see|show me) (a|the|an?other) (app |newbi )?(tour|guide|demo)|(app|newbi) (tour|guide|demo)|(im|i am) new( here| to (this|newbi|the app))|new here|first time here)\b/.test(q)
        || / (show me|take me|walk me) (around|through)( (please|pls|again|the app|this app|newbi|here|it|this))* $/.test(q)
        || / how (do|does|to|can) (i |you |we )?(use )?(this app|this|the app|newbi|it|everything)( works?)? $/.test(q)) return topic || 'around';
    if (!topic || !/\b(how (do|does|to|can|should)|show me how|teach me|help me (apply|book|verify|join)|kaise)\b/.test(q)) return null;
    return topic;
};

/* What they want to know about one show: 'when', 'gates', 'where', 'who', 'price', 'age', 'about'. */
const WANTS = [
    ['gates', /\b(gates?|doors?|entry time|entry start|when (can|do) (i|we) (get in|enter))\b/],
    ['when', /\b(when|what time|timings?|kab|which day|what day|start(s|ing)? at)\b/],
    ['where', /\b(where|venue|location|address|kahan|how (do i|to|can i) (get|reach)|directions?)\b/],
    ['who', /\b(who|line ?up|artists?|playing|performing|opening act|kaun)\b/],
    ['price', /\b(how much|price|prices|cost|costs|kitna|kitne|ticket price)\b/],
    ['age', /\b(age|18\+|21\+|minors?|kids allowed|under ?age)\b/],
    ['about', /\b(tell me (more )?about|details|info|more on|what is|whats)\b/],
];

const TIMES = [
    ['late', /\b(late night|after midnight|after (10|11|12)|post dinner|all night|raat bhar)\b/],
    ['day', /\b(afternoon|morning|daytime|day time|brunch|matinee|dopahar|before (5|6|sunset))\b/],
    ['evening', /\b(evening|shaam|after work|sundown)\b/],
];
const FREE = /\b(free|muft|no cover|without paying|zero cost)\b/;
const CHEAP = /\b(cheap|cheaper|cheapest|sasta|saste|sasti|lowest price|budget friendly)\b/;
const SURPRISE = /\b(surprise me|dealers choice|you (pick|choose|decide)|pick (one|something|anything) for me|anything good|kuch bhi|im bored|i am bored|bored)\b/;
const PLAN = /\b(plan|itinerary|schedule|line up my|map out)\b/;
const COMPARE = /\b(compare|versus|vs|or the|which (one|is better)|better one|difference between)\b/;
// Only music: a comedy night isn't an answer to "live music tonight".
const MUSIC = /\b(music|concerts?)\b/;

/* For ./needsAi: every pattern this file acts on, so it can tell what was left unread. */
export const FOLLOW_WORDS = /\b(only|just|what about|how about|but|cheaper|compare|same|more|something (different|else)|show me more|other options|any other|anything else|aur|sirf|bas|kuch aur|more options|different ones)\b/;
const ALIKE = /\b(like (it|this|that|these)|similar|same vibe|aisa hi)\b/;
export const isAlike = (text) => ALIKE.test(String(text || '').toLowerCase());
export const READS = [
    /\b(next|agle|agla|this|is)\s+(weekend|wknd|week|hafte|hafta|month|mahine|mahina)\b/, /\b(day after tomorrow|parso|parson|tomorrow|tmrw|tmw|2moro|kal|tonight|today|aaj|2nite|tonite|right now|abhi|raat|weekend|wknd|next)\b/,
    /\b(couple|two of us|by myself|just me)\b/, /\b(mile|miles) away\b/,
    SURPRISE, PLAN, COMPARE, CHEAP, FREE, MUSIC, ALIKE,
    // Not the moods: what suits "chill" or a birthday is a judgement (./needsAi).
    ...[...TIMES, ...KIND_WORDS, ...TYPE_WORDS, ...WANTS].map(([, re]) => re),
];
export const DAY_WORDS = new Set([...DAYS, ...DAYS.map(d => d.slice(0, 3)), 'tues', 'thur', 'thurs', ...MONTHS, ...MONTHS.map(m => m.slice(0, 3))]);
/* How many different days or stretches a question names ("friday or saturday" is two). */
const daysNamed = (q) => {
    const named = new Set(DAYS.filter(d => new RegExp(`\\b(${d}|${d.slice(0, 3)})\\b`).test(q)));
    if (/\bsat(urday)?\s*(and|&|,|\/|-)\s*sun(day)?\b/.test(q)) { named.delete('saturday'); named.delete('sunday'); named.add('weekend'); }
    [/\b(today|tonight|aaj|abhi)\b/, /\b(tomorrow|tmrw|kal)\b/, /\bparso/, /\bweekend\b/, /\bweek\b/, /\bmonth\b/].forEach((re) => { if (re.test(q)) named.add(re.source); });
    MONTHS.forEach((m) => { if (m !== 'may' && new RegExp(`\\b(${m}|${m.slice(0, 3)})\\b`).test(q)) named.add(m); });
    return named.size;
};

// `guides`: the live guides are switched on (guide/tutorialOn.js), so "show me around" can start one.
export const readAsk = (text, { now = new Date(), cities = ALL_CITIES, guides = false } = {}) => {
    const raw = String(text || '').trim();
    const q = ` ${raw.toLowerCase().replace(/[’']/g, '')} `;
    const has = (re) => re.test(q);
    const days = readDays(raw, now);
    const city = readCity(raw, cities);
    const people = readPeople(raw);
    // "5000 for all four of us" is a budget for everyone: the cards are priced for one.
    const stated = readBudget(raw);
    const shared = stated && people > 1 && has(/\b(total|in all|altogether|for (all|everyone|the group)|all of us|sab ka|combined)\b/);
    const budget = shared ? Math.floor(stated / people) : stated;
    const time = TIMES.find(([, re]) => re.test(q))?.[0] || null;
    const wants = WANTS.filter(([, re]) => re.test(q)).map(([w]) => w);
    const free = has(FREE);
    const kinds = KIND_WORDS.filter(([, re]) => re.test(q)).map(([k]) => k);
    const types = typesIn(raw);
    const moods = MOOD_WORDS.filter(([, re]) => re.test(q)).map(([m]) => m);

    // About their own things: answered on the phone, never sent anywhere.
    const mine = has(/\b(my|mine|mera|meri|mere|i have|do i|for me to do|am i)\b/);
    let about = 'find';
    // "Tell me when Prateek Kuhad announces", "follow antiSOCIAL": who to follow, as they typed it.
    const who = q.match(/\b(?:(?:tell|notify|alert|ping|message) me|let me know) (?:when|if|once|whenever)\s+(.+?)\s+(?:announces?|plays?|is playing|comes?|is coming|has|have|tours?|performs?|is performing|adds?|lists?)\b/)
        || q.match(/^\s*(?:please\s+)?follow\s+(.+?)\s*$/);
    const followName = who ? who[1].replace(/\b(the artist|the venue|any|new|shows?|gigs?|concerts?)\b/g, ' ').replace(/[?.!]+$/, '').replace(/\s+/g, ' ').trim().slice(0, 50) : '';
    if (followName.length >= 2) about = 'follow';
    else if (has(/\b(who do i follow|my follows|who am i following|unfollow|what do you know|know about me|how do you (pick|choose|decide|rank)|what you know|my data|forget (me|what)|why (this|these|did you pick))\b/)) about = 'knows';
    else if (has(/\b(pending|due|to ?do|deadline|deadlines|deliverable|deliverables|whats waiting|what is waiting|needs? me|need to do|have to do|remind me|my brief|brief me|catch me up|baaki|karna hai)\b/)
        || (mine && has(/\b(task|tasks|ticket|tickets|pass|passes|booking|bookings|payout|payouts|payment)\b/) && !has(/\b(how|earn|get paid|kaise)\b/))) about = 'brief';
    // How two things in the app work, which few people have found: answered here, with the steps.
    else if ((has(/\bsquads?\b/) && (raw.split(/\s+/).length <= 3 || has(/\b(how|what|whats|start|make|create|works?|kya|kaise|explain|link|join|invite)\b/))) || (has(/\b(how|can i|what if|kaise)\b/) && has(/\b(with|invite|bring|tell) (my |the |some )?(friends?|group|gang|crew|dost|doston)\b/))) about = 'squads';
    else if (has(/\b(im going|i am going|mark(ing)? (it |as )?going|going button|remind(er|ers)?( me)?)\b/) && has(/\b(how|what|whats|where|kya|kaise|does|do i|can i|set|get)\b/)) about = 'going';
    else if (has(/\b(set|change|edit|update|pick|choose|rate|tune) (what i like|what im into|my (taste|tastes|likes|picks|genres|interests))\b/) || has(/^\s*(what am i into|my taste|tune my picks)\s*\??\s*$/)) about = 'tune';
    else if (has(/\b(points|streak)\b/) && (mine || has(/\b(how many|balance|earn|more|fastest|kaise)\b/))) about = 'points';

    // "Show me around", "how do I apply to a campaign": one of the live guides, started from here.
    const guide = guides && ['find', 'brief'].includes(about) && !(days || stated) ? guideIn(raw) : null;
    if (guide) about = 'guide';

    const taken = new Set([...(city ? city.toLowerCase().split(' ') : []), ...DAYS, ...DAYS.map(d => d.slice(0, 3)), ...MONTHS, ...MONTHS.map(m => m.slice(0, 3))]);
    const words = raw.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3 && !FILLER.has(w) && !taken.has(w) && !/^\d/.test(w));

    return {
        text: raw, about, guide,
        range: days?.range || null, rangeWords: days?.words || null,
        city, budget, free, people, time, wants, followName,
        surprise: has(SURPRISE), cheap: has(CHEAP), music: has(MUSIC), dayCount: daysNamed(q),
        kinds: kinds.length ? kinds : null, types, moods,
        plan: has(PLAN),
        compare: has(COMPARE),
        words,
    };
};

/*
 * A follow-up keeps what the last question set: "only Saturday?" after "loud this weekend
 * under 1000" is still loud and still under ₹1,000. A new subject starts again.
 */
export const carryOn = (prev, ask) => {
    // "Surprise me" is a new start: it isn't held to the last question's days or budget.
    if (!prev || prev.about !== 'find' || ask.about !== 'find' || ask.surprise) return ask;
    const short = ask.text.split(/\s+/).length <= 6;
    const opener = /^(only|just|and|what about|how about|or|but|cheaper|closer|nearer|compare|plan|same|more|something (different|else)|show me more|other options|any other|anything else|aur|sirf|bas)\b/i.test(ask.text);
    // "What’s on this month", "something free near me": a whole question of its own.
    if (!opener && !ALIKE.test(ask.text.toLowerCase()) && /^(whats|what is) (on|happening)\b|^(anything|something)\b/.test(ask.text.toLowerCase().replace(/[’']/g, ''))) return ask;
    if (!opener && !(short && !ask.kinds && !ask.types.length && !ask.moods.length && ask.words.length <= 1)) return ask;
    return {
        ...ask, follow: true,
        // "Something different": not what was already shown.
        fresh: /\b(something (different|else)|anything else|other options|more options|different ones|kuch aur|show me more|any other)\b/i.test(ask.text),
        people: ask.people ?? prev.people, time: ask.time || prev.time,
        range: ask.range || prev.range, rangeWords: ask.rangeWords || prev.rangeWords,
        city: ask.city || prev.city, budget: ask.budget ?? prev.budget, free: ask.free || prev.free,
        kinds: ask.kinds || prev.kinds, types: ask.types.length ? ask.types : prev.types, moods: ask.moods.length ? ask.moods : prev.moods,
        words: ask.words.length ? ask.words : prev.words,
        // A name asked for before still counts; so does a question only the AI could follow (./needsAi).
        carried: ask.words.length ? [] : prev.words || [], deep: prev.deep === true,
    };
};
