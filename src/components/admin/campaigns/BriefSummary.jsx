import React, { useMemo } from 'react';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import ImageIcon from 'lucide-react/dist/esm/icons/image';
import Presentation from 'lucide-react/dist/esm/icons/presentation';
import Paperclip from 'lucide-react/dist/esm/icons/paperclip';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import { useStore } from '../../../lib/store';
import { Card } from '../ui';
import { appUrl } from '../../../app/host';
import { briefFileKind, briefViewPath, cleanBriefFiles, cleanScripts, fileSizeLabel } from '../../../lib/campaignBrief';
import { creatorKeys, isSelected } from './campaignModel';

/*
 * The campaign's Brief tab: the brief files (opened the way creators see
 * them, in the app) and, when creators pick scripts, who picked which.
 * Picks are on campaigns/{id}/submissions/{uid}.script (store: appSubmissions).
 */

const KIND_ICON = { pdf: FileText, image: ImageIcon, office: Presentation, other: Paperclip };

/** A creator's script pick on this campaign, or null. */
export const scriptPickFor = (appSubmissions, campaignId, creator) => {
    const records = appSubmissions?.[campaignId] || {};
    for (const key of creatorKeys(creator)) {
        if (records[key]?.script?.no) return records[key].script;
    }
    return null;
};

export const BriefFilesList = ({ campaign }) => {
    const files = cleanBriefFiles(campaign.briefFiles);
    if (!files.length) return null;
    return (
        <div className="mt-4 space-y-2">
            <p className="text-[12px] font-bold text-gray-500">Brief files</p>
            {files.map((f, i) => {
                const Icon = KIND_ICON[briefFileKind(f)];
                return (
                    <a
                        key={`${f.url}-${i}`}
                        href={appUrl(briefViewPath(campaign.id, i))}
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

export const ScriptPicksCard = ({ campaign, applicants }) => {
    const appSubmissions = useStore(s => s.appSubmissions);
    const scripts = cleanScripts(campaign.scripts);
    const { byNo, waiting } = useMemo(() => {
        const map = new Map();
        const notYet = [];
        (applicants || []).filter(a => !a.orphan && isSelected(campaign, a.creator)).forEach((a) => {
            const pick = scriptPickFor(appSubmissions, campaign.id, a.creator);
            if (!pick) { notYet.push(a); return; }
            if (!map.has(pick.no)) map.set(pick.no, []);
            map.get(pick.no).push(a);
        });
        return { byNo: map, waiting: notYet };
    }, [applicants, appSubmissions, campaign]);

    if (!campaign.scriptPick || !scripts.length) return null;
    const name = (a) => a.creator.name || (a.creator.instagram ? `@${String(a.creator.instagram).replace(/^@/, '')}` : 'Creator');
    return (
        <Card className="rounded-2xl p-5">
            <h3 className="text-[15px] font-bold">Script picks</h3>
            <p className="mb-3 text-[12px] text-gray-500">Shortlisted creators pick in the app. They can change it until their work is approved.</p>
            <ul className="space-y-2.5">
                {scripts.map((s) => {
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
        </Card>
    );
};
