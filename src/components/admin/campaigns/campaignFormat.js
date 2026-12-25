import { artistRow, cleanInstagram, cleanSpotify } from '../../../lib/artists.js';
import { CREATOR_NICHES, PREDEFINED_CITIES, isCampaignCityMatch, nicheKey, normalizeCity } from '../../../lib/constants.js';
import {
    countOf, freeText, mergeRows, readDate, readLines, readNumber, readYesNo, splitItems, splitNames, splitRow,
} from '../../../lib/formatText.js';
import { blankTask } from './campaignModel.js';

/*
 * The campaign format: what the campaign editor asks for as plain text, filled
 * in by hand or by Claude and pasted into "Fill from a format". The trip
 * version is src/lib/tripFormat.js. Pictures, brief files, the linked event,
 * the open form's switch and the campaign's status aren't part of it, so
 * filling never publishes anything.
 *
 *   parseCampaignFormat(text, { today }) → { patch, read, unread }
 *   applyCampaignFormat(form, patch, { editing }) → the form with it filled in
 */

const CITIES = PREDEFINED_CITIES.filter(c => !isCampaignCityMatch(c, ''));
const NICHES = CREATOR_NICHES.filter(n => n !== 'Others');

export const CAMPAIGN_FORMAT = `NEWBI CAMPAIGN
(Fill in what you know. Leave a line blank or delete it to skip it. Pictures and brief files are added in the editor.)

CAMPAIGN
Title:
Brand:
Reward:
Payout per creator:
Total spots:
WhatsApp group:

BRIEF
(What the brand wants, the tone, do's and don'ts. Start a line with "- " for a bullet.)

ARTISTS
(One per line, as "Name | role | Instagram | Spotify link | a line about them")

DELIVERABLES
(One per line, as "Type | title | what to do | due date | required or optional | caption")

SCRIPTS
(One per line, as "Script 1: Title | the script")

WHO CAN APPLY
Cities:
Show in every city:
Minimum followers:
College:
Niches:

EVENT
Event name:
Date:
Last day:
Time:
Box office:
Venue:
Entry:
Pass:
Tickets per creator:
Pass categories:

APPLICATION FORM
Artist:
Applications close:
Post by:
Deliverables in short:
`;

export const CAMPAIGN_FORMAT_EXAMPLE = `NEWBI CAMPAIGN

CAMPAIGN
Title: Neon Nights creator drop
Brand: Neon Nights
Reward: ₹3,000 + 2 GA passes
Payout per creator: 3000
Total spots: 25
WhatsApp group:

BRIEF
Neon Nights lands in Bengaluru on 16 January, and we want the city to feel it before the doors open.

- Keep it fun, loud and in your own style
- Tag @neonnights and use the ticket link
- No alcohol or smoking on screen

ARTISTS
Asha Rao | Headliner | @asharao.live | | Melodic techno from Bengaluru.

DELIVERABLES
Reel | Announcement reel | Show why you're going; Tag @neonnights; Add the ticket link to your bio | 8 Jan 2027 | required | Neon Nights is coming to Bengaluru. See you there?
Story | Ticket link story | Post one story with the ticket link sticker | 12 Jan 2027 | required |
Event visit | Come to the show | Post at least two stories from the venue | 16 Jan 2027 | optional |

SCRIPTS
Script 1: The group chat | Read out your group chat's excuses for not going out, then drop the ticket link.
Script 2: Outfit check | Three neon outfits, one winner.

WHO CAN APPLY
Cities: Bengaluru
Show in every city: No
Minimum followers: 5000
College:
Niches: Music & Dance, Travel & Lifestyle

EVENT
Event name: Neon Nights Bengaluru
Date: 16 Jan 2027
Last day:
Time: 7 PM
Box office: Opens 5 PM
Venue: Jayamahal Palace, Bengaluru
Entry: Guestlist counter
Pass: QR pass
Tickets per creator: 2
Pass categories: GA, Creator Pass

APPLICATION FORM
Artist: Asha Rao
Applications close: 5 Jan 2027
Post by: 12 Jan 2027
Deliverables in short: 1 reel + 1 story with the ticket link
`;

export const CAMPAIGN_FORMAT_PROMPT = `I'm setting up a creator campaign on Newbi. Fill in the format below from the details I give you, so I can paste your answer straight into our editor.

Rules:
- Reply with ONLY the filled-in format, inside one code block. No notes inside it.
- Keep every heading (CAMPAIGN, BRIEF, ARTISTS, DELIVERABLES, SCRIPTS, WHO CAN APPLY, EVENT, APPLICATION FORM) and every label exactly as written.
- Use only what's in my details. If something isn't there, leave it blank. Never make up payouts, spots, dates, follower counts, handles or links.
- Dates as "2 Jan 2027". Numbers plain, no ₹ or commas (Reward is the exception: write it as creators should read it).
- Payout per creator is for our records only and creators don't see it. Don't put it in the brief.
- BRIEF: written to creators, clear and short. Plain text, with "- " for bullets.
- ARTISTS: one line each, as "Name | role | Instagram | Spotify link | a line about them".
- DELIVERABLES: one line for each thing a creator has to post or do, as "Type | title | what to do | due date | required or optional | caption". Type is "Story", "Reel", "Feed post", "Event visit" or "Custom"; add "YouTube" or "Twitter" in front if it isn't for Instagram. Separate steps in "what to do" with ";".
- In lines with | marks, leave a part empty if I didn't give it, but keep the | marks.
- SCRIPTS: only if my details have scripts for creators to choose from, word for word.
- Cities: names separated by commas, or "Anywhere". Show in every city: "Yes" or "No".
- Niches, only from this list: ${NICHES.join(', ')}.
- Entry: "Guestlist counter" or "Ticket counter". Pass: "QR pass", "Confirmation" or "Guestlist".
- After the code block, on a new line, list anything the campaign still needs that I didn't give you (for example the reward or a due date), as "Still needed: …".

The format:

${CAMPAIGN_FORMAT}
My campaign's details:
`;

const HEADINGS = {
    campaign: 'campaign', 'the campaign': 'campaign', brief: 'brief', artists: 'artists', 'line-up': 'artists', deliverables: 'deliverables', scripts: 'scripts',
    'who can apply': 'who', event: 'event', 'the event': 'event', 'application form': 'form', 'open form': 'form',
};

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const bullets = (items) => `<ul>${items.map(i => `<li>${inline(i)}</li>`).join('')}</ul>`;

/** Plain writing → the simple HTML the brief editor keeps: paragraphs, bullets, bold. */
export const textToHtml = (text) => String(text || '').split(/\n\s*\n/).map((block) => {
    const out = [];
    let para = [];
    let list = [];
    const flush = () => {
        if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
        if (list.length) out.push(bullets(list));
        para = [];
        list = [];
    };
    block.split('\n').map(l => l.trim()).filter(Boolean).forEach((line) => {
        const item = line.match(/^[-•*]\s+(.*)$/);
        if (item ? para.length : list.length) flush();
        if (item) list.push(item[1]);
        else para.push(line.replace(/^#{1,6}\s+/, ''));
    });
    flush();
    return out.join('');
}).join('');

const readTaskType = (val) => {
    if (/stor(y|ies)/i.test(val)) return 'story';
    if (/reel|video|short/i.test(val)) return 'reel';
    if (/visit|attend/i.test(val)) return 'visit_event';
    if (/post|carousel|photo/i.test(val)) return 'content_post';
    return 'custom';
};
const readPlatform = (val) => (/youtube/i.test(val) ? 'youtube' : /twitter|\bx\b/i.test(val) ? 'twitter' : 'instagram');

const readNiche = (val) => {
    const key = nicheKey(val);
    if (!key) return '';
    return NICHES.find(n => nicheKey(n) === key) || (key.length > 3 && (NICHES.find(n => nicheKey(n).startsWith(key)) || NICHES.find(n => nicheKey(n).includes(key)))) || '';
};
// "Bangalore" → the city as the editor lists it; one that isn't listed stays as written.
const readCity = (val) => CITIES.find(c => normalizeCity(c) === normalizeCity(val)) || val;

export const parseCampaignFormat = (text, { today = new Date().toISOString().slice(0, 10) } = {}) => {
    const patch = {};
    const lineup = [];
    const tasks = [];
    const scripts = [];
    const unread = [];

    const as = (reader, key) => (val) => { const v = reader(val); if (v === '' || v === null) return false; patch[key] = v; return true; };
    const plain = (v) => v;
    const day = (v) => readDate(v, today);
    const sections = {
        campaign: {
            title: as(plain, 'title'),
            brand: as(plain, 'brand'),
            reward: as(plain, 'reward'),
            'payout per creator': as(readNumber, 'payoutPerCreator'),
            'total spots': as(readNumber, 'totalSpots'),
            'whatsapp group': as(v => (/^https:\/\/chat\.whatsapp\.com\/\S+$/i.test(v) ? v : ''), 'whatsappLink'),
        },
        who: {
            cities: as(v => [...new Set(splitNames(v).filter(c => !isCampaignCityMatch(c, '') && !/^anywhere/i.test(c)).map(readCity))], 'targetCities'),
            'show in every city': as(readYesNo, 'showToAllCities'),
            'minimum followers': as(readNumber, 'minInstagramFollowers'),
            college: as(plain, 'targetCollege'),
            niches: (val) => {
                const found = splitNames(val).map(n => [n, readNiche(n)]);
                found.filter(([, niche]) => !niche).forEach(([n]) => unread.push(`Niches: ${n}`));
                const list = [...new Set(found.map(([, niche]) => niche).filter(Boolean))];
                if (list.length) patch.preferredNiches = list;
                return true;
            },
        },
        event: {
            'event name': as(plain, 'eventName'),
            date: as(day, 'eventDate'),
            'last day': as(day, 'eventEndDate'),
            time: as(plain, 'eventTime'),
            'box office': as(plain, 'boxOfficeTime'),
            venue: as(plain, 'venue'),
            entry: as(v => (/guest/i.test(v) ? 'guestlist' : /ticket/i.test(v) ? 'tickets' : ''), 'entryVia'),
            pass: as(v => (/guest/i.test(v) ? 'guestlist' : /confirm/i.test(v) ? 'confirmation' : /\bqr\b/i.test(v) ? 'qr' : ''), 'passKind'),
            'tickets per creator': as(readNumber, 'ticketsPerCreator'),
            'pass categories': as(splitNames, 'passCategories'),
        },
        form: {
            artist: as(plain, 'artist'),
            'applications close': as(day, 'applicationDeadline'),
            'post by': as(day, 'postingDeadline'),
            'deliverables in short': as(plain, 'deliverablesText'),
        },
    };

    const lines = readLines(text, { format: CAMPAIGN_FORMAT, title: 'NEWBI CAMPAIGN', headings: HEADINGS, free: ['brief'] });
    lines.forEach(({ section, raw, key, val, kv }) => {
        if (section === 'brief') return;
        if (section === 'artists') {
            const [name, role = '', instagram = '', spotify = '', ...bio] = splitRow(raw);
            if (!name) { if (raw.replace(/\|/g, '').trim()) unread.push(raw); return; }
            if (spotify && !cleanSpotify(spotify)) unread.push(`${name}: Spotify link “${spotify}”`);
            lineup.push({ name, role, instagram: cleanInstagram(instagram), spotify: cleanSpotify(spotify), bio: bio.join(' | ') });
            return;
        }
        if (section === 'deliverables') {
            const parts = splitRow(raw);
            const [type, title = '', what = '', due = '', need = '', ...caption] = parts;
            if (parts.length < 2 || !(type || title)) { if (raw.replace(/\|/g, '').trim()) unread.push(raw); return; }
            const deadline = day(due);
            if (due && !deadline) unread.push(`${title || type}: due date “${due}”`);
            const steps = splitItems(what);
            tasks.push({
                title,
                taskType: readTaskType(type || title),
                platform: readPlatform(type),
                description: steps.length > 1 ? bullets(steps) : textToHtml(what),
                deadline,
                priority: /optional/i.test(need) ? 'optional' : /required/i.test(need) ? 'required' : '',
                captionScript: caption.join(' | ').trim(),
            });
            return;
        }
        if (section === 'scripts') {
            const m = raw.match(/^script\s*(\d{1,3})\s*[:.)-]\s*(.*)$/i);
            if (m && !m[2]) return;
            const [title, ...rest] = (m ? m[2] : raw.replace(/^[-•*]\s*/, '')).split('|');
            scripts.push({ no: m ? Number(m[1]) : scripts.reduce((n, s) => Math.max(n, s.no), 0) + 1, title: title.trim(), text: rest.join('|').trim() });
            return;
        }
        if (kv && !val) return; // left blank: skipped
        const labels = sections[section];
        if (!kv || !labels || !Object.hasOwn(labels, key) || !labels[key](val)) unread.push(raw);
    });

    const brief = textToHtml(freeText(lines, 'brief'));
    if (brief) patch.description = brief;
    if (lineup.length) patch.lineup = lineup;
    if (tasks.length) patch.tasks = tasks;
    if (scripts.length) patch.scripts = scripts;

    const has = (...keys) => keys.some(k => patch[k] !== undefined);
    const read = [
        has('title') && 'title',
        has('brand') && 'brand',
        has('description') && 'brief',
        has('lineup') && countOf(lineup.length, 'artist'),
        has('tasks') && countOf(tasks.length, 'deliverable'),
        has('scripts') && countOf(scripts.length, 'script'),
        has('targetCities', 'showToAllCities', 'minInstagramFollowers', 'targetCollege', 'preferredNiches') && 'who can apply',
        has('reward', 'payoutPerCreator', 'totalSpots') && 'pay and spots',
        has('whatsappLink') && 'WhatsApp group',
        has('eventName', 'eventDate', 'eventEndDate', 'eventTime', 'boxOfficeTime', 'venue', 'entryVia', 'passKind', 'ticketsPerCreator', 'passCategories') && 'event and passes',
        has('artist', 'applicationDeadline', 'postingDeadline', 'deliverablesText') && 'application form',
    ].filter(Boolean);
    return { patch, read, unread };
};

/** Only what the format gave changes. `editing`: a saved campaign, so its other deliverables and artists stay. */
export const applyCampaignFormat = (form, patch, { editing = false } = {}) => {
    const { tasks, lineup, scripts, targetCities, ...rest } = patch;
    const next = { ...form, ...rest };
    if (targetCities) { next.targetCities = targetCities; next.targetCity = targetCities.join(', ') || 'Any'; }
    if (lineup) next.lineup = mergeRows(form.lineup, lineup, { make: artistRow, keepRest: editing });
    // Creators pick one, as when scripts are read from the brief.
    if (scripts) { next.scripts = scripts; next.scriptPick = true; }
    if (tasks) {
        const made = [];
        next.tasks = mergeRows(form.tasks, tasks, {
            field: 'title',
            keepRest: editing,
            make: (t) => { const task = { ...blankTask(t.taskType, [...(editing ? form.tasks : []), ...made]), ...t }; made.push(task); return task; },
        });
    }
    return next;
};
