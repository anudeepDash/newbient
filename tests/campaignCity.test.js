import { describe, it, expect } from 'vitest';
import { isCampaignCityMatch, matchedCampaignCity } from '../src/lib/constants.js';
import { taskInCity, campaignForCity, cityOpenings, openSomewhere, cleanByCity } from '../src/lib/campaignCity.js';
import { taskWindow, taskWindowFields } from '../src/lib/creator/tasks.js';

const campaign = { targetCities: ['Mumbai', 'Pune'], targetCity: 'Mumbai, Pune' };

describe('campaign cities', () => {
    it('matches a creator against a list of cities', () => {
        expect(isCampaignCityMatch('Mumbai, Pune, Delhi NCR', 'Bombay')).toBe(true);
        expect(isCampaignCityMatch(['Pune', 'Goa'], 'goa')).toBe(true);
        expect(isCampaignCityMatch('Mumbai, Pune', 'Delhi')).toBe(false);
        expect(isCampaignCityMatch('Mumbai, Pune', '')).toBe(false);
        expect(isCampaignCityMatch('Pan-India / Remote', '')).toBe(true);
        expect(isCampaignCityMatch('Bhubaneswar & Cuttack', 'Cuttack')).toBe(true);
        expect(matchedCampaignCity('Mumbai, Bengaluru', 'Bangalore')).toBe('Bengaluru');
        expect(matchedCampaignCity('Any', 'Pune')).toBe(null);
    });
});

describe('deliverables by city', () => {
    const task = { id: 't1', description: 'main', deadline: '2026-12-10', submissionsOpen: false, opensOn: '2026-12-20', byCity: { Pune: { description: 'pune brief', opensOn: '2026-12-12' } } };

    it('gives each city its own version, the rest falls back', () => {
        expect(taskInCity(task, campaign, 'pune').description).toBe('pune brief');
        expect(taskInCity(task, campaign, 'pune').deadline).toBe('2026-12-10');
        expect(taskInCity(task, campaign, 'Mumbai').description).toBe('main');
        expect(campaignForCity({ ...campaign, tasks: [task] }, 'Pune').tasks[0].description).toBe('pune brief');
    });

    it('keeps only filled fields for listed cities', () => {
        expect(cleanByCity({ Pune: { description: '<p></p>', deadline: '2026-12-01' }, Goa: { description: 'x' } }, ['Pune'])).toEqual({ Pune: { deadline: '2026-12-01' } });
    });

    it('opens city by city', () => {
        expect(cityOpenings(task, campaign)).toEqual([{ city: 'Mumbai', day: '2026-12-20' }, { city: 'Pune', day: '2026-12-12' }]);
        const partly = { ...task, openCities: ['Pune'] };
        expect(openSomewhere(partly)).toBe(true);
        expect(taskWindow(taskInCity(partly, campaign, 'Pune'))).toBe('open');
        expect(taskWindow(taskInCity(partly, campaign, 'Mumbai'))).toBe('upcoming');
        expect(cityOpenings(partly, campaign)).toEqual([{ city: 'Mumbai', day: '2026-12-20' }]);
        // Opening by hand applies everywhere and clears the per-city state.
        expect({ ...partly, ...taskWindowFields('upcoming') }.openCities).toEqual([]);
    });

    it('opens everywhere on one day when no city has its own', () => {
        expect(cityOpenings({ submissionsOpen: false, opensOn: '2026-12-10' }, campaign)).toEqual([{ city: null, day: '2026-12-10' }]);
    });
});
