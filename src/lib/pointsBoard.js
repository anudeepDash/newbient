/*
 * The admin's NB points leaderboard (pages/Admin/PointsLeaderboard.jsx): pure
 * functions over nb_balances and nb_ledger (api/_lib/nbPoints.js). Ranked by
 * points earned, so spending them later won't move anyone down.
 */
export const istDay = (date = new Date()) => new Date(date.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);

/** The India day `n` days before `day`. */
export const daysBefore = (day, n) => {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
};

/** Days in a row right now: 0 once a whole day has been missed. */
export const liveStreak = (streak, today) => (streak?.lastDay && streak.lastDay >= daysBefore(today, 1) ? Number(streak.current) || 0 : 0);

/** uid → points earned in the last `days` India days, today included. */
export const earnedSince = (ledger, days, today) => {
    const from = daysBefore(today, days - 1);
    const sums = new Map();
    ledger.forEach((l) => {
        const delta = Number(l.delta) || 0;
        if (l.uid && delta > 0 && l.day >= from) sums.set(l.uid, (sums.get(l.uid) || 0) + delta);
    });
    return sums;
};

/**
 * Ranked rows. `sums` is earnedSince() for a period; without it, all time.
 * Equal points share a rank (1, 2, 2, 4); the longer streak is listed first.
 * Members with no points are at the end, by name, with no rank (rank 0).
 */
export const rankPoints = ({ balances, people = new Map(), sums = null, today }) => {
    const withBalance = new Set(balances.map(b => b.uid || b.id));
    const others = [...people].filter(([uid, p]) => p.hasAccount && !withBalance.has(uid)).map(([uid]) => ({ uid }));
    const rows = [...balances, ...others].map((b) => {
        const uid = b.uid || b.id;
        const person = people.get(uid) || {};
        return {
            uid,
            name: person.name || '', email: person.email || '', phone: person.phone || '', city: person.city || '', photo: person.photo || '', isCreator: Boolean(person.isCreator),
            points: sums ? sums.get(uid) || 0 : Number(b.earned ?? b.balance) || 0,
            balance: Number(b.balance) || 0,
            streak: liveStreak(b.streak, today),
            best: Number(b.streak?.best) || 0,
            lastDay: b.streak?.lastDay || '',
            recent: b.recent || [],
        };
    })
        .sort((a, b) => b.points - a.points || b.streak - a.streak || Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid));
    let rank = 0;
    return rows.map((r, i) => {
        if (r.points <= 0) return { ...r, rank: 0 };
        if (!i || r.points !== rows[i - 1].points) rank = i + 1;
        return { ...r, rank };
    });
};

/** uid → who it is, from the app's accounts and the creator profiles. */
export const pointsPeople = (users = [], creators = []) => {
    const map = new Map();
    const real = (name) => (name && name !== 'UNNAMED_MEMBER' ? name : '');
    // An account merged into another one is the other one now.
    users.filter(u => !u.mergedInto).forEach(u => map.set(u.id, { hasAccount: true, name: real(u.displayName) || u.name || '', email: u.email || '', phone: u.phone || u.phoneNumber || '', city: u.city || '', photo: u.photoURL || '' }));
    creators.forEach((c) => {
        const uid = c.uid || c.id;
        const u = map.get(uid) || {};
        map.set(uid, {
            hasAccount: Boolean(u.hasAccount),
            name: c.name || u.name || '', email: u.email || c.email || '', phone: u.phone || c.phone || '', city: c.city || u.city || '',
            photo: c.profilePicture || c.instagramProfilePic || c.profilePic || c.photoURL || u.photo || '', isCreator: c.profileStatus === 'approved',
        });
    });
    return map;
};
