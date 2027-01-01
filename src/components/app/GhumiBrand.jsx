import React from 'react';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';

/*
 * Ghumi Ghumi India's brand, from its logo kit (v2, Dec 2026): a paper plane
 * pulling a loop (the loop doubles as a lowercase g), in cobalt, lime,
 * bubblegum, ink and cream. The pictures are made from the studio's own logo
 * file (docs/brand/ghumi-ghumi-logo.png):
 *   /brand/ghumi-logo.png         the full logo, transparent, for cobalt or ink backgrounds
 *   /brand/ghumi-logo-email.png   the same on its cobalt, for emails
 *   /brand/ghumi-mark-{lime,ink,pink}.png   the plane on its own, transparent, in each colour
 */
export const GHUMI = { cobalt: '#3D3BF3', lime: '#D4FF3F', bubblegum: '#FF6BB5', ink: '#0E0E12', cream: '#FFF6E8' };

// tone: the tile's colour; the plane takes the kit's pairing for it.
const TONES = {
    cobalt: { bg: GHUMI.cobalt, mark: 'lime' },
    lime: { bg: GHUMI.lime, mark: 'ink' },
    ink: { bg: GHUMI.ink, mark: 'pink' },
};
const LOGO_RATIO = 636 / 136;

/* The plane and its loop, on a rounded tile (or bare with tile={false}: lime, for cobalt or ink backgrounds). */
export const GhumiMark = ({ size = 28, tone = 'cobalt', tile = true, round = false, className, title = 'Ghumi Ghumi India' }) => {
    const c = TONES[tone] || TONES.cobalt;
    const src = `/brand/ghumi-mark-${tile ? c.mark : 'lime'}.png`;
    if (!tile) return <img src={src} alt={title} width={size} height={size} className={cn('shrink-0', className)} style={{ width: size, height: size }} />;
    return (
        <span role="img" aria-label={title || undefined} aria-hidden={title ? undefined : 'true'} className={cn('inline-flex shrink-0 items-center justify-center', className)}
            style={{ width: size, height: size, background: c.bg, borderRadius: round ? size / 2 : size * 0.24 }}>
            <img src={src} alt="" style={{ width: size * 0.8, height: size * 0.8 }} />
        </span>
    );
};

/* The full logo: plane, "ghumi ghumi" and the "india" sticker. For cobalt or ink backgrounds; onDark={false} puts it on its cobalt. */
export const GhumiWordmark = ({ className, onDark = true, size = 'md' }) => {
    const h = size === 'lg' ? 48 : size === 'sm' ? 26 : 34;
    const img = <img src="/brand/ghumi-logo.png" alt="Ghumi Ghumi India" width={Math.round(h * LOGO_RATIO)} height={h} style={{ height: h, width: 'auto' }} />;
    if (onDark) return <span className={cn('inline-flex', className)}>{img}</span>;
    return <span className={cn('inline-flex rounded-2xl px-3 py-2', className)} style={{ background: GHUMI.cobalt }}>{img}</span>;
};

/* The same, kept for older callers. */
export const GhumiLockup = GhumiWordmark;

/* A small cobalt badge for lists and cards: the real logo (plane, wordmark and "india" sticker) on its cobalt. As tall as a card's pills, and it never squashes. */
export const GhumiBadge = ({ className, height = 16 }) => (
    <span className={cn('inline-flex h-6 shrink-0 items-center rounded-lg px-2', className)} style={{ background: GHUMI.cobalt }}>
        <img src="/brand/ghumi-logo.png" alt="Ghumi Ghumi India" width={Math.round(height * LOGO_RATIO)} height={height} className="max-w-none" style={{ height, width: 'auto' }} />
    </span>
);

/* "Women only" / "Men only" on a trip for one gender (event.onlyGender), as a bubblegum sticker beside the badge; plain: just the words, for a card's first line. */
export const OnlyGenderBadge = ({ gender, className, plain = false }) => {
    const t = useT();
    const label = gender === 'female' ? t('Women only') : gender === 'male' ? t('Men only') : '';
    if (!label) return null;
    if (plain) return <span className="text-gray-900 dark:text-white">{label}</span>;
    return (
        <span className={cn('inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-lg px-2 text-[11px] font-extrabold leading-none', className)}
            style={{ background: GHUMI.bubblegum, color: GHUMI.ink }}>
            {label}
        </span>
    );
};

/** True when a presenter or organiser name is Ghumi Ghumi (however it's typed). */
export const isGhumiName = (name) => /^ghumi\s*ghumi(\s+india)?$/i.test(String(name || '').trim());
