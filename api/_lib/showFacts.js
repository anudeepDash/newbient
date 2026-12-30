/*
 * The small facts a ticket page gives about a show: who's playing, the address,
 * when it ends, ticket types, and what to know before going. District writes
 * these in set phrases ("Re-entry not allowed once exited"), so each one is
 * matched to our own short line below. Anything we don't recognise is left out;
 * its wording and its descriptions are never copied.
 */
import { cleanInstagram, cleanSpotify } from '../../src/lib/artists.js';

const str = (v, max = 80) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/* phrase → our line. The first group of each pair is matched against the whole phrase. */
const KNOW = [
    [/^ID \(.*\) is required for entry$/i, 'Bring a government photo ID'],
    [/^Re-entry not allowed/i, 'No re-entry once you leave'],
    [/^Re-entry allowed/i, 'You can step out and come back with the same ticket'],
    [/pre-assigned seating$/i, 'Seats are assigned'],
    [/open seating \(first come/i, 'Seats are first come, first served'],
    [/^Food and drinks can be purchased$/i, 'Food and drinks are sold inside'],
    [/^Food and drinks not available$/i, 'No food or drinks sold inside'],
    [/^Free water stations available$/i, 'Free drinking water'],
    [/^Parking not available$/i, 'No parking at the venue'],
    [/^Cloakroom available$/i, 'There’s a cloakroom'],
    [/^Cloakroom not available$/i, 'No cloakroom'],
    [/^Smoking allowed at dedicated zones$/i, 'Smoking only in marked areas'],
    [/^Smoking not allowed/i, 'No smoking'],
    [/^Photography and recording not allowed$/i, 'No photos or recording'],
    [/^Pets are not allowed$/i, 'No pets'],
    [/^Washrooms not available/i, 'No washrooms at the venue'],
    [/^Baby rooms available$/i, 'There’s a baby room'],
];

/* The phrases on the page → { info, know, age }. info has the same fields as our own shows (upcoming_events.info). */
export const factsFrom = (phrases) => {
    const info = {};
    const know = [];
    let age = '';
    for (const raw of phrases) {
        const p = str(raw, 200);
        const line = KNOW.find(([re]) => re.test(p))?.[1];
        if (line && !know.includes(line)) know.push(line);
        const years = /^Entry allowed for ages (\d{1,2}) and above$/i.exec(p)?.[1];
        if (years) age = `${years}+`;
        else if (/^Entry allowed for all ages$/i.test(p)) age = 'All ages';
        const spoken = /^Event will be held in (.+)$/i.exec(p)?.[1];
        if (spoken) info.languages = str(spoken, 60);
        const dress = /^Allowed dress code: (.+)$/i.exec(p)?.[1];
        if (dress) info.dressCode = str(dress, 60);
        if (/^(Indoor|Outdoor)\b/i.test(p)) {
            info.venueType = /indoor.*outdoor/i.test(p) ? 'both' : /^indoor/i.test(p) ? 'indoor' : 'outdoor';
            const seating = /both seated and standing/i.test(p) ? 'mixed' : /standing area only/i.test(p) ? 'standing' : /seating/i.test(p) ? 'seated' : '';
            if (seating) info.seating = seating;
        }
        if (/^(Paid|Free) parking available$/i.test(p)) info.parking = true;
        if (/^Fully wheelchair accessible$/i.test(p)) info.accessible = true;
    }
    return { info, know, age };
};

/* District keeps its page data in script chunks; joined up they're plain text we can look through. */
const dataOf = (html) => [...String(html).matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)]
    .map((m) => { try { return JSON.parse(`"${m[1]}"`); } catch { return ''; } }).join('');

const artistsIn = (data) => {
    const marks = [...data.matchAll(/"name":"((?:[^"\\]|\\.)*)","type":"artist"/g)];
    const seen = new Set();
    return marks.map((m, i) => {
        // Everything about this artist sits before the next one starts.
        const part = data.slice(m.index, Math.min(marks[i + 1]?.index ?? Infinity, m.index + 8000));
        const field = (key) => new RegExp(`"${key}":"((?:[^"\\\\]|\\\\.)*)"`).exec(part)?.[1] || '';
        const text = (v) => { try { return str(JSON.parse(`"${v}"`)); } catch { return ''; } };
        const on = (site) => new RegExp(`"social_media_type":"${site}"[^}]*?"social_media_identifier":"([^"]*)"`).exec(part)?.[1] || '';
        const spotify = on('spotify');
        return {
            name: text(m[1]),
            role: str(text(field('subtitle')), 40),
            instagram: cleanInstagram(on('instagram')),
            spotify: cleanSpotify(/^[A-Za-z0-9]{22}$/.test(spotify) ? `https://open.spotify.com/artist/${spotify}` : spotify),
            appleId: /^\d+$/.test(field('apple_music_id')) ? field('apple_music_id') : '',
        };
    }).filter(a => a.name && !seen.has(a.name) && seen.add(a.name)).slice(0, 40);
};

/* → { artists, info, know, age, gates }, whatever a District page gives. */
export const districtFacts = (html) => {
    const data = dataOf(html);
    if (!data) return null;
    const phrases = ['park_facilities', 'park_rules'].flatMap((section) => {
        const list = new RegExp(`"section":"${section}","entity_data":(\\[.*?\\])`).exec(data)?.[1];
        try { return JSON.parse(list).map(x => x?.name).filter(Boolean); } catch { return []; }
    });
    const [, h, min, half] = /Gates open at (\d{1,2})(?::(\d{2}))? ?([AP])M/i.exec(data) || [];
    const gates = h ? `${String((Number(h) % 12) + (/p/i.test(half) ? 12 : 0)).padStart(2, '0')}:${min || '00'}` : '';
    return { ...factsFrom(phrases), artists: artistsIn(data), gates };
};

/* The kinds of ticket, cheapest first and sold-out ones last. A ₹0 one on a paid show is a hold or a guestlist, not a price. */
export const ticketTypesIn = (offers) => {
    const seen = new Set();
    return [].concat(offers || []).flatMap(o => (o?.offers ? [].concat(o.offers) : [o]))
        .map(o => ({ name: str(o?.name, 60).replace(/^\W+|[\s.|]+$/g, '').replace(/\s*\|\s*/g, ' · '), price: Number(String(o?.price ?? '').replace(/[^\d.]/g, '')), soldOut: /SoldOut|OutOfStock/i.test(String(o?.availability || '')) }))
        .filter(o => o.name && o.price > 0 && !seen.has(`${o.name}|${o.price}`) && seen.add(`${o.name}|${o.price}`))
        .sort((a, b) => a.soldOut - b.soldOut || a.price - b.price)
        .slice(0, 12);
};
