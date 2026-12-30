import { describe, it, expect } from 'vitest';
import { ALL_CITIES, cityLabelOf, isNear, nearestCity } from '../src/lib/cityGeo.js';
import { cityFromHeaders } from '../api/_lib/nearCity.js';

describe('Which city is near', () => {
    it('matches spellings and neighbours, not far-off cities', () => {
        expect(isNear('Bangalore', 'Bengaluru')).toBe(true);
        expect(isNear('Gurgaon', 'Delhi NCR')).toBe(true);
        expect(isNear('Pune', 'Mumbai')).toBe(false);
        expect(isNear('Delhi', 'Bengaluru')).toBe(false);
        expect(isNear('Somewhere', 'somewhere')).toBe(true);
        expect(isNear('', 'Delhi')).toBe(false);
        expect(cityLabelOf('bangalore')).toBe('Bengaluru');
        expect(cityLabelOf('Tiny Town')).toBe('Tiny Town');
    });

    it('offers every city once, by the name we use', () => {
        expect(new Set(ALL_CITIES).size).toBe(ALL_CITIES.length);
        expect(ALL_CITIES.length).toBeGreaterThan(50);
        ALL_CITIES.forEach(c => expect(cityLabelOf(c)).toBe(c));
    });

    it('turns a point into a city, or nothing when none is close', () => {
        expect(nearestCity(12.93, 77.62)).toBe('Bengaluru');
        expect(nearestCity(51.5, -0.12)).toBe(null);
        expect(nearestCity(NaN, 1)).toBe(null);
    });

    it('reads the city from the connection headers', () => {
        expect(cityFromHeaders({ 'x-vercel-ip-country': 'IN', 'x-vercel-ip-latitude': '28.6', 'x-vercel-ip-longitude': '77.2' })).toBe('Delhi');
        expect(cityFromHeaders({ 'x-vercel-ip-country': 'IN', 'x-vercel-ip-city': 'New%20Delhi' })).toBe('Delhi');
        expect(cityFromHeaders({ 'x-vercel-ip-country': 'US', 'x-vercel-ip-city': 'Austin' })).toBe(null);
        expect(cityFromHeaders({})).toBe(null);
    });
});
