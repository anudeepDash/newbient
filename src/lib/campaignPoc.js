/*
 * Campaign POCs: people outside the team (usually the brand's point of contact)
 * who can, for one campaign only, shortlist its applicants and approve or ask for
 * changes on its deliverables. Nothing else: no tickets, payments, messages,
 * edits or other campaigns.
 *
 *   campaign_pocs/{campaignId}
 *       { campaignId, emails: [lowercased], people: [{ email, addedAt, addedBy }], updatedAt, updatedBy }
 *       Browsers never read or write it (firestore.rules denies them); only
 *       api/_lib/campaignPocs.js does, and only founders, super admins and developers change it.
 *
 * Access lasts while the campaign isn't Closed. Closing the campaign ends it for
 * every POC at once (reopening it brings it back), checked by the server on
 * every call, so nothing has to be cleaned up.
 *
 * Shared by the server (api/_lib/campaignPocs.js) and the review page
 * (src/pages/CampaignReview), so both read submissions the same way. No
 * browser-only imports here.
 */
import { isCampaignCityMatch } from './constants.js';

export const POC_MAX = 10;

export const pocEmail = (value) => String(value || '').trim().toLowerCase();
export const isPocEmail = (value) => {
    const e = pocEmail(value);
    return e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
};

/* Same reading as the admin's campaignStatus: Open, Draft, Live, anything else is Closed. */
export const campaignStatusKey = (campaign) => {
    const s = String(campaign?.status || 'Open').toLowerCase();
    if (s === 'open' || s === 'draft' || s === 'live') return s;
    return 'closed';
};

/** A POC can work on the campaign until it's Closed. */
export const pocAccessOpen = (campaign) => Boolean(campaign) && campaignStatusKey(campaign) !== 'closed';

export const REVIEW_STATUSES = ['approved', 'rejected'];

const millis = (raw) => {
    if (!raw) return 0;
    if (typeof raw === 'number') return raw;
    if (typeof raw === 'string') {
        const p = Date.parse(raw);
        return Number.isNaN(p) ? 0 : p;
    }
    if (typeof raw.toMillis === 'function') return raw.toMillis();
    if (typeof raw.toDate === 'function') return raw.toDate().getTime();
    if (typeof raw.seconds === 'number') return raw.seconds * 1000;
    if (typeof raw._seconds === 'number') return raw._seconds * 1000;
    return 0;
};
const iso = (raw) => {
    const ms = millis(raw);
    return ms ? new Date(ms).toISOString() : null;
};

export const creatorKeysOf = (creator) => Array.from(new Set([creator?.uid, creator?.id].filter(Boolean).map(String)));

export const isGuestKey = (key) => /^sheet-(ig|p)-/.test(String(key || ''));

/*
 * One creator's submission for one deliverable. App submissions
 * (campaigns/{id}/submissions/{uid}, `appRecords` keyed by uid) win; then the
 * newest on the campaign doc (task.submissions, under the uid or the profile id);
 * then the oldest records, which only listed people in completedBy/verifiedBy.
 */
export const submissionFor = (task, keys, appRecords = {}) => {
    const taskId = String(task?.id);
    for (const key of keys) {
        const sub = appRecords?.[key]?.tasks?.[taskId];
        if (sub?.status) return { ...sub, key, store: 'app' };
    }
    const found = keys
        .map(key => (task?.submissions?.[key]?.status ? { ...task.submissions[key], key, store: 'campaign' } : null))
        .filter(Boolean)
        .sort((a, b) => millis(b.reviewedAt || b.submittedAt) - millis(a.reviewedAt || a.submittedAt));
    if (found.length) return found[0];
    for (const key of keys) {
        if ((task?.verifiedBy || []).includes(key)) return { status: 'approved', key, store: 'campaign', legacy: true };
        if ((task?.completedBy || []).includes(key)) return { status: 'submitted', key, store: 'campaign', legacy: true };
    }
    return null;
};

/* What a POC sees of a submission: the work and its review, nothing about who reviewed it. */
const publicWork = (sub) => {
    if (!sub?.status) return null;
    const link = (v) => (/^https?:\/\//i.test(String(v || '')) ? String(v) : '');
    return {
        status: ['submitted', 'approved', 'rejected'].includes(sub.status) ? sub.status : 'submitted',
        contentLink: link(sub.contentLink),
        proofUrl: link(sub.proofUrl || sub.screenshotUrl),
        note: String(sub.note || '').slice(0, 600),
        submittedAt: iso(sub.submittedAt),
        reviewedAt: iso(sub.reviewedAt),
        rejectionReason: sub.status === 'rejected' ? String(sub.rejectionReason || '').slice(0, 600) : '',
        ...(sub.legacy ? { legacy: true } : {}),
        ...(sub.test ? { test: true } : {}),
    };
};

/** Every key with work on any of the campaign's deliverables (campaign doc and app records). */
export const workKeys = (campaign, appRecords = {}) => {
    const keys = new Set();
    (campaign?.tasks || []).forEach(t => {
        Object.entries(t?.submissions || {}).forEach(([k, s]) => { if (s?.status) keys.add(k); });
        [...(t?.completedBy || []), ...(t?.verifiedBy || [])].forEach(k => { if (k) keys.add(String(k)); });
    });
    Object.entries(appRecords || {}).forEach(([k, rec]) => {
        if (Object.values(rec?.tasks || {}).some(s => s?.status)) keys.add(k);
    });
    return keys;
};

const handleOf = (c) => String(c?.instagram || '').replace(/^@/, '').trim();
const nichesOf = (c) => {
    const list = Array.isArray(c?.specializations) ? c.specializations : (Array.isArray(c?.niches) ? c.niches : []);
    return Array.from(new Set([...list, c?.category, c?.niche].filter(Boolean).map(String))).slice(0, 3);
};
const newbiIdOf = (c) => {
    const id = c?.creatorId || (c?.uid ? String(c.uid).slice(0, 8) : null);
    return id ? String(id).toUpperCase() : '';
};

/*
 * The campaign as a POC sees it. Only what the brand's client sheet already
 * carries (Newbi ID, name, Instagram, followers, city, niche, college): never a
 * phone number, email, payment, internal note or the team's private "Considering" list.
 *   creators:   the creator docs that applied, were shortlisted or sent work ({ id, ...data })
 *   appRecords: campaigns/{id}/submissions docs, keyed by doc id
 */
export const buildPocView = (campaignId, campaign, creators = [], appRecords = {}) => {
    const tasks = (campaign?.tasks || []).map(t => ({
        id: String(t.id),
        title: String(t.title || 'Deliverable'),
        taskType: t.taskType || 'custom',
        platform: t.platform || 'instagram',
        required: t.priority !== 'optional',
        deadline: t.deadline || '',
    }));
    const min = Number(campaign?.minInstagramFollowers || 0);
    const known = new Set();
    const entries = [];

    (creators || []).forEach(creator => {
        const keys = creatorKeysOf(creator);
        keys.forEach(k => known.add(k));
        const shortlisted = (creator.shortlistedCampaigns || []).includes(campaignId);
        const applied = (creator.joinedCampaigns || []).includes(campaignId) || shortlisted;
        const work = {};
        (campaign?.tasks || []).forEach(t => {
            const w = publicWork(submissionFor(t, keys, appRecords));
            if (w) work[String(t.id)] = w;
        });
        if (!applied && !Object.keys(work).length) return;
        const followers = Number(creator.instagramFollowers || 0);
        entries.push({
            key: String(creator.id),
            name: String(creator.name || creator.displayName || ''),
            newbiId: newbiIdOf(creator),
            instagram: handleOf(creator),
            followers,
            city: String(creator.city || ''),
            niches: nichesOf(creator),
            college: String(creator.collegeName || creator.college || ''),
            photo: String(creator.profilePicture || creator.instagramProfilePic || creator.profilePic || creator.photoURL || ''),
            applied,
            shortlisted,
            notSelected: !shortlisted && creator.campaignStages?.[campaignId] === 'declined',
            meetsCriteria: (min <= 0 || followers >= min) && isCampaignCityMatch(campaign?.targetCity, creator.city),
            work,
        });
    });

    // Work under a key that matches no profile: a sheet guest or an old unlinked profile.
    // Reviewable in Deliverables, never shortlisted from here.
    [...workKeys(campaign, appRecords)].filter(k => !known.has(k)).forEach(key => {
        const work = {};
        (campaign?.tasks || []).forEach(t => {
            const w = publicWork(submissionFor(t, [key], appRecords));
            if (w) work[String(t.id)] = w;
        });
        if (!Object.keys(work).length) return;
        const guest = appRecords?.[key]?.guest
            || (campaign?.tasks || []).map(t => t?.submissions?.[key]?.guest).find(Boolean) || {};
        const handle = String(guest.instagram || (String(key).startsWith('sheet-ig-') ? String(key).slice(9).replace(/-/g, '.') : '')).replace(/^@/, '');
        entries.push({
            key,
            name: String(guest.name || ''),
            newbiId: '',
            instagram: handle,
            followers: 0,
            city: '',
            niches: [],
            college: '',
            photo: '',
            applied: false,
            shortlisted: false,
            notSelected: false,
            meetsCriteria: false,
            orphan: true,
            work,
        });
    });

    return {
        campaign: {
            id: campaignId,
            title: String(campaign?.title || 'Campaign'),
            brand: String(campaign?.brand || campaign?.brandName || ''),
            thumbnail: String(campaign?.thumbnail || campaign?.image || campaign?.coverImage || ''),
            status: campaignStatusKey(campaign),
            targetCity: String(campaign?.targetCity || ''),
            minInstagramFollowers: min,
            totalSpots: Number(campaign?.totalSpots || campaign?.spots || 0) || null,
            tasks,
        },
        entries,
    };
};

/*
 * Applies reviews to deliverables kept on the campaign doc (task.submissions,
 * plus the old verifiedBy list), the same way the admin does. Returns the new
 * tasks list and how many submissions changed.
 *   reviews: [{ taskId, keys, status: 'approved' | 'rejected', reason }]
 */
export const applyCampaignDocReviews = (tasks, reviews, { at, by }) => {
    let applied = 0;
    const next = (tasks || []).map(t => {
        const mine = reviews.filter(r => String(r.taskId) === String(t.id));
        if (!mine.length) return t;
        const submissions = { ...(t.submissions || {}) };
        let verifiedBy = Array.from(t.verifiedBy || []);
        let touched = false;
        mine.forEach(r => {
            r.keys.forEach(key => {
                if (submissions[key]?.status) {
                    submissions[key] = {
                        ...submissions[key],
                        status: r.status,
                        rejectionReason: r.status === 'rejected' ? (r.reason || '') : '',
                        reviewedAt: at,
                        reviewedBy: by,
                        reviewedByPoc: true,
                    };
                    applied += 1;
                    touched = true;
                } else if ((t.completedBy || []).includes(key) || verifiedBy.includes(key)) {
                    // The oldest records: only the lists. Give them a real record so the review sticks.
                    submissions[key] = {
                        status: r.status, contentLink: '', proofUrl: '', submittedAt: at,
                        rejectionReason: r.status === 'rejected' ? (r.reason || '') : '', reviewedAt: at, reviewedBy: by, reviewedByPoc: true,
                    };
                    applied += 1;
                    touched = true;
                }
                if (r.status === 'approved' && !verifiedBy.includes(key) && submissions[key]?.status) verifiedBy = [...verifiedBy, key];
                if (r.status === 'rejected') verifiedBy = verifiedBy.filter(k => k !== key);
            });
        });
        return touched ? { ...t, submissions, verifiedBy } : t;
    });
    return { tasks: next, applied };
};
