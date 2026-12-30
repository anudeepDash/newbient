import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import FileText from '../../../icons/file-text';
import ImageIcon from '../../../icons/image';
import Presentation from '../../../icons/presentation';
import Paperclip from '../../../icons/paperclip';
import ChevronRight from '../../../icons/chevron-right';
import CircleCheck from '../../../icons/circle-check';
import Lock from '../../../icons/lock';
import { Button } from '../../../components/app';
import { INPUT } from '../../../components/app/controls';
import { cn } from '../../../lib/utils';
import { useAppStore } from '../../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../../lib/store.js';
import { briefFileKind, briefViewPath, cleanBriefFiles, fileSizeLabel } from '../../../lib/campaignBrief';
import { appPath } from '../../host';
import { callCreatorApi } from '../api';
import { Notice } from '../ui';
import { useT } from '../../../i18n';

/*
 * On the campaign page, and under each deliverable: the brief files (each
 * opens inside the app, at /c/:id/brief, ?task= for a deliverable's) and the
 * script picker for shortlisted creators.
 */

const KIND_ICON = { pdf: FileText, image: ImageIcon, office: Presentation, other: Paperclip };
const KIND_LABEL = { pdf: 'PDF', image: 'Picture', office: 'Document', other: 'File' };

export const BriefFiles = ({ campaign, task = null }) => {
    const t = useT();
    const files = cleanBriefFiles((task || campaign).briefFiles);
    if (!files.length) return null;
    return (
        <ul className="space-y-2">
            {files.map((f, i) => {
                const kind = briefFileKind(f);
                const Icon = KIND_ICON[kind];
                return (
                    <li key={`${f.url}-${i}`}>
                        <Link
                            to={appPath(briefViewPath(campaign.id, i, task?.id))}
                            className="flex min-h-[60px] items-start gap-3 rounded-2xl bg-white/70 px-3.5 py-2.5 ring-1 ring-inset ring-black/[0.07] transition-colors hover:bg-white dark:bg-white/[0.04] dark:ring-white/[0.08] dark:hover:bg-white/[0.07]"
                        >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neon-green/15 text-emerald-700 dark:text-neon-green"><Icon size={18} /></span>
                            {/* The icon stays with the name when a long one wraps; a short row is still centred on it. */}
                            <span className="min-w-0 flex-1 self-center">
                                <span className="line-clamp-2 break-words text-[15px] font-bold leading-snug text-gray-900 dark:text-white">{f.name}</span>
                                <span className="block text-[12.5px] text-gray-500 dark:text-zinc-400">{[t(KIND_LABEL[kind]), fileSizeLabel(f.size), t('Opens here')].filter(Boolean).join(' · ')}</span>
                            </span>
                            <ChevronRight size={18} className="shrink-0 self-center text-gray-400" />
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
};

const ScriptCard = ({ script, picked, disabled, busy, onPick }) => {
    const t = useT();
    const [open, setOpen] = useState(false);
    const long = script.text.length > 180;
    return (
        <li className={cn(
            'rounded-2xl p-3.5 ring-1 ring-inset transition-colors',
            picked ? 'bg-neon-green/[0.12] ring-emerald-500/60 dark:ring-neon-green/60' : 'bg-white/70 ring-black/[0.07] dark:bg-white/[0.04] dark:ring-white/[0.08]',
        )}>
            <div className="flex items-start gap-3">
                <span className={cn('flex h-9 min-w-9 shrink-0 items-center justify-center rounded-xl px-2 font-heading text-[15px] font-extrabold tabular-nums',
                    picked ? 'bg-neon-green text-black' : 'bg-black/[0.06] text-gray-800 dark:bg-white/[0.08] dark:text-white')}>
                    {script.no}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold leading-snug text-gray-900 dark:text-white">{script.title || `${t('Script')} ${script.no}`}</p>
                    {script.text && (
                        <>
                            <p className={cn('mt-1 whitespace-pre-line text-[14px] leading-relaxed text-gray-600 dark:text-zinc-400', long && !open && 'line-clamp-3')}>{script.text}</p>
                            {long && (
                                <button type="button" onClick={() => setOpen(v => !v)} className="mt-1 min-h-[32px] text-[13px] font-bold text-gray-900 underline decoration-neon-green decoration-2 underline-offset-4 dark:text-white">
                                    {open ? t('Show less') : t('Read the script')}
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>
            {picked ? (
                <p className="mt-2.5 flex items-center gap-1.5 text-[13.5px] font-bold text-emerald-700 dark:text-neon-green"><CircleCheck size={16} className="icon-first-line" /> {t('Your script')}</p>
            ) : !disabled && (
                <Button variant="secondary" size="sm" className="mt-2.5 w-full" loading={busy} onClick={() => onPick(script.no)}>
                    {t('Pick script {no}', { no: script.no })}
                </Button>
            )}
        </li>
    );
};

/*
 * The brief's scripts. Shortlisted creators pick one by tapping it or typing
 * its number; everyone else sees what they'd choose from. Locked once any of
 * their deliverables is approved (the server checks this too).
 */
export const ScriptPicker = ({ campaign, task = null, scripts, canPick, picked, locked }) => {
    const t = useT();
    const addToast = useLegacyStore(s => s.addToast);
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(null); // the number being saved
    const [error, setError] = useState('');
    if (!scripts.length) return null;
    const pickedNo = picked?.no ?? null;

    const pick = async (no) => {
        if (busy !== null) return;
        const n = Math.round(Number(no));
        if (!scripts.some(s => s.no === n)) {
            setError(t('There’s no script {no}. Pick one of {list}.', { no: String(no).trim() || '?', list: scripts.map(s => s.no).join(', ') }));
            return;
        }
        setError('');
        setBusy(n);
        const res = await callCreatorApi('campaign-script', { campaignId: campaign.id, scriptNo: n, ...(task ? { taskId: String(task.id) } : {}) });
        setBusy(null);
        if (!res.ok) { setError(res.error || t('Please try again.')); return; }
        useAppStore.getState().noteMyScript(campaign.id, res.data.script, task ? String(task.id) : null);
        setTyped('');
        addToast?.(t('The team can see your pick.'), 'success', { title: t('Script {no} picked', { no: n }) });
    };

    return (
        <section className="space-y-3">
            <div>
                {task
                    ? <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500 dark:text-zinc-400">{t('Scripts for this deliverable')}</h4>
                    : <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-gray-500 dark:text-zinc-400">{t('Scripts')}</h2>}
                <p className="mt-1 text-[14px] text-gray-600 dark:text-zinc-400">
                    {!canPick
                        ? t('Shortlisted creators pick one of these {count} scripts.', { count: scripts.length })
                        : locked
                            ? (task ? t('This deliverable is approved, so its script is set.') : t('Your work is approved, so your script is set.'))
                            : pickedNo !== null
                                ? (task
                                ? t('You picked script {no}. You can change it until this deliverable is approved.', { no: pickedNo })
                                : t('You picked script {no}. You can change it until your work is approved.', { no: pickedNo }))
                                : t('Pick the script you’ll shoot: tap it, or type its number from the brief.')}
                </p>
            </div>

            {canPick && !locked && (
                <form
                    className="flex gap-2"
                    onSubmit={(e) => { e.preventDefault(); if (typed.trim()) pick(typed); }}
                >
                    <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        aria-label={t('Script number')}
                        placeholder={t('Script number')}
                        value={typed}
                        onChange={(e) => { setTyped(e.target.value); setError(''); }}
                        className={cn(INPUT, 'h-12 min-w-0 flex-1 px-4')}
                    />
                    <Button type="submit" size="md" variant="primary" disabled={!typed.trim()} loading={busy !== null && String(busy) === String(Math.round(Number(typed)))} className="shrink-0">
                        {t('Choose')}
                    </Button>
                </form>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            {canPick && locked && pickedNo === null && (
                <p className="flex items-center gap-2 text-[13.5px] text-gray-500 dark:text-zinc-400"><Lock size={15} className="icon-first-line" /> {t('Message the team if you need to pick one now.')}</p>
            )}

            <ol className="space-y-2.5">
                {scripts.map(s => (
                    <ScriptCard
                        key={s.no}
                        script={s}
                        picked={s.no === pickedNo}
                        disabled={!canPick || locked}
                        busy={busy === s.no}
                        onPick={pick}
                    />
                ))}
            </ol>
        </section>
    );
};
