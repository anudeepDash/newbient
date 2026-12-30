import React, { useState } from 'react';
import FileIcon from 'lucide-react/dist/esm/icons/file';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import Link2 from 'lucide-react/dist/esm/icons/link-2';
import Play from 'lucide-react/dist/esm/icons/play';
import { cn } from '../../lib/utils';
import { sizedImage } from '../../lib/image';
import { useAccent } from '../../components/admin/theme';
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
 * One number per day as thin bars. One series, so no legend: the title names it.
 * Tap or hover a day to read it; each bar also reads its day and number aloud.
 *   data: [{ date, value }], format: (n) => text
 */
export const DayBars = ({ data, format = number, label }) => {
    const a = useAccent();
    const [at, setAt] = useState(null);
    if (!data?.length) return null;
    const max = Math.max(...data.map(d => d.value), 1);
    const shown = at === null ? null : data[at];
    return (
        <div>
            <p className="mb-2 h-5 text-[13px] text-gray-500 dark:text-zinc-400" aria-live="polite">
                {shown
                    ? <><span className="font-bold tabular-nums text-gray-900 dark:text-white">{format(shown.value)}</span> on {day(shown.date)}</>
                    : <>Best day: <span className="font-semibold tabular-nums text-gray-900 dark:text-white">{format(max)}</span></>}
            </p>
            <div className="flex h-36 items-stretch border-b border-black/10 dark:border-white/10" role="group" aria-label={label} onMouseLeave={() => setAt(null)}>
                {data.map((d, i) => (
                    <button
                        key={d.date}
                        type="button"
                        aria-label={`${day(d.date)}: ${format(d.value)}`}
                        onMouseEnter={() => setAt(i)}
                        onFocus={() => setAt(i)}
                        onBlur={() => setAt(null)}
                        onClick={() => setAt(i)}
                        className="flex min-w-0 flex-1 items-end justify-center px-px focus:outline-none"
                    >
                        <span
                            className={cn('w-full max-w-[22px] rounded-t transition-opacity', a.dot, at !== null && at !== i && 'opacity-40')}
                            style={{ height: d.value > 0 ? `max(3px, ${(d.value / max) * 100}%)` : 0 }}
                        />
                    </button>
                ))}
            </div>
            <div className="mt-1.5 flex justify-between text-[12px] text-gray-500 dark:text-zinc-400">
                <span>{day(data[0].date)}</span>
                {data.length > 1 && <span>{day(data[data.length - 1].date)}</span>}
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
