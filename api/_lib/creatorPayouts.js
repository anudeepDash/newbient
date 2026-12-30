/**
 * Paying creators from a campaign's Applicants tab, kept in step with Spends.
 *
 *   creators/{id}.campaignPayouts[campaignId] { status: 'paid', amount, paidAt, note, method, accountType,
 *                                               recordedAt, paidBy, spendId?, spendCheck? }
 *   spends/creator-payout_{campaignId}_{creatorId}   one per creator per campaign, so saving twice never adds two
 *
 * A new payout adds its Spend, editing it updates that Spend, undoing it marks it Cancelled.
 * Nothing is counted twice:
 *   · a payout from before this (no spendId) may have been logged by hand: editing it adds nothing.
 *     Founders and developers go through those in Spends and add them, or say they're already logged.
 *   · someone already paid through Outreach for the campaign has a Spend from there (outreachDeliver.js).
 *
 * Served by /api/creator-join?action=…
 *   creator-payout          { campaignId, creatorIds, payout | null }          staff
 *   creator-payouts-missing {}                                                 founders and developers
 *   creator-payouts-settle  { items: [{ creatorId, campaignId }], add }        founders and developers
 */
import { nowIso } from './db.js';
import { PAYOUT_METHODS } from '../../src/lib/outreach/deliverables.js';
import { FINANCE_ROLES } from '../../src/constants/roles.js';

export const CREATOR_PAYOUT_ACTIONS = new Set(['creator-payout', 'creator-payouts-missing', 'creator-payouts-settle']);
const MAX = 100;

const idOk = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
const str = (v, n = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const dayOf = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : null);
const methodLabel = (m) => PAYOUT_METHODS.find(x => x.value === m)?.label || 'Other';
const nameOf = (c) => str(c?.name || c?.displayName || c?.email || 'Creator', 120);

export const spendIdFor = (campaignId, creatorId) => `creator-payout_${campaignId}_${creatorId}`;

/** The payout as typed, or what's wrong with it. ₹0 is fine: paid in products or tickets, no Spend. */
export const readPayout = (p = {}) => {
    const amount = Math.round((Number(p.amount) || 0) * 100) / 100;
    if (!(amount >= 0) || amount > 1e7) return { error: 'Check the amount.' };
    const paidAt = dayOf(p.paidAt);
    if (!paidAt) return { error: 'Choose the date it was paid.' };
    return {
        value: {
            amount, paidAt, note: str(p.note),
            method: PAYOUT_METHODS.some(m => m.value === p.method) ? p.method : 'other',
            accountType: p.accountType === 'personal' ? 'personal' : 'newbi',
        },
    };
};

const spendFor = ({ campaign, campaignId, creator, creatorId, payout }) => ({
    title: `Creator payout: ${campaign?.title || 'campaign'}`,
    amount: payout.amount,
    payoutType: 'Creator Payout',
    date: dayOf(payout.paidAt),
    accountType: payout.accountType || 'newbi',
    paymentMode: methodLabel(payout.method),
    status: 'Paid',
    notes: payout.note || 'Paid from the campaign’s Applicants',
    receiverName: nameOf(creator),
    paidTo: nameOf(creator),
    paidBy: payout.accountType === 'personal' ? 'Team Member' : 'Newbi Core',
    source: 'campaign',
    linkedCampaignId: campaignId,
    linkedCreatorId: creatorId,
});

const findCreator = async (db, id) => {
    const snap = await db.collection('creators').doc(id).get();
    if (snap.exists) return snap.id;
    const byUid = await db.collection('creators').where('uid', '==', id).limit(1).get();
    return byUid.empty ? null : byUid.docs[0].id;
};

/** Already paid for this campaign through Outreach (their application is linked to their profile)? */
const paidInOutreach = async (db, tx, campaignId, creatorId) => {
    const q = db.collection('campaigns').doc(campaignId).collection('applications').where('creatorId', '==', creatorId);
    return (await (tx ? tx.get(q) : q.get())).docs.some(d => d.data().payout?.status === 'paid');
};

const payOne = async (db, { campaignId, campaign, id, payout, actor }) => {
    const creatorId = await findCreator(db, id);
    if (!creatorId) return { id, ok: false, error: 'Creator not found.' };
    const ref = db.collection('creators').doc(creatorId);
    const spendRef = db.collection('spends').doc(spendIdFor(campaignId, creatorId));
    const out = await db.runTransaction(async (tx) => {
        const creator = (await tx.get(ref)).data() || {};
        const before = creator.campaignPayouts?.[campaignId] || null;
        const spend = await tx.get(spendRef);
        const elsewhere = payout ? await paidInOutreach(db, tx, campaignId, creatorId) : false;
        const now = nowIso();
        const by = { updatedAt: now, updatedByEmail: actor.email };
        const cancelSpend = () => { if (spend.exists && spend.data().status !== 'Cancelled') tx.update(spendRef, { status: 'Cancelled', cancelledAt: now, cancelledBy: actor.email, ...by }); };
        const field = `campaignPayouts.${campaignId}`;

        if (!payout) {
            if (before?.spendId === spendRef.id) cancelSpend();
            tx.update(ref, { [field]: null });
            return { spend: before?.spendId === spendRef.id && spend.exists ? 'cancelled' : 'none' };
        }

        const record = { status: 'paid', ...payout, recordedAt: now, paidBy: actor.email };
        const paidBefore = before?.status === 'paid';
        // From before Spends were kept in step, or already sorted out by hand: it stays as finance left it.
        if (paidBefore && !before.spendId && Number(before.amount) > 0) {
            tx.update(ref, { [field]: { ...record, ...(before.spendCheck ? { spendCheck: before.spendCheck } : {}) } });
            return { spend: 'unchanged' };
        }
        // Linked to a Spend someone logged by hand: that one is theirs to edit.
        if (paidBefore && before.spendId && before.spendId !== spendRef.id) {
            tx.update(ref, { [field]: { ...record, spendId: before.spendId } });
            return { spend: 'unchanged' };
        }
        if (!(payout.amount > 0) || elsewhere) {
            if (before?.spendId === spendRef.id) cancelSpend();
            tx.update(ref, { [field]: { ...record, ...(elsewhere ? { spendCheck: 'outreach' } : {}) } });
            return { spend: elsewhere ? 'outreach' : 'none' };
        }
        // Finance deleted its Spend: an edit doesn't bring it back.
        if (paidBefore && before.spendId && !spend.exists) {
            tx.update(ref, { [field]: { ...record, spendCheck: 'deleted' } });
            return { spend: 'unchanged' };
        }
        const doc = spendFor({ campaign, campaignId, creator, creatorId, payout });
        tx.set(spendRef, {
            ...doc,
            ...(spend.exists ? { createdAt: spend.data().createdAt || now, createdByEmail: spend.data().createdByEmail || null, ...by } : { createdAt: now, createdBy: actor.uid, createdByEmail: actor.email }),
        });
        tx.update(ref, { [field]: { ...record, spendId: spendRef.id } });
        return { spend: paidBefore ? 'updated' : 'added', spendId: spendRef.id };
    });
    return { id, ok: true, ...out };
};

const inBatches = async (list, size, fn) => {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(...await Promise.all(list.slice(i, i + size).map(fn)));
    return out;
};

/** Marks creators paid (or, with payout null, undoes it). */
export const payCreators = async (db, body, actor) => {
    const campaignId = body.campaignId;
    const ids = [...new Set((Array.isArray(body.creatorIds) ? body.creatorIds : []).filter(idOk))].slice(0, MAX);
    if (!idOk(campaignId) || !ids.length) return { status: 400, body: { success: false, error: 'Missing who to pay.' } };
    const snap = await db.collection('campaigns').doc(campaignId).get();
    if (!snap.exists) return { status: 404, body: { success: false, error: 'Campaign not found.' } };
    let payout = null;
    if (body.payout) {
        const read = readPayout(body.payout);
        if (read.error) return { status: 400, body: { success: false, code: 'invalid', error: read.error } };
        payout = read.value;
    }
    const results = await inBatches(ids, 5, id => payOne(db, { campaignId, campaign: snap.data(), id, payout, actor }).catch((err) => {
        console.error('[creator-payout]', id, err.message);
        return { id, ok: false, error: 'Could not save.' };
    }));
    return { status: 200, body: { success: true, results } };
};

const words = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 1);
/** Spends that could be this payout, logged by hand: the same amount, to a name that shares a word, not cancelled. */
export const likelySpends = (row, spends) => {
    const name = new Set(words(row.name));
    return spends.filter(s => s.status !== 'Cancelled' && Math.abs(Number(s.amount) - row.amount) < 1
        && words(`${s.receiverName || ''} ${s.paidTo || ''} ${s.title || ''}`).some(w => name.has(w)));
};

/** Past payouts with no Spend, newest first, each with the Spends that look like it. */
export const missingPayouts = async (db) => {
    const [creators, campaigns, spendSnap] = await Promise.all([
        db.collection('creators').select('name', 'displayName', 'email', 'campaignPayouts').get(),
        db.collection('campaigns').get(),
        db.collection('spends').get(),
    ]);
    const titles = new Map(campaigns.docs.map(d => [d.id, d.data().title || 'Campaign']));
    const spends = spendSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const open = [];
    creators.docs.forEach(d => {
        const c = d.data();
        Object.entries(c.campaignPayouts || {}).forEach(([campaignId, p]) => {
            if (p?.status !== 'paid' || !(Number(p.amount) > 0) || p.spendId || p.spendCheck) return;
            open.push({ creatorId: d.id, campaignId, name: nameOf(c), campaign: titles.get(campaignId) || 'A deleted campaign', amount: Number(p.amount), paidAt: dayOf(p.paidAt) || dayOf(p.recordedAt), note: str(p.note) });
        });
    });
    // The ones paid through Outreach already have a Spend.
    const outreach = await inBatches(open, 10, r => (titles.has(r.campaignId) ? paidInOutreach(db, null, r.campaignId, r.creatorId) : false));
    return open.filter((_, i) => !outreach[i])
        .map(r => ({ ...r, matches: likelySpends(r, spends).slice(0, 3).map(s => ({ id: s.id, title: str(s.title, 120), to: str(s.receiverName || s.paidTo, 120), amount: Number(s.amount), date: dayOf(s.date) || dayOf(s.createdAt) })) }))
        .sort((a, b) => String(b.paidAt || '').localeCompare(String(a.paidAt || '')));
};

/** Adds the Spend for past payouts, or notes that they're already logged (so they leave the list). */
export const settlePayouts = async (db, body, actor) => {
    const items = (Array.isArray(body.items) ? body.items : []).filter(i => idOk(i?.creatorId) && idOk(i?.campaignId)).slice(0, MAX);
    const results = await inBatches(items, 5, async ({ creatorId, campaignId }) => {
        const ref = db.collection('creators').doc(creatorId);
        const spendRef = db.collection('spends').doc(spendIdFor(campaignId, creatorId));
        try {
            const done = await db.runTransaction(async (tx) => {
                const creator = (await tx.get(ref)).data();
                const campaign = (await tx.get(db.collection('campaigns').doc(campaignId))).data();
                const spend = await tx.get(spendRef);
                const payout = creator?.campaignPayouts?.[campaignId];
                if (payout?.status !== 'paid' || payout.spendId || payout.spendCheck) return 'done already';
                const field = `campaignPayouts.${campaignId}`;
                if (body.add !== true) {
                    tx.update(ref, { [`${field}.spendCheck`]: 'logged', [`${field}.spendCheckedBy`]: actor.email });
                    return 'logged';
                }
                if (!spend.exists || spend.data().status === 'Cancelled') {
                    const paid = { ...payout, paidAt: dayOf(payout.paidAt) || dayOf(payout.recordedAt) || nowIso().slice(0, 10) };
                    tx.set(spendRef, { ...spendFor({ campaign, campaignId, creator, creatorId, payout: paid }), createdAt: nowIso(), createdBy: actor.uid, createdByEmail: actor.email });
                }
                tx.update(ref, { [`${field}.spendId`]: spendRef.id });
                return 'added';
            });
            return { creatorId, campaignId, ok: true, done };
        } catch (err) {
            console.error('[creator-payouts-settle]', creatorId, err.message);
            return { creatorId, campaignId, ok: false };
        }
    });
    return { success: true, results };
};

export const handleCreatorPayoutAction = async (action, req, res, { db, decodedToken, isStaff, role }) => {
    const send = (status, body) => res.status(status).json(body);
    if (req.method !== 'POST') return send(405, { success: false, error: 'Method not allowed' });
    if (!decodedToken) return send(401, { success: false, code: 'AUTH', error: 'Please sign in to continue.' });
    const actor = { uid: decodedToken.uid || null, email: decodedToken.email || null };
    try {
        if (action === 'creator-payout') {
            if (!(await isStaff())) return send(403, { success: false, code: 'FORBIDDEN', error: 'Only the Newbi team can do this.' });
            const out = await payCreators(db, req.body || {}, actor);
            return send(out.status, out.body);
        }
        if (!FINANCE_ROLES.includes(await role())) return send(403, { success: false, code: 'FORBIDDEN', error: 'Only founders and developers can see spends.' });
        if (action === 'creator-payouts-settle') return send(200, await settlePayouts(db, req.body || {}, actor));
        return send(200, { success: true, payouts: await missingPayouts(db) });
    } catch (err) {
        console.error(`[${action}]`, err);
        return send(500, { success: false, code: 'SERVER', error: 'Something went wrong. Please try again.' });
    }
};
