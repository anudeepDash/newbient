import React, { useMemo } from 'react';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import ImageIcon from 'lucide-react/dist/esm/icons/image';
import Presentation from 'lucide-react/dist/esm/icons/presentation';
import Paperclip from 'lucide-react/dist/esm/icons/paperclip';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { Card } from '../ui';
import { appUrl } from '../../../app/host';
import { briefFileKind, briefViewPath, cleanBriefFiles, cleanScripts, fileSizeLabel, scriptPickOf } from '../../../lib/campaignBrief';
import { creatorKeys, isSelected } from './campaignModel';

/*
 * The campaign's Brief tab: the brief files (opened the way creators see
 * them, in the app) and, when creators pick scripts, who picked which.
 * Picks are on campaigns/{id}/submissions/{uid}.script, and taskScripts[taskId]
 * for a deliverable's own scripts (store: appSubmissions).
 */

const KIND_ICON = { pdf: FileText, image: ImageIcon, office: Presentation, other: Paperclip };

/** A creator's script pick on this campaign (or on one deliverable, with taskId), or null. */
export const scriptPickFor = (appSubmissions, campaignId, creator, taskId = null) => {
    const records = appSubmissions?.[campaignId] || {};
    for (const key of creatorKeys(creator)) {
        const pick = scriptPickOf(records[key], taskId);
        if (pick?.no) return pick;
    }
    return null;
};

/** Where creators pick scripts: the campaign itself, then each deliverable with its own scripts. */
export const scriptSources = (campaign) => [
    ...(campaign?.scriptPick && cleanScripts(campaign.scripts).length ? [{ taskId: null, label: 'Campaign brief', scripts: cleanScripts(campaign.scripts) }] : []),
    ...(campaign?.tasks || [])
        .filter(t => t?.scriptPick && cleanScripts(t.scripts).length)
        .map((t, i) => ({ taskId: String(t.id), label: t.title || `Deliverable ${i + 1}`, scripts: cleanScripts(t.scripts) })),
];

export const BriefFilesList = ({ campaign, task = null }) => {
    const files = cleanBriefFiles((task || campaign).briefFiles);
    if (!files.length) return null;
    return (
        <div className={cn(task ? 'mt-1.5 space-y-1.5 pl-3.5' : 'mt-4 space-y-2')}>
            {!task && <p className="text-[12px] font-bold text-gray-500">Brief files</p>}
            {files.map((f, i) => {
                const Icon = KIND_ICON[briefFileKind(f)];
                return (
                    <a
                        key={`${f.url}-${i}`}
                        href={appUrl(briefViewPath(campaign.id, i, task?.id))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-12 items-center gap-3 rounded-xl border border-black/10 px-3 py-2 transition-colors hover:bg-black/[0.03] dark:border-white/10 dark:hover:bg-white/[0.04]"
                    >
                        <Icon size={16} className="shrink-0 text-sky-600 dark:text-sky-300" />
                        <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{f.name}</span>
                        <span className="shrink-0 text-[12px] text-gray-500">{fileSizeLabel(f.size)}</span>
                        <ExternalLink size={14} className="shrink-0 text-gray-400" />
                    </a>
                );
            })}
        </div>
    );
};

/* One list of scripts (the campaign's or a deliverable's): who picked each, and who hasn't yet. */
const PickList = ({ campaign, applicants, appSubmissions, source }) => {
    const chosen = (applicants || []).filter(a => !a.orphan && isSelected(campaign, a.creator));
    const byNo = new Map();
    const waiting = [];
    chosen.forEach((a) => {
        const pick = scriptPickFor(appSubmissions, campaign.id, a.creator, source.taskId);
        if (!pick) { waiting.push(a); return; }
        if (!byNo.has(pick.no)) byNo.set(pick.no, []);
        byNo.get(pick.no).push(a);
    });
    const name = (a) => a.creator.name || (a.creator.instagram ? `@${String(a.creator.instagram).replace(/^@/, '')}` : 'Creator');
    return (
        <div>
            <ul className="space-y-2.5">
                {source.scripts.map((s) => {
                    const people = byNo.get(s.no) || [];
                    return (
                        <li key={s.no} className="rounded-xl border border-black/[0.07] p-3 dark:border-white/[0.08]">
                            <div className="flex items-center gap-2">
                                <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-black/[0.06] px-1.5 text-[13px] font-bold tabular-nums dark:bg-white/[0.08]">{s.no}</span>
                                <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{s.title || `Script ${s.no}`}</span>
                                <span className="shrink-0 text-[12px] font-bold text-gray-500">{people.length}</span>
                            </div>
                            {people.length > 0 && <p className="mt-1.5 text-[12px] text-gray-600 dark:text-zinc-400">{people.map(name).join(', ')}</p>}
                        </li>
                    );
                })}
            </ul>
            {waiting.length > 0 && (
                <p className="mt-3 text-[12px] text-gray-500">
                    <span className="font-bold text-amber-600 dark:text-amber-300">Not picked yet ({waiting.length}):</span> {waiting.map(name).join(', ')}
                </p>
            )}
        </div>
    );
};

export const ScriptPicksCard = ({ campaign, applicants }) => {
    const appSubmissions = useStore(s => s.appSubmissions);
    const sources = useMemo(() => scriptSources(campaign), [campaign]);
    if (!sources.length) return null;
    return (
        <Card className="rounded-2xl p-5">
            <h3 className="text-[15px] font-bold">Script picks</h3>
            <p className="mb-3 text-[12px] text-gray-500">Shortlisted creators pick in the app, and can change it until that work is approved.</p>
            <div className="space-y-5">
                {sources.map(source => (
                    <section key={source.taskId || 'campaign'}>
                        {sources.length > 1 && <p className="mb-2 text-[12px] font-bold text-gray-500">{source.label}</p>}
                        <PickList campaign={campaign} applicants={applicants} appSubmissions={appSubmissions} source={source} />
                    </section>
                ))}
            </div>
        </Card>
    );
};
