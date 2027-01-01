import React from 'react';
import { format } from 'date-fns';
import { GlassChip } from '../components/app';
import { getCampaignSpotsInfo } from '../lib/utils';
import { isPresent } from '../lib/present';
import { shortCityLabel } from '../lib/cityLabel';
import { appPath } from './host';
import { TicketReadyBadge } from './creator/YourTicket';
import { t } from '../i18n';
import { gigPath } from '../lib/gigLink';
import { clock } from './tickets/eventDetails';

/*
 * Card props for the app's data, so every list renders the same Card.
 * Empty values are left as null; Card drops them.
 */

const compact = (n) => {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return null;
    if (v >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, '')}K`;
    return String(v);
};

export const dateLabel = (date) => (date ? format(date, 'EEE d MMM') : null);

/* How long after it's published a campaign counts as new. */
export const NEW_CAMPAIGN_DAYS = 7;

/* Published in the last week (createdAt, else dateAdded). */
export const isNewCampaign = (c, now = Date.now()) => {
    const at = new Date(c?.createdAt || c?.dateAdded || 0).getTime();
    return Number.isFinite(at) && at > 0 && now - at < NEW_CAMPAIGN_DAYS * 24 * 60 * 60 * 1000;
};

/*
 * Where you are in a campaign you're in: 'active' (picked, tasks to do), 'applied'
 * (waiting to hear back) or 'done' (every required task approved), and its short label.
 */
export const campaignStage = ({ shortlisted, progress }) => (progress?.requiredDone ? 'done' : shortlisted ? 'active' : 'applied');
export const campaignStageLabel = ({ shortlisted, progress }) => {
    const stage = campaignStage({ shortlisted, progress });
    if (stage === 'done') return t('Completed');
    // Applied, not picked yet: nothing to do until the team picks you.
    if (stage === 'applied') return t('Applied');
    return progress?.todo ? t('Submit deliverable') : progress?.submitted ? t('In review') : t('Picked · tasks coming soon');
};

/*
 * from: the current location, so the campaign opens as a sheet over the list.
 * progress: taskProgress() for a campaign you're in (Deliverables).
 * status: a label for where you are in it ("2 to do"), shown in place of "Applied".
 * isNew: newly published and open to you; shown on campaigns you haven't applied to.
 */
export function campaignCard(c, { applied = false, from = null, progress = null, status = null, isNew = false } = {}) {
    const spots = getCampaignSpotsInfo(c, []);
    const followers = compact(c.minInstagramFollowers);
    const tasks = (c.tasks || []).length;
    const fewLeft = spots.hasSpots && !spots.isFull && spots.spotsLeft <= 10;
    return {
        type: 'campaign',
        image: c.thumbnail || null,
        ambientColor: c.ambientColor,
        title: c.title,
        eyebrow: c.brand,
        eyebrowLogo: c.brandLogo || null,
        chips: [{ label: shortCityLabel(c.targetCity) }],
        // "Ticket ready" (Phase 5) shows ahead of the status; it renders nothing without a ticket.
        // Spots left is a meta pill, so it isn't repeated here.
        badges: (
            <>
                <TicketReadyBadge campaignId={c.id} />
                {progress?.requiredDone
                    ? <GlassChip label={t('Completed')} tone="accent" />
                    : status
                        ? <GlassChip label={status} tone="accent" />
                        : applied
                            ? <GlassChip label={t('Applied')} tone="accent" />
                            : isNew ? <GlassChip label={t('New · open to you')} tone="accent" /> : null}
            </>
        ),
        // Spots and the follower minimum are for deciding to apply; once you have, they're noise.
        meta: [
            { label: spots.hasSpots && !applied ? (spots.spotsLeft === 1 ? t('{count} spot left', { count: spots.spotsLeft }) : t('{count} spots left', { count: spots.spotsLeft })) : null, tone: fewLeft ? 'warn' : 'default' },
        ],
        stats: [
            { label: t('Reward'), value: c.reward, tone: 'accent' },
            { label: t('Tasks'), value: tasks ? (tasks === 1 ? t('1 task') : t('{count} tasks', { count: tasks })) : null },
            { label: t('Followers'), value: followers && !applied ? t('{count}+ followers', { count: followers }) : null },
        ],
        progress: progress && progress.total ? Math.round((progress.approved / progress.total) * 100) : null,
        cta: { label: applied ? t('Open campaign') : t('View brief') },
        to: appPath(`/c/${c.id}`),
        linkState: from ? { backgroundLocation: from } : undefined,
    };
}

const FEED_CTA = { guestlist: 'Get on the list', gig: 'View gig', giveaway: 'Enter giveaway', form: 'Open form' };

/* What it is, where a show's price would be. */
const FEED_KIND = { guestlist: 'Guestlist', giveaway: 'Giveaway', form: 'Form' };

/* from: the current location, so the guestlist, giveaway or form opens as a sheet over the list. */
export function feedCard(item, { from = null } = {}) {
    // A gig opens its own page (/gig/:id); gigs aren't listed, but an event card can point at one.
    const to = item.to || (item.type === 'gig' ? appPath(gigPath(item.id)) : undefined);
    return {
        type: item.type,
        image: item.image,
        ambientColor: item.ambientColor,
        title: item.title,
        chips: [{ label: [item.venue, item.city].filter(isPresent).join(', ') }],
        badges: item.label ? <GlassChip label={item.label} tone="accent" /> : null,
        meta: [{ label: dateLabel(item.date) }],
        stats: [{ label: t('Entry'), value: FEED_KIND[item.type] ? t(FEED_KIND[item.type]) : null, tone: 'accent' }],
        cta: { label: t(FEED_CTA[item.type] || 'Open') },
        to,
        linkState: from && to && item.type !== 'gig' ? { backgroundLocation: from } : undefined,
    };
}

/*
 * An upcoming show on Home: ticket sales, an event or a guestlist, each as
 * { id, title, image, ambientColor, day: 'YYYY-MM-DD', time, venue, city, category, ticketed, guestlist, price, giveawaySlug }.
 * from: the current location, so a guestlist opens as a sheet over the list.
 * Volunteer gigs aren't shown: they're shared as links (/gig/:id) only.
 */
export function showCard(e, { from = null } = {}) {
    const day = e.day ? new Date(`${e.day}T00:00:00`) : null;
    // A giveaway's home card opens the giveaway, as a sheet over Home.
    if (!e.ticketed && !e.guestlist && e.giveawaySlug) {
        return {
            type: 'giveaway',
            image: e.image || null,
            ambientColor: e.ambientColor,
            title: e.title,
            chips: [{ label: e.city }],
            meta: [{ label: day && !Number.isNaN(day.getTime()) ? t('Closes {date}', { date: dateLabel(day) }) : null }],
            stats: [{ label: t('Entry'), value: t('Giveaway'), tone: 'accent' }],
            cta: { label: t('Enter giveaway') },
            to: appPath(`/community/giveaways/${encodeURIComponent(e.giveawaySlug)}`),
            linkState: from ? { backgroundLocation: from } : undefined,
        };
    }
    return {
        type: 'event',
        image: e.image || null,
        ambientColor: e.ambientColor,
        title: e.title,
        chips: [{ label: [e.venue, e.city].filter(isPresent).join(', ') }],
        meta: [
            { label: day && !Number.isNaN(day.getTime()) ? dateLabel(day) : null },
            { label: isPresent(e.time) ? clock(e.time) : null },
        ],
        stats: [
            { label: e.ticketed ? t('Tickets') : t('Entry'), value: e.ticketed ? (e.price ? t('From ₹{price}', { price: Number(e.price).toLocaleString('en-IN') }) : t('On sale')) : e.guestlist ? t('Guestlist') : null, tone: 'accent' },
        ],
        cta: e.ticketed || e.guestlist ? { label: e.ticketed ? t('Get tickets') : t('Get on the list') } : false,
        to: e.ticketed ? appPath(`/tickets/${encodeURIComponent(e.id)}`)
            : e.guestlist ? appPath(`/community/g/${e.id}`) : undefined,
        // A show or guestlist opens as a sheet over Home.
        linkState: (e.ticketed || e.guestlist) && from ? { backgroundLocation: from } : undefined,
    };
}
