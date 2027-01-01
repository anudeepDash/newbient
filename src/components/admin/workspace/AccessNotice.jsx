import React from 'react';
import Lock from '../../../icons/lock';
import { cn } from '../../../lib/utils';
import { accent } from '../theme';

/**
 * Calm full-page notice for "you can't open this" and "please sign in"
 * screens inside the admin. `actions` is a list of buttons/links.
 */
const AccessNotice = ({ icon: Icon = Lock, tone = 'amber', title, children, actions, note, className }) => (
    <div className={cn('flex min-h-[70dvh] items-center justify-center px-4 py-12 font-heading', className)}>
        <div className="w-full max-w-md rounded-[1.5rem] border border-black/[0.06] bg-white/80 p-6 text-center shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03] sm:p-8">
            <Icon size={28} aria-hidden="true" className={cn('mx-auto', ['amber', 'red'].includes(tone) ? accent(tone).text : 'text-gray-800 dark:text-zinc-200')} />
            <h1 className="mt-4 text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-gray-950 dark:text-white">{title}</h1>
            {children && <div className="mt-2 text-[14px] leading-relaxed text-gray-500 dark:text-zinc-400">{children}</div>}
            {actions && <div className="mt-6 flex flex-col gap-2">{actions}</div>}
            {note && <p className="mt-4 text-[12px] text-gray-500 dark:text-zinc-400">{note}</p>}
        </div>
    </div>
);

export default AccessNotice;
