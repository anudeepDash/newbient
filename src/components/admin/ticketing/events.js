import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { passesPost, pollPasses, staffPassList } from '../../../lib/passesApi';
import { useStore } from '../../../lib/store';
import { passIsFor } from '../../../lib/eventTickets';
import { toDate } from './format';

/*
 * The events Ticketing and the gate scanner work with: upcoming events,
 * archived (portfolio) events and gigs that sell tickets or run a guestlist,
 * plus standalone guestlists. A guestlist document that belongs to an event is
 * merged into it, and every guestlist document whose sign-ups belong to the
 * event is listed in `guestlistIds` (an event's own list and a standalone list
 * posted to the home page can both hold entries).
 */

export const hasGuestlist = (e) => Boolean(e?.isGuestlistEnabled || e?.guestlistEnabled);

const uniq = (list) => [...new Set(list.filter(Boolean))];

/** `all` adds events that only get listed (no tickets, no guestlist), for the Ticket sales page. The gate scanner leaves them out. */
export const useOperationalEvents = ({ all = false } = {}) => {
    const upcomingEvents = useStore(s => s.upcomingEvents);
    const portfolio = useStore(s => s.portfolio);
    const guestlists = useStore(s => s.guestlists);
    const volunteerGigs = useStore(s => s.volunteerGigs);

    return useMemo(() => {
        const merged = new Map();
        const add = (ev, source) => {
            const prev = merged.get(ev.id);
            const next = prev ? { ...prev, ...ev } : { ...ev, source };
            next.guestlistIds = uniq([
                ...(prev?.guestlistIds || []),
                hasGuestlist(ev) ? ev.id : null,
                ev.guestlistId,
                ev.linkedGuestlistId,
            ]);
            merged.set(ev.id, next);
        };
        (upcomingEvents || []).filter(e => e.isTicketed || hasGuestlist(e)).forEach(e => add(e, 'event'));
        // An archived event keeps its whole event (archivedEvent) since Dec 2026; older ones keep a few fields.
        (portfolio || []).filter(p => p.wasEvent && (p.isTicketed || hasGuestlist(p)))
            .forEach(({ archivedEvent, ...p }) => add({ ...(archivedEvent || {}), ...p }, 'archive'));
        (volunteerGigs || []).filter(hasGuestlist).forEach(g => add(g, 'gig'));

        (guestlists || []).forEach(gl => {
            const linked = gl.eventId || gl.linkedEventId;
            let matchId = (linked && merged.has(linked)) ? linked : merged.has(gl.id) ? gl.id : null;
            if (!matchId) {
                for (const [id, ev] of merged.entries()) {
                    if ([ev.guestlistId, ev.linkedGuestlistId, ev.eventId, ev.linkedEventId].includes(gl.id) || (gl.eventId && ev.id === gl.eventId)) { matchId = id; break; }
                }
            }
            if (matchId) {
                const existing = merged.get(matchId);
                merged.set(matchId, {
                    ...gl,
                    ...existing,
                    id: existing.id,
                    source: existing.source,
                    guestlistId: existing.guestlistId || gl.id,
                    guestlistIds: uniq([...(existing.guestlistIds || []), gl.id]),
                    currentSpots: (Number(existing.currentSpots) || 0) + (Number(gl.currentSpots) || 0),
                    maxSpots: existing.maxSpots ?? gl.maxSpots,
                    isGuestlistEnabled: true,
                    // A list made on the Guestlists screen keeps its own settings.
                    guestlistDoc: gl.isEmbedded ? existing.guestlistDoc : gl,
                });
            } else {
                merged.set(gl.id, {
                    ...gl,
                    source: 'guestlist',
                    isGuestlistEnabled: true,
                    guestlistId: gl.id,
                    guestlistIds: [gl.id],
                    guestlistDoc: gl,
                });
            }
        });

        // After the guestlists are matched up, so nothing above changes because of them.
        if (all) (upcomingEvents || []).filter(e => !merged.has(e.id)).forEach(e => merged.set(e.id, { ...e, source: 'event', guestlistIds: [] }));

        return Array.from(merged.values()).map(e => ({ ...e, when: toDate(e.date) }));
    }, [upcomingEvents, portfolio, guestlists, volunteerGigs, all]);
};

/**
 * Live guestlist entries from every list of an event. Each entry carries
 * `_glId`, the guestlist document it lives in, for writes.
 */
export const useGuestEntries = (guestlistIds, enabled = true) => {
    const key = (guestlistIds || []).join('|');
    const [state, setState] = useState({ entries: [], loading: false, error: false });

    useEffect(() => {
        const ids = key ? key.split('|') : [];
        if (!enabled || !ids.length) {
            setState({ entries: [], loading: false, error: false });
            return undefined;
        }
        const byList = {};
        const pending = new Set(ids);
        setState(s => ({ ...s, loading: true, error: false }));
        const publish = () => {
            const all = Object.values(byList).flat();
            all.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
            setState({ entries: all, loading: pending.size > 0, error: false });
        };
        const unsubs = ids.map(id => onSnapshot(collection(db, 'guestlists', id, 'entries'), snap => {
            byList[id] = snap.docs.map(d => ({ ...d.data(), id: d.id, _glId: id }));
            pending.delete(id);
            publish();
        }, err => {
            console.error('Guestlist entries failed to load:', id, err);
            pending.delete(id);
            byList[id] = byList[id] || [];
            setState(s => ({ ...s, loading: pending.size > 0, error: true }));
        }));
        return () => unsubs.forEach(u => u());
    }, [key, enabled]);

    return state;
};

/**
 * Live passes (passes/{ref}) for an event: guestlist passes, creator campaign
 * tickets and confirmed orders, so the gate scanner can check them offline.
 * Matches the event id, the event's guestlist ids and its campaigns' (tickets sent
 * before the campaign was linked to the event don't carry the event id). Staff can read passes.
 */
export const useEventPasses = (eventId, guestlistIds = [], enabled = true) => {
    const campaigns = useStore(s => s.campaigns);
    const campaignIds = useMemo(() => (eventId ? (campaigns || []).filter(c => c.eventId === eventId).map(c => c.id) : []), [campaigns, eventId]);
    const key = [eventId, ...(guestlistIds || []), ...campaignIds].filter(Boolean).join('|');
    const [found, setPasses] = useState([]);
    // A linked campaign's tickets can be for an event it was linked to before: those stay with that one.
    const passes = useMemo(() => found.filter(p => !campaignIds.includes(p.sourceId) || passIsFor(p, eventId, campaignIds)), [found, campaignIds, eventId]);
    useEffect(() => {
        const ids = key ? [...new Set(key.split('|'))].slice(0, 30) : [];
        if (!enabled || !ids.length) {
            setPasses([]);
            return undefined;
        }
        const byQuery = {};
        const publish = () => {
            const seen = new Map();
            Object.values(byQuery).flat().forEach(p => seen.set(p.ref, p));
            setPasses([...seen.values()]);
        };
        // Without Firestore read access to passes, the same list comes through the API.
        let stopPoll = null;
        let alive = true;
        const viaApi = () => {
            if (stopPoll) return;
            stopPoll = pollPasses(async () => {
                const res = await staffPassList({ ids });
                if (alive && res.ok) { byQuery.api = res.data.passes || []; publish(); }
            }, 20000);
        };
        const listen = (name, q) => onSnapshot(q, snap => {
            byQuery[name] = snap.docs.map(d => ({ ...d.data(), ref: d.id }));
            publish();
        }, err => {
            if (err?.code === 'permission-denied') viaApi();
            else console.warn('Passes failed to load:', err);
        });
        const unsubs = [
            listen('event', query(collection(db, 'passes'), where('eventId', 'in', ids))),
            listen('source', query(collection(db, 'passes'), where('sourceId', 'in', ids))),
        ];
        return () => { alive = false; unsubs.forEach(u => u()); stopPoll?.(); };
    }, [key, enabled]);
    return passes;
};

/** Tickets without an order for each event in the list, from the server: { [eventId]: lines }. */
export const useIssuedByEvent = (eventIds, enabled = true) => {
    const key = [...(eventIds || [])].sort().slice(0, 60).join('|');
    const [issued, setIssued] = useState({});
    useEffect(() => {
        if (!enabled || !key) return undefined;
        let alive = true;
        passesPost('event-issued', { eventIds: key.split('|') }).then(res => { if (alive && res.ok) setIssued(res.data.events || {}); });
        return () => { alive = false; };
    }, [key, enabled]);
    return issued;
};
