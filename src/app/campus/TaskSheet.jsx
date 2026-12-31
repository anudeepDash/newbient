import React, { useEffect, useRef, useState } from 'react';
import Camera from '../../icons/camera';
import ExternalLink from '../../icons/external-link';
import ClipboardCheck from '../../icons/clipboard-check';
import RefreshCw from '../../icons/refresh-cw';
import { Button, INPUT, Sheet, TextInput } from '../../components/app';
import { PROOFS, TASK_KINDS } from '../../lib/campus';
import { uploadFile } from '../../lib/media';
import { campusApi } from '../../lib/showsApi';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { daysTo, todayIST } from './campusRows';
import { niceDay } from './parts';
import SheetHero, { Part, Standing, Steps } from './SheetHero';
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
    const proof = useRef(null);
    // The button before there's anything to send: opens the photos, or goes to the box to fill in.
    const begin = () => { if (picker.current) { picker.current.click(); return; } const box = proof.current?.querySelector('input, textarea'); box?.focus({ preventScroll: true }); proof.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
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
    const left = daysTo(x.ends, todayIST());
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
            bleed
            bodyClassName="p-0"
            footer={canSend && !full ? <Button size="lg" className="w-full" onClick={ready ? send : begin} loading={busy}>{ready ? t('Send it') : t(PROOFS[x.proof].ask)}</Button> : undefined}
        >
            <SheetHero
                box={status === 'again' ? 'bg-[#ffb21f]' : status === 'done' ? 'bg-neon-green' : x.ambassadors ? 'bg-[#6fdcff]' : 'bg-[#ffd83d]'}
                eyebrow={x.ambassadors ? t('For {brand}’s ambassadors', { brand: x.by }) : x.by || t(TASK_KINDS[x.kind])}
                title={x.title}
                facts={[
                    x.points > 0 && { text: t('+{n} NB points', { n: x.points }), strong: true },
                    x.extra && { text: x.extra },
                    canSend && { text: left <= 0 ? t('Ends today') : left === 1 ? t('Ends tomorrow') : t('Ends {date}', { date: niceDay(x.ends) }) },
                    canSend && x.left !== null && x.left > 0 && x.left <= 20 && { text: x.left === 1 ? t('1 place left') : t('{n} places left', { n: x.left }) },
                ]}
                art={status === 'again' ? <RefreshCw size={92} variant="sticker" accent="#FFFFFF" className="-rotate-6" /> : <ClipboardCheck size={92} variant="sticker" accent="#FFFFFF" className="-rotate-6" />}
            />
            <div className="space-y-7 px-5 pb-6 pt-11 sm:px-8">
                {status === 'sent' && <Standing>{x.points > 0 ? t('Sent. Our team checks it, then your points arrive.') : t('Sent. Our team checks it.')}</Standing>}
                {status === 'done' && <Standing tone="good">{x.points > 0 ? t('Done. {n} NB points are yours.', { n: x.points }) : t('Done. Thank you.')}</Standing>}
                {status === 'again' && <Standing tone="warn">{x.mine.note}</Standing>}
                <Part title={t('What to do')}><Steps items={x.steps} /></Part>
                {x.link && <Button variant="secondary" icon={ExternalLink} href={x.link} target="_blank" rel="noopener noreferrer">{t('Open the link')}</Button>}
                {x.about && <p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{x.about}</p>}
                {x.kind === 'brand' && <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('If you post about this, mark your post as an ad.')}</p>}

                {full && <p className="rounded-2xl bg-black/[0.04] p-4 text-[15px] font-semibold dark:bg-white/[0.06]">{t('All the places on this task are taken.')}</p>}
                {canSend && !full && (
                    <div ref={proof} className="space-y-3 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
                        <h3 className="font-heading text-[19px] font-extrabold tracking-[-0.02em]">{t(PROOFS[x.proof].ask)}</h3>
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
