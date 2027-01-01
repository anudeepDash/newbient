/*
 * When the "claim today" note may drop from the streak button: once a day on this phone,
 * and never again that day, whether it's used, closed or ignored. Someone who lets it pass
 * three days running hears from it once a week instead, until they claim again.
 */
const KEY = 'nb_streak_note';
const QUIET_AFTER = 3;
const QUIET_DAYS = 7;

const read = (storage, uid) => {
    try {
        const saved = JSON.parse(storage.getItem(KEY) || 'null');
        return saved?.uid === uid ? saved : null;
    } catch { return null; }
};
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export const noteDue = (storage, uid, today) => {
    const last = read(storage, uid);
    if (!last) return true;
    return daysBetween(last.day, today) >= (last.passed >= QUIET_AFTER ? QUIET_DAYS : 1);
};
export const noteShown = (storage, uid, today) => storage.setItem(KEY, JSON.stringify({ uid, day: today, passed: (read(storage, uid)?.passed || 0) + 1 }));
/** They claimed, from anywhere: the count of ignored notes starts again. */
export const noteClaimed = (storage, uid) => {
    const last = read(storage, uid);
    if (last?.passed) storage.setItem(KEY, JSON.stringify({ ...last, passed: 0 }));
};
