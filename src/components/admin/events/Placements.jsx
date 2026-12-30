import React from 'react';
import Check from 'lucide-react/dist/esm/icons/check';
import Minus from 'lucide-react/dist/esm/icons/minus';
import { cn } from '../../../lib/utils';

/** Where an event will be listed, from the form's current settings. */
const Placements = ({ form, draft }) => {
    const listed = form.listed !== false; // Link only is off every list.
    const rows = [
        { label: 'newbi.live home · Upcoming', on: form.showOnSite && listed },
        { label: 'App home · Upcoming', on: form.showInApp && listed },
        { label: 'App · Explore', on: form.isTicketed && listed },
        { label: 'App · Community tab', on: form.isGuestlistEnabled },
    ];
    return (
        <div className="rounded-2xl border border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <p className="mb-2 text-[12px] font-bold text-gray-500">{draft ? 'After you publish, it shows in' : 'Shows in'}</p>
            <ul className="space-y-1.5">
                {rows.map(r => (
                    <li key={r.label} className={cn('flex items-center gap-2 text-[13px] font-semibold', !r.on && 'text-gray-400 dark:text-zinc-600')}>
                        {r.on ? <Check size={14} className="text-emerald-600 dark:text-neon-green" /> : <Minus size={14} />} {r.label}
                    </li>
                ))}
            </ul>
            {!form.date && <p className="mt-2 text-[12px] text-gray-500">Lists only show events with a date.</p>}
        </div>
    );
};

export default Placements;
