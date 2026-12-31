import { describe, it, expect } from 'vitest';
import { kindOf, filterOf, filtersFor, groupByDay, whenText, titleOf } from '../src/lib/notificationList.js';

const now = new Date(2027, 0, 1, 15, 0);
const at = (...a) => new Date(...a).toISOString();

describe('kindOf', () => {
    it('reads the link first, because Campus and staff ones are stored as info', () => {
        expect(kindOf({ type: 'info', link: '/campus/badges' })).toBe('campus');
        expect(kindOf({ type: 'info', link: 'https://app.newbi.live/campus' })).toBe('campus');
        expect(kindOf({ type: 'info', link: '/admin/campus' })).toBe('staff');
    });
    it('reads the type, then the title', () => {
        expect(kindOf({ type: 'ticket', title: 'Pass ready: Rooftop' })).toBe('ticket');
        expect(kindOf({ type: 'ticket', title: 'On the guestlist: Rooftop' })).toBe('guestlist');
        expect(kindOf({ type: 'campaign', title: 'Shortlisted: Crew' })).toBe('campaign');
        expect(kindOf({ type: 'admin_message', title: 'Message from the Newbi team' })).toBe('message');
        expect(kindOf({ type: 'info', title: 'New Creator Referral! 🚀' })).toBe('creator');
        expect(kindOf({})).toBe('other');
    });
    it('tells a payout request from a ticket payment page', () => {
        expect(kindOf({ type: 'campaign', title: 'Payout details: Crew', link: 'https://app.newbi.live/pay/abc' })).toBe('payout');
        expect(kindOf({ type: 'ticket', title: 'Pay for your ticket', link: '/pay/t/abc' })).toBe('ticket');
    });
});

describe('filtersFor', () => {
    const ticket = { type: 'ticket', isRead: false };
    const campaign = { type: 'campaign', isRead: true };
    it('shows none when everything is of one sort', () => {
        expect(filtersFor([])).toEqual([]);
        expect(filtersFor([ticket, ticket])).toEqual([]);
    });
    it('lists All first, then only what is there, with unread counts', () => {
        expect(filtersFor([campaign, ticket])).toEqual([{ id: 'all', unread: 1 }, { id: 'tickets', unread: 1 }, { id: 'creator', unread: 0 }]);
    });
    it('puts anything it does not know under other', () => {
        expect(filterOf({ type: 'giveaway' })).toBe('other');
    });
});

describe('days and times', () => {
    const list = [
        { id: 1, createdAt: at(2027, 0, 1, 14, 55) }, { id: 2, createdAt: at(2027, 0, 1, 0, 5) },
        { id: 3, createdAt: at(2026, 11, 31, 23, 50) }, { id: 4, createdAt: at(2026, 11, 28, 9, 0) },
        { id: 5, createdAt: at(2026, 11, 12, 9, 0) }, { id: 6 },
    ];
    it('groups by calendar day, and keeps one with no date', () => {
        expect(groupByDay(list, now).map(g => [g.id, g.items.map(n => n.id)])).toEqual([['today', [1, 2]], ['yesterday', [3]], ['week', [4]], ['earlier', [5, 6]]]);
    });
    it('says when, as short as the day allows', () => {
        expect(whenText(list[0], now)).toBe('5 min ago');
        expect(whenText(list[1], now)).toBe('14 hr ago');
        expect(whenText(list[2], now)).toMatch(/^11:50\s?pm$/i);
        expect(whenText(list[3], now)).toBe('Monday');
        expect(whenText(list[4], now)).toBe('12 Dec 2026');
        expect(whenText(list[5], now)).toBe('');
    });
    it('treats a clock slightly ahead as now', () => {
        expect(whenText({ createdAt: at(2027, 0, 1, 15, 2) }, now)).toBe('Just now');
    });
});

describe('titleOf', () => {
    it('drops emoji at the ends only, and keeps digits', () => {
        expect(titleOf({ title: '🔥 New Campaign: Crew' })).toBe('New Campaign: Crew');
        expect(titleOf({ title: 'New Creator Referral! 🚀' })).toBe('New Creator Referral!');
        expect(titleOf({ title: '+50 NB points' })).toBe('+50 NB points');
        expect(titleOf({ title: '🎉' })).toBe('🎉');
    });
});
