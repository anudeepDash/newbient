/**
 * Campaign POCs: the brand's people, given access to one campaign to shortlist
 * its applicants and approve or ask for changes on its deliverables. Nothing
 * else (no tickets, payments, messages, edits, other campaigns). The rules and
 * the data shape are in src/lib/campaignPoc.js. Served by api/creator-join.js
 * (the project is at Vercel's function limit).
 *
 * Founders, super admins and developers (POC_MANAGER_ROLES) give and take access, campaign by campaign:
 *   POST ?action=poc-access         { campaignId }          who has access
 *   POST ?action=poc-access-add     { campaignId, email }   also emails them the review link
 *   POST ?action=poc-access-remove  { campaignId, email }
 * A POC, signed in with that email (verified, or a Google sign-in):
 *   POST ?action=poc-campaigns      {}                      the campaigns they can open
 *   POST ?action=poc-campaign       { campaignId }          applicants and deliverables (no phone or email)
 *   POST ?action=poc-shortlist      { campaignId, keys, shortlist }   add to / take off the shortlist
 *   POST ?action=poc-review         { campaignId, reviews: [{ key, taskId, status, reason }] }
 *
 * Every POC call checks the list and the campaign again: once the campaign is
 * Closed, or the email is taken off, the next call is refused.
 */
import { getDb, nowIso, FieldValue } from './db.js';
import { sendTransactional } from './mail/send.js';
import { staffRoleOf } from './mailing.js';
import { sendShortlistWelcome, sendSubmissionReviewed } from './mail/events.js';
import { canManagePocs } from '../../src/constants/roles.js';
import {
    POC_MAX, pocEmail, isPocEmail, pocAccessOpen, buildPocView, creatorKeysOf, submissionFor, applyCampaignDocReviews, workKeys,
    REVIEW_STATUSES, campaignStatusKey,
} from '../../src/lib/campaignPoc.js';

export const POC_ACTIONS = new Set([
    'poc-access', 'poc-access-add', 'poc-access-remove',
    'poc-campaigns', 'poc-campaign', 'poc-shortlist', 'poc-review',
]);

const COLLECTION = 'campaign_pocs';
// Where POCs open their campaigns (PUBLIC_ADMIN_URL overrides it on previews).
const ADMIN_ORIGIN = (process.env.PUBLIC_ADMIN_URL || 'https://admin.newbi.live').replace(/\/+$/, '');
const send = (res, status, body) => res.status(status).json(body);
const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const idOk = (v) => /^[\w-]{1,128}$/.test(String(v || ''));

const CLOSED = 'This campaign is closed, so your access to it has ended.';
const NO_ACCESS = "You don't have access to this campaign. Ask the Newbi team if you think you should.";

/* The email is theirs: verified, or vouched for by Google (same rule as firestore.rules). */
const trustedEmail = (token) => {
    const email = pocEmail(token?.email);
    if (!email) return '';
    const verified = token.email_verified === true || token.firebase?.sign_in_provider === 'google.com';
    return verified ? email : '';
};

const pocList = async (db, campaignId) => {
    const snap = await db.collection(COLLECTION).doc(campaignId).get();
    const data = snap.exists ? snap.data() : {};
    return {
        emails: Array.isArray(data.emails) ? data.emails.map(pocEmail) : [],
        people: Array.isArray(data.people) ? data.people : [],
    };
};

/* ── The team: who has access ─────────────────────────────────────────── */

const managerCheck = async (db, token) => {
    if (!token) return { status: 401, error: 'Please sign in to continue.' };
    const role = await staffRoleOf(token, db);
    if (!canManagePocs(role)) return { status: 403, error: 'Only founders, super admins and developers can give campaign access.' };
    return null;
};

const describe = async (db, campaignId) => {
    const [list, camp] = await Promise.all([pocList(db, campaignId), db.collection('campaigns').doc(campaignId).get()]);
    const byEmail = new Map(list.people.map(p => [pocEmail(p.email), p]));
    return {
        people: list.emails.map(email => ({ email, addedAt: byEmail.get(email)?.addedAt || null, addedBy: byEmail.get(email)?.addedBy || null })),
        active: camp.exists ? pocAccessOpen(camp.data()) : false,
        status: camp.exists ? campaignStatusKey(camp.data()) : null,
    };
};

const handleAccess = async (req, res, { db, token }) => {
    const denied = await managerCheck(db, token);
    if (denied) return send(res, denied.status, { success: false, error: denied.error });
    const campaignId = str(req.body?.campaignId, 128);
    if (!idOk(campaignId)) return send(res, 400, { success: false, error: 'campaignId is required' });
    return send(res, 200, { success: true, ...(await describe(db, campaignId)) });
};

const handleAccessChange = (adding, deps) => async (req, res, { db, token }) => {
    const denied = await managerCheck(db, token);
    if (denied) return send(res, denied.status, { success: false, error: denied.error });
    const campaignId = str(req.body?.campaignId, 128);
    const email = pocEmail(req.body?.email);
    if (!idOk(campaignId)) return send(res, 400, { success: false, error: 'campaignId is required' });
    if (!isPocEmail(email)) return send(res, 400, { success: false, field: 'email', error: 'Enter a valid email address.' });

    // The team already sees every campaign; access here is for people outside it.
    if (adding && await staffRoleOf({ uid: `poc-check:${email}`, email }, db)) {
        return send(res, 400, { success: false, field: 'email', error: 'This person is on the Newbi team, so they already have access.' });
    }
    const ref = db.collection(COLLECTION).doc(campaignId);
    const campRef = db.collection('campaigns').doc(campaignId);
    const at = nowIso();
    const by = pocEmail(token.email) || token.uid;
    let added = null; // the campaign, when this call gave someone new access
    const result = await db.runTransaction(async (tx) => {
        added = null;
        const [snap, camp] = await Promise.all([tx.get(ref), tx.get(campRef)]);
        if (!camp.exists) return { status: 404, error: 'Campaign not found.' };
        const data = snap.exists ? snap.data() : {};
        const emails = (Array.isArray(data.emails) ? data.emails : []).map(pocEmail);
        const people = Array.isArray(data.people) ? data.people : [];
        if (adding) {
            if (emails.includes(email)) return { status: 200 };
            if (emails.length >= POC_MAX) return { status: 400, error: `A campaign can have up to ${POC_MAX} people with access.` };
            added = camp.data();
            tx.set(ref, {
                campaignId,
                emails: [...emails, email],
                people: [...people.filter(p => pocEmail(p.email) !== email), { email, addedAt: at, addedBy: by }],
                updatedAt: at,
                updatedBy: by,
            }, { merge: true });
        } else {
            if (!emails.includes(email)) return { status: 200 };
            tx.set(ref, {
                campaignId,
                emails: emails.filter(e => e !== email),
                people: people.filter(p => pocEmail(p.email) !== email),
                updatedAt: at,
                updatedBy: by,
            }, { merge: true });
        }
        return { status: 200 };
    });
    if (result.status !== 200) return send(res, result.status, { success: false, error: result.error, field: result.field || null });
    console.log(`[campaign-pocs] ${by} ${adding ? 'gave' : 'removed'} ${email} ${adding ? 'access to' : 'from'} ${campaignId}`);

    // Someone new: email them the link. Access stands even if the email doesn't go out.
    let emailed = null;
    if (added) {
        const sent = await deps.emailPoc(email, {
            campaignTitle: str(added.title, 200),
            brand: str(added.brand || added.brandName, 120),
            reviewUrl: `${ADMIN_ORIGIN}/admin/review/${encodeURIComponent(campaignId)}`,
            addedBy: by,
        }, { idempotencyKey: `poc_access_${campaignId}_${email}_${at}`, ref: { collection: COLLECTION, id: campaignId } })
            .catch(e => { console.warn('[campaign-pocs] access email:', e.message); return null; });
        emailed = Boolean(sent?.ok);
    }
    return send(res, 200, { success: true, ...(emailed === null ? {} : { emailed }), ...(await describe(db, campaignId)) });
};

/* ── The POC ──────────────────────────────────────────────────────────── */

/* Their access to one campaign, checked on every call: { campaign, email } or { status, code, error }. */
export const pocAccess = async (db, token, campaignId) => {
    if (!token) return { status: 401, code: 'signed_out', error: 'Please sign in to continue.' };
    const email = trustedEmail(token);
    if (!email) return { status: 403, code: 'unverified', error: 'Verify your email address (or sign in with Google), then try again.' };
    if (!idOk(campaignId)) return { status: 400, code: 'bad_request', error: 'campaignId is required' };
    const [list, camp] = await Promise.all([pocList(db, campaignId), db.collection('campaigns').doc(campaignId).get()]);
    if (!list.emails.includes(email) || !camp.exists) return { status: 403, code: 'no_access', error: NO_ACCESS };
    const campaign = camp.data();
    if (!pocAccessOpen(campaign)) return { status: 403, code: 'closed', error: CLOSED };
    return { campaign, email };
};

const refuse = (res, a) => send(res, a.status, { success: false, code: a.code, error: a.error });

const handleMyCampaigns = async (req, res, { db, token }) => {
    if (!token) return send(res, 401, { success: false, code: 'signed_out', error: 'Please sign in to continue.' });
    const email = trustedEmail(token);
    if (!email) return send(res, 403, { success: false, code: 'unverified', error: 'Verify your email address (or sign in with Google), then try again.' });
    const lists = await db.collection(COLLECTION).where('emails', 'array-contains', email).get();
    const ids = lists.docs.map(d => d.id).filter(idOk).slice(0, 100);
    const snaps = ids.length ? await db.getAll(...ids.map(id => db.collection('campaigns').doc(id))) : [];
    const campaigns = snaps.filter(s => s.exists).map(s => {
        const c = s.data();
        return {
            id: s.id,
            title: str(c.title, 200) || 'Campaign',
            brand: str(c.brand || c.brandName, 120),
            thumbnail: str(c.thumbnail || c.image || c.coverImage, 600),
            status: campaignStatusKey(c),
            active: pocAccessOpen(c),
        };
    });
    return send(res, 200, { success: true, email, campaigns });
};

/* The creator docs behind a campaign: applied, shortlisted, or with work under their uid or id. */
export const loadCreators = async (db, campaignId, campaign, appRecords) => {
    const [joined, chosen] = await Promise.all([
        db.collection('creators').where('joinedCampaigns', 'array-contains', campaignId).get(),
        db.collection('creators').where('shortlistedCampaigns', 'array-contains', campaignId).get(),
    ]);
    const byId = new Map();
    [...joined.docs, ...chosen.docs].forEach(d => byId.set(d.id, { id: d.id, ...d.data() }));
    const known = new Set([...byId.values()].flatMap(creatorKeysOf));
    const missing = [...workKeys(campaign, appRecords)].filter(k => !known.has(k) && idOk(k) && !/^sheet-/.test(k)).slice(0, 300);
    if (missing.length) {
        const direct = await db.getAll(...missing.map(k => db.collection('creators').doc(k)));
        direct.filter(s => s.exists).forEach(s => byId.set(s.id, { id: s.id, ...s.data() }));
        const found = new Set([...byId.values()].flatMap(creatorKeysOf));
        const byUid = missing.filter(k => !found.has(k));
        for (let i = 0; i < byUid.length; i += 30) {
            const q = await db.collection('creators').where('uid', 'in', byUid.slice(i, i + 30)).get();
            q.docs.forEach(d => byId.set(d.id, { id: d.id, ...d.data() }));
        }
    }
    return [...byId.values()];
};

export const loadAppRecords = async (db, campaignId) => {
    const snap = await db.collection('campaigns').doc(campaignId).collection('submissions').get();
    return Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
};

const handleCampaign = async (req, res, { db, token }) => {
    const campaignId = str(req.body?.campaignId, 128);
    const a = await pocAccess(db, token, campaignId);
    if (!a.campaign) return refuse(res, a);
    const appRecords = await loadAppRecords(db, campaignId);
    const creators = await loadCreators(db, campaignId, a.campaign, appRecords);
    return send(res, 200, { success: true, email: a.email, ...buildPocView(campaignId, a.campaign, creators, appRecords) });
};

/* creators/{key}, or the profile that carries this uid. */
const findCreator = async (db, key) => {
    const direct = await db.collection('creators').doc(key).get();
    if (direct.exists) return direct;
    const q = await db.collection('creators').where('uid', '==', key).limit(1).get();
    return q.empty ? null : q.docs[0];
};

const handleShortlist = (deps) => async (req, res, { db, token }) => {
    const campaignId = str(req.body?.campaignId, 128);
    const a = await pocAccess(db, token, campaignId);
    if (!a.campaign) return refuse(res, a);
    const add = req.body?.shortlist !== false;
    const keys = Array.from(new Set((Array.isArray(req.body?.keys) ? req.body.keys : []).map(k => str(k, 128)).filter(idOk))).slice(0, 100);
    if (!keys.length) return send(res, 400, { success: false, error: 'Pick at least one creator.' });

    const appRecords = add ? {} : await loadAppRecords(db, campaignId);
    const at = nowIso();
    const done = [];
    const skipped = [];
    for (const key of keys) {
        const snap = await findCreator(db, key);
        if (!snap) { skipped.push({ key, reason: 'Creator not found' }); continue; }
        const result = await db.runTransaction(async (tx) => {
            const fresh = await tx.get(snap.ref);
            const c = fresh.data() || {};
            const list = Array.isArray(c.shortlistedCampaigns) ? c.shortlistedCampaigns : [];
            const applied = (c.joinedCampaigns || []).includes(campaignId) || list.includes(campaignId);
            if (!applied) return 'Hasn’t applied to this campaign';
            if (add) {
                if (list.includes(campaignId)) return 'done';
                tx.update(snap.ref, {
                    shortlistedCampaigns: [...list, campaignId],
                    [`campaignShortlistedBy.${campaignId}`]: { by: a.email, at, poc: true },
                    updatedAt: at,
                });
                return 'done';
            }
            if (!list.includes(campaignId)) return 'done';
            // Someone who has started sending work stays: the team decides those.
            const keysOf = creatorKeysOf({ ...c, id: fresh.id });
            const hasWork = (a.campaign.tasks || []).some(t => submissionFor(t, keysOf, appRecords));
            if (hasWork) return 'Already sent work, so the Newbi team has to remove them';
            tx.update(snap.ref, {
                shortlistedCampaigns: list.filter(id => id !== campaignId),
                [`campaignShortlistedBy.${campaignId}`]: FieldValue.delete(),
                updatedAt: at,
            });
            return 'done';
        });
        if (result === 'done') done.push(snap.id); else skipped.push({ key, reason: result });
    }

    // The shortlist welcome (email, WhatsApp, push, in-app with the group link), as when the team shortlists.
    // Once per creator: anyone who already got it isn't sent it again.
    let welcomed = 0;
    if (add && done.length) {
        const sent = await deps.sendWelcome(campaignId, done).catch(e => { console.warn('[campaign-pocs] welcome:', e.message); return null; });
        welcomed = (sent?.results || []).filter(r => r.delivery).length;
    }
    console.log(`[campaign-pocs] ${a.email} ${add ? 'shortlisted' : 'unshortlisted'} ${done.length} on ${campaignId}`);
    return send(res, 200, { success: true, done, skipped, welcomed });
};

/* access: who may review. A client dashboard brings its own check (api/_lib/clientDashboard.js). */
const handleReview = (deps, access = pocAccess) => async (req, res, { db, token }) => {
    const campaignId = str(req.body?.campaignId, 128);
    const a = await access(db, token, campaignId);
    if (!a.campaign) return refuse(res, a);
    const taskIds = new Set((a.campaign.tasks || []).map(t => String(t.id)));
    const raw = (Array.isArray(req.body?.reviews) ? req.body.reviews : []).slice(0, 100)
        .map(r => ({ key: str(r?.key, 128), taskId: str(r?.taskId, 128), status: str(r?.status, 20), reason: str(r?.reason ?? r?.rejectionReason, 600) }))
        .filter(r => idOk(r.key) && taskIds.has(r.taskId) && REVIEW_STATUSES.includes(r.status));
    if (!raw.length) return send(res, 400, { success: false, error: 'Nothing to review.' });
    if (raw.some(r => r.status === 'rejected' && !r.reason)) return send(res, 400, { success: false, field: 'reason', error: 'Say what needs to change.' });

    // Each creator's keys (login uid and profile id); someone with no profile is just their key.
    const people = new Map();
    for (const key of new Set(raw.map(r => r.key))) {
        const snap = /^sheet-/.test(key) ? null : await findCreator(db, key);
        const keys = snap ? creatorKeysOf({ ...snap.data(), id: snap.id }) : [key];
        people.set(key, { keys, uid: snap ? (snap.data().uid || snap.id) : key });
    }
    const reviews = raw.map(r => ({ ...r, ...people.get(r.key) }));

    const at = nowIso();
    const by = a.email;
    const campRef = db.collection('campaigns').doc(campaignId);
    const subsRef = campRef.collection('submissions');
    const allKeys = Array.from(new Set(reviews.flatMap(r => r.keys)));
    const outcome = await db.runTransaction(async (tx) => {
        const [camp, ...recSnaps] = await Promise.all([tx.get(campRef), ...allKeys.map(k => tx.get(subsRef.doc(k)))]);
        if (!camp.exists) return { status: 404, error: 'Campaign not found.' };
        const campaign = camp.data();
        if (!pocAccessOpen(campaign)) return { status: 403, code: 'closed', error: CLOSED };
        const records = Object.fromEntries(recSnaps.filter(s => s.exists).map(s => [s.id, s.data()]));
        const appWrites = new Map(); // key → { [taskId]: submission }
        const onCampaignDoc = [];
        const reviewed = [];
        const missing = [];
        reviews.forEach(r => {
            const task = (campaign.tasks || []).find(t => String(t.id) === r.taskId);
            const sub = task ? submissionFor(task, r.keys, records) : null;
            if (!sub) { missing.push({ key: r.key, taskId: r.taskId }); return; }
            if (sub.store === 'app') {
                const tasks = appWrites.get(sub.key) || {};
                tasks[r.taskId] = {
                    ...(records[sub.key]?.tasks?.[r.taskId] || {}),
                    status: r.status,
                    rejectionReason: r.status === 'rejected' ? r.reason : '',
                    reviewedAt: at,
                    reviewedBy: by,
                    reviewedByPoc: true,
                };
                appWrites.set(sub.key, tasks);
            } else {
                onCampaignDoc.push({ taskId: r.taskId, keys: r.keys, status: r.status, reason: r.reason });
            }
            reviewed.push(r);
        });
        appWrites.forEach((tasks, key) => tx.set(subsRef.doc(key), { tasks, updatedAt: at }, { merge: true }));
        if (onCampaignDoc.length) {
            const next = applyCampaignDocReviews(campaign.tasks, onCampaignDoc, { at, by });
            if (next.applied) tx.update(campRef, { tasks: next.tasks });
        }
        return { status: 200, reviewed, missing };
    });
    if (outcome.status !== 200) return send(res, outcome.status, { success: false, code: outcome.code || null, error: outcome.error });

    // Each creator hears about it (email, push, in-app), as when the team reviews.
    if (outcome.reviewed.length) {
        await deps.tellReviewed(campaignId, outcome.reviewed.map(r => ({
            uid: r.uid, taskId: r.taskId, status: r.status === 'approved' ? 'approved' : 'changes', reason: r.reason,
        }))).catch(e => console.warn('[campaign-pocs] review messages:', e.message));
    }
    console.log(`[campaign-pocs] ${by} reviewed ${outcome.reviewed.length} on ${campaignId}`);
    return send(res, 200, { success: true, reviewed: outcome.reviewed.length, missing: outcome.missing, reviewedAt: at });
};

const DEFAULT_DEPS = {
    sendWelcome: (campaignId, ids) => sendShortlistWelcome(campaignId, ids),
    tellReviewed: (campaignId, reviews) => sendSubmissionReviewed(campaignId, reviews),
    emailPoc: (email, data, opts) => sendTransactional('campaign-review-access', email, data, opts),
};

/** The same review, for someone whose access was checked elsewhere: access → { campaign, email } or { status, code, error }. */
export const reviewPosts = (req, res, ctx, access, deps = DEFAULT_DEPS) => handleReview(deps, access)(req, res, ctx);

export const handlePocAction = async (action, req, res, { decodedToken, db = getDb(), deps = DEFAULT_DEPS }) => {
    const ctx = { db, token: decodedToken || null };
    try {
        if (action === 'poc-access') return await handleAccess(req, res, ctx);
        if (action === 'poc-access-add') return await handleAccessChange(true, deps)(req, res, ctx);
        if (action === 'poc-access-remove') return await handleAccessChange(false, deps)(req, res, ctx);
        if (action === 'poc-campaigns') return await handleMyCampaigns(req, res, ctx);
        if (!decodedToken) return send(res, 401, { success: false, code: 'signed_out', error: 'Please sign in to continue.' });
        if (action === 'poc-campaign') return await handleCampaign(req, res, ctx);
        if (action === 'poc-shortlist') return await handleShortlist(deps)(req, res, ctx);
        if (action === 'poc-review') return await handleReview(deps)(req, res, ctx);
        return send(res, 400, { success: false, error: 'Unknown action.' });
    } catch (err) {
        console.error(`[campaign-pocs] ${action}:`, err);
        return send(res, 500, { success: false, error: 'Something went wrong. Please try again.' });
    }
};
