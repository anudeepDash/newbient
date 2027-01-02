/**
 * NB points and the daily streak (docs/newbi-campus-vouchers-plan.md, V0).
 *
 * Anyone signed in claims once per India day. A day in a row grows the streak;
 * a missed day starts it again at 1. Every claim is one ledger line, and the
 * balance only changes in the same transaction as its ledger line.
 *
 *   nb_balances/{uid}  { uid, balance, earned, streak: { current, best, lastDay },
 *                        recent: [{ delta, reason, at }] (newest first, last 12),
 *                        welcomeGranted, updatedAt }
 *   nb_ledger/{id}     { uid, delta, type: 'earn', source, reason, day, at }
 *
 * Both are server-written only (firestore.rules); people read their own balance.
 * Points are not money: no cash-out, no transfers. Redeeming for partner-brand
 * vouchers comes later; until then the app says "coming soon".
 *
 * Approved creators' welcome points (site_settings/general creatorWelcomePoints,
 * shown on the creator hero until now) are moved into the balance once, on
 * their first claim after approval, so there is one number everywhere.
 */
import { getDb, nowIso, istDate } from './db.js';

export const NB_ACTIONS = new Set(['nb-streak-claim']);

export const DAILY_POINTS = 10;
export const WEEK_BONUS = 50;
export const STREAK_WEEK = 7;
const RECENT = 12;

/** The India day before `day` ('2026-12-08' → '2026-12-07'). */
export const dayBefore = (day) => {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
};

/**
 * What claiming on `today` does to a streak: the new streak, and the points.
 * A claim on a day already claimed changes nothing.
 */
export const nextStreak = (streak = {}, today) => {
    const lastDay = streak.lastDay || null;
    if (lastDay === today) return { already: true, streak, points: 0, bonus: 0 };
    const current = lastDay && lastDay === dayBefore(today) ? (Number(streak.current) || 0) + 1 : 1;
    const bonus = current % STREAK_WEEK === 0 ? WEEK_BONUS : 0;
    return {
        already: false,
        streak: { current, best: Math.max(Number(streak.best) || 0, current), lastDay: today },
        points: DAILY_POINTS,
        bonus,
    };
};

/*
 * Points for something other than the daily claim, inside the caller's own
 * transaction, so what earned them and the points are saved together. Firestore
 * reads before it writes: call readPoints first, then addPoints among the writes.
 * `key` names what it was for; the ledger line is stored under it.
 */
export const readPoints = async (tx, db, uid) => {
    const snap = await tx.get(db.collection('nb_balances').doc(uid));
    return snap.exists ? snap.data() : {};
};
/* A few points for the first question someone asks Newbi each day (api/_lib/askNewbi.js). */
export const ASK_POINTS = 5;

/*
 * Once a day per person, India time. The ledger line for the day is the guard: it is read
 * in the same transaction that adds the points, so two questions at once still pay once.
 * → the points given (0 when today's were already given, or when ASK_POINTS=off is set).
 */
export const grantAskPoints = async (db, uid, now = Date.now(), env = process.env) => {
    if (!uid || String(env.ASK_POINTS || '').trim() === 'off') return 0;
    const at = new Date(now);
    const key = `ask_${istDate(at)}`;
    return db.runTransaction(async (tx) => {
        const line = await tx.get(db.collection('nb_ledger').doc(`${uid}_${key}`));
        if (line.exists) return 0;
        const cur = await readPoints(tx, db, uid);
        addPoints(tx, db, uid, cur, { key, delta: ASK_POINTS, source: 'ask-newbi', reason: 'Asked Newbi', at });
        return ASK_POINTS;
    });
};

export const addPoints = (tx, db, uid, cur, { key, delta, source, reason, at = new Date() }) => {
    const iso = at.toISOString();
    tx.set(db.collection('nb_ledger').doc(`${uid}_${key}`), { uid, type: 'earn', delta, source, reason, day: istDate(at), at: iso });
    tx.set(db.collection('nb_balances').doc(uid), {
        ...cur, uid,
        balance: (Number(cur.balance) || 0) + delta,
        earned: (Number(cur.earned) || 0) + delta,
        recent: [{ delta, reason, at: iso }, ...(cur.recent || [])].slice(0, RECENT),
        updatedAt: iso,
    });
};

const welcomePointsFor = async (db, uid) => {
    const [creatorSnap, settingsSnap] = await Promise.all([
        db.collection('creators').doc(uid).get(),
        db.collection('site_settings').doc('general').get(),
    ]);
    if (!creatorSnap.exists || creatorSnap.data()?.profileStatus !== 'approved') return 0;
    return Math.max(0, Math.floor(Number(settingsSnap.exists ? settingsSnap.data()?.creatorWelcomePoints : 0) || 0));
};

export const handleNbAction = async (req, res, { db = getDb(), token, now = () => new Date() } = {}) => {
    const reply = (status, body) => res.status(status).json(body);
    if (req.method !== 'POST') return reply(405, { success: false, error: 'Method not allowed' });
    if (!token?.uid) return reply(401, { success: false, error: 'Please sign in to continue.' });

    const uid = token.uid;
    const at = now();
    const today = istDate(at);
    const iso = at.toISOString ? at.toISOString() : nowIso();
    const ref = db.collection('nb_balances').doc(uid);

    // Read outside the transaction: whether this person has welcome points waiting.
    const before = await ref.get();
    const welcome = before.exists && before.data()?.welcomeGranted ? 0 : await welcomePointsFor(db, uid).catch(() => 0);

    const outcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const cur = snap.exists ? snap.data() : {};
        // Someone can have points before their first claim (a Campus task): no streak yet.
        const step = nextStreak(cur.streak || undefined, today);
        if (step.already) return { claimed: false, data: cur };

        const lines = [
            { delta: step.points, source: 'daily-streak', reason: `Day ${step.streak.current} streak` },
            step.bonus && { delta: step.bonus, source: 'streak-bonus', reason: `${step.streak.current} days in a row` },
            welcome && !cur.welcomeGranted && { delta: welcome, source: 'creator-welcome', reason: 'Creator welcome points' },
        ].filter(Boolean);
        const gained = lines.reduce((n, l) => n + l.delta, 0);

        lines.forEach((line, i) => {
            tx.set(db.collection('nb_ledger').doc(`${uid}_${today}_${line.source}${i ? `_${i}` : ''}`), {
                uid, type: 'earn', ...line, day: today, at: iso,
            });
        });
        const data = {
            uid,
            balance: (Number(cur.balance) || 0) + gained,
            earned: (Number(cur.earned) || 0) + gained,
            streak: step.streak,
            recent: [...lines.map(l => ({ delta: l.delta, reason: l.reason, at: iso })).reverse(), ...(cur.recent || [])].slice(0, RECENT),
            welcomeGranted: Boolean(cur.welcomeGranted || welcome),
            updatedAt: iso,
        };
        tx.set(ref, data);
        return { claimed: true, data, gained, bonus: step.bonus, welcome: lines.some(l => l.source === 'creator-welcome') ? welcome : 0 };
    });

    const { data } = outcome;
    return reply(200, {
        success: true,
        claimed: outcome.claimed,
        gained: outcome.gained || 0,
        bonus: outcome.bonus || 0,
        welcome: outcome.welcome || 0,
        balance: Number(data.balance) || 0,
        streak: data.streak || { current: 0, best: 0, lastDay: null },
        today,
    });
};

/*
 * Two accounts merged into one (api/_lib/accountMerge.js): the points add up,
 * the kept account's streak carries on (the best of both is kept), and the
 * ledger lines are re-pointed. Returns the points moved.
 */
export const mergeNbPoints = async (db, fromUid, toUid) => {
    const fromRef = db.collection('nb_balances').doc(fromUid);
    const toRef = db.collection('nb_balances').doc(toUid);
    const [fromSnap, toSnap] = await Promise.all([fromRef.get(), toRef.get()]);
    if (!fromSnap.exists) return 0;
    const from = fromSnap.data() || {};
    const to = toSnap.exists ? toSnap.data() : {};
    const streak = to.streak?.lastDay && (!from.streak?.lastDay || to.streak.lastDay >= from.streak.lastDay) ? to.streak : (from.streak || to.streak || null);
    await toRef.set({
        uid: toUid,
        balance: (Number(to.balance) || 0) + (Number(from.balance) || 0),
        earned: (Number(to.earned) || 0) + (Number(from.earned) || 0),
        streak: streak ? { ...streak, best: Math.max(Number(to.streak?.best) || 0, Number(from.streak?.best) || 0, Number(streak.current) || 0) } : null,
        recent: [...(to.recent || []), ...(from.recent || [])].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, RECENT),
        welcomeGranted: Boolean(to.welcomeGranted || from.welcomeGranted),
        mergedFrom: fromUid,
        updatedAt: nowIso(),
    });
    const lines = await db.collection('nb_ledger').where('uid', '==', fromUid).get();
    for (const d of lines.docs) await d.ref.set({ uid: toUid, mergedFrom: fromUid }, { merge: true });
    await fromRef.delete();
    return Number(from.balance) || 0;
};
