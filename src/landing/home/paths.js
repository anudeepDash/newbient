import Building2 from 'lucide-react/dist/esm/icons/building-2';
import Clapperboard from 'lucide-react/dist/esm/icons/clapperboard';
import Megaphone from 'lucide-react/dist/esm/icons/megaphone';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import { APP_LINKS } from '../links';

/*
 * What people come to newbi.live for. Each one is a sticker around the N. in the
 * hero; picking it fills the card beside it. A link can open with one already
 * picked: newbi.live/?for=brand (also go, create, campus).
 *
 * `cta.to` stays on the site, `cta.href` goes to the app. `audience` is chosen in
 * the enquiry form on the way there.
 */
export const PATHS = [
    {
        id: 'go',
        label: 'Go out',
        icon: Ticket,
        title: 'Find something to do.',
        text: 'Shows, guestlists and group trips. Book it, and your QR pass gets you in.',
        cta: { label: "See what's on", href: APP_LINKS.explore },
        more: { label: 'Join free', href: APP_LINKS.join },
        pos: '-left-1 bottom-[17%] lg:left-0 lg:bottom-[24%]', tilt: 4,
    },
    {
        id: 'create',
        label: 'Make content',
        icon: Clapperboard,
        title: 'Get rewarded for posting.',
        text: 'Make reels for shows and brands. Earn passes, products and paid work.',
        cta: { label: 'Become a creator', href: APP_LINKS.creatorApply },
        more: { label: 'How it works', to: '/creator' },
        pos: '-right-1 top-[15%] lg:right-0 lg:top-[22%]', tilt: 5,
    },
    {
        id: 'campus',
        label: 'On campus',
        icon: Building2,
        title: 'Bring it to your college.',
        text: 'Fests, artists, sponsors and brand days, run with students at your college.',
        cta: { label: 'Talk about my college', to: '/#enquire', audience: 'college' },
        more: { label: 'What we do', to: '/what-we-do' },
        pos: 'left-1 top-0 lg:left-[4%] lg:top-[7%]', tilt: -6,
    },
    {
        id: 'brand',
        label: 'Grow my brand',
        icon: Megaphone,
        title: 'Get young India talking.',
        text: 'Creators, events, campus and PR, planned and run by one team.',
        cta: { label: 'Plan a campaign', to: '/#enquire', audience: 'brand' },
        more: { label: 'What we do', to: '/what-we-do' },
        pos: 'right-1 bottom-0 lg:right-[4%] lg:bottom-[7%]', tilt: -4,
    },
];
