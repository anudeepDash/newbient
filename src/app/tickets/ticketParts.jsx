import React from 'react';
import Minus from '../../icons/minus';
import Plus from '../../icons/plus';
import ChevronDown from '../../icons/chevron-down';
import Lock from '../../icons/lock';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { sizedImage } from '../../lib/image';
import { useT } from '../../i18n';
import { landingUrl } from '../host';
import { MUTED, TEXT_LINK } from '../creator/home/plain';
import { dayLabel, timeRange, venueName } from './eventDetails';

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

/*
 * The booking sheet's plain look, shared by its steps: each step is written on the sheet
 * itself, like a receipt. Words and hairlines, no boxes, tiles or glows (the same look as
 * the creator page and You). The only shapes are the poster, the fields and the buttons.
 */
export const ACCENT = 'text-emerald-700 dark:text-neon-green';
/* An underlined word beside a section's title: Change, Edit. */
export const LINK = cn(TEXT_LINK, '-my-3 !text-[14px]');

export const Section = ({ title, action, note, children, ...rest }) => (
    <section {...rest}>
        <div className="flex items-baseline justify-between gap-4">
            <h3 className="font-heading text-[20px] font-extrabold leading-tight tracking-[-0.02em]">{title}</h3>
            {action}
        </div>
        {isPresent(note) && <p className={cn('mt-1.5 text-[14px] leading-snug', MUTED)}>{note}</p>}
        {children && <div className="mt-2">{children}</div>}
    </section>
);

/* One line of the receipt: what it is on the left, what it costs (or what to do about it) on the right. */
export const Line = ({ label, hint, value, tone, quiet, children }) => (
    <div className="flex items-baseline justify-between gap-4 py-3.5">
        <div className="min-w-0">
            <p className={cn('text-[15px] leading-snug', quiet ? MUTED : 'font-semibold')}>{label}</p>
            {isPresent(hint) && <p className={cn('mt-0.5 text-[13px] leading-snug', tone === 'accent' ? ACCENT : MUTED)}>{hint}</p>}
        </div>
        <div className="flex shrink-0 items-baseline gap-4">
            {children}
            {isPresent(value) && <span className={cn('text-[15px] font-bold tabular-nums', tone === 'accent' && ACCENT, quiet && tone !== 'accent' && MUTED)}>{value}</span>}
        </div>
    </div>
);

/* What's being booked: the poster, then the day, the name and the place in plain words. */
export const ShowHeader = ({ event }) => {
    const when = [dayLabel(event), timeRange(event)].filter(isPresent).join(' · ');
    const where = [venueName(event), event?.city].filter(isPresent).join(', ');
    const image = event?.hubImage || event?.image || event?.poster;
    return (
        <header className="flex items-start gap-4">
            {/* A smaller picture on the narrowest phones, so the name and place beside it aren't cut short. */}
            {image && <img src={sizedImage(image, 320)} alt="" className="aspect-video w-28 shrink-0 rounded-2xl object-cover max-[359px]:w-20" />}
            <div className="min-w-0">
                {when && <p className={cn('text-[13px] font-medium leading-snug', MUTED)}>{when}</p>}
                <p className="mt-0.5 line-clamp-3 font-heading text-[18px] font-extrabold leading-[1.15] tracking-[-0.02em]">{event?.title}</p>
                {where && <p className={cn('mt-1 line-clamp-2 text-[14px] leading-snug', MUTED)}>{where}</p>}
            </div>
        </header>
    );
};

/*
 * How a step ends: what keeps the payment safe, who runs the site, and where the refund
 * policy, the terms and a person to ask are. Plain words under a hairline; no logo beside a
 * grey sentence (that read as a made-up badge). The links open in a new tab, so the booking
 * stays where it is. `paid`: money changes hands on this booking. The promise is worded as on
 * the Privacy page: card and bank details (we do keep the Razorpay payment reference).
 */
const FOOT_LINK = 'inline-flex min-h-11 items-center text-[13px] font-semibold underline decoration-black/25 underline-offset-4 transition-opacity hover:decoration-current active:opacity-60 dark:decoration-white/30';
export const Assurance = ({ paid = true }) => {
    const t = useT();
    return (
        <footer className="border-t border-black/[0.08] pt-6 dark:border-white/[0.1]">
            {paid && (
                <div className="mb-4 flex items-start gap-3">
                    <Lock size={20} aria-hidden="true" className="mt-px shrink-0" />
                    <div className="min-w-0">
                        <p className="text-[15px] font-bold leading-snug">{t('Secured by Razorpay')}</p>
                        <p className={cn('mt-0.5 text-[14px] leading-snug', MUTED)}>{t('Your card and bank details never reach Newbi.')}</p>
                    </div>
                </div>
            )}
            <p className={cn('text-[13px] leading-snug', MUTED)}>{t('newbi.live is owned and operated by Newbi Entertainment & Marketing LLP.')}</p>
            <nav aria-label={t('Help and policies')} className="flex flex-wrap gap-x-5">
                <a href={landingUrl('/refund-policy')} target="_blank" rel="noopener noreferrer" className={FOOT_LINK}>{t('Refund policy')}</a>
                <a href={landingUrl('/terms')} target="_blank" rel="noopener noreferrer" className={FOOT_LINK}>{t('Terms')}</a>
                <a href={landingUrl('/contact')} target="_blank" rel="noopener noreferrer" className={FOOT_LINK}>{t('Help')}</a>
            </nav>
        </footer>
    );
};
