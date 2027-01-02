import { describe, it, expect } from 'vitest';
import {
    ADMIN_NAV_GROUPS, ADMIN_QUICK_ACTIONS, getAdminNav, getNavPages, getQuickActions, findActiveNavItem, findActiveArea,
} from '../src/constants/adminNavigation.js';

const pages = getNavPages(ADMIN_NAV_GROUPS, { views: true });
const paths = (role, cards) => getNavPages(getAdminNav(role, cards)).map(p => p.path);
const at = (path, role = 'founder') => {
    const nav = getAdminNav(role);
    return [findActiveArea(nav, path)?.id, findActiveNavItem(nav, path)?.id];
};

describe('admin navigation', () => {
    it('lists every page once', () => {
        expect(new Set(pages.map(p => p.id)).size).toBe(pages.length);
        expect(new Set(pages.map(p => p.path)).size).toBe(pages.length);
    });

    it('has a page behind every quick action', () => {
        const ids = new Set(pages.map(p => p.id));
        ADMIN_QUICK_ACTIONS.forEach(a => expect(ids.has(a.requires)).toBe(true));
        expect(getQuickActions(getAdminNav('scanner')).map(a => a.id)).toEqual(['scan']);
    });

    it('opens the right area and page for a path', () => {
        expect(at('/admin')).toEqual(['overview', 'dashboard']);
        expect(at('/admin/creators')).toEqual(['app-creators', 'creators']);
        expect(at('/admin/creators/abc123')).toEqual(['app-creators', 'creators']);
        expect(at('/admin/creators/groups')).toEqual(['app-creators', 'creator-groups']);
        expect(at('/admin/campaigns/manage/c1')).toEqual(['app-creators', 'campaigns']);
        expect(at('/admin/giveaways/g1/participants')).toEqual(['community', 'giveaways']);
        expect(at('/admin/spends')).toEqual(['finance', 'spends']);
        expect(at('/admin/concertzone')).toEqual(['site', 'portfolio']);
        expect(at('/admin/edit-invoice/1')).toEqual(['finance', 'invoices']);
        // Notifications link to /admin/campus; a programme's own page stays under Programmes.
        expect(at('/admin/campus')).toEqual(['campus', 'campus']);
        expect(at('/admin/campus/programmes/p1')).toEqual(['campus', 'campus-programmes']);
        expect(at('/admin/campus/students')).toEqual(['campus', 'campus-students']);
    });

    it('keeps pages a role cannot open out of its area, and links to the first it can', () => {
        // The tours are for everyone on the team, the gate included.
        expect(paths('scanner')).toEqual(['/admin', '/admin/ticketing', '/admin/scanner', '/admin/guide']);
        expect(paths('admin')).not.toContain('/admin/finance');
        expect(paths('admin')).not.toContain('/admin/system-command');
        // Student IDs: only the roles the server lets in.
        expect(paths('admin').filter(p => p.startsWith('/admin/campus'))).toHaveLength(4);
        expect(paths('editor').some(p => p.startsWith('/admin/campus'))).toBe(false);
        // Everyone's NB points, with their names: admins, not editors or the gate.
        expect(paths('admin')).toContain('/admin/points');
        ['editor', 'scanner', 'blog_writer'].forEach(role => expect(paths(role)).not.toContain('/admin/points'));
        const community = getAdminNav('founder', { community: true }).find(g => g.id === 'community');
        expect(community.path).toBe('/admin/giveaways');
        // Ghumi Ghumi's own team sees trips and nothing of Newbi's.
        expect(getAdminNav('ghumi_admin').map(g => g.id)).toEqual(['ghumi']);
    });
});
