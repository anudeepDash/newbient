import React, { useState } from 'react';
import FileIcon from '../../icons/file';
import FileText from '../../icons/file-text';
import Link2 from '../../icons/link-2';
import Play from '../../icons/play';
import { cn } from '../../lib/utils';
import { sizedImage } from '../../lib/image';
import { Tile } from './icons';
import { latestVersion } from '../../lib/clientDashboard';

const parse = (v) => {
    const s = String(v || '');
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s);
    return Number.isFinite(d.getTime()) ? d : null;
};
/** "5 Dec", with the year only when it isn't this one. */
export const day = (v) => {
    const d = parse(v);
    if (!d) return '';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
const short = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
/** "5 Dec", never the year: for a chart's axis. */
export const dayMonth = (v) => { const d = parse(v); return d ? short(d) : ''; };
/** "30 Nov to 29 Dec 2026": the year once, and only when it isn't this one. */
export const period = (from, to) => {
    const [a, z] = [parse(from), parse(to)];
    if (!a || !z || a.getFullYear() !== z.getFullYear()) return [day(from), day(to)].filter(Boolean).join(' to ');
    return from === to ? day(to) : `${short(a)} to ${day(to)}`;
};
export const dayTime = (v) => {
    const d = parse(v);
    return d ? `${day(v)}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : '';
};
export const number = (n) => (Number(n) || 0).toLocaleString('en-IN');

export const SectionTitle = ({ title, hint, action }) => (
    <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
            {hint && <p className="mt-1 text-[14px] text-gray-500 dark:text-zinc-400">{hint}</p>}
        </div>
        {action}
    </div>
);

/**
 * Cards in a line. On phones they swipe sideways, snapping, with the next one showing at the edge;
 * from `sm` up they are the grid in `className`. `inCard`: inside a card's own padding. `item`: a card's width on phones.
 */
export const Swipe = ({ label, className, item = 'max-sm:[&>*]:w-[82%]', inCard, children }) => {
    const many = React.Children.toArray(children).length > 1;
    // The outer box takes the page's spacing, which would otherwise undo the margins that make room for shadows.
    return (
        <div>
            <div
                role="group"
                aria-label={label}
                tabIndex={many ? 0 : undefined}
                className={cn(
                    'outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40',
                    many && 'max-sm:-mb-9 max-sm:-mt-3 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:gap-3 max-sm:overflow-x-auto max-sm:overscroll-x-contain max-sm:pb-9 max-sm:pt-3 max-sm:[scrollbar-width:none] max-sm:[&>*]:shrink-0 max-sm:[&>*]:snap-start',
                    many && (inCard ? 'max-sm:-mx-5 max-sm:scroll-px-5 max-sm:px-5' : 'max-sm:-mx-4 max-sm:scroll-px-4 max-sm:px-4'),
                    many && item,
                    className,
                )}
            >
                {children}
            </div>
        </div>
    );
};

/** A number people came to see. */
export const Big = ({ value, label, hint }) => (
    <div className="min-w-0">
        <p className="truncate text-[26px] font-extrabold leading-tight tracking-tight tabular-nums sm:text-[32px]">{value}</p>
        <p className="text-[14px] text-gray-500 dark:text-zinc-400">{label}</p>
        {hint && <p className="text-[13px] text-gray-500 dark:text-zinc-400">{hint}</p>}
    </div>
);
export const Heading = ({ children, action }) => (
    <div className="mb-3 flex min-h-9 items-center justify-between gap-3"><h2 className="text-[17px] font-extrabold tracking-tight">{children}</h2>{action}</div>
);
export const Empty = ({ icon, title, children }) => (
    <div className="flex flex-col items-center px-6 py-16 text-center">
        <Tile name={icon} size="lg" />
        <p className="mt-4 text-[17px] font-bold">{title}</p>
        {children && <p className="mt-1 max-w-sm text-[15px] text-gray-500 dark:text-zinc-400">{children}</p>}
    </div>
);

/** The picture of a creative's newest version, or an icon for what it is. */
export const CreativeThumb = ({ creative, version, className, width = 480, contain }) => {
    const v = version || latestVersion(creative);
    const [failed, setFailed] = useState(false);
    const src = v?.preview || (v?.kind === 'image' ? v.url : '');
    if (src && !failed) {
        return <img src={sizedImage(src, width)} alt={creative?.title || ''} loading="lazy" onError={() => setFailed(true)} className={cn('bg-black/[0.03] dark:bg-white/[0.04]', contain ? 'object-contain' : 'object-cover', className)} />;
    }
    const Icon = { video: Play, pdf: FileText, link: Link2 }[v?.kind] || FileIcon;
    return <span className={cn('flex items-center justify-center bg-black/[0.04] text-gray-400 dark:bg-white/[0.05]', className)}><Icon size={26} /></span>;
};

/** Saves a file with its own name. Files on another site can't be saved from here, so they open instead. */
export const downloadFile = async (version, name) => {
    try {
        const res = await fetch(version.url);
        if (!res.ok) throw new Error(String(res.status));
        const href = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = href;
        a.download = version.name || name || 'file';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 60000);
    } catch {
        window.open(version.url, '_blank', 'noopener,noreferrer');
    }
};
