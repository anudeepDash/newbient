import React, { useEffect, useRef, useState } from 'react';
import Camera from '../../icons/camera';
import ExternalLink from '../../icons/external-link';
import { Button, INPUT, Sheet, Stat, StatRow, TextInput } from '../../components/app';
import { PROOFS } from '../../lib/campus';
import { uploadFile } from '../../lib/media';
import { campusApi } from '../../lib/showsApi';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { niceDay } from './parts';
import { setTask } from './useCampus';

/* One task: what to do, what it gives, and sending proof. The team checks it, then the points arrive. */
const TaskSheet = ({ task, onClose }) => {
    const t = useT();
    const [text, setText] = useState('');
    const [link, setLink] = useState('');
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const picker = useRef(null);
    // The sheet slides away with what it had, so the last task stays drawn.
    const last = useRef(task);
    if (task) last.current = task;
    const x = task || last.current;
    useEffect(() => { setText(''); setLink(''); setFile(null); setError(''); }, [task?.id]);
    useEffect(() => {
        if (!file) { setPreview(''); return undefined; }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);
    if (!x) return null;

    const status = x.mine?.status;
    const canSend = !status || status === 'again';
    const full = canSend && x.left === 0;
    const ready = x.proof === 'photo' ? Boolean(file) : x.proof === 'link' ? Boolean(link.trim()) : text.trim().length >= 10;
    const send = async () => {
        setBusy(true); setError('');
        let photo;
        try { if (x.proof === 'photo') photo = await uploadFile(file); } catch { setBusy(false); setError(t('The photo didn’t upload. Check your connection and try again.')); return; }
        const r = await campusApi('task-send', { id: x.id, text, link: link.trim(), photo });
        setBusy(false);
        if (!r.ok) { setError(r.error); return; }
        setTask(r.data.task);
    };

    return (
        <Sheet
            open={Boolean(task)}
            onClose={onClose}
            title={x.title}
            footer={canSend && !full ? <Button size="lg" className="w-full" onClick={send} loading={busy} disabled={!ready}>{t('Send it')}</Button> : undefined}
        >
            <div className="space-y-5 pb-2">
                <StatRow>
                    <Stat label={t('You earn')} value={x.points > 0 ? t('+{n} NB', { n: x.points }) : ''} tone="accent" />
                    <Stat label={t('Ends')} value={niceDay(x.ends)} />
                </StatRow>
                {x.extra && <p className="text-[15px] font-semibold">{x.points > 0 ? t('You also get: {extra}', { extra: x.extra }) : t('You get: {extra}', { extra: x.extra })}</p>}
                {status === 'sent' && <p className="rounded-2xl bg-black/[0.04] p-4 text-[15px] font-semibold dark:bg-white/[0.06]">{t('Sent. Our team checks it, then your points arrive.')}</p>}
                {status === 'done' && <p className="rounded-2xl bg-emerald-500/10 p-4 text-[15px] font-semibold text-emerald-800 dark:text-neon-green">{x.points > 0 ? t('Done. {n} NB points are yours.', { n: x.points }) : t('Done. Thank you.')}</p>}
                {status === 'again' && <p className="rounded-2xl bg-amber-500/10 p-4 text-[15px] font-semibold text-amber-800 dark:text-amber-300">{x.mine.note}</p>}
                {x.about && <p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{x.about}</p>}
                <ol className="space-y-3">
                    {x.steps.map((step, i) => (
                        <li key={step} className="flex gap-3 text-[15px]">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neon-green text-[12px] font-black text-black">{i + 1}</span>
                            <span className="min-w-0 break-words">{step}</span>
                        </li>
                    ))}
                </ol>
                {x.link && <Button variant="secondary" icon={ExternalLink} href={x.link} target="_blank" rel="noopener noreferrer">{t('Open the link')}</Button>}
                {x.kind === 'brand' && <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('If you post about this, mark your post as an ad.')}</p>}

                {full && <p className="rounded-2xl bg-black/[0.04] p-4 text-[15px] font-semibold dark:bg-white/[0.06]">{t('All the places on this task are taken.')}</p>}
                {canSend && !full && (
                    <div className="space-y-3 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
                        <h3 className="text-[16px] font-bold">{t(PROOFS[x.proof].ask)}</h3>
                        {x.proof === 'photo' && (
                            <>
                                <input ref={picker} type="file" accept="image/*" className="hidden" onChange={(e) => { setFile(e.target.files?.[0] || null); e.target.value = ''; }} />
                                {preview && <img src={preview} alt={t('Your photo')} className="max-h-60 rounded-2xl" />}
                                <Button variant="secondary" icon={Camera} onClick={() => picker.current?.click()}>{file ? t('Change it') : t('Choose a photo')}</Button>
                            </>
                        )}
                        {x.proof === 'link' && <TextInput label={t('Link')} type="url" inputMode="url" value={link} onChange={e => setLink(e.target.value)} placeholder="https://" />}
                        <label className="block space-y-1.5">
                            <span className="block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{x.proof === 'text' ? t('Your words') : t('Anything to add? (optional)')}</span>
                            <textarea rows={x.proof === 'text' ? 4 : 2} maxLength={1000} value={text} onChange={e => setText(e.target.value)} className={cn(INPUT, 'block resize-y px-4 py-3 leading-relaxed')} />
                        </label>
                    </div>
                )}
                {error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
            </div>
        </Sheet>
    );
};

export default TaskSheet;
