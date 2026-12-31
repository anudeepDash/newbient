import { useMemo } from 'react';
import { campusBadges } from '../../lib/campusBadges';
import { useAppStore } from '../../lib/store/appStore';
import { useNbPoints } from '../rewards/useNbPoints';
import { useCampus, useCampusHome } from './useCampus';

/* The student's badges, from what Campus and the app already load. Empty until Campus's home is in. */
export const useCampusBadges = () => {
    const { student, brands } = useCampus();
    const { home, error } = useCampusHome();
    const { streak, loaded } = useNbPoints();
    const hasPhoto = useAppStore(s => Boolean(s.profile?.photoURL || s.authUser?.photoURL));
    const passes = useAppStore(s => s.passes);
    const stats = home?.stats || null;
    const attended = (passes || []).filter(p => p.status === 'checked_in').length;
    const badges = useMemo(() => campusBadges({ stats, brands, hasPhoto, streak, attended }), [stats, brands, hasPhoto, streak, attended]);
    return { student, badges, error, ready: Boolean(stats) && loaded };
};
