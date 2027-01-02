/*
 * What the N. offers on each tab, and when (useTabGuide.js). Pure, so it can be tested.
 * `inBody`: for someone already in, an approved creator or a verified student, whose guide
 * is about the work and not about joining.
 */
export const GUIDES = {
    // Usually offered as the welcome film lifts; here for everyone who didn't get it then.
    '/': { tour: 'around', title: 'Hi, I’m *Newbi.*', body: 'Let me show you around. It’s quick.' },
    '/explore': { tour: 'explore', title: 'Need a hand *here?*', body: 'I can show you how to find a show and book it.' },
    '/creator': { tour: 'creator', title: 'Want to get *picked?*', body: 'I’ll open a campaign and show you how it works.', inBody: 'I’ll open a campaign and show you where your work goes.', tab: 'creator' },
    '/campus': { tour: 'campus', title: 'New on *campus?*', body: 'I can show you what’s here for students.', inBody: 'I can show you your tasks, roles and student prices.', tab: 'campus' },
    '/profile': { tour: 'you', title: 'This one’s *yours.*', body: 'Want to see where your passes and settings are?', signedIn: true },
};

/* Home's own guide, on a visit after the way around has been offered. */
export const HOME_GUIDE = { tour: 'home', title: 'Know your *Home?*', body: 'I can show you what each part is for. It’s quick.' };

/*
 * The offer for this page, or null. Everyone is asked once about each, the first time they're there.
 *   filmWaiting  the welcome film hasn't played for them yet: on Home it comes first, and offers the way around itself
 */
export const guideFor = ({ path, signedIn, isIn = () => false, filmWaiting = false, done = () => false }) => {
    const guide = path === '/' && done('around') ? HOME_GUIDE : GUIDES[path];
    if (!guide || done(guide.tour) || (guide.signedIn && !signedIn) || (path === '/' && filmWaiting)) return null;
    const { tour, title, body, inBody, tab } = guide;
    return { tour, title, body: inBody && isIn(tab) ? inBody : body };
};
