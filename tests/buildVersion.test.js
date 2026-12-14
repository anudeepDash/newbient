import { describe, it, expect } from 'vitest';
import { isNewerBuild } from '../src/lib/buildVersion';

describe('isNewerBuild', () => {
    it('is false on the live build', () => {
        expect(isNewerBuild({ current: 'a1', latest: 'a1', reloadedFor: null })).toBe(false);
    });
    it('is true when the server reports another build', () => {
        expect(isNewerBuild({ current: 'a1', latest: 'b2', reloadedFor: null })).toBe(true);
    });
    it('reloads once per build, so a settling deploy cannot loop the page', () => {
        expect(isNewerBuild({ current: 'a1', latest: 'b2', reloadedFor: 'b2' })).toBe(false);
        expect(isNewerBuild({ current: 'a1', latest: 'c3', reloadedFor: 'b2' })).toBe(true);
    });
    it('never fires in dev or on a bad answer', () => {
        expect(isNewerBuild({ current: 'dev', latest: 'b2', reloadedFor: null })).toBe(false);
        expect(isNewerBuild({ current: 'a1', latest: undefined, reloadedFor: null })).toBe(false);
        expect(isNewerBuild({ current: 'a1', latest: { x: 1 }, reloadedFor: null })).toBe(false);
    });
});
