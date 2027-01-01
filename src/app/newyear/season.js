/*
 * When the New Year celebration is on: 1 to 7 January on the phone's own clock.
 * It plays by itself once per device each year; after that a row on You plays it again.
 */
const LAST_DAY = 7;
const KEY = 'nb_new_year';

/** The window event that plays it again. */
export const REPLAY = 'nb-new-year-replay';
export const replayNewYear = () => window.dispatchEvent(new Event(REPLAY));

/** The year to celebrate, or null out of season. */
export const newYearFor = (now = new Date()) => (now.getMonth() === 0 && now.getDate() <= LAST_DAY ? now.getFullYear() : null);

export const hasPlayed = (storage, year) => storage.getItem(KEY) === String(year);
export const markPlayed = (storage, year) => storage.setItem(KEY, String(year));

/** Only a tab's own first page: never over a checkout, a form or a ticket. */
export const canPlayOn = (path = '/', tabPaths = []) => {
    const clean = path.replace(/\/+$/, '') || '/';
    return tabPaths.includes(clean);
};
