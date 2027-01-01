import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Search from '../../icons/search';
import X from '../../icons/x';
import ChevronLeft from '../../icons/chevron-left';
import ChevronRight from '../../icons/chevron-right';
import { cn } from '../../lib/utils';
import { accent, useAccent } from './theme';
import BrandLayers from '../app/BrandLayers';
import ThemedSelect from './ThemedSelect';
import MobileActionSheet, { isPhone } from './MobileActionSheet';
import { sizedImage } from '../../lib/image';

export { MobileActionSheet };

/*
 * Shared building blocks for every admin screen: calm white cards with real depth on the
 * app's paper, big numbers, one outlined green button per page, pills for controls, and
 * colour only as a small accent (an icon, a state). Campus's bright blocks and stickers
 * stay in Campus. Use these instead of one-off styles so every module looks the same.
 */

/** The one card surface: same corner, hairline and fill for cards, tiles and panels. */
export const SURFACE = 'rounded-[1.5rem] border border-black/[0.05] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_18px_44px_-28px_rgba(16,24,40,0.35)] dark:border-white/[0.08] dark:bg-white/[0.05] dark:shadow-none';

export const Card = ({ className, children, ...rest }) => (
    <div
        className={cn(
            SURFACE,
            className
        )}
        {...rest}
    >
        {children}
    </div>
);

/** A titled card section. */
export const Panel = ({ title, hint, action, children, className, ...rest }) => (
    <section className={cn(SURFACE, 'p-5 sm:p-6', className)} {...rest}>
        {(title || action) && (
            <div className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-[18px] font-extrabold leading-tight tracking-[-0.02em] text-gray-950 dark:text-white">{title}</h3>
                    {hint && <p className="mt-1 text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{hint}</p>}
                </div>
                {action}
            </div>
        )}
        {children}
    </section>
);

/** Pick one of a few short options (payment method, category…). */
export const ChipGroup = ({ value, onChange, options, label }) => (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map(opt => (
            <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={value === opt}
                onClick={() => onChange(opt)}
                className={cn(
                    'h-10 rounded-full border px-4 text-[13px] font-semibold transition-colors',
                    value === opt
                        ? 'border-gray-950 bg-gray-950 text-white dark:border-white dark:bg-white dark:text-black'
                        : 'border-black/10 text-gray-600 hover:border-black/20 dark:border-white/10 dark:text-zinc-300 dark:hover:border-white/20'
                )}
            >
                {opt}
            </button>
        ))}
    </div>
);

/** An icon as a small app icon: near-black with Newbi's green. Beside page titles and card titles. */
export const IconTile = ({ icon: Icon, size = 'md', className }) => (
    <span aria-hidden="true" className={cn(
        'flex shrink-0 items-center justify-center bg-gradient-to-b from-[#2a2d33] to-[#0b0c0e] text-neon-green shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_10px_20px_-10px_rgba(0,0,0,0.5)] dark:from-white/[0.16] dark:to-white/[0.06]',
        size === 'lg' ? 'h-14 w-14 rounded-[1.15rem] lg:h-16 lg:w-16 lg:rounded-[1.3rem] [&>svg]:h-7 [&>svg]:w-7 lg:[&>svg]:h-8 lg:[&>svg]:w-8' : 'h-11 w-11 rounded-[0.9rem] [&>svg]:h-[22px] [&>svg]:w-[22px]',
        className
    )}>
        <Icon />
    </span>
);

const BUTTON_VARIANTS = {
    // The app's main button: neon, a black outline and an offset shadow.
    primary: 'border-2 border-black bg-neon-green text-black shadow-[3px_3px_0_#000] hover:-translate-y-px hover:shadow-[4px_4px_0_#000] active:translate-y-0 active:shadow-[1px_1px_0_#000] dark:shadow-[3px_3px_0_rgba(255,255,255,0.85)] dark:hover:shadow-[4px_4px_0_rgba(255,255,255,0.85)]',
    secondary: 'border border-black/10 bg-white/70 text-gray-900 hover:border-black/25 hover:bg-white dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-white dark:hover:border-white/30',
    ghost: 'text-gray-600 hover:bg-black/5 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    success: 'bg-emerald-700 text-white hover:bg-emerald-600',
};

const BUTTON_SIZES = {
    sm: 'h-9 px-3.5 text-[13px] gap-1.5 rounded-full',
    md: 'h-11 px-5 text-[14px] gap-2 rounded-full',
};

/**
 * variant: primary | accent | secondary | ghost | danger | success.
 * The main button is brand green on every page. `accent` is the same button; at
 * size sm (repeated on each card of a list) it's solid ink,
 * so a grid of cards isn't a wall of green.
 */
export const Button = React.forwardRef(({ variant = 'secondary', size = 'md', className, children, as: Comp = 'button', ...rest }, ref) => {
    const moduleAccent = useAccent();
    return (
        <Comp
            ref={ref}
            type={Comp === 'button' ? (rest.type || 'button') : undefined}
            className={cn(
                'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-heading font-bold transition-all active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:pointer-events-none disabled:opacity-40',
                variant === 'accent' || (variant === 'success' && size === 'sm')
                    ? (size === 'sm' ? cn(moduleAccent.solid, 'hover:opacity-85') : BUTTON_VARIANTS.primary)
                    : BUTTON_VARIANTS[variant],
                BUTTON_SIZES[size],
                className
            )}
            {...rest}
        >
            {children}
        </Comp>
    );
});
Button.displayName = 'Button';

/**
 * A small pill for a state or a label. tone: any accent name (amber waiting, red overdue, green done…).
 * onImage: for a tag over a picture. A solid white pill, so the picture can't show through the words.
 */
export const Badge = ({ tone = 'gray', onImage, className, children, ...rest }) => (
    <span
        className={cn(
            'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold leading-4',
            onImage ? 'bg-white text-gray-900 shadow-sm' : accent(tone).chip,
            className
        )}
        {...rest}
    >
        {onImage && tone !== 'gray' && <span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-full', accent(tone).dot)} />}
        {children}
    </span>
);

const CREATOR_STATUS = {
    approved: { label: 'Verified', tone: 'green' },
    pending: { label: 'Pending', tone: 'amber' },
    rejected: { label: 'Rejected', tone: 'red' },
    blocked: { label: 'Blocked', tone: 'red' },
};

export const CreatorStatusBadge = ({ status }) => {
    const cfg = CREATOR_STATUS[status] || CREATOR_STATUS.pending;
    return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
};

export const CampaignStatusBadge = ({ status }) => {
    const isOpen = !status || String(status).toLowerCase() === 'open';
    return <Badge tone={isOpen ? 'green' : 'gray'}>{isOpen ? 'Open' : (status || 'Closed')}</Badge>;
};

/**
 * A number with a label on a white card, its icon small and tinted in the corner. tone
 * colours only the icon. Pass `to` (link), `onClick` (filter) and `active` for ones you can press.
 */
export const StatTile = ({ label, value, hint, to, onClick, active, tone = 'green', icon: Icon, className }) => {
    const text = String(value ?? '');
    const cls = cn(
        SURFACE,
        'flex h-full min-h-[128px] w-full min-w-0 flex-col items-stretch p-4 text-left text-gray-950 transition-[transform,box-shadow,border-color] duration-200 dark:text-white sm:p-5',
        active && 'border-gray-950 ring-1 ring-gray-950 dark:border-white dark:ring-white',
        (to || onClick) && 'active:scale-[0.98] lg:hover:-translate-y-0.5',
        className
    );
    const body = (
        <>
            <span className="flex items-start justify-between gap-2">
                <span className="line-clamp-2 pt-1 text-[14px] font-semibold leading-tight text-gray-600 dark:text-zinc-400">{label}</span>
                {Icon && <span aria-hidden="true" className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.65rem]', accent(tone).chip)}><Icon size={17} /></span>}
            </span>
            {/* A long amount steps down rather than being cut. */}
            <span className={cn('mt-auto block truncate pt-2 font-heading font-extrabold leading-tight tracking-[-0.035em] tabular-nums', text.length > 9 ? 'text-[21px] sm:text-[27px]' : 'text-[28px] sm:text-[34px]')} title={text || undefined}>{value}</span>
            {hint && <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{hint}</span>}
        </>
    );
    const tap = { WebkitTapHighlightColor: 'transparent' };
    if (to) return <Link to={to} style={tap} className={cls}>{body}</Link>;
    if (onClick) return <button type="button" onClick={onClick} aria-pressed={active} style={tap} className={cls}>{body}</button>;
    return <div className={cls}>{body}</div>;
};

export const SearchInput = ({ value, onChange, placeholder = 'Search', className, children }) => (
    <div className={cn('group relative flex min-w-0 items-center', className)}>
        <Search size={15} className="pointer-events-none absolute left-3.5 text-gray-400 transition-colors group-focus-within:text-emerald-500 dark:text-zinc-500" />
        <input
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="h-11 w-full rounded-full border border-black/10 bg-white/70 pl-10 pr-9 text-[14px] font-medium text-gray-900 outline-none transition-all placeholder:font-medium placeholder:text-gray-500 hover:border-black/20 focus:!border-emerald-600 focus:bg-white dark:focus:!border-neon-green/60 dark:border-white/[0.14] dark:bg-white/[0.05] dark:text-white dark:placeholder:text-zinc-400 dark:hover:border-white/20 [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
            <button
                type="button"
                onClick={() => onChange('')}
                className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/5 text-gray-400 hover:text-gray-900 dark:bg-white/10 dark:hover:text-white"
                aria-label="Clear search"
            >
                <X size={11} />
            </button>
        )}
        {children}
    </div>
);

export const Select = ({ value, onChange, options, className, label, ...rest }) => (
    <div className={cn('relative inline-flex min-w-0 items-center', className)}>
        <ThemedSelect
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label={label}
            className="h-11 w-full rounded-full border border-black/10 bg-white/70 pl-4 text-[14px] font-semibold text-gray-800 outline-none transition-all hover:border-black/20 focus-visible:border-emerald-500/60 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-200 dark:hover:border-white/20"
            {...rest}
        >
            {options.map(opt => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>{opt.label}</option>
            ))}
        </ThemedSelect>
    </div>
);

// Segmented control for status filters and in-page tabs: the same pill as the top bar's.
export const SegmentedTabs = ({ value, onChange, items, className }) => (
    <div className={cn('inline-flex items-center gap-0.5 rounded-full bg-black/[0.04] p-1 ring-1 ring-inset ring-black/[0.04] dark:bg-white/[0.05] dark:ring-white/[0.06]', className)} role="tablist">
        {items.map(item => {
            const active = value === item.value;
            return (
                <button
                    key={item.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChange(item.value)}
                    className={cn(
                        'flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold transition-all',
                        active
                            ? 'bg-white text-gray-950 shadow-[0_2px_8px_rgba(0,0,0,0.09)] dark:bg-white/[0.14] dark:text-white dark:shadow-none'
                            : 'text-gray-600 hover:text-gray-950 dark:text-zinc-400 dark:hover:text-white'
                    )}
                >
                    {item.label}
                    {item.count !== undefined && (
                        <span className={cn('text-[13px] tabular-nums', item.highlight && item.count ? cn('font-bold', accent('amber').text) : 'font-medium opacity-65')}>{item.count}</span>
                    )}
                </button>
            );
        })}
    </div>
);

/** Nothing here yet: what goes here and how to start, on the app's glowing surface. */
export const EmptyState = ({ icon: Icon, title, description, action }) => (
    <div className="relative isolate overflow-hidden rounded-[1.45rem] px-6 py-12 text-center sm:py-16">
        <BrandLayers mark={false} soft />
        {Icon && <IconTile icon={Icon} size="lg" className="mx-auto mb-5" />}
        <h3 className="font-heading text-[24px] font-extrabold leading-tight tracking-[-0.03em] text-gray-950 dark:text-white sm:text-[28px]">{title}</h3>
        {description && <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-gray-600 dark:text-zinc-400">{description}</p>}
        {action && <div className="mt-6 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
);

export const Pagination = ({ page, pageCount, onChange, total, pageSize }) => {
    if (pageCount <= 1) return null;
    const from = (page - 1) * pageSize + 1;
    const to = Math.min(total, page * pageSize);
    const square = 'flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-white/70 text-gray-900 transition-all hover:border-black/25 disabled:opacity-25 dark:border-white/[0.14] dark:bg-white/[0.05] dark:text-white dark:hover:border-white/20';
    return (
        <div className="flex items-center justify-between gap-3 border-t border-black/[0.06] px-4 py-4 dark:border-white/[0.06]">
            <p className="text-[12px] font-semibold text-gray-500">
                {from}–{to} of {total}
            </p>
            <div className="flex items-center gap-2">
                <button type="button" className={square} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
                    <ChevronLeft size={16} />
                </button>
                <span className="min-w-[3.5rem] text-center text-[13px] font-semibold tabular-nums text-gray-600 dark:text-zinc-400">{page} / {pageCount}</span>
                <button type="button" className={square} disabled={page >= pageCount} onClick={() => onChange(page + 1)} aria-label="Next page">
                    <ChevronRight size={16} />
                </button>
            </div>
        </div>
    );
};

// Initials get a steady colour per name, so lists of people aren't a wall of grey.
const AVATAR_TONES = ['pink', 'violet', 'blue', 'teal', 'amber', 'orange', 'indigo', 'rose', 'cyan', 'fuchsia', 'green'];
const toneFor = (name) => {
    let h = 0;
    for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_TONES[h % AVATAR_TONES.length];
};

export const Avatar = ({ src, name, size = 40, className }) => {
    const [failed, setFailed] = useState(false);
    const initial = String(name || '?').trim().charAt(0).toUpperCase() || '?';
    const showImage = src && !failed;
    return (
        <div
            className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold', showImage ? 'bg-black/5 dark:bg-white/5' : accent(toneFor(name)).chip, className)}
            style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.4)) }}
        >
            {showImage ? (
                <img src={sizedImage(src, size * 2)} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} loading="lazy" />
            ) : (
                initial
            )}
        </div>
    );
};

// Small click-away menu. Desktop: a popover next to its trigger (portal +
// fixed position, so scrollable tables and sheets don't clip it). Phones: an
// action sheet from the bottom with big rows and a Cancel button.
export const Menu = ({ trigger, children, align = 'right', className, title }) => {
    const [pos, setPos] = useState(null);
    const anchorRef = useRef(null);
    const menuRef = useRef(null);
    const open = Boolean(pos);
    const phone = open && pos.phone;

    const close = () => setPos(null);
    // Triggers pass their click event; position the menu against that element.
    const toggle = (e) => {
        if (open) { close(); return; }
        const rect = e?.currentTarget?.getBoundingClientRect?.();
        if (!rect) return;
        setPos({
            phone: isPhone(),
            top: rect.bottom + 4,
            bottomSpace: window.innerHeight - rect.bottom,
            anchorTop: rect.top,
            left: rect.left,
            right: window.innerWidth - rect.right,
        });
    };

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
            if (anchorRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
            if (!phone) close();
        };
        // Capture + stop, so Escape closes only the menu, not the sheet it sits in.
        const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
        const onScroll = (e) => { if (!menuRef.current?.contains(e.target)) close(); };
        document.addEventListener('mousedown', onDown);
        window.addEventListener('keydown', onKey, true);
        if (!phone) {
            window.addEventListener('resize', close);
            window.addEventListener('scroll', onScroll, true);
        }
        const prevOverflow = document.body.style.overflow;
        if (phone) document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('mousedown', onDown);
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('resize', close);
            window.removeEventListener('scroll', onScroll, true);
            if (phone) document.body.style.overflow = prevOverflow;
        };
    }, [open, phone]);

    // Flip above the trigger when there isn't room below.
    // Never taller than the room it has: a long menu scrolls inside instead of running off the screen.
    const above = Boolean(pos) && pos.bottomSpace < 280 && pos.anchorTop > pos.bottomSpace;
    const style = pos && !phone ? {
        position: 'fixed',
        maxHeight: `min(70dvh, ${Math.round((above ? pos.anchorTop : pos.bottomSpace) - 12)}px)`,
        ...(above ? { bottom: window.innerHeight - pos.anchorTop + 4 } : { top: pos.top }),
        ...(align === 'right' ? { right: Math.max(8, pos.right) } : { left: Math.max(8, pos.left) }),
    } : undefined;

    const closeOnPick = (e) => { e.stopPropagation(); close(); };

    return (
        <div className={cn('relative inline-flex', className)} ref={anchorRef}>
            {trigger({ open, toggle })}
            {open && createPortal(
                phone ? (
                    <MobileActionSheet onClose={close} title={title} panelRef={menuRef}>
                        <div role="menu" onClick={closeOnPick} className="space-y-0.5 [&>a]:min-h-12 [&>a]:items-center [&>a]:text-[15px] [&>button]:min-h-12 [&>button]:items-center [&>button]:text-[15px]">
                            {children}
                        </div>
                    </MobileActionSheet>
                ) : (
                    <div
                        ref={menuRef}
                        style={style}
                        data-side={style.bottom !== undefined ? 'top' : 'bottom'}
                        className="nb-glass-menu z-[10001] min-w-[240px] overflow-y-auto rounded-[1.1rem] p-1.5 font-heading"
                        onClick={closeOnPick}
                        role="menu"
                    >
                        {children}
                    </div>
                ),
                document.body
            )}
        </div>
    );
};

export const MenuItem = ({ icon: Icon, children, hint, danger, as: Comp = 'button', className, ...rest }) => {
    return (
    <Comp
        type={Comp === 'button' ? 'button' : undefined}
        className={cn(
            'group/item flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl py-1.5 pl-1.5 pr-3 text-left text-[14px] font-semibold transition-colors disabled:opacity-50',
            danger ? 'text-red-600 dark:text-red-400 hover:bg-red-500/10' : 'nb-glass-option text-gray-900 dark:text-white',
            className
        )}
        {...rest}
    >
        {Icon && (
            <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]', danger ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-zinc-300')}><Icon size={16} /></span>
        )}
        <span className="min-w-0 flex-1">
            <span className="block">{children}</span>
            {hint && <span className="mt-0.5 block truncate text-[12px] font-medium text-gray-500 dark:text-zinc-400">{hint}</span>}
        </span>
    </Comp>
    );
};

// Card / list switch. Remembers the choice per page in this browser.
export const useViewMode = (key, fallback = 'list') => {
    const storageKey = `nb_view_${key}`;
    const [mode, setMode] = useState(() => {
        try { return window.localStorage.getItem(storageKey) || fallback; } catch { return fallback; }
    });
    const update = (next) => {
        setMode(next);
        try { window.localStorage.setItem(storageKey, next); } catch { /* private mode */ }
    };
    return [mode, update];
};

export const ViewToggle = ({ value, onChange, className }) => (
    <div className={cn('inline-flex h-11 shrink-0 items-center gap-0.5 rounded-full bg-black/[0.04] p-1 ring-1 ring-inset ring-black/[0.04] dark:bg-white/[0.05] dark:ring-white/[0.06]', className)} role="group" aria-label="Layout">
        {[
            { v: 'cards', label: 'Cards', d: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
            { v: 'list', label: 'List', d: 'M4 6h16M4 12h16M4 18h16' },
        ].map(opt => (
            <button
                key={opt.v}
                type="button"
                onClick={() => onChange(opt.v)}
                aria-pressed={value === opt.v}
                aria-label={`${opt.label} view`}
                title={`${opt.label} view`}
                className={cn('flex h-9 w-9 items-center justify-center rounded-full transition-colors',
                    value === opt.v ? 'bg-white text-gray-950 shadow-[0_2px_8px_rgba(0,0,0,0.09)] dark:bg-white/[0.14] dark:text-white dark:shadow-none' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white')}
            >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={opt.d} />
                </svg>
            </button>
        ))}
    </div>
);
