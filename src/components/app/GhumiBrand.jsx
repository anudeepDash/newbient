import React from 'react';
import { cn } from '../../lib/utils';

/*
 * Ghumi Ghumi India's brand, from its logo kit (v2, Dec 2026): a paper plane
 * pulling a loop (the loop doubles as a lowercase g), in cobalt, lime,
 * bubblegum, ink and cream. The mark here is redrawn from the kit as an SVG;
 * swap in the studio's own file when there is one. The wordmark is set in the
 * app's heading face (the kit's is Bricolage Grotesque 800).
 */
export const GHUMI = { cobalt: '#3D3BF3', lime: '#D4FF3F', bubblegum: '#FF6BB5', ink: '#0E0E12', cream: '#FFF6E8' };

const TONES = {
    cobalt: { bg: GHUMI.cobalt, fg: GHUMI.lime },
    lime: { bg: GHUMI.lime, fg: GHUMI.ink },
    ink: { bg: GHUMI.ink, fg: GHUMI.bubblegum },
};

/* The plane and its loop, on a rounded tile (or bare with tile={false}). */
export const GhumiMark = ({ size = 28, tone = 'cobalt', tile = true, round = false, className, title = 'Ghumi Ghumi India' }) => {
    const c = TONES[tone] || TONES.cobalt;
    return (
        <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title} className={cn('shrink-0', className)}>
            {tile && <rect width="64" height="64" rx={round ? 32 : 15} fill={c.bg} />}
            <path d="M13 50c15-3 25-13 25-25 0-9-12-10-12 0 0 8 11 8 18-3" fill="none" stroke={c.fg} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M39 16l14-4-4 14z" fill={c.fg} stroke={c.fg} strokeWidth="2" strokeLinejoin="round" />
        </svg>
    );
};

/* "ghumi ghumi" with the lime "india" sticker. onDark: cream letters for cobalt or ink backgrounds. */
export const GhumiWordmark = ({ className, onDark = false, size = 'md' }) => (
    <span className={cn('inline-flex items-center gap-1.5 font-heading font-extrabold lowercase leading-none tracking-[-0.04em]', size === 'lg' ? 'text-[30px]' : size === 'sm' ? 'text-[14px]' : 'text-[18px]', className)}
        style={{ color: onDark ? GHUMI.cream : GHUMI.cobalt }} aria-label="Ghumi Ghumi India">
        <span aria-hidden="true">ghumi ghumi</span>
        <span aria-hidden="true" className={cn('-rotate-3 rounded-full border-2 font-extrabold', size === 'lg' ? 'px-2.5 py-0.5 text-[15px]' : size === 'sm' ? 'px-1.5 py-px text-[9.5px]' : 'px-2 py-0.5 text-[11px]')}
            style={{ background: GHUMI.lime, color: GHUMI.ink, borderColor: GHUMI.ink }}>india</span>
    </span>
);

/* The mark and wordmark together. */
export const GhumiLockup = ({ className, onDark = false, size = 'md' }) => (
    <span className={cn('inline-flex items-center gap-2', className)}>
        <GhumiMark size={size === 'lg' ? 44 : size === 'sm' ? 22 : 30} tone={onDark ? 'lime' : 'cobalt'} title="" />
        <GhumiWordmark onDark={onDark} size={size} />
    </span>
);

/* A small cobalt badge for lists and cards: the plane and "ghumi ghumi". */
export const GhumiBadge = ({ className }) => (
    <span className={cn('inline-flex h-6 items-center gap-1 rounded-full pl-0.5 pr-2 text-[11px] font-extrabold lowercase tracking-tight', className)} style={{ background: GHUMI.cobalt, color: GHUMI.cream }}>
        <GhumiMark size={20} tone="lime" round title="" />
        ghumi ghumi
    </span>
);

/** True when a presenter or organiser name is Ghumi Ghumi (however it's typed). */
export const isGhumiName = (name) => /^ghumi\s*ghumi(\s+india)?$/i.test(String(name || '').trim());
