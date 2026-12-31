/*
 * Campus badges: what a student collects by doing things on Campus, the way creators
 * collect theirs (creator/achievements.js). The same medals and the same rules: worked
 * out from what's already known, so nothing is stored and nothing can go stale, with no
 * reward of their own.
 *
 * `art` is the medal's shape and colour, one of the creator families (BadgeMedal.jsx).
 * `todo` is where a locked badge's button goes (campus/BadgesPage.jsx).
 */

export const CAMPUS_FAMILIES = [
    { id: 'start', art: 'debut', label: 'Showing up', blurb: 'Get in, and keep coming back.' },
    { id: 'tasks', art: 'campaigns', label: 'Tasks', blurb: 'Do one, send proof, get it approved.' },
    { id: 'brands', art: 'community', label: 'Brands', blurb: 'Represent a brand at your college.' },
    { id: 'shows', art: 'reach', label: 'Shows', blurb: 'Go out for less, and go out more.' },
    { id: 'rare', art: 'special', label: 'Rare', blurb: 'Hard to get. One of them is a secret.' },
];
const ART = Object.fromEntries(CAMPUS_FAMILIES.map(f => [f.id, f]));

const count = (value, target) => ({ value: Math.max(0, Number(value) || 0), target });
const flag = (on) => count(on ? 1 : 0, 1);
const COLLECT = 8;
/* Verified by this day: the first students on Campus, which opened on 31 December 2026. */
export const FIRST_BATCH_UNTIL = '2027-01-31';
const bestStreak = (streak) => Math.max(Number(streak?.best) || 0, Number(streak?.current) || 0);

export const CAMPUS_BADGES = [
    { id: 'enrolled', family: 'start', tier: 'bronze', emblem: 'graduation-cap', name: 'Enrolled', how: 'Verify your college.', flavor: 'You’re in. This is where it starts.', metric: () => flag(true) },
    { id: 'picture_day', family: 'start', tier: 'bronze', emblem: 'camera', name: 'Picture Day', how: 'Add your photo to your Newbi ID.', flavor: 'Better than the one on your college card.', todo: 'photo', metric: ({ hasPhoto }) => flag(hasPhoto) },
    { id: 'full_attendance', family: 'start', tier: 'silver', emblem: 'flame', name: 'Full Attendance', how: 'Claim your points 7 days in a row.', flavor: 'A full week. Your professors would be jealous.', todo: 'streak', metric: ({ streak }) => count(bestStreak(streak), 7) },
    { id: 'never_bunks', family: 'start', tier: 'gold', emblem: 'calendar-days', name: 'Never Bunks', how: 'Claim your points 30 days in a row.', flavor: 'Thirty days straight. Not one proxy.', todo: 'streak', metric: ({ streak }) => count(bestStreak(streak), 30) },

    { id: 'first_submission', family: 'tasks', tier: 'bronze', emblem: 'send', name: 'First Submission', how: 'Get your first task approved.', flavor: 'Handed in, checked, done.', todo: 'tasks', metric: ({ stats }) => count(stats.done, 1) },
    { id: 'on_a_roll', family: 'tasks', tier: 'silver', emblem: 'zap', name: 'On a Roll', how: 'Get 5 tasks approved.', flavor: 'Five in. You make it look easy.', todo: 'tasks', metric: ({ stats }) => count(stats.done, 5) },
    { id: 'topper', family: 'tasks', tier: 'gold', emblem: 'trophy', name: 'Topper', how: 'Get 15 tasks approved.', flavor: 'Top of the class, and you actually had fun.', todo: 'tasks', metric: ({ stats }) => count(stats.done, 15) },
    { id: 'deans_list', family: 'tasks', tier: 'legend', emblem: 'crown', name: 'Dean’s List', how: 'Get 40 tasks approved.', flavor: 'Forty tasks. They should name a building after you.', todo: 'tasks', metric: ({ stats }) => count(stats.done, 40) },

    { id: 'hand_up', family: 'brands', tier: 'bronze', emblem: 'hand', name: 'Hand Up', how: 'Apply to be a brand’s ambassador.', flavor: 'You put your hand up. Most people don’t.', todo: 'brands', metric: ({ stats, brands }) => count(Math.max(stats.applied || 0, brands.length), 1) },
    { id: 'face_of', family: 'brands', tier: 'silver', emblem: 'megaphone', name: 'The Face', how: 'Get picked as a brand’s ambassador.', flavor: 'They could have picked anyone. They picked you.', todo: 'brands', metric: ({ brands }) => count(brands.length, 1) },
    { id: 'full_term', family: 'brands', tier: 'gold', emblem: 'award', name: 'Full Term', how: 'Stay a brand’s ambassador to the last day.', flavor: 'You saw it through, with a certificate to prove it.', todo: 'brands', metric: ({ brands }) => count(finished(brands), 1) },
    { id: 'campus_icon', family: 'brands', tier: 'legend', emblem: 'star', name: 'Campus Icon', how: 'Finish 3 ambassador programmes.', flavor: 'Three brands. Everyone on campus knows your name.', todo: 'brands', metric: ({ brands }) => count(finished(brands), 3) },

    { id: 'student_rate', family: 'shows', tier: 'bronze', emblem: 'badge-percent', name: 'Student Rate', how: 'Take your first student price.', flavor: 'Same show, smaller bill.', todo: 'prices', metric: ({ stats }) => count(stats.prices, 1) },
    { id: 'front_row', family: 'shows', tier: 'silver', emblem: 'ticket', name: 'Front Row', how: 'Get your Newbi pass scanned at a show.', flavor: 'You were there. The scanner says so.', todo: 'shows', metric: ({ attended }) => count(attended, 1) },
    { id: 'night_owl', family: 'shows', tier: 'gold', emblem: 'mic-vocal', name: 'Night Owl', how: 'Go to 5 shows with a Newbi pass.', flavor: 'Five nights out. The 9 a.m. lecture can wait.', todo: 'shows', metric: ({ attended }) => count(attended, 5) },

    { id: 'show_off', family: 'rare', tier: 'gold', emblem: 'gem', name: 'Show-off', how: `Collect ${COLLECT} other badges.`, flavor: 'Eight badges. Go on, show them.', metric: ({ earnedOthers }) => count(earnedOthers, COLLECT) },
    { id: 'first_batch', family: 'rare', tier: 'legend', emblem: 'sparkles', name: 'First Batch', how: 'Be one of the first students on Campus.', flavor: 'Here before everyone else. Only Campus’s first month gets this one.', secret: true, metric: ({ stats }) => flag(stats.since && String(stats.since).slice(0, 10) <= FIRST_BATCH_UNTIL) },
].map(b => ({ ...b, set: b.family, family: ART[b.family].art, familyLabel: ART[b.family].label }));

function finished(brands) { return brands.filter(b => b.over).length; }

const evaluate = (badge, input) => {
    const { value, target } = badge.metric(input);
    return { ...badge, value: Math.min(value, target), target, earned: value >= target, ratio: Math.min(1, value / target) };
};

/*
 * Every badge as it stands for one student. `stats` comes with Campus's home from the
 * server ({ done, prices, applied, since }); `brands` are the ones they're or were with.
 */
export const campusBadges = ({ stats, brands = [], hasPhoto = false, streak = null, attended = 0 } = {}) => {
    if (!stats) return [];
    const input = { stats, brands, hasPhoto, streak, attended };
    const base = CAMPUS_BADGES.filter(b => b.id !== 'show_off').map(b => evaluate(b, input));
    const earnedOthers = base.filter(b => b.earned).length;
    return CAMPUS_BADGES.map(b => (b.id === 'show_off' ? evaluate(b, { ...input, earnedOthers }) : base.find(x => x.id === b.id)));
};
