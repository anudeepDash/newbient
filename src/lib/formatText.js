import { readDate, readTime } from './tripFormat.js';

/*
 * Shared by the "Fill from a format" sheets for ticket sales and campaigns
 * (saleFormat.js, campaignFormat.js): plain text with headings in capitals and
 * "Label: value" or "a | b | c" lines, usually an assistant's reply pasted as it comes.
 */

export { readDate, readTime };

/** "a; b; c" → ['a', 'b', 'c'] */
export const splitItems = (raw) => String(raw || '').split(/\s*;\s*/).map(s => s.trim()).filter(Boolean);
/** Names, separated by commas or semicolons. */
export const splitNames = (raw) => String(raw || '').split(/\s*[,;]\s*/).map(s => s.trim()).filter(Boolean);
/** "a | b | c" → ['a', 'b', 'c'], without a bullet or number in front. */
export const splitRow = (raw) => String(raw || '').replace(/^(?:[-•*]|\d{1,2}[.)])\s+/, '').split('|').map(s => s.trim());

/**
 * "₹1,499/-", "10k", "2 lakh", "free" → '1499', '10000', '200000', '0'.
 * '' when there's no number, or more than one ("999-1499"): a guess would be worse.
 */
export const readNumber = (raw) => {
    const s = String(raw || '').trim().toLowerCase();
    if (/^(free|nil)\b/.test(s)) return '0';
    const all = s.replace(/(\d),(?=\d)/g, '$1').match(/\d+(?:\.\d+)?\s*(?:k|lakhs?|lacs?|l|m)?(?![a-z\d])|\d+(?:\.\d+)?/g) || [];
    if (all.length !== 1) return '';
    const m = all[0].match(/^([\d.]+)\s*([a-z]*)$/);
    const times = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, m: 1e6 }[m[2]] || 1;
    return String(Math.round(Number(m[1]) * times * 100) / 100);
};

/** true, false, or null when it's neither. */
export const readYesNo = (raw) => {
    const s = String(raw || '').trim().toLowerCase();
    if (/^(yes|y|true|allowed|available)\b/.test(s)) return true;
    if (/^(no|n|false|not)\b/.test(s)) return false;
    return null;
};

/** "2 Jan 2027, 10:00 AM" → 'YYYY-MM-DDTHH:MM', or ''. Without a time: the start of the day (or its end). */
export const readDateTime = (raw, today, { end = false } = {}) => {
    const s = String(raw || '').trim().replace(/\s+ist$/i, '');
    const whole = readDate(s, today);
    if (whole) return `${whole}T${end ? '23:59' : '00:00'}`;
    const m = s.match(/^(.*?)(?:\s*,\s*|\s+at\s+|\s+|T)(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)$/i);
    const day = m && readDate(m[1], today);
    const time = m && readTime(m[2]);
    return day && time ? `${day}T${time}` : '';
};

/**
 * The text as a list of lines, each with the section it's in.
 *   format    the blank format, to recognise its own hints in brackets
 *   title     its first line
 *   headings  { 'lower-case heading': 'section' }
 *   free      sections that are free writing: every line is kept as it is, and only a
 *             heading in capitals ends them (so a line like "Artists:" stays in the text)
 * → [{ section, raw, key, val, kv }]; key is lower case, kv is false for a line without a label.
 */
export const readLines = (text, { format, title, headings, free = [] }) => {
    // Only the code block, when the reply has one. The downloaded file's example is never read.
    const fenced = String(text || '').match(/```[a-z]*[ \t]*\r?\n([\s\S]*?)```/i);
    const source = (fenced ? fenced[1] : String(text || '')).replace(/\r/g, '').split(/^-{3,}\s*AN EXAMPLE.*$/mi)[0];
    const hints = new Set(format.split('\n').map(l => l.trim()).filter(l => /^\(.*\)$/.test(l)));
    const out = [];
    let section = '';
    source.split('\n').forEach((line) => {
        const written = line.trim();
        const bare = written.replace(/^[#*\s]+/, '').replace(/[:#*\s]+$/, '');
        const heading = headings[bare.toLowerCase().replace(/’/g, "'")];
        const inFree = free.includes(section);
        if (heading && (!inFree || bare === bare.toUpperCase())) { section = heading; return; }
        if (hints.has(written) || /^`{3}/.test(written)) return;
        if (/^still needed\s*:/i.test(written.replace(/\*/g, ''))) { section = 'ignored'; return; }
        if (section === 'ignored') return;
        if (inFree) { out.push({ section, raw: written, key: '', val: '', kv: false }); return; }
        const raw = written.replace(/\*\*/g, '').replace(/^#{1,6}\s+/, '').replace(/^[-•]\s+(?=[^|]*:)/, '').trim();
        if (!raw || /^\(.*\)$/.test(raw) || /^[-=_*]{3,}$/.test(raw) || raw.toLowerCase() === title.toLowerCase()) return;
        const m = raw.match(/^([^:|]{1,40}):\s*(.*)$/);
        out.push({ section, raw, key: m ? m[1].trim().toLowerCase() : '', val: m ? m[2].trim() : '', kv: Boolean(m) });
    });
    return out;
};

/** Free writing back as text: no blank lines at the ends, one at most in between. */
export const freeText = (lines, section) => lines.filter(l => l.section === section).map(l => l.raw).join('\n').replace(/\n{3,}/g, '\n\n').trim();

const nameKey = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
/**
 * Rows from the format over the rows already in the form. A row with the same name keeps its id
 * and everything the format didn't give (sold tickets, submissions, photos). With `keepRest`
 * (something already saved) the other rows stay too, in their order; otherwise they're replaced.
 */
export const mergeRows = (existing, incoming, { field = 'name', make, keepRest }) => {
    const left = [...(existing || [])];
    const matched = new Map();
    const fresh = incoming.map((row) => {
        const given = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== '' && v !== null && v !== undefined));
        const i = nameKey(row[field]) ? left.findIndex(r => nameKey(r[field]) === nameKey(row[field])) : -1;
        if (i < 0) return { row: make(given), isNew: true };
        const [old] = left.splice(i, 1);
        const next = { ...old, ...given };
        matched.set(old, next);
        return { row: next, isNew: false };
    });
    if (!keepRest) return fresh.map(f => f.row);
    return [...(existing || []).map(r => matched.get(r) || r), ...fresh.filter(f => f.isNew).map(f => f.row)];
};

/** "3 artists", "1 artist" */
export const countOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
