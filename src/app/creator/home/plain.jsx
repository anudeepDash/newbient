import React from 'react';
import { Link } from 'react-router-dom';
import ChevronRight from '../../../icons/chevron-right';
import { isPresent } from '../../../lib/present';
import { cn } from '../../../lib/utils';

/*
 * Everything on the creator page that isn't a card: text on the page itself, with a hairline
 * between rows. No boxes, tiles, glows or coloured chips, so the campaign cards and the badges
 * are the only things with a shape (same look as the notifications list). You (pages/ProfilePage)
 * is built from the same pieces.
 */

export const MUTED = 'text-gray-600 dark:text-zinc-400';
export const HAIR = 'divide-y divide-black/[0.08] dark:divide-white/[0.1]';
export const TEXT_LINK = 'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-[15px] font-bold underline decoration-black/25 underline-offset-4 transition-opacity hover:decoration-current active:opacity-60 disabled:opacity-50 dark:decoration-white/30';

/* A section's title, one line under it, and what sits on the right. */
export const Heading = ({ title, count, note, children }) => (
    <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <div className="min-w-0">
            <h2 className="font-heading text-[22px] font-extrabold leading-tight tracking-[-0.03em] lg:text-[28px]">
                {title}
                {isPresent(count) && <span className={cn('ml-2 text-[0.72em] font-bold tabular-nums tracking-normal', MUTED)}>{count}</span>}
            </h2>
            {isPresent(note) && <p className={cn('mt-1 text-[14px] leading-snug lg:text-[15px]', MUTED)}>{note}</p>}
        </div>
        {children}
    </div>
);

/* Filters as words: the one that's on is solid, the rest are quiet. items: [{ id, label }] */
export const Words = ({ items, value, onPick, label }) => (
    <div role="group" aria-label={label} className="-mx-4 flex gap-5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {items.map(({ id, label: text }) => (
            <button
                key={id}
                type="button"
                aria-pressed={value === id}
                onClick={() => onPick(id)}
                style={{ WebkitTapHighlightColor: 'transparent' }}
                className={cn('h-11 shrink-0 whitespace-nowrap text-[15px] transition-colors', value === id ? 'font-bold text-gray-950 dark:text-white' : cn('font-medium hover:text-gray-950 dark:hover:text-white', MUTED))}
            >
                {text}
            </button>
        ))}
    </div>
);

/* One thing to know or do: a bare icon, a bold line, a quiet one, and an arrow when it leads somewhere. `end` takes the arrow's place, outside the link. `sameTab`: a link to our own site or a mail address. */
export const Row = ({ icon: Icon, iconClass, title, children, to, href, sameTab, onClick, end }) => {
    const Tag = to ? Link : href ? 'a' : onClick ? 'button' : 'div';
    const leads = Tag !== 'div';
    return (
        <div className="flex items-start gap-1">
            <Tag
                {...(to ? { to } : href ? { href, ...(sameTab ? {} : { target: '_blank', rel: 'noopener noreferrer' }) } : onClick ? { type: 'button' } : {})}
                onClick={onClick}
                style={{ WebkitTapHighlightColor: 'transparent' }}
                className={cn('group flex min-w-0 flex-1 items-start gap-4 py-4 text-left', leads && 'transition-opacity active:opacity-60')}
            >
                {Icon && <Icon size={22} aria-hidden="true" className={cn('mt-0.5 shrink-0', iconClass)} />}
                <span className="min-w-0 flex-1">
                    <span className={cn('block text-[16px] font-bold leading-snug tracking-[-0.01em]', leads && 'underline-offset-4 group-hover:underline group-hover:decoration-1')}>{title}</span>
                    {isPresent(children) && <span className={cn('mt-0.5 block text-[14px] leading-[1.45]', MUTED)}>{children}</span>}
                </span>
                {leads && !end && <ChevronRight size={18} className="mt-1 shrink-0 text-gray-400" />}
            </Tag>
            {end}
        </div>
    );
};

/*
 * A titled list of details: the name of each on the left, yours on the right. Empty ones are
 * left out, and so is the whole list unless it's `always` shown. rows: [{ label, value, href, action }]
 */
export const Details = ({ title, action, always, rows, children }) => {
    const shown = rows.filter(r => isPresent(r.value) || r.action);
    if (!shown.length && !always) return null;
    return (
        <section className="space-y-1">
            <Heading title={title}>{action}</Heading>
            <dl className={HAIR}>
                {shown.map(({ label, value, href, action: act }) => (
                    <div key={label} className="flex items-baseline gap-4 py-3">
                        <dt className={cn('w-[5.5rem] shrink-0 text-[14px] sm:w-28', MUTED)}>{label}</dt>
                        <dd className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 text-[16px] font-semibold leading-snug [overflow-wrap:anywhere]">
                            {isPresent(value) && (href ? <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-black/25 underline-offset-4 hover:decoration-current dark:decoration-white/30">{value}</a> : <span className="min-w-0 whitespace-pre-line">{value}</span>)}
                            {act && <button type="button" onClick={act.onClick} className={cn(TEXT_LINK, '-my-3 !text-[14px]')}>{act.label}</button>}
                        </dd>
                    </div>
                ))}
            </dl>
            {children}
        </section>
    );
};

/* Nothing here yet: says so in words, and where to go. */
export const Nothing = ({ title, children }) => (
    <div className="max-w-md py-4 lg:py-6">
        <p className="font-heading text-[22px] font-extrabold leading-tight tracking-[-0.03em]">{title}</p>
        {children && <div className={cn('mt-1.5 text-[15px] leading-relaxed', MUTED)}>{children}</div>}
    </div>
);
