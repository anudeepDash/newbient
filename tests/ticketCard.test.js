import { describe, it, expect } from 'vitest';
import { ticketCard } from '../src/app/tickets/ticketCard.js';

const trip = (extra = {}) => ({ id: 't1', title: 'Manali', saleKind: 'trip', isTicketed: true, day: '2027-01-08', date: '2027-01-08', endDate: '2027-01-11', city: 'Delhi', venue: 'Manali and Kasol', ...extra });

describe('A trip as a card', () => {
    it('gives the dates short, with other dates as their own pill', () => {
        const { meta } = ticketCard(trip({ moreDates: 2 }));
        expect(meta.map(m => m.label)).toEqual(['8 – 11 Jan', '+2 more dates', 'From Delhi']);
        expect(ticketCard(trip({ day: '2027-01-30', date: '2027-01-30', endDate: '2027-02-02' })).meta[0].label).toBe('30 Jan – 2 Feb');
        expect(ticketCard(trip()).meta[1].label).toBeNull();
    });

    it('keeps the brand out of the pills, and says who can book only when it’s for one gender', () => {
        expect(ticketCard(trip())).toMatchObject({ badges: null });
        expect(ticketCard(trip()).brand).toBeTruthy();
        expect(ticketCard(trip({ onlyGender: 'female' })).badges.props.gender).toBe('female');
    });
});
