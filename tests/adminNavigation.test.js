import { describe, it, expect } from 'vitest';
import {
    ADMIN_NAV_GROUPS, ADMIN_QUICK_ACTIONS, getAdminNav, getNavPages, getQuickActions, findActiveNavItem, findActiveTab,
} from '../src/constants/adminNavigation.js';

const pages = getNavPages(ADMIN_NAV_GROUPS, { views: true });
const paths = (role, cards) => getNavPages(getAdminNav(role, cards)).map(p => p.path);
const at = (path, role = 'founder') => {
    const item = findActiveNavItem(getAdminNav(role), path);
    return [item?.id, findActiveTab(item, path)?.id];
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

    it('opens the right entry and tab for a path', () => {
        expect(at('/admin')).toEqual(['dashboard', undefined]);
        expect(at('/admin/creators')).toEqual(['creators-hub', 'creators']);
        expect(at('/admin/creators/abc123')).toEqual(['creators-hub', 'creators']);
        expect(at('/admin/creators/groups')).toEqual(['creators-hub', 'creator-groups']);
        expect(at('/admin/giveaways/g1/participants')).toEqual(['community-hub', 'giveaways']);
        expect(at('/admin/spends')).toEqual(['finance-hub', 'spends']);
        expect(at('/admin/concertzone')).toEqual(['site-hub', 'portfolio']);
        expect(at('/admin/edit-invoice/1')).toEqual(['invoices', undefined]);
        // Notifications link to /admin/campus; a programme's own page stays under Programmes.
        expect(at('/admin/campus')).toEqual(['campus', undefined]);
        expect(at('/admin/campus/programmes/p1')).toEqual(['campus-programmes', undefined]);
        expect(at('/admin/campus/students')).toEqual(['campus-students', undefined]);
    });

    it('keeps tabs a role cannot open out of its entry, and links to the first it can', () => {
        expect(paths('scanner')).toEqual(['/admin', '/admin/ticketing', '/admin/scanner']);
        expect(paths('admin')).not.toContain('/admin/finance');
        expect(paths('admin')).not.toContain('/admin/system-command');
        // Student IDs: only the roles the server lets in.
        expect(paths('admin').filter(p => p.startsWith('/admin/campus'))).toHaveLength(4);
        expect(paths('editor').some(p => p.startsWith('/admin/campus'))).toBe(false);
        const community = getAdminNav('founder', { community: true }).flatMap(g => g.items).find(i => i.id === 'community-hub');
        expect(community.path).toBe('/admin/giveaways');
    });
});
