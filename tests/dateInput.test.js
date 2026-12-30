import { describe, it, expect } from 'vitest';
import { addDays, addMonths, inRange, monthGrid, parseDay, parseTime, readDay, showValue } from '../src/lib/dateInput.js';

/* The date and time picker's rules (src/lib/dateInput.js). */
const today = new Date(2026, 11, 30);

describe('date picker', () => {
    it('reads what people type, day first', () => {
        const cases = { '8 jan': '2027-01-08', 'Jan 8': '2027-01-08', '8th January 2027': '2027-01-08', '8/1/27': '2027-01-08', '08-01-2027': '2027-01-08', '2027-01-08': '2027-01-08', tomorrow: '2026-12-31', '1 dec': '2026-12-01', '29 feb 2028': '2028-02-29' };
        Object.entries(cases).forEach(([text, day]) => expect([text, parseDay(text, today)]).toEqual([text, day]));
        ['31 feb', '8/13/27', 'soon', '29 feb 2027', '99', ''].forEach(text => expect([text, parseDay(text, today)]).toEqual([text, null]));
    });
    it('reads times', () => {
        const cases = { '7:30 pm': '19:30', '7pm': '19:00', '12 am': '00:00', '12:15pm': '12:15', '19:30': '19:30', 1930: '19:30', 9: '09:00', '7.45 p': '19:45' };
        Object.entries(cases).forEach(([text, t]) => expect([text, parseTime(text)]).toEqual([text, t]));
        ['25:00', '7:75', '13 pm', 'noon', ''].forEach(text => expect(parseTime(text)).toBe(null));
    });
    it('shows values, and nothing for a broken one', () => {
        expect(showValue('date', '2027-01-08')).toBe('8 Jan 2027');
        expect(showValue('time', '00:05')).toBe('12:05 am');
        expect(showValue('datetime-local', '2027-01-08T19:30')).toBe('8 Jan 2027, 7:30 pm');
        expect(showValue('date', '2027-02-31')).toBe('');
        expect(readDay('')).toBe(null);
    });
    it('lays out a month and moves through it', () => {
        const jan = monthGrid(2027, 0);
        expect(jan).toHaveLength(42); // six weeks: it starts on a Friday
        expect(monthGrid(2027, 1)).toHaveLength(35);
        expect(jan[5]).toEqual({ key: '2027-01-01', d: 1, inside: true });
        expect(jan[0]).toEqual({ key: '2026-12-27', d: 27, inside: false });
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
        expect(addMonths('2027-01-31', -2)).toBe('2026-11-30');
    });
    it('keeps to min and max, whichever has a time', () => {
        expect(inRange('2027-01-08', '2027-01-08', '2027-01-10')).toBe(true);
        expect(inRange('2027-01-07', '2027-01-08')).toBe(false);
        expect(inRange('2027-01-11', '', '2027-01-10')).toBe(false);
        expect(inRange('2027-01-08', '2027-01-08T19:00')).toBe(true);
        expect(inRange('2027-01-08T18:00', '2027-01-08T19:00')).toBe(false);
        expect(inRange('2027-01-10T18:00', '', '2027-01-10')).toBe(true);
    });
});
