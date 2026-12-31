import { CAMPUS_LIVE } from '../../lib/campus';
import { useAppStore } from '../../lib/store/appStore';

/*
 * Whether people can see Campus. Until CAMPUS_LIVE is true only the team sees it
 * (the same roles as Admin → Campus), so it can be tried on the live site first.
 * Setting it to true (src/lib/campus.js) is the launch.
 */
const TEAM = ['founder', 'super_admin', 'developer', 'admin'];

export const useCampusOn = () => useAppStore(s => CAMPUS_LIVE || import.meta.env.DEV || TEAM.includes(s.authUser?.role));
