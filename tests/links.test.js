import { describe, expect, it } from 'vitest';
import { connectedTo, linkChange, linkableKinds, linksOf, startLinks } from '../src/lib/links';

const data = {
    campaigns: [{ id: 'c1', title: 'Tour', eventId: 'e1' }, { id: 'c2', title: 'Other', eventId: 'e1' }, { id: 'c3', title: 'Alone' }],
    upcomingEvents: [{ id: 'e1', title: 'Show', isTicketed: true }, { id: 'e2', title: 'Later' }],
    proposals: [{ id: 'p1', campaignName: 'Pitch', relatedCampaignId: 'c1' }],
    invoices: [{ id: 'i1', clientName: 'Brand', sourceProposalId: 'p1' }, { id: 'i2', clientName: 'Sponsor', relatedEventId: 'e1' }, { id: 'i3', clientName: 'Nobody' }],
    announcements: [{ id: 'a1', title: 'News', linkedEventId: 'e1' }],
    spends: [{ id: 's1', title: 'Payout', linkedCampaignId: 'c1' }],
};
const keys = (rows) => rows.map(r => `${r.kind}:${r.id}`);
const get = (rows, key) => rows.find(r => `${r.kind}:${r.id}` === key);

describe('connected items', () => {
    it('shows a campaign its event, documents, and what hangs off the event', () => {
        const rows = connectedTo('campaign', data.campaigns[0], data);
        expect(keys(rows)).toEqual(['campaign:c2', 'event:e1', 'proposal:p1', 'invoice:i2', 'invoice:i1', 'announcement:a1', 'spend:s1']);
        expect(get(rows, 'event:e1')).toMatchObject({ via: '', remove: null });
        expect(get(rows, 'invoice:i1').via).toBe('through Pitch');
        expect(get(rows, 'invoice:i2').via).toBe('through Show');
        expect(get(rows, 'proposal:p1').remove).toEqual({ kind: 'proposal', id: 'p1', updates: { relatedCampaignId: null } });
    });
    it('gets back from the event and from each document', () => {
        expect(keys(connectedTo('event', data.upcomingEvents[0], data))).toEqual(['campaign:c1', 'campaign:c2', 'proposal:p1', 'invoice:i2', 'invoice:i1', 'announcement:a1', 'spend:s1']);
        const fromProposal = connectedTo('proposal', data.proposals[0], data);
        expect(get(fromProposal, 'campaign:c1').via).toBe('');
        expect(get(fromProposal, 'event:e1').via).toBe('through Tour');
        expect(get(fromProposal, 'invoice:i1').via).toBe('');
        expect(keys(connectedTo('invoice', data.invoices[0], data))).toContain('proposal:p1');
    });
    it('never offers to remove links other code made', () => {
        const rows = connectedTo('event', data.upcomingEvents[0], data);
        expect(get(rows, 'announcement:a1').remove).toBeNull();
        expect(linksOf('spend', data.spends[0]).own.campaign).toBe(false);
    });
    it('has nothing for an unlinked or unsaved item', () => {
        expect(connectedTo('campaign', data.campaigns[2], data)).toEqual([]);
        expect(connectedTo('invoice', null, data)).toEqual([]);
    });
});

describe('linking', () => {
    it('writes on the item, and on the campaign for an event', () => {
        expect(linkChange('campaign', { id: 'c3' }, 'event', { id: 'e2' })).toEqual({ kind: 'campaign', id: 'c3', updates: { eventId: 'e2' } });
        expect(linkChange('event', { id: 'e2' }, 'invoice', { id: 'i3' })).toEqual({ kind: 'invoice', id: 'i3', updates: { relatedEventId: 'e2' } });
        expect(linkChange('contract', { id: 'k1' }, 'campaign', { id: 'c1' })).toEqual({ kind: 'contract', id: 'k1', updates: { relatedCampaignId: 'c1' } });
    });
    it('keeps the event a campaign already has', () => {
        expect(linkChange('event', { id: 'e2' }, 'campaign', { id: 'c1', eventId: 'e1' })).toBeNull();
        expect(linkChange('invoice', { id: 'i1' }, 'proposal', { id: 'p1' })).toBeNull();
        expect(linkableKinds('invoice')).toEqual(['campaign', 'event']);
    });
    it('carries the campaign and its event over to something new', () => {
        expect(startLinks('?campaign=c1', data).fields).toEqual({ relatedCampaignId: 'c1', relatedEventId: 'e1' });
        expect(startLinks('', data).fields).toEqual({});
    });
});
