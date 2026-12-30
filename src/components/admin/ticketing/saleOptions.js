import { isDraft } from '../events/eventModel.js';

/*
 * The parts of a ticket sale that aren't about selling: a draft, pinned, a
 * poster of its own, the venue picture, and a guestlist on the same event. Kept
 * apart from saleModel.js, which Ghumi Ghumi trips share. Pure, so it can be tested.
 */

const str = (v) => (v === null || v === undefined ? '' : String(v));
const whole = (v) => Math.max(0, parseInt(v, 10) || 0);

export const saleOptions = (e = null) => ({
    draft: isDraft(e),
    isPinned: Boolean(e?.isPinned),
    // Only when it differs from the banner, which the sale form uses everywhere else.
    poster: e?.image && e?.hubImage && e.image !== e.hubImage ? str(e.image) : '',
    venueLayout: str(e?.venueLayout),
    isGuestlistEnabled: Boolean(e?.isGuestlistEnabled),
    guestlistMode: e?.guestlistMode === 'rsvp' ? 'rsvp' : 'qr',
    maxSpots: Number(e?.maxSpots) > 0 ? str(e.maxSpots) : '',
    perUserLimit: str(Number(e?.perUserLimit) > 0 ? e.perUserLimit : 2),
    entryUntil: str(e?.entryUntil),
    hasGuestlistTask: Boolean(e?.hasGuestlistTask),
    guestlistTask: e?.guestlistTask || null,
});

/** The fields to save next to saleModel's. `original` is the stored event when editing. */
export const saleOptionsPayload = (o, original = null, { asDraft = false } = {}) => {
    const out = {
        isPinned: Boolean(o.isPinned),
        venueLayout: str(o.venueLayout).trim(),
        isGuestlistEnabled: Boolean(o.isGuestlistEnabled),
    };
    if (str(o.poster).trim()) out.image = str(o.poster).trim();
    // Rules of a guestlist that's off are left as they were.
    if (o.isGuestlistEnabled) {
        Object.assign(out, {
            guestlistMode: o.guestlistMode === 'rsvp' ? 'rsvp' : 'qr',
            maxSpots: whole(o.maxSpots), // 0 = no limit
            perUserLimit: Math.max(1, whole(o.perUserLimit)),
            entryUntil: str(o.entryUntil).trim().slice(0, 40),
            hasGuestlistTask: Boolean(o.hasGuestlistTask && o.guestlistTask),
            guestlistTask: o.hasGuestlistTask ? (o.guestlistTask || null) : null,
        });
    }
    // Status is only touched for drafts, so one another screen set stays.
    if (asDraft) out.status = 'draft';
    else if (isDraft(original)) out.status = '';
    return out;
};

export const guestlistProblem = (o) => {
    if (!o.isGuestlistEnabled) return '';
    const per = whole(o.perUserLimit);
    if (per < 1) return 'Spots per person must be at least 1.';
    if (whole(o.maxSpots) && per > whole(o.maxSpots)) return 'Spots per person can’t be more than the guestlist capacity.';
    return '';
};

/** A new event or ticket sale for a campaign starts with what the campaign already says. */
export const eventFromCampaign = (c) => (c ? {
    title: str(c.eventName || c.title).trim(),
    date: /^\d{4}-\d{2}-\d{2}/.test(str(c.eventDate)) ? str(c.eventDate).slice(0, 10) : '',
    time: /^\d{2}:\d{2}$/.test(str(c.eventTime)) ? c.eventTime : '',
    location: str(c.venue).trim(),
    image: str(c.thumbnail).trim(),
} : null);
