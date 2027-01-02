/**
 * NB points for things people finish (amounts: src/lib/pointsRules.js):
 *
 *   a campaign   every required task approved, once per campaign
 *   a friend     a creator who joined with their link is approved, once per friend
 *
 * Callers only say what happened; each function reads the record again and pays
 * only if it's true. The ledger line's id names what it was for, so a repeat (approving
 * again) never pays twice. Only people with an account are
 * paid. Undoing an approval later doesn't take points back.
 */
import { addPoints, readPoints } from './nbPoints.js';
import { isRequiredTask, submissionFor } from '../../src/lib/creator/tasks.js';
import { CAMPAIGN_POINTS, REFERRAL_POINTS } from '../../src/lib/pointsRules.js';

const idOk = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
const short = (v, max = 80) => String(v || '').trim().slice(0, max);

/** Pays once. → the points given: 0 when already paid, or nobody has that account. */
export const payOnce = async (db, uid, { key, delta, source, reason }) => {
    if (!idOk(uid) || !(delta > 0)) return 0;
    const lineRef = db.collection('nb_ledger').doc(`${uid}_${key}`);
    return db.runTransaction(async (tx) => {
        const user = await tx.get(db.collection('users').doc(uid));
        const line = await tx.get(lineRef);
        if (!user.exists || user.data()?.mergedInto || line.exists) return 0;
        const cur = await readPoints(tx, db, uid);
        addPoints(tx, db, uid, cur, { key, delta, source, reason });
        return delta;
    });
};

const findCreator = async (db, key) => {
    if (!idOk(key)) return null;
    const direct = await db.collection('creators').doc(key).get();
    if (direct.exists) return { ...direct.data(), id: direct.id };
    const q = await db.collection('creators').where('uid', '==', key).limit(1).get();
    return q.empty ? null : { ...q.docs[0].data(), id: q.docs[0].id };
};

/** One creator's finished campaign. `campaign` is the campaign's saved data. */
export const payCampaign = async (db, campaignId, campaign, creatorKey) => {
    const all = Array.isArray(campaign?.tasks) ? campaign.tasks : [];
    const required = all.filter(isRequiredTask);
    const tasks = required.length ? required : all;
    if (!idOk(campaignId) || !tasks.length) return 0;
    const creator = await findCreator(db, creatorKey);
    const uid = creator?.uid || creator?.id || creatorKey;
    if (!idOk(uid)) return 0;
    const keys = [...new Set([uid, creator?.id, creatorKey].filter(idOk))];
    const subs = db.collection('campaigns').doc(campaignId).collection('submissions');
    const records = (await Promise.all(keys.map(k => subs.doc(k).get()))).filter(s => s.exists).map(s => s.data());
    // Finished, and told so, before campaigns earned points.
    if (records.some(r => r.mail?.allApprovedNotifiedAt)) return 0;
    const record = { tasks: Object.assign({}, ...records.map(r => r.tasks || {})) };
    const done = tasks.map(t => submissionFor(t, { uid, keys, record }));
    if (!done.every(s => s?.status === 'approved' && !s.test)) return 0;
    return payOnce(db, uid, { key: `campaign_${campaignId}`, delta: CAMPAIGN_POINTS, source: 'campaign', reason: `Finished ${short(campaign.title) || 'a campaign'}` });
};

/** The friend who invited this creator, now that the creator is approved. */
export const payReferral = async (db, creatorKey) => {
    const creator = await findCreator(db, creatorKey);
    const ref = short(creator?.referredBy);
    if (!ref || creator.profileStatus !== 'approved' || creator.referralVoid) return 0;
    let referrer = await findCreator(db, ref);
    const by = async (field, value) => {
        const q = await db.collection('creators').where(field, '==', value).limit(1).get();
        return q.empty ? null : { ...q.docs[0].data(), id: q.docs[0].id };
    };
    // Their link carries their creator ID, or an Instagram handle on older links.
    referrer = referrer || await by('creatorId', ref.toUpperCase()) || await by('instagram', ref.toLowerCase().replace(/^@/, ''));
    const uid = referrer?.uid || referrer?.id;
    const friend = creator.uid || creator.id;
    if (!uid || uid === friend) return 0;
    const name = short(creator.name || creator.displayName).split(/\s+/)[0] || 'A friend';
    return payOnce(db, uid, { key: `referral_${friend}`, delta: REFERRAL_POINTS, source: 'referral', reason: `${name} joined with your link` });
};

/** Points never stop what earned them: a failure is logged and counts as nothing paid. */
export const quietly = (paying) => paying.catch((e) => { console.warn('[points]', e?.message || e); return 0; });
