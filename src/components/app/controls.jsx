import React, { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import Loader2 from '../../icons/loader-circle';
import { cn } from '../../lib/utils';

/*
 * Buttons and inputs for the app. Inputs are 16px so iOS Safari never zooms
 * in on focus, and every tap target is at least 44px tall.
 */

const BUTTON_VARIANTS = {
    // Neon with a thin black outline and offset shadow, like the landing site's main button.
    primary: 'border-2 border-black bg-neon-green text-black shadow-[3px_3px_0_#000] hover:-translate-y-px hover:shadow-[4px_4px_0_#000] active:translate-y-0 active:shadow-[1px_1px_0_#000] dark:shadow-[3px_3px_0_rgba(255,255,255,0.85)] dark:hover:shadow-[4px_4px_0_rgba(255,255,255,0.85)]',
    // Liquid glass.
    secondary: 'bg-white/60 text-gray-900 ring-1 ring-inset ring-black/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_18px_-10px_rgba(0,0,0,0.3)] backdrop-blur-xl hover:bg-white/80 dark:bg-white/[0.08] dark:text-white dark:ring-white/15 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] dark:hover:bg-white/[0.12]',
    ghost: 'text-gray-600 hover:bg-black/[0.04] hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white',
    danger: 'bg-red-500/10 text-red-700 hover:bg-red-500/15 dark:text-red-400',
};

export const Button = forwardRef(({ variant = 'primary', size = 'md', loading, disabled, icon: Icon, to, href, className, children, ...props }, ref) => {
    const classes = cn(
        // leading-tight + a balanced wrap (text-wrap-style, because text-balance also turns whitespace-nowrap back off): a label is written to fit on one line, but if a narrow phone or a longer
        // translation ever pushes it to two, both lines sit inside the pill, evenly split, instead of pressing on its edges.
        'inline-flex select-none items-center justify-center gap-2 rounded-full font-heading font-bold leading-tight [text-wrap-style:balance] transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        // Under 360px wide the side padding and the largest text step down, so a label beside an icon stays on one line.
        size === 'sm' ? 'h-10 px-4 text-[13px]' : size === 'lg' ? 'h-14 px-6 text-[16px] max-[359px]:px-4 max-[359px]:text-[15px]' : 'h-12 px-5 text-[15px] max-[359px]:px-4',
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary,
        className
    );
    const content = (
        <>
            {loading ? <Loader2 size={17} className="animate-spin" /> : Icon && <Icon size={17} />}
            {children}
        </>
    );
    if (to) return <Link ref={ref} to={to} className={classes} {...props}>{content}</Link>;
    if (href) return <a ref={ref} href={href} className={classes} {...props}>{content}</a>;
    return <button ref={ref} type="button" disabled={disabled || loading} className={classes} {...props}>{content}</button>;
});
Button.displayName = 'Button';

/* Glass fields, like the landing site's panels: a soft fill, a hairline ring, and a neon ring on focus. */
export const INPUT = cn(
    'w-full rounded-2xl bg-white/70 text-[16px] font-medium text-gray-900 outline-none transition-shadow placeholder:font-normal placeholder:text-gray-500',
    'ring-1 ring-inset ring-black/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)] focus:ring-2 focus:ring-emerald-500/70',
    'dark:bg-white/[0.05] dark:text-white dark:ring-white/[0.1] dark:placeholder:text-zinc-500 dark:focus:ring-neon-green/70'
);
export const ERROR_RING = 'ring-2 ring-red-500/60 dark:ring-red-500/60';

export const TextInput = forwardRef(({ label, hint, error, className, inputClassName, id, ...props }, ref) => {
    const inputId = id || (label ? `in-${String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);
    return (
        <label htmlFor={inputId} className={cn('block space-y-1.5', className)}>
            {label && <span className="block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{label}</span>}
            <input
                ref={ref}
                id={inputId}
                className={cn(INPUT, 'h-[52px] px-4', error && ERROR_RING, inputClassName)}
                {...props}
            />
            {error ? <span role="alert" className="block px-1 text-[13px] font-medium text-red-600 dark:text-red-400">{error}</span>
                : hint && <span className="block px-1 text-[12px] text-gray-600 dark:text-zinc-400">{hint}</span>}
        </label>
    );
});
TextInput.displayName = 'TextInput';
