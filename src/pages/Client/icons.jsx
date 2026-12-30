import React from 'react';
import { cn } from '../../lib/utils';

/*
 * The client dashboard's own icons: solid shapes on a 24 grid, drawn as one set.
 * `Tile` shows one in white on a coloured square. The menu has its own (Menu.jsx).
 * S marks the softer second layer; "cut" shapes are see-through holes.
 */
const S = { opacity: 0.45 };
const SHAPES = {
    results: <><rect x="3" y="12.5" width="5" height="9" rx="1.7" style={S} /><rect x="9.5" y="7.5" width="5" height="14" rx="1.7" style={{ opacity: 0.7 }} /><rect x="16" y="2.5" width="5" height="19" rx="1.7" /></>,
    billing: <><path fillRule="evenodd" d="M4 5a2.5 2.5 0 0 1 2.5-2.5h11A2.5 2.5 0 0 1 20 5v15.4a1 1 0 0 1-1.6.8l-1.7-1.2-2 1.4a1 1 0 0 1-1.1 0L12 20.2l-1.6 1.2a1 1 0 0 1-1.1 0l-2-1.4-1.7 1.2a1 1 0 0 1-1.6-.8z" style={S} /><path d="M8.5 6h7a.9.9 0 0 1 0 1.8h-1.6c.2.3.4.7.5 1.1h1.1a.9.9 0 0 1 0 1.8h-1.1a3.6 3.6 0 0 1-2.7 2.7l2.6 2.7a.9.9 0 0 1-1.3 1.2L8.5 12.900a.75.75 0 0 1 .5-1.300h1.500c.9 0 1.6-.4 1.9-.9H8.500a.9.9 0 0 1 0-1.800h3.900a2.1 2.1 0 0 0-1.9-1.100h-2A.9.9 0 0 1 8.5 6Z" /></>,
    ticket: <><path d="M4.5 5h15A2.5 2.5 0 0 1 22 7.500v1.700a.9.9 0 0 1-.7.9 2 2 0 0 0 0 3.8.9.9 0 0 1 .7.9v1.700a2.5 2.5 0 0 1-2.5 2.500h-15A2.5 2.5 0 0 1 2 16.500v-1.700a.9.9 0 0 1 .7-.9 2 2 0 0 0 0-3.8.9.9 0 0 1-.7-.9V7.500A2.5 2.5 0 0 1 4.5 5Z" style={S} /><path d="M12 8.200l1.1 2.3 2.5.4-1.8 1.8.4 2.5-2.2-1.2-2.2 1.2.4-2.5-1.8-1.8 2.5-.4z" /></>,
    ads: <><path d="M14.5 5.2 20 2.800a1.1 1.1 0 0 1 1.5 1v13.400a1.1 1.1 0 0 1-1.5 1l-5.5-2.400z" /><path d="M6.5 5.200h8v10.600h-8a4 4 0 0 1-4-4V9.200a4 4 0 0 1 4-4Z" style={S} /><path d="M6 17.200h4l.9 3a1.4 1.4 0 0 1-1.3 1.800H8.400a1.4 1.4 0 0 1-1.3-1z" /></>,
    creatives: <><rect x="2.5" y="3.5" width="19" height="17" rx="3.5" style={S} /><circle cx="8" cy="9" r="2" /><path d="m3 17.5 4.3-4a1.7 1.7 0 0 1 2.3 0l1.6 1.5 3.6-3.900a1.7 1.7 0 0 1 2.5 0l4.2 4.500V17a3.5 3.5 0 0 1-3.5 3.500H6a3.5 3.5 0 0 1-3-3z" /></>,
    creators: <><circle cx="16.5" cy="8.5" r="3.2" style={S} /><path d="M16.5 13c3.3 0 5.5 2.2 5.5 5a1.5 1.5 0 0 1-1.5 1.500H16z" style={S} /><circle cx="9" cy="7.5" r="4" /><path d="M9 13c4 0 7 2.6 7 6a1.7 1.7 0 0 1-1.7 1.700H3.700A1.7 1.7 0 0 1 2 19c0-3.4 3-6 7-6Z" /></>,
    posts: <><rect x="3.5" y="2.5" width="17" height="19" rx="4" style={S} /><path d="M10 8.600a1 1 0 0 1 1.5-.9l5 3.200a1.3 1.3 0 0 1 0 2.200l-5 3.200a1 1 0 0 1-1.5-.9z" /></>,
    files: <><path d="M2.5 6.500A2.5 2.5 0 0 1 5 4h3.700c.7 0 1.3.3 1.8.8L12 6.300h7a2.5 2.5 0 0 1 2.5 2.500V12h-19z" style={S} /><path d="M2.5 10.500h19v7A2.5 2.5 0 0 1 19 20H5a2.5 2.5 0 0 1-2.5-2.500z" /></>,
    sign: <><path d="M6.5 2.500h7l5.5 5.500v11a2.5 2.5 0 0 1-2.5 2.500h-10A2.5 2.5 0 0 1 4 19V5a2.5 2.5 0 0 1 2.5-2.500Z" style={S} /><path d="M19.3 10.700a1.9 1.9 0 0 1 2.7 2.700l-6.3 6.3-3.3.7a.5.5 0 0 1-.6-.6l.7-3.300z" /></>,
    proposal: <><path d="M6.5 2.5h7l5.5 5.5v11a2.5 2.5 0 0 1-2.5 2.500h-10A2.5 2.5 0 0 1 4 19V5a2.5 2.5 0 0 1 2.5-2.500Z" style={S} /><rect x="7" y="11" width="9" height="2.2" rx="1.1" /><rect x="7" y="15.2" width="6" height="2.2" rx="1.1" /><path d="M13.5 2.5 19 8h-3.500a2 2 0 0 1-2-2z" /></>,
    done: <><circle cx="12" cy="12" r="9.5" style={S} /><path d="M16.9 8.300a1.2 1.2 0 0 1 0 1.700l-5.5 5.700a1.2 1.2 0 0 1-1.7 0l-2.6-2.600a1.2 1.2 0 1 1 1.7-1.700l1.7 1.7 4.7-4.800a1.2 1.2 0 0 1 1.7 0Z" /></>,
};
const TILE = {
    ticket: 'from-orange-400 to-orange-600', ads: 'from-sky-400 to-blue-600', creatives: 'from-violet-400 to-violet-600', creators: 'from-pink-400 to-rose-600',
    posts: 'from-pink-400 to-rose-600', files: 'from-cyan-400 to-sky-600', billing: 'from-emerald-400 to-emerald-600', proposal: 'from-sky-400 to-blue-600', sign: 'from-indigo-400 to-indigo-600',
    done: 'from-emerald-400 to-emerald-600', results: 'from-sky-400 to-blue-600',
};

const Glyph = ({ name, className }) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cn('shrink-0', className)}>{SHAPES[name]}</svg>;

export const Tile = ({ name, size = 'md' }) => (
    <span className={cn('flex shrink-0 items-center justify-center bg-gradient-to-b text-white', TILE[name] || TILE.results, size === 'lg' ? 'h-16 w-16 rounded-[20px]' : 'h-11 w-11 rounded-[14px]')}>
        <Glyph name={name} className={size === 'lg' ? 'h-10 w-10' : 'h-7 w-7'} />
    </span>
);
