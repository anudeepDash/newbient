import React, { useState } from 'react';
import ArrowUpRight from 'lucide-react/dist/esm/icons/arrow-up-right';
import Copy from 'lucide-react/dist/esm/icons/copy';
import Check from 'lucide-react/dist/esm/icons/check';
import { cn } from '../../../lib/utils';
import { copyToClipboard } from '../../../lib/clipboard';
import { useT } from '../../../i18n';

/*
 * A deliverable's links (form, ticket, post to repost, assets) as small pills. The form or ticket is the green one.
 * The booking (ticket) link goes on the story's link sticker, so creators copy it rather than open it.
 */

const KIND = {
    google_form: { label: 'Open form', short: 'Form', strong: true },
    ticket: { label: 'Copy booking link', short: 'Copy booking link', strong: true, copy: true },
    repost: { label: 'Post to repost', short: 'Repost' },
    creative: { label: 'Assets', short: 'Assets' },
};

const pillClass = (kind, compact) => cn(
    'inline-flex items-center gap-1 rounded-full font-heading font-bold transition-colors',
    compact ? 'h-9 px-3 text-[13px] sm:px-3.5' : 'h-9 px-3.5 text-[13px]',
    kind.strong
        ? 'bg-neon-green text-black hover:bg-[#4dff2e]'
        : 'bg-black/[0.05] text-gray-800 hover:bg-black/[0.08] dark:bg-white/[0.08] dark:text-zinc-200 dark:hover:bg-white/[0.12]'
);

/* compact: the one-link version that sits at the end of the deliverable's row (shorter label on phones). */
const TaskLinks = ({ links = [], compact = false, className }) => {
    const t = useT();
    const [copiedAt, setCopiedAt] = useState(null);
    if (!links.length) return null;
    const copy = (url, i) => copyToClipboard(url).then(ok => {
        if (!ok) return;
        setCopiedAt(i);
        setTimeout(() => setCopiedAt(c => (c === i ? null : c)), 1800);
    });
    return (
        <div className={cn('flex flex-wrap gap-2', className)} onClick={e => e.stopPropagation()}>
            {links.map((item, i) => {
                const kind = KIND[item.type] || { label: 'Open link', short: 'Open' };
                const kindLabel = t(kind.label);
                const kindShort = t(kind.short);
                if (kind.copy) {
                    const copied = copiedAt === i;
                    return (
                        <button key={`${item.url}-${i}`} type="button" onClick={() => copy(item.url, i)} title={item.url} className={pillClass(kind, compact)}>
                            {copied ? <Check size={14} /> : <Copy size={14} />}
                            {copied ? t('Copied') : compact ? <><span className="sm:hidden">{kindShort}</span><span className="hidden sm:inline">{kindLabel}</span></> : kindLabel}
                        </button>
                    );
                }
                return (
                    <a
                        key={`${item.url}-${i}`}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={item.label || undefined}
                        className={pillClass(kind, compact)}
                    >
                        {compact ? <><span className="sm:hidden">{kindShort}</span><span className="hidden sm:inline">{kindLabel}</span></> : kindLabel}
                        <ArrowUpRight size={14} />
                    </a>
                );
            })}
        </div>
    );
};

export default TaskLinks;
