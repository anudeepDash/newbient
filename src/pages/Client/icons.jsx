import React from 'react';
import { cn } from '../../lib/utils';

/*
 * The client dashboard's own icons: solid shapes on a 24 grid, drawn as one set.
 * `Glyph` takes the text colour (the menu). `Tile` is the same shape in white on a coloured square (lists).
 * S marks the softer second layer; "cut" shapes are see-through holes.
 */
const S = { opacity: 0.45 };
const SHAPES = {
    home: <><path d="M10.7 3.2a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10.7V19a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 19v-8.3a2 2 0 0 1 .7-1.5z" style={S} /><path d="M9 15.5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6H9z" /></>,
    work: <><rect x="6" y="2.5" width="15.5" height="14" rx="3.2" style={S} /><path fillRule="evenodd" d="M5.7 7.5h9.6a3.2 3.2 0 0 1 3.2 3.2v7.6a3.2 3.2 0 0 1-3.2 3.2H5.7a3.2 3.2 0 0 1-3.2-3.2v-7.6a3.2 3.2 0 0 1 3.2-3.2Zm8.1 5.2a.9.9 0 0 0-1.3-1.3l-3 3-1.1-1.1a.9.9 0 1 0-1.3 1.3l1.8 1.8a.9.9 0 0 0 1.3 0z" transform="translate(0 .3)" /></>,
    chat: <><path d="M12 3c5.2 0 9.5 3.7 9.5 8.5S17.2 20 12 20c-1.2 0-2.3-.2-3.4-.5l-4 1.7a1 1 0 0 1-1.3-1.2l.8-3.3a7.9 7.9 0 0 1-1.6-5.2C2.5 6.7 6.8 3 12 3Z" style={S} /><circle cx="7.9" cy="11.6" r="1.4" /><circle cx="12" cy="11.6" r="1.4" /><circle cx="16.1" cy="11.6" r="1.4" /></>,
    results: <><rect x="3" y="12.5" width="5" height="9" rx="1.7" style={S} /><rect x="9.5" y="7.5" width="5" height="14" rx="1.7" style={{ opacity: 0.7 }} /><rect x="16" y="2.5" width="5" height="19" rx="1.7" /></>,
    billing: <><path fillRule="evenodd" d="M4 5a2.5 2.5 0 0 1 2.5-2.5h11A2.5 2.5 0 0 1 20 5v15.4a1 1 0 0 1-1.6.8l-1.7-1.2-2 1.4a1 1 0 0 1-1.1 0L12 20.2l-1.6 1.2a1 1 0 0 1-1.1 0l-2-1.4-1.7 1.2a1 1 0 0 1-1.6-.8z" style={S} /><path d="M8.5 6h7a.9.9 0 0 1 0 1.8h-1.6c.2.3.4.7.5 1.1h1.1a.9.9 0 0 1 0 1.8h-1.1a3.6 3.6 0 0 1-2.7 2.7l2.6 2.7a.9.9 0 0 1-1.3 1.2L8.5 12.9a.75.75 0 0 1 .5-1.3h1.5c.9 0 1.6-.4 1.9-.9H8.5a.9.9 0 0 1 0-1.8h3.9a2.1 2.1 0 0 0-1.9-1.1h-2A.9.9 0 0 1 8.5 6Z" /></>,
    ticket: <><path d="M4.5 5h15A2.5 2.5 0 0 1 22 7.5v1.7a.9.9 0 0 1-.7.9 2 2 0 0 0 0 3.8.9.9 0 0 1 .7.9v1.7a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 16.5v-1.7a.9.9 0 0 1 .7-.9 2 2 0 0 0 0-3.8.9.9 0 0 1-.7-.9V7.5A2.5 2.5 0 0 1 4.5 5Z" style={S} /><path d="M12 8.2l1.1 2.3 2.5.4-1.8 1.8.4 2.5-2.2-1.2-2.2 1.2.4-2.5-1.8-1.8 2.5-.4z" /></>,
    ads: <><path d="M14.5 5.2 20 2.8a1.1 1.1 0 0 1 1.5 1v13.4a1.1 1.1 0 0 1-1.5 1l-5.5-2.4z" /><path d="M6.5 5.2h8v10.6h-8a4 4 0 0 1-4-4V9.2a4 4 0 0 1 4-4Z" style={S} /><path d="M6 17.2h4l.9 3a1.4 1.4 0 0 1-1.3 1.8H8.4a1.4 1.4 0 0 1-1.3-1z" /></>,
    creatives: <><rect x="2.5" y="3.5" width="19" height="17" rx="3.5" style={S} /><circle cx="8" cy="9" r="2" /><path d="m3 17.5 4.3-4a1.7 1.7 0 0 1 2.3 0l1.6 1.5 3.6-3.9a1.7 1.7 0 0 1 2.5 0l4.2 4.5V17a3.5 3.5 0 0 1-3.5 3.5H6a3.5 3.5 0 0 1-3-3z" /></>,
    creators: <><circle cx="16.5" cy="8.5" r="3.2" style={S} /><path d="M16.5 13c3.3 0 5.5 2.2 5.5 5a1.5 1.5 0 0 1-1.5 1.5H16z" style={S} /><circle cx="9" cy="7.5" r="4" /><path d="M9 13c4 0 7 2.6 7 6a1.7 1.7 0 0 1-1.7 1.7H3.7A1.7 1.7 0 0 1 2 19c0-3.4 3-6 7-6Z" /></>,
    posts: <><rect x="3.5" y="2.5" width="17" height="19" rx="4" style={S} /><path d="M10 8.6a1 1 0 0 1 1.5-.9l5 3.2a1.3 1.3 0 0 1 0 2.2l-5 3.2a1 1 0 0 1-1.5-.9z" /></>,
    files: <><path d="M2.5 6.5A2.5 2.5 0 0 1 5 4h3.7c.7 0 1.3.3 1.8.8L12 6.3h7a2.5 2.5 0 0 1 2.5 2.5V12h-19z" style={S} /><path d="M2.5 10.5h19v7A2.5 2.5 0 0 1 19 20H5a2.5 2.5 0 0 1-2.5-2.5z" /></>,
    sign: <><path d="M6.5 2.5h7l5.5 5.5v11a2.5 2.5 0 0 1-2.5 2.5h-10A2.5 2.5 0 0 1 4 19V5a2.5 2.5 0 0 1 2.5-2.5Z" style={S} /><path d="M19.3 10.7a1.9 1.9 0 0 1 2.7 2.7l-6.3 6.3-3.3.7a.5.5 0 0 1-.6-.6l.7-3.3z" /></>,
    proposal: <><path d="M6.5 2.5h7l5.5 5.5v11a2.5 2.5 0 0 1-2.5 2.5h-10A2.5 2.5 0 0 1 4 19V5a2.5 2.5 0 0 1 2.5-2.5Z" style={S} /><rect x="7" y="11" width="9" height="2.2" rx="1.1" /><rect x="7" y="15.2" width="6" height="2.2" rx="1.1" /><path d="M13.5 2.5 19 8h-3.5a2 2 0 0 1-2-2z" /></>,
    done: <><circle cx="12" cy="12" r="9.5" style={S} /><path d="M16.9 8.3a1.2 1.2 0 0 1 0 1.7l-5.5 5.7a1.2 1.2 0 0 1-1.7 0l-2.6-2.6a1.2 1.2 0 1 1 1.7-1.7l1.7 1.7 4.7-4.8a1.2 1.2 0 0 1 1.7 0Z" /></>,
};
const TILE = {
    ticket: 'from-orange-400 to-orange-600', ads: 'from-sky-400 to-blue-600', creatives: 'from-violet-400 to-violet-600', creators: 'from-pink-400 to-rose-600',
    posts: 'from-pink-400 to-rose-600', files: 'from-cyan-400 to-sky-600', billing: 'from-emerald-400 to-emerald-600', proposal: 'from-sky-400 to-blue-600', sign: 'from-indigo-400 to-indigo-600',
    done: 'from-emerald-400 to-emerald-600', results: 'from-sky-400 to-blue-600',
};

export const Glyph = ({ name, className }) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cn('shrink-0', className)}>{SHAPES[name]}</svg>;

export const Tile = ({ name, size = 'md' }) => (
    <span className={cn('flex shrink-0 items-center justify-center bg-gradient-to-b text-white', TILE[name] || TILE.results, size === 'lg' ? 'h-16 w-16 rounded-[20px]' : 'h-11 w-11 rounded-[14px]')}>
        <Glyph name={name} className={size === 'lg' ? 'h-10 w-10' : 'h-7 w-7'} />
    </span>
);
