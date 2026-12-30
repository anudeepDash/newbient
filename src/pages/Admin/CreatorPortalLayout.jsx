import React, { useEffect, useMemo, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import { useStore } from '../../lib/store';
import { useStoreSubscription } from '../../hooks/useStoreSubscription';
import Users from 'lucide-react/dist/esm/icons/users';
import Target from 'lucide-react/dist/esm/icons/target';
import Trophy from 'lucide-react/dist/esm/icons/trophy';
import Settings from 'lucide-react/dist/esm/icons/settings';
import MessageCircle from 'lucide-react/dist/esm/icons/message-circle';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import { useAccent } from '../../components/admin/theme';
import { cn } from '../../lib/utils';
import { isPendingCreator } from '../../components/admin/creatorPortal/creatorUtils';

// Unique key per section so switching tabs cross-fades like the rest of admin.
const getSection = (pathname) => {
    if (pathname.startsWith('/admin/campaigns')) return 'campaigns';
    if (pathname.startsWith('/admin/creators/leaderboard')) return 'leaderboard';
    if (pathname.startsWith('/admin/creators/settings')) return 'settings';
    if (pathname.startsWith('/admin/creators/groups')) return 'groups';
    return 'creators';
};

const CreatorPortalLayout = () => {
    useStoreSubscription(['creators', 'campaigns']);
    const location = useLocation();
    const a = useAccent();
    const creators = useStore(state => state.creators);

    // Prefetch sibling routes so clicking tabs is instant.
    useEffect(() => {
        import('./CampaignManager');
        import('./CreatorSettingsPage');
        import('./CreatorManager');
        import('./CreatorGroupsPage');
    }, []);

    const pending = useMemo(() => (creators || []).filter(isPendingCreator).length, [creators]);

    const section = getSection(location.pathname);
    // The creators list and the campaigns list each have their own KPI tiles
    // (they filter the list), so the portal adds no summary strip of its own.

    return (
        <AdminCommunityHubLayout
            studioHeader={
                location.pathname.startsWith('/admin/campaigns') ? { title: 'Campaigns', icon: Target, description: 'Briefs, applicants, deliverables and tickets' }
                    : /\/admin\/creators\/groups/.test(location.pathname) ? { title: 'Groups', icon: MessageCircle, description: 'City WhatsApp groups for creators' }
                        : /\/admin\/creators\/settings/.test(location.pathname) ? { title: 'Creator settings', icon: Settings, description: 'Instagram check, minimum followers, welcome points and sign-ups' }
                            : /leaderboard/.test(location.pathname) ? { title: 'Leaderboard', icon: Trophy, description: 'Creators ranked by the people they referred' }
                                : { title: 'Creators', icon: Users, description: 'Roster, approvals and referrals' }
            }
            tabBadges={{ creators: pending }}
        >
            <AnimatePresence mode="wait">
                <motion.div
                    key={section}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                >
                    <Suspense fallback={
                        <div className="flex items-center justify-center py-24">
                            <Loader2 size={22} className={cn('animate-spin', a.text)} />
                        </div>
                    }>
                        <Outlet />
                    </Suspense>
                </motion.div>
            </AnimatePresence>
        </AdminCommunityHubLayout>
    );
};

export default CreatorPortalLayout;
