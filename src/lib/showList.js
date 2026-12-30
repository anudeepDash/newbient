import { artistKey, cleanSpotify } from './artists.js';
import { SHOW_TYPES, isTicketLink, platformOf } from './showListings.js';

/*
 * "Add many with Claude" (admin → Listed shows): the prompt to give Claude, and
 * the reader for what it sends back. Claude searches the web and answers with a
 * list; nothing it says is trusted as it is: every show arrives as a draft, our
 * server compares it with its ticket page, and a person publishes it.
 */

export const MAX_SHOWS = 60;

const EXAMPLE = {
    title: 'Name of the show', type: 'Comedy', date: '2027-02-13', endDate: '', time: '20:00', gates: '', venue: 'Venue name', city: 'Delhi',
    priceFrom: 499, priceTo: 1499, free: false, age: '18+', lineup: ['Artist one', 'Artist two'], ticketUrl: 'https://the-exact-ticket-page', image: 'https://the-banner-on-that-page',
};

/* have: titles already listed, so Claude doesn't spend time on them. */
export const showListPrompt = ({ city, from, to, types = [], have = [] }) => `Find live shows people can buy tickets for, and give them to me as a list I can import.

Where: ${city || 'any big city in India'}
When: ${from} to ${to}
What: ${types.length ? types.join(', ') : 'concerts, club nights, comedy and festivals'}

How to work:
- Search the web and open each show's own ticket page (District, BookMyShow, SkillBox, the organiser's site and so on).
- Only include a show if you opened its ticket page and it is on sale now. If you can't browse the web, say so and stop.
- ticketUrl must be the exact address of that show's ticket page, copied from the page you opened. Never a search page, a home page or a guess.
- Take the date, time, venue and price from the ticket page. If something isn't there, leave it empty ("" or null). Never guess or fill a gap.
- image is the address of the show's banner on its ticket page (its og:image, or the main picture), copied exactly. If you didn't see one, leave it empty. Never one from anywhere else.
- Don't copy descriptions. I don't need them.
- One entry per show. A festival over several days is one entry with endDate.
- At most ${MAX_SHOWS} shows, the biggest first.${have.length ? `\n- Skip these, I already have them: ${have.slice(0, 80).join('; ')}.` : ''}

Reply with one JSON code block and nothing else: a list of entries shaped exactly like this.

${JSON.stringify([EXAMPLE], null, 2)}

Rules for the values:
- type is one of: ${SHOW_TYPES.join(', ')}.
- date and endDate are YYYY-MM-DD. time and gates are 24-hour HH:MM, India time.
- priceFrom and priceTo are plain numbers in rupees: the cheapest and the dearest ticket. free is true only when entry is free.`;

/* The {…} entries in a reply, read one at a time, so a cut-off or half-broken answer still gives the shows before the break. */
const entriesIn = (text) => {
    // Whole and valid, as a file or one code block: read as it is, so curly quotes inside a name stay.
    for (const whole of [text, /```(?:json)?\s*([\s\S]*?)```/i.exec(String(text || ''))?.[1]]) {
        try {
            const j = JSON.parse(whole);
            const list = [j, j?.shows].find(Array.isArray);
            if (list) return { found: list.filter(o => o && (o.title || o.ticketUrl)), broken: 0 };
        } catch { /* not that simple: look for the entries below */ }
    }
    const s = String(text || '').replace(/[\u201C\u201D]/g, '"').replace(/\u00A0/g, ' ');
    const found = [];
    let broken = 0;
    for (let i = 0; i < s.length; i += 1) {
        if (s[i] !== '{') continue;
        let depth = 0;
        let quoted = false;
        let end = -1;
        for (let j = i; j < s.length; j += 1) {
            const c = s[j];
            if (quoted) { if (c === '\\') j += 1; else if (c === '"') quoted = false; } else if (c === '"') quoted = true;
            else if (c === '{') depth += 1;
            else if (c === '}') { depth -= 1; if (!depth) { end = j; break; } }
        }
        if (end < 0) { broken += 1; break; }
        const raw = s.slice(i, end + 1);
        try {
            const o = JSON.parse(raw.replace(/,\s*([}\]])/g, '$1'));
            // { "shows": [ … ] }: look inside it.
            if (o.title || o.ticketUrl) { found.push(o); i = end; }
        } catch { broken += 1; i = end; }
    }
    return { found, broken };
};

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const number = (v) => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };
const typeOf = (v) => SHOW_TYPES.find(x => x.toLowerCase() === text(v, 40).toLowerCase()) || '';

/* → { shows, skipped: [{ title, why }] }. today: 'YYYY-MM-DD'. */
export const readShowList = (reply, today) => {
    const { found, broken } = entriesIn(reply);
    const shows = [];
    const skipped = [];
    const seen = new Set();
    found.forEach((o) => {
        const show = {
            title: text(o.title, 140), type: typeOf(o.type), date: text(o.date, 10), endDate: text(o.endDate, 10), time: text(o.time, 5), gates: text(o.gates, 5),
            venue: text(o.venue, 140), city: text(o.city, 60), free: o.free === true, priceFrom: number(o.priceFrom), priceTo: number(o.priceTo), age: text(o.age, 12),
            lineup: (Array.isArray(o.lineup) ? o.lineup : []).map(x => text(x, 60)).filter(Boolean).slice(0, 20), ticketUrl: text(o.ticketUrl, 1000),
            image: isTicketLink(text(o.image, 1000)) ? text(o.image, 1000) : '',
            // What the ticket page said, when the list was made on the team's computer. The server cleans it.
            ...(o.page && typeof o.page === 'object' ? { page: o.page } : {}),
            ...(o.detailsOnly === true ? { detailsOnly: true } : {}),
        };
        // Spotify pages Claude found for the line-up: [{ name, spotify }].
        const links = new Map((Array.isArray(o.artists) ? o.artists : []).map(a => [artistKey(a?.name), cleanSpotify(a?.spotify)]).filter(([k, v]) => k && v));
        if (links.size) show.artists = show.lineup.map(name => ({ name, spotify: links.get(artistKey(name)) || '' }));
        show.platform = platformOf(show.ticketUrl);
        const skip = (why) => skipped.push({ title: show.title || 'A show with no name', why });
        if (!show.title) return skip('it has no name');
        if (!isTicketLink(show.ticketUrl)) return skip('it has no ticket link');
        if (/^\d{4}-\d{2}-\d{2}$/.test(show.date) && (show.endDate > show.date ? show.endDate : show.date) < today) return skip('it has already happened');
        if (seen.has(show.ticketUrl)) return skip('it’s in the list twice');
        seen.add(show.ticketUrl);
        if (shows.length >= MAX_SHOWS) return skip(`only ${MAX_SHOWS} can be added at a time`);
        return shows.push(show);
    });
    if (broken) skipped.push({ title: broken === 1 ? 'One entry' : `${broken} entries`, why: 'cut off or not readable' });
    return { shows, skipped };
};
