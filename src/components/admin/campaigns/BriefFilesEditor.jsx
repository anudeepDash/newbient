import React, { useRef, useState } from 'react';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import ImageIcon from 'lucide-react/dist/esm/icons/image';
import Presentation from 'lucide-react/dist/esm/icons/presentation';
import Paperclip from 'lucide-react/dist/esm/icons/paperclip';
import Upload from 'lucide-react/dist/esm/icons/upload';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import ScanText from 'lucide-react/dist/esm/icons/scan-text';
import Sparkles from 'lucide-react/dist/esm/icons/sparkles';
import Plus from 'lucide-react/dist/esm/icons/plus';
import X from 'lucide-react/dist/esm/icons/x';
import { cn } from '../../../lib/utils';
import { useStore } from '../../../lib/store';
import { Button } from '../ui';
import { fieldCls, areaCls, Toggle } from '../uploads/UploadKit';
import { Spinner } from './parts';
import {
    BRIEF_FILE_ACCEPT, MAX_BRIEF_FILES, MAX_SCRIPTS, briefFileKind, cleanScripts, fileSizeLabel, findScriptsInText,
} from '../../../lib/campaignBrief';

/*
 * The campaign editor's brief files and scripts.
 *
 * Files: PDFs, pictures and Office documents (up to 10, 50 MB each). Creators
 * open them inside the app (/c/:id/brief), like an invoice or proposal.
 *
 * Scripts: read from the brief PDFs ("Script 1", "Script 2" …, or with AI when
 * the brief numbers them some other way), then checked and edited here. With
 * "Creators pick a script" on, shortlisted creators choose one by tapping it
 * or typing its number.
 */

const MAX_MB = 50;

const KIND_ICON = { pdf: FileText, image: ImageIcon, office: Presentation, other: Paperclip };
const KIND_LABEL = { pdf: 'PDF', image: 'Picture', office: 'Document', other: 'File' };

const nextNo = (scripts) => (scripts.reduce((n, s) => Math.max(n, Number(s.no) || 0), 0) || 0) + 1;

const BriefFilesEditor = ({
    files = [], scripts = [], scriptPick = false, onChange, onUploadingChange,
    // The campaign's brief, or a deliverable's ("Task brief files").
    filesLabel = 'Brief files',
    filesHint = 'PDF, pictures, Word, PowerPoint or Excel. Creators open them inside Newbi, without downloading.',
}) => {
    const addToast = useStore(s => s.addToast);
    const inputRef = useRef(null);
    const [uploading, setUploading] = useState(0); // files still uploading
    const [reading, setReading] = useState(null); // 'text' | 'ai'
    const [found, setFound] = useState(null); // scripts found, waiting for "Use these"

    const setUploadingCount = (fn) => setUploading((n) => {
        const next = fn(n);
        onUploadingChange?.(next > 0);
        return next;
    });

    const addFiles = async (list) => {
        const picked = [...(list || [])];
        if (!picked.length) return;
        const room = MAX_BRIEF_FILES - files.length;
        if (room <= 0) { addToast(`A campaign can have up to ${MAX_BRIEF_FILES} brief files.`, 'warning'); return; }
        const tooBig = picked.filter(f => f.size > MAX_MB * 1024 * 1024);
        if (tooBig.length) addToast(`${tooBig.map(f => f.name).join(', ')} ${tooBig.length === 1 ? 'is' : 'are'} over ${MAX_MB} MB.`, 'warning', { title: 'Too big to upload' });
        const ok = picked.filter(f => f.size <= MAX_MB * 1024 * 1024).slice(0, room);
        for (const file of ok) {
            setUploadingCount(n => n + 1);
            try {
                // Pictures stay as they are: a brief is read closely, not shown as a thumbnail.
                const url = await useStore.getState().uploadFile(file, { resize: false });
                if (!url) throw new Error('No URL');
                const entry = { url, name: file.name, kind: briefFileKind({ name: file.name, type: file.type }), size: file.size };
                onChange((prev) => ({ briefFiles: [...prev.briefFiles, entry] }));
                if (entry.kind === 'pdf') readScripts([file], { quiet: true, existing: scripts });
            } catch {
                addToast(`${file.name} didn’t upload. Check your connection and try again.`, 'error', { title: 'File not uploaded' });
            } finally {
                setUploadingCount(n => n - 1);
            }
        }
    };

    const removeFile = (index) => onChange((prev) => ({ briefFiles: prev.briefFiles.filter((_, i) => i !== index) }));
    const renameFile = (index, name) => onChange((prev) => ({ briefFiles: prev.briefFiles.map((f, i) => (i === index ? { ...f, name } : f)) }));

    /* The text of the brief PDFs (files just picked, or the uploaded ones). */
    const pdfText = async (sources) => {
        const { readPdfText } = await import('../../../lib/briefPdfText');
        const parts = [];
        for (const src of sources) {
            try { parts.push(await readPdfText(src)); } catch (e) { console.warn('[brief] could not read a PDF:', e); }
        }
        return parts.join('\n');
    };

    const readScripts = async (sources, { quiet = false, existing = scripts } = {}) => {
        const list = sources || files.filter(f => briefFileKind(f) === 'pdf').map(f => f.url);
        if (!list.length) { addToast('Upload the brief as a PDF first.', 'warning'); return; }
        setReading('text');
        try {
            const text = await pdfText(list);
            const got = findScriptsInText(text);
            if (!got.length) {
                if (!quiet) addToast('No “Script 1, Script 2…” headings in the brief. Try Find with AI, or add them below.', 'warning', { title: 'No scripts found' });
                return;
            }
            // Nothing typed yet: use them straight away. Otherwise ask first.
            if (!existing.length) { onChange({ scripts: got, scriptPick: true }); addToast(`Found ${got.length} script${got.length === 1 ? '' : 's'} in the brief. Check them below.`, 'success'); }
            else setFound(got);
        } finally {
            setReading(null);
        }
    };

    const findWithAi = async () => {
        const pdfs = files.filter(f => briefFileKind(f) === 'pdf').map(f => f.url);
        if (!pdfs.length) { addToast('Upload the brief as a PDF first.', 'warning'); return; }
        setReading('ai');
        try {
            const text = await pdfText(pdfs);
            if (!text.trim()) { addToast('This PDF has no text to read (it may be scanned pictures). Add the scripts below.', 'warning', { title: 'Nothing to read' }); return; }
            const { findBriefScripts } = await import('../../../lib/ai');
            const got = cleanScripts(await findBriefScripts(text));
            if (!got.length) { addToast('The brief doesn’t seem to list scripts to choose from. Add them below.', 'warning', { title: 'No scripts found' }); return; }
            if (!scripts.length) { onChange({ scripts: got, scriptPick: true }); addToast(`Found ${got.length} script${got.length === 1 ? '' : 's'}. Check them against the brief.`, 'success'); }
            else setFound(got);
        } catch (e) {
            addToast(e?.message || 'Try again in a moment.', 'error', { title: 'AI couldn’t read the brief' });
        } finally {
            setReading(null);
        }
    };

    const setScript = (index, patch) => onChange((prev) => ({ scripts: prev.scripts.map((s, i) => (i === index ? { ...s, ...patch } : s)) }));
    // The first script added by hand switches picking on, as reading them from the brief does.
    const addScript = () => onChange((prev) => ({ scripts: [...prev.scripts, { no: nextNo(prev.scripts), title: '', text: '' }], ...(prev.scripts.length ? {} : { scriptPick: true }) }));
    const removeScript = (index) => onChange((prev) => ({ scripts: prev.scripts.filter((_, i) => i !== index) }));
    const duplicateNos = new Set(scripts.map(s => Number(s.no)).filter((n, i, all) => n && all.indexOf(n) !== i));
    const pdfCount = files.filter(f => briefFileKind(f) === 'pdf').length;

    return (
        <div className="space-y-5">
            {/* Files */}
            <div className="space-y-2">
                <div>
                    <p className="text-[13px] font-bold">{filesLabel}</p>
                    <p className="text-[12px] text-gray-500">{filesHint}</p>
                </div>
                {files.map((f, i) => {
                    const kind = briefFileKind(f);
                    const Icon = KIND_ICON[kind];
                    return (
                        <div key={`${f.url}-${i}`} className="flex items-center gap-2 rounded-xl border border-black/10 p-2 dark:border-white/10">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-300"><Icon size={18} /></span>
                            <div className="min-w-0 flex-1">
                                <input
                                    aria-label="File name creators see"
                                    className="h-8 w-full truncate rounded-md bg-transparent px-1 text-[14px] font-semibold outline-none focus:bg-black/[0.04] dark:focus:bg-white/[0.06]"
                                    value={f.name}
                                    onChange={(e) => renameFile(i, e.target.value)}
                                />
                                <p className="px-1 text-[11.5px] text-gray-500">{[KIND_LABEL[kind], fileSizeLabel(f.size)].filter(Boolean).join(' · ')}</p>
                            </div>
                            <Button as="a" href={f.url} target="_blank" rel="noopener noreferrer" variant="ghost" size="sm" aria-label={`Open ${f.name}`}><ExternalLink size={14} /></Button>
                            <Button variant="ghost" size="sm" onClick={() => removeFile(i)} aria-label={`Remove ${f.name}`}><Trash2 size={14} /></Button>
                        </div>
                    );
                })}
                <input ref={inputRef} type="file" multiple accept={BRIEF_FILE_ACCEPT} className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
                    disabled={files.length >= MAX_BRIEF_FILES}
                    className="flex min-h-[64px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-black/15 px-4 py-3 text-center transition-colors hover:border-sky-500/50 hover:bg-sky-500/[0.04] disabled:opacity-50 dark:border-white/15"
                >
                    <span className="flex items-center gap-2 text-[13.5px] font-semibold">
                        {uploading ? <Spinner /> : <Upload size={15} className="text-sky-600 dark:text-sky-300" />}
                        {uploading ? `Uploading ${uploading} file${uploading === 1 ? '' : 's'}…` : files.length ? 'Add another file' : 'Upload the brief'}
                    </span>
                    <span className="text-[11.5px] text-gray-500">Drop files here or tap to choose · up to {MAX_MB} MB each</span>
                </button>
            </div>

            {/* Scripts */}
            <div className="space-y-3 rounded-2xl border border-black/[0.07] p-4 dark:border-white/[0.08]">
                <Toggle
                    label="Creators pick a script"
                    hint={scripts.length ? `Shortlisted creators choose one of the ${scripts.length} scripts below, by tapping it or typing its number.` : 'Shortlisted creators choose one of the scripts in the brief.'}
                    checked={Boolean(scriptPick)}
                    onChange={(v) => onChange({ scriptPick: v })}
                />
                <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => readScripts()} disabled={Boolean(reading) || !pdfCount}>
                        {reading === 'text' ? <Spinner /> : <ScanText size={14} />} Read scripts from the brief
                    </Button>
                    <Button size="sm" variant="ghost" onClick={findWithAi} disabled={Boolean(reading) || !pdfCount}>
                        {reading === 'ai' ? <Spinner /> : <Sparkles size={14} />} Find with AI
                    </Button>
                </div>
                {!pdfCount && <p className="text-[12px] text-gray-500">Upload the brief as a PDF to read its scripts automatically, or add them by hand.</p>}

                {found && (
                    <div className="space-y-2 rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-3">
                        <p className="text-[13px] font-bold">Found {found.length} script{found.length === 1 ? '' : 's'} in the brief</p>
                        <p className="text-[12px] text-gray-600 dark:text-zinc-400">{found.map(s => `${s.no}. ${s.title || s.text.slice(0, 40)}`).join(' · ')}</p>
                        <div className="flex gap-2">
                            <Button size="sm" variant="primary" onClick={() => { onChange({ scripts: found, scriptPick: true }); setFound(null); }}>Replace my list</Button>
                            <Button size="sm" variant="ghost" onClick={() => setFound(null)}>Keep mine</Button>
                        </div>
                    </div>
                )}

                {scripts.map((s, i) => (
                    <div key={i} className="space-y-2 rounded-xl border border-black/10 p-3 dark:border-white/10">
                        <div className="flex items-center gap-2">
                            <label className="flex shrink-0 items-center gap-1 text-[12px] font-bold text-gray-500">
                                No.
                                <input
                                    type="number"
                                    min={1}
                                    inputMode="numeric"
                                    className={cn(fieldCls, 'h-10 w-16 px-2 text-center', duplicateNos.has(Number(s.no)) && 'border-rose-500/60')}
                                    value={s.no}
                                    onChange={(e) => setScript(i, { no: e.target.value })}
                                />
                            </label>
                            <input className={cn(fieldCls, 'h-10')} value={s.title} onChange={(e) => setScript(i, { title: e.target.value })} placeholder="Name, e.g. Morning routine" aria-label={`Script ${s.no} name`} />
                            <Button variant="ghost" size="sm" onClick={() => removeScript(i)} aria-label={`Remove script ${s.no}`}><X size={14} /></Button>
                        </div>
                        <textarea className={cn(areaCls, 'min-h-[88px] text-[14px]')} value={s.text} onChange={(e) => setScript(i, { text: e.target.value })} placeholder="The script as written in the brief" aria-label={`Script ${s.no} text`} />
                        {duplicateNos.has(Number(s.no)) && <p className="text-[12px] font-semibold text-rose-600 dark:text-rose-300">Two scripts have number {s.no}. Only the first is kept.</p>}
                    </div>
                ))}
                {scripts.length < MAX_SCRIPTS && (
                    <Button size="sm" variant="secondary" onClick={addScript}><Plus size={14} /> Add a script</Button>
                )}
            </div>
        </div>
    );
};

export default BriefFilesEditor;
