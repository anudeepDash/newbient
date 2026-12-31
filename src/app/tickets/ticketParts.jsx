import React from 'react';
import Minus from '../../icons/minus';
import Plus from '../../icons/plus';
import ChevronDown from '../../icons/chevron-down';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';

/* Small pieces shared by the ticket sheet's steps. Each renders nothing when empty. */

/* ₹1,499 (no decimals unless the price has paise). */
export const rupees = (n) => {
    const v = Number(n) || 0;
    return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
};

/* − 2 + with 44px targets. With addLabel and nothing picked yet, a single "Add" button (BMS/District style). */
export const Stepper = ({ value, onMinus, onPlus, minusDisabled, plusDisabled, label, size = 'md', addLabel }) => {
    const btn = size === 'lg' ? 'h-12 w-12' : 'h-11 w-11';
    if (addLabel && !value) {
        return (
            <button
                type="button"
                onClick={onPlus}
                disabled={plusDisabled}
                aria-label={label ? `${addLabel} ${label}` : addLabel}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-gray-900 px-4 text-[14px] font-extrabold text-gray-900 transition-colors hover:bg-gray-900 hover:text-white disabled:opacity-30 dark:border-neon-green dark:text-neon-green dark:hover:bg-neon-green dark:hover:text-black"
            >
                <Plus size={16} /> {addLabel}
            </button>
        );
    }
    return (
        <div className="flex shrink-0 items-center gap-1 rounded-2xl border border-black/[0.08] bg-black/[0.02] p-1 dark:border-white/[0.1] dark:bg-white/[0.04]">
            <button
                type="button"
                onClick={onMinus}
                disabled={minusDisabled}
                aria-label={label ? `One less ${label}` : 'One less'}
                className={cn(btn, 'flex items-center justify-center rounded-xl text-gray-700 transition-colors hover:bg-black/[0.05] disabled:opacity-30 dark:text-zinc-300 dark:hover:bg-white/[0.08]')}
            >
                <Minus size={18} />
            </button>
            <span className={cn('min-w-[2ch] text-center font-black tabular-nums', size === 'lg' ? 'text-[22px]' : 'text-[17px]')} aria-live="polite">{value}</span>
            <button
                type="button"
                onClick={onPlus}
                disabled={plusDisabled}
                aria-label={label ? `One more ${label}` : 'One more'}
                className={cn(btn, 'flex items-center justify-center rounded-xl bg-gray-900 text-white transition-colors hover:bg-gray-800 disabled:opacity-30 dark:bg-neon-green dark:text-black dark:hover:bg-neon-green/90')}
            >
                <Plus size={18} />
            </button>
        </div>
    );
};

/* A collapsible block of plain text (ticket info, rules). */
export const Collapsible = ({ title, icon: Icon, text }) => {
    if (!isPresent(text)) return null;
    return (
        <details className="group rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
            <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 flex-1 gap-3 text-[15px]">
                    {Icon && <Icon size={16} className="icon-first-line text-gray-500 dark:text-zinc-400" />}
                    <span className="min-w-0 flex-1 font-bold">{title}</span>
                </span>
                <ChevronDown size={18} className="shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
            </summary>
            <p className="whitespace-pre-line px-4 pb-4 text-[14px] leading-relaxed text-gray-600 dark:text-zinc-400">{text}</p>
        </details>
    );
};

/* "Silver × 2 ……… ₹1,000" */
export const PriceLine = ({ label, value, tone, className }) => {
    if (!isPresent(label)) return null;
    return (
        <div className={cn('flex items-baseline justify-between gap-3 text-[14px]', className)}>
            {/* Wraps rather than being cut: "Balance, due by Sun, 24 Jan" lost its date on a phone. */}
            <span className="min-w-0 leading-snug text-gray-600 dark:text-zinc-400">{label}</span>
            <span className={cn('shrink-0 font-bold tabular-nums', tone === 'accent' ? 'text-emerald-700 dark:text-neon-green' : 'text-gray-900 dark:text-white')}>{value}</span>
        </div>
    );
};

export const ErrorText = ({ children, className }) => (isPresent(children)
    ? <p role="alert" className={cn('text-[14px] font-medium text-red-600 dark:text-red-400', className)}>{children}</p>
    : null);

/* "1 Tickets — 2 Review — 3 Pay": where the buyer is in the booking. */
export const StepDots = ({ steps, current }) => {
    const at = steps.findIndex(([key]) => key === current);
    return (
        <ol className="flex items-center gap-1.5" aria-label="Booking steps">
            {steps.map(([key, label], i) => (
                <li key={key} className="flex items-center gap-1.5" aria-label={label} aria-current={i === at ? 'step' : undefined}>
                    <span className={cn(
                        'flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-black tabular-nums',
                        i < at ? 'bg-emerald-500 text-white dark:bg-neon-green dark:text-black'
                            : i === at ? 'bg-gray-900 text-white dark:bg-white dark:text-black'
                                : 'bg-black/[0.06] text-gray-600 dark:bg-white/[0.08] dark:text-zinc-400'
                    )}>{i + 1}</span>
                    {/* Phones name only the step you're on: all three names ran under the sheet's close button. */}
                    <span className={cn('whitespace-nowrap text-[12px] font-bold', i === at ? 'text-gray-900 dark:text-white' : 'hidden text-gray-600 dark:text-zinc-400 sm:inline')}>{label}</span>
                    {i < steps.length - 1 && <span className="mx-0.5 h-px w-4 bg-black/10 dark:bg-white/15" aria-hidden="true" />}
                </li>
            ))}
        </ol>
    );
};
