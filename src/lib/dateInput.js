/*
 * The rules behind the date and time picker (components/ui/DateInput.jsx).
 * Values are the ones a browser's own fields use: "2027-01-08" for a date,
 * "19:30" for a time and "2027-01-08T19:30" for both. All local, no time zones.
 */
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');

export const dayKey = (y, m, d) => `${String(y).padStart(4, '0')}-${pad(m + 1)}-${pad(d)}`;
export const keyOf = (date) => dayKey(date.getFullYear(), date.getMonth(), date.getDate());
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

/** "2027-01-08…" → { y, m (0 to 11), d }, or null when it isn't a real day. */
export const readDay = (value) => {
    const hit = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    if (!hit) return null;
    const [y, m, d] = [Number(hit[1]), Number(hit[2]) - 1, Number(hit[3])];
    return m >= 0 && m < 12 && d >= 1 && d <= daysIn(y, m) ? { y, m, d } : null;
};

/** "19:30", or the time part of a date and time → { h, min }, or null. */
export const readTime = (value) => {
    const hit = /(?:^|T)(\d{2}):(\d{2})/.exec(String(value || ''));
    return hit && Number(hit[1]) < 24 && Number(hit[2]) < 60 ? { h: Number(hit[1]), min: Number(hit[2]) } : null;
};
export const timeKey = ({ h, min }) => `${pad(h)}:${pad(min)}`;

export const showDay = (value) => { const x = readDay(value); return x ? `${x.d} ${MONTHS[x.m].slice(0, 3)} ${x.y}` : ''; };
export const showTime = (value) => { const x = readTime(value); return x ? `${x.h % 12 || 12}:${pad(x.min)} ${x.h < 12 ? 'am' : 'pm'}` : ''; };
export const showValue = (type, value) => (type === 'time' ? showTime(value)
    : type === 'date' ? showDay(value) : [showDay(value), showTime(value)].filter(Boolean).join(', '));

/** The weeks of a month, Sunday first, with the days around it: [{ key, d, inside }]. */
export const monthGrid = (y, m) => {
    const lead = new Date(y, m, 1).getDay();
    return Array.from({ length: Math.ceil((lead + daysIn(y, m)) / 7) * 7 }, (_, i) => {
        const date = new Date(y, m, 1 - lead + i);
        return { key: keyOf(date), d: date.getDate(), inside: date.getMonth() === m };
    });
};

export const addDays = (key, n) => { const x = readDay(key); return keyOf(new Date(x.y, x.m, x.d + n)); };
/** The same day another month; the last one when that month is shorter. */
export const addMonths = (key, n) => {
    const x = readDay(key);
    const first = new Date(x.y, x.m + n, 1);
    return dayKey(first.getFullYear(), first.getMonth(), Math.min(x.d, daysIn(first.getFullYear(), first.getMonth())));
};

/** Is the day (or, with a time, the moment) inside min and max? Either can be a day or a day and time. */
export const inRange = (value, min, max) => {
    const v = String(value || '');
    const cut = (limit) => (String(limit).length < v.length ? v.slice(0, String(limit).length) : v);
    const floor = (limit) => String(limit).slice(0, v.length);
    return !(min && cut(min) < floor(min)) && !(max && cut(max) > floor(max));
};

/** What people type: "8 jan", "8/1/27", "2027-01-08", "tomorrow". Day first, as in India. */
export const parseDay = (text, today = new Date()) => {
    const s = String(text || '').trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/,/g, ' ');
    if (!s) return null;
    if (s === 'today') return keyOf(today);
    if (s === 'tomorrow') return addDays(keyOf(today), 1);
    if (s === 'yesterday') return addDays(keyOf(today), -1);
    let y; let m; let d;
    let hit = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
    if (hit) [y, m, d] = [Number(hit[1]), Number(hit[2]) - 1, Number(hit[3])];
    else {
        hit = /^(\d{1,2})[-/. ](\d{1,2})(?:[-/. ](\d{2}|\d{4}))?$/.exec(s);
        if (hit) [d, m, y] = [Number(hit[1]), Number(hit[2]) - 1, hit[3] && Number(hit[3])];
        else {
            hit = /^(\d{1,2})[-/. ]*([a-z]{3,9})[-/. ]*(\d{2}|\d{4})?$/.exec(s);
            const other = hit ? null : /^([a-z]{3,9})[-/. ]*(\d{1,2})(?:[-/. ]+(\d{2}|\d{4}))?$/.exec(s);
            const [dd, name, yy] = hit ? [hit[1], hit[2], hit[3]] : other ? [other[2], other[1], other[3]] : [];
            if (!name) return null;
            [d, m, y] = [Number(dd), MONTHS.findIndex(x => x.toLowerCase().startsWith(name)), yy && Number(yy)];
        }
    }
    if (y !== undefined && y !== '' && y < 100) y += 2000;
    if (!y) {
        // No year: the coming one, unless that day was only just gone (the last three months).
        y = today.getFullYear();
        const gap = (new Date(y, m, d) - today) / 86400000;
        if (gap < -92) y += 1;
    }
    return m >= 0 && m < 12 && d >= 1 && d <= daysIn(y, m) ? dayKey(y, m, d) : null;
};

/** "7:30 pm", "7pm", "19:30", "1930". */
export const parseTime = (text) => {
    const hit = /^(\d{1,2})(?:[:. ]?(\d{2}))?\s*(am|pm|a|p)?$/.exec(String(text || '').trim().toLowerCase());
    if (!hit) return null;
    let h = Number(hit[1]);
    const min = Number(hit[2] || 0);
    if (hit[3]) {
        if (h < 1 || h > 12) return null;
        h = (h % 12) + (hit[3][0] === 'p' ? 12 : 0);
    }
    return h < 24 && min < 60 ? timeKey({ h, min }) : null;
};
