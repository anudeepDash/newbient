import { describe, expect, it } from 'vitest';
import { shortCityLabel } from '../src/lib/cityLabel.js';

describe('shortCityLabel', () => {
    it('keeps one or two cities and shortens longer lists', () => {
        expect(shortCityLabel(undefined)).toBe('');
        expect(shortCityLabel('Mumbai')).toBe('Mumbai');
        expect(shortCityLabel('Mumbai, Pune')).toBe('Mumbai, Pune');
        expect(shortCityLabel('Mumbai, Delhi NCR, Bengaluru, Pune')).toBe('Mumbai +3');
        expect(shortCityLabel(['Mumbai', 'Pune', 'Jaipur'])).toBe('Mumbai +2');
    });
});
