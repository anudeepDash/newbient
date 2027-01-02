import { useAppStore } from '../../lib/store/appStore';

/*
 * Whether people can see Ask Newbi. Until it is launched only the team sees it (the same
 * roles as Campus before its launch), so it can be tried on the live site first.
 * Launch: set VITE_ASK_NEWBI=on in Vercel and redeploy. The AI behind it has its own
 * switch on the server (ASK_NEWBI=on, api/ai.js); without it the chat still answers,
 * with the app's own picks.
 */
export const ASK_LIVE = import.meta.env.VITE_ASK_NEWBI === 'on';
const TEAM = ['founder', 'super_admin', 'developer', 'admin'];

export const useAskOn = () => useAppStore(s => ASK_LIVE || import.meta.env.DEV || TEAM.includes(s.authUser?.role));
