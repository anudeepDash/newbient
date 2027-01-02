/* Dev server only: made-up people for Admin → Community → NB points, with the stand-in account. */
import { useStore } from '../lib/store';
import { daysBefore, istDay } from '../lib/pointsBoard';

const NAMES = ['Riya Sharma', 'Kabir Rao', 'Meera Nair', 'Aman Verma', 'Zoya Khan', 'Joel Mathew', 'Tara Singh', 'Dev Patel', 'Anika Bose', 'Farhan Ali', 'Venkataraghavan Subramanian Iyer', ''];
const STREAK = [26, 19, 12, 12, 9, 0, 5, 3, 0, 1, 1, 1];
const today = istDay();
const at = (day) => `${day}T09:00:00.000Z`;

const lines = NAMES.flatMap((_, i) => {
    const uid = `pts${i}`;
    const from = STREAK[i] ? 0 : 8;
    const days = Array.from({ length: STREAK[i] || 6 }, (__, n) => {
        const day = daysBefore(today, from + n);
        return { uid, delta: 10, reason: `Day ${(STREAK[i] || 6) - n} streak`, source: 'daily-streak', day, at: at(day) };
    });
    return i === 4 ? [{ uid, delta: 150, reason: 'Put up posters on campus (sample)', source: 'campus-task', day: today, at: at(today) }, ...days] : days;
});

export const balances = async () => {
    useStore.setState({
        subscriptionsLoaded: { ...useStore.getState().subscriptionsLoaded, allUsers: true },
        allUsers: [...NAMES, 'Neha Gupta', 'Arjun Das'].map((name, i) => ({ id: `pts${i}`, displayName: name, phoneNumber: `+9190000001${String(i).padStart(2, '0')}`, email: i % 3 ? `sample${i}@example.com` : '', city: ['Delhi', 'Hyderabad', 'Bengaluru'][i % 3] })),
        creators: [{ id: 'pts1', uid: 'pts1', name: NAMES[1], city: 'Hyderabad', profileStatus: 'approved' }],
    });
    return NAMES.map((_, i) => {
        const mine = lines.filter(l => l.uid === `pts${i}`);
        const earned = mine.reduce((n, l) => n + l.delta, 0);
        return { id: `pts${i}`, uid: `pts${i}`, balance: earned, earned, streak: { current: STREAK[i] || 6, best: (STREAK[i] || 6) + 2, lastDay: mine[mine.length - (STREAK[i] || 6)].day }, recent: mine.slice(0, 12) };
    });
};
export const ledger = async () => lines;
