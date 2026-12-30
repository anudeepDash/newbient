/*
 * How the things in the admin belong together. Pure, so it can be tested.
 *
 * Everything hangs off two hubs: a campaign and an event (a ticket sale is an
 * event). A campaign points at its event (campaigns.eventId). Everything else
 * can point at a campaign and at an event with relatedCampaignId and
 * relatedEventId. Those two names are only ever set by a person linking things
 * here, so they never touch the fields other code already relies on
 * (guestlists.eventId and announcements.linkedEventId, which copy details over).
 */

const enc = encodeURIComponent;
const join = (...parts) => parts.filter(Boolean).join(' · ');

/** `page` is the id in adminNavigation.js: someone who can't open that page doesn't see the kind. */
export const LINK_KINDS = {
    campaign: { label: 'Campaign', plural: 'Campaigns', store: 'campaigns', page: 'campaigns', title: x => x.title, meta: x => join(x.brand, x.status), to: x => `/admin/campaigns/manage/${enc(x.id)}` },
    event: {
        label: 'Event', plural: 'Events and ticket sales', store: 'upcomingEvents', page: 'ticketing', title: x => x.title,
        meta: x => join(x.isTicketed ? 'Ticket sale' : x.isGuestlistEnabled ? 'Guestlist' : 'Event', String(x.date || '').slice(0, 10), x.location),
        to: x => `/admin/ticketing?eventId=${enc(x.id)}`,
    },
    guestlist: { label: 'Guestlist', plural: 'Guestlists', store: 'guestlists', page: 'guestlists', title: x => x.title, meta: x => join(String(x.date || '').slice(0, 10), x.location), to: x => `/admin/guestlists?eventId=${enc(x.id)}` },
    proposal: { label: 'Proposal', plural: 'Proposals', store: 'proposals', page: 'proposals', title: x => x.campaignName || x.clientName, meta: x => join(x.proposalNumber, x.clientName, x.status || 'Draft'), to: x => `/admin/proposals?proposal=${enc(x.id)}` },
    contract: { label: 'Contract', plural: 'Contracts', store: 'agreements', page: 'contracts', title: x => x.details?.projectName || x.parties?.secondParty?.name, meta: x => join(x.agreementNumber, x.parties?.secondParty?.name, x.status || 'Draft'), to: x => `/admin/agreements?contract=${enc(x.id)}` },
    invoice: { label: 'Invoice', plural: 'Invoices', store: 'invoices', page: 'invoices', title: x => x.clientName, meta: x => join(x.invoiceNumber, x.status), to: x => `/admin/invoices?invoice=${enc(x.id)}` },
    giveaway: { label: 'Giveaway', plural: 'Giveaways', store: 'giveaways', page: 'giveaways', title: x => x.title || x.name, meta: x => join(x.status), to: x => `/admin/giveaways?edit=${enc(x.id)}` },
    gig: { label: 'Volunteer gig', plural: 'Volunteer gigs', store: 'volunteerGigs', page: 'gigs', title: x => x.title, meta: x => join(x.status, x.location), to: x => `/admin/volunteer-gigs?edit=${enc(x.id)}` },
    form: { label: 'Form', plural: 'Forms', store: 'forms', page: 'forms', title: x => x.title, meta: x => join(x.status), to: x => `/admin/forms/edit/${enc(x.id)}` },
    announcement: { label: 'Announcement', plural: 'Announcements', store: 'announcements', page: 'announcements', title: x => x.title, meta: x => join(String(x.date || '').slice(0, 10)), to: x => `/admin/announcements?id=${enc(x.id)}` },
    spend: { label: 'Spend', plural: 'Spends', store: 'spends', page: 'spends', title: x => x.title || x.receiverName, meta: x => join(x.status), to: x => `/admin/spends?q=${enc(x.title || '')}` },
};

export const isHub = (kind) => kind === 'campaign' || kind === 'event';

/** What one item points at. `own` marks the links made here, the only ones that can be removed here. */
export const linksOf = (kind, x = {}) => {
    if (kind === 'campaign') return { campaignId: '', eventId: x.eventId || '', own: {} };
    if (kind === 'event') return { campaignId: '', eventId: '', own: {} };
    const older = {
        campaignId: kind === 'spend' ? x.linkedCampaignId : '',
        eventId: kind === 'announcement' ? x.linkedEventId : kind === 'guestlist' ? (x.eventId || x.linkedEventId) : '',
    };
    return {
        campaignId: x.relatedCampaignId || older.campaignId || '',
        eventId: x.relatedEventId || older.eventId || '',
        own: { campaign: Boolean(x.relatedCampaignId), event: Boolean(x.relatedEventId) },
    };
};

const list = (data, kind) => data[LINK_KINDS[kind].store] || [];
const byId = (data, kind, id) => (id ? list(data, kind).find(x => x.id === id) : null);

/**
 * Everything connected to one item, in LINK_KINDS order:
 * [{ kind, id, item, via, remove }]. `via` says how when it isn't linked
 * directly ("through Summer tour"); `remove` is the change that unlinks it.
 */
export const connectedTo = (kind, item, data) => {
    if (!item?.id) return [];
    const found = new Map();
    const add = (k, x, via = '', remove = null) => {
        const key = `${k}:${x?.id}`;
        if (!x?.id || (k === kind && x.id === item.id)) return;
        // Linked directly wins over linked through something else.
        if (!found.has(key) || (found.get(key).via && !via)) found.set(key, { kind: k, id: x.id, item: x, via, remove });
    };
    const through = (k, x) => `through ${LINK_KINDS[k].title(x) || LINK_KINDS[k].label.toLowerCase()}`;
    const mine = linksOf(kind, item);

    // Its campaigns and events: the ones it points at, then the ones those lead to.
    const campaigns = new Map();
    const events = new Map();
    if (kind === 'campaign') campaigns.set(item.id, item);
    if (kind === 'event') events.set(item.id, item);
    const ownCampaign = byId(data, 'campaign', mine.campaignId);
    if (ownCampaign) {
        campaigns.set(ownCampaign.id, ownCampaign);
        add('campaign', ownCampaign, '', mine.own.campaign ? { kind, id: item.id, updates: { relatedCampaignId: null } } : null);
    }
    const ownEvent = byId(data, 'event', mine.eventId);
    if (ownEvent) {
        events.set(ownEvent.id, ownEvent);
        add('event', ownEvent, '', mine.own.event ? { kind, id: item.id, updates: { relatedEventId: null } } : null);
    }
    [...campaigns.values()].forEach(c => {
        const e = byId(data, 'event', c.eventId);
        if (e && !events.has(e.id)) { events.set(e.id, e); add('event', e, through('campaign', c)); }
    });
    // Only an event brings in its campaigns: an invoice for a show isn't about every campaign on it.
    if (kind === 'event' || kind === 'campaign') {
        list(data, 'campaign').filter(c => c.eventId && events.has(c.eventId)).forEach(c => {
            if (campaigns.has(c.id)) return;
            add('campaign', c, kind === 'event' ? '' : through('event', events.get(c.eventId)));
            if (kind === 'event') campaigns.set(c.id, c);
        });
    }

    Object.keys(LINK_KINDS).filter(k => !isHub(k)).forEach(k => {
        list(data, k).forEach(x => {
            const l = linksOf(k, x);
            const c = l.campaignId && campaigns.get(l.campaignId);
            const e = l.eventId && events.get(l.eventId);
            if (!c && !e) return;
            const direct = (kind === 'campaign' && l.campaignId === item.id) || (kind === 'event' && l.eventId === item.id);
            const remove = direct && l.own[kind] ? { kind: k, id: x.id, updates: { [kind === 'campaign' ? 'relatedCampaignId' : 'relatedEventId']: null } } : null;
            add(k, x, direct ? '' : c ? through('campaign', c) : through('event', e), remove);
        });
    });

    // A proposal and the invoice made from it already know each other.
    const proposals = [...found.values(), { kind, item }].filter(r => r.kind === 'proposal').map(r => r.item);
    list(data, 'invoice').forEach(inv => {
        const p = proposals.find(x => inv.sourceProposalId === x.id || x.convertedInvoiceId === inv.id);
        if (p) add('invoice', inv, kind === 'proposal' ? '' : through('proposal', p));
    });
    if (kind === 'invoice') {
        const p = list(data, 'proposal').find(x => x.id === item.sourceProposalId || x.convertedInvoiceId === item.id);
        if (p) add('proposal', p);
    }

    const order = Object.keys(LINK_KINDS);
    return [...found.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || Boolean(a.via) - Boolean(b.via));
};

/** Kinds that can be linked from this one: hubs take everything, everything else takes a campaign and an event. */
export const linkableKinds = (kind) => (kind === 'campaign'
    ? Object.keys(LINK_KINDS).filter(k => k !== 'campaign')
    : kind === 'event'
        ? Object.keys(LINK_KINDS).filter(k => k !== 'event')
        : ['campaign', 'event']);

/**
 * The change that links two items: { kind, id, updates }, or null when they can't be.
 * A campaign that already has an event keeps it: its passes were made for that
 * event, so changing it is done in the campaign editor.
 */
export const linkChange = (kindA, a, kindB, b) => {
    if (!a?.id || !b?.id || kindA === kindB) return null;
    if (kindA === 'campaign' && kindB === 'event') return a.eventId ? null : { kind: 'campaign', id: a.id, updates: { eventId: b.id } };
    if (kindA === 'event' && kindB === 'campaign') return linkChange(kindB, b, kindA, a);
    const [hub, h, k, x] = isHub(kindA) ? [kindA, a, kindB, b] : [kindB, b, kindA, a];
    if (!isHub(hub)) return null;
    return { kind: k, id: x.id, updates: { [hub === 'campaign' ? 'relatedCampaignId' : 'relatedEventId']: h.id } };
};

/** Links for a new item started from a campaign or an event ("?campaign=" / "?event="). */
export const startLinks = (search, data = {}) => {
    const params = new URLSearchParams(search);
    const campaignId = params.get('campaign') || '';
    const campaign = byId(data, 'campaign', campaignId);
    const eventId = params.get('event') || campaign?.eventId || '';
    return {
        campaign,
        event: byId(data, 'event', eventId),
        fields: { ...(campaignId ? { relatedCampaignId: campaignId } : {}), ...(eventId ? { relatedEventId: eventId } : {}) },
    };
};
