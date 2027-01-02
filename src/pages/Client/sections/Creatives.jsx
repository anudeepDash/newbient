import React, { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Check from '../../../icons/check';
import Download from '../../../icons/download';
import ExternalLink from '../../../icons/external-link';
import Copy from '../../../icons/copy';
import { cn } from '../../../lib/utils';
import { copyToClipboard } from '../../../lib/clipboard';
import { useStore } from '../../../lib/store';
import Sheet from '../../../components/admin/Sheet';
import { Badge, Button, Card, SegmentedTabs } from '../../../components/admin/ui';
import { Spinner } from '../../../components/admin/campaigns/parts';
import { areaCls, formatBytes } from '../../../components/admin/uploads/UploadKit';
import { CREATIVE_STATUSES, latestVersion } from '../../../lib/clientDashboard';
import { CreativeThumb, Empty, Heading, Swipe, day, dayTime, downloadFile } from '../parts';

/** One creative: look, download, comment, and approve or ask for changes. */
const CreativeSheet = ({ creative: c, me, onClose, act, onChange }) => {
    const [n, setN] = useState(latestVersion(c)?.n);
    const [text, setText] = useState('');
    const [busy, setBusy] = useState('');
    const latest = latestVersion(c);
    const v = c.versions.find(x => x.n === n) || latest;
    const run = async (key, action, body) => {
        setBusy(key);
        const data = await act(action, { creativeId: c.id, ...body });
        setBusy('');
        if (data?.creative) { onChange(data.creative); setText(''); return true; }
        return false;
    };
    const box = useRef(null);
    const [hint, setHint] = useState(false);
    const askChanges = () => {
        if (text.trim()) { decide('changes'); return; }
        // They have to say what to change: take them to the box.
        setHint(true);
        box.current?.scrollIntoView({ block: 'center' });
        box.current?.focus({ preventScroll: true });
    };
    const decide = (decision) => run(decision, 'client-decide', { version: latest.n, decision, note: text });
    const save = async () => { setBusy('download'); await downloadFile(v, c.title); setBusy(''); };
    const canDecide = me.approve && !me.preview && v.n === latest.n;
    return (
        <Sheet
            open
            onClose={onClose}
            title={c.title}
            subtitle={[c.group, c.due ? `Needed by ${day(c.due)}` : ''].filter(Boolean).join(' · ') || undefined}
            size="lg"
            footer={canDecide && c.status !== 'approved' ? (
                <div className="flex gap-2">
                    <Button onClick={askChanges} disabled={Boolean(busy)} className="h-12 flex-1">{busy === 'changes' ? <Spinner /> : null} Ask for changes</Button>
                    <Button variant="primary" onClick={() => decide('approved')} disabled={Boolean(busy)} className="h-12 flex-1">{busy === 'approved' ? <Spinner /> : <Check size={16} />} Approve</Button>
                </div>
            ) : undefined}
        >
            <div className="space-y-5">
                {v.kind === 'video'
                    ? <video key={v.url} src={v.url} poster={v.preview || undefined} controls playsInline preload="metadata" className="max-h-[60dvh] w-full rounded-xl bg-black" />
                    : <CreativeThumb key={v.url} creative={c} version={v} contain width={1600} className={cn('w-full rounded-xl', v.kind === 'image' ? 'max-h-[60dvh]' : 'h-44')} />}
                <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={CREATIVE_STATUSES[c.status].tone}>{CREATIVE_STATUSES[c.status].label}</Badge>
                    {c.status !== 'review' && c.decidedAt && <span className="text-[13px] text-gray-500 dark:text-zinc-400">{c.decidedBy ? `by ${c.decidedBy}, ` : ''}{day(c.decidedAt)}</span>}
                    <span className="flex-1" />
                    {v.kind === 'link'
                        ? <Button as="a" href={v.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Open</Button>
                        : <Button onClick={save} disabled={busy === 'download'}>{busy === 'download' ? <Spinner /> : <Download size={15} />} Download{v.size ? ` · ${formatBytes(v.size)}` : ''}</Button>}
                </div>
                {c.versions.length > 1 && (
                    <div className="space-y-2">
                        <SegmentedTabs value={v.n} onChange={setN} items={c.versions.map(x => ({ value: x.n, label: `Version ${x.n}` }))} className="max-w-full overflow-x-auto" />
                        {v.n !== latest.n && <p className="text-[13px] text-gray-500 dark:text-zinc-400">This is an older version. Open version {latest.n} to approve it.</p>}
                    </div>
                )}
                {c.caption && (
                    <div className="rounded-xl bg-black/[0.03] p-3.5 dark:bg-white/[0.04]">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-[13px] font-bold">Caption</p>
                            <Button size="sm" variant="ghost" onClick={async () => { const ok = await copyToClipboard(c.caption); useStore.getState().addToast(ok ? 'Caption copied.' : 'Select it and copy it by hand.', ok ? 'success' : 'error'); }}><Copy size={13} /> Copy</Button>
                        </div>
                        <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed">{c.caption}</p>
                    </div>
                )}
                <div className="space-y-3">
                    <h3 className="text-[15px] font-bold">Comments</h3>
                    {c.comments.map(m => (
                        <div key={m.id} className="text-[14px]">
                            <p className="text-[13px]"><span className="font-bold">{m.name}</span> <span className="text-gray-500 dark:text-zinc-400">{dayTime(m.at)}</span></p>
                            <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
                        </div>
                    ))}
                    {!me.preview && (
                        <div>
                            {hint && c.status !== 'approved' && !text.trim() && <p role="alert" className="mb-1.5 text-[14px] font-semibold text-amber-700 dark:text-amber-300">Write what should change, then tap Ask for changes.</p>}
                            <textarea ref={box} className={areaCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Your comment" placeholder={canDecide && c.status !== 'approved' ? 'Write what should change, or just a comment' : 'Write a comment'} />
                            <Button onClick={() => run('comment', 'client-comment', { text })} disabled={Boolean(busy) || !text.trim()} className="mt-2">{busy === 'comment' && <Spinner />} Just comment</Button>
                        </div>
                    )}
                </div>
            </div>
        </Sheet>
    );
};

const PAGE = 10;

const Creatives = ({ view, act, setCreative }) => {
    const [params, setParams] = useSearchParams();
    const [saving, setSaving] = useState(false);
    const [all, setAll] = useState(false);
    const current = view.creatives.find(c => c.id === params.get('open'));
    const files = view.creatives.filter(c => c.status === 'approved' && latestVersion(c)?.kind !== 'link');
    const waiting = view.creatives.filter(c => c.status === 'review');
    const rest = ['changes', 'approved'].flatMap(s => view.creatives.filter(c => c.status === s));
    const saveAll = async () => {
        setSaving(true);
        for (const c of files) await downloadFile(latestVersion(c), c.title);
        setSaving(false);
    };
    const show = (id) => setParams(id ? { open: id } : {}, { replace: true });
    if (!view.creatives.length) return <Empty icon="creatives" title="Nothing here yet">Graphics and videos we make for you will show here.</Empty>;
    return (
        <div className="space-y-10">
            {waiting.length > 0 && (
                <section>
                    <Heading>{view.me.approve ? 'Waiting for your approval' : 'Waiting for approval'}</Heading>
                    <Swipe label="Waiting for approval" item="max-sm:[&>*]:w-[88%]" className={cn('sm:grid sm:gap-4', waiting.length > 1 && 'lg:grid-cols-2')}>
                        {waiting.map(c => (
                            <Card key={c.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:gap-6 sm:p-5">
                                <button type="button" onClick={() => show(c.id)} aria-label={`Open ${c.title}`} className="shrink-0"><CreativeThumb creative={c} width={960} className="aspect-square w-full rounded-2xl max-sm:object-contain sm:aspect-[4/5] sm:w-44" /></button>
                                <div className="flex min-w-0 flex-1 flex-col">
                                    <p className="break-words text-[18px] font-extrabold leading-snug tracking-[-0.02em] sm:text-[20px]">{c.title}</p>
                                    <p className="mt-0.5 text-[14px] text-gray-500 dark:text-zinc-400">{[c.group, latestVersion(c)?.n > 1 ? `version ${latestVersion(c).n}` : ''].filter(Boolean).join(' · ')}</p>
                                    {c.due && <p className="mt-2 text-[14px] font-semibold text-amber-800 dark:text-amber-300">Needed by {day(c.due)}</p>}
                                    {c.caption && <p className="mt-3 line-clamp-3 whitespace-pre-line text-[15px] text-gray-600 dark:text-zinc-300">{c.caption}</p>}
                                    <div className="mt-auto pt-4"><Button className="max-sm:w-full" variant={view.me.approve && !view.me.preview ? 'primary' : 'secondary'} onClick={() => show(c.id)}>{view.me.approve && !view.me.preview ? 'Look and approve' : 'Take a look'}</Button></div>
                                </div>
                            </Card>
                        ))}
                    </Swipe>
                </section>
            )}
            {rest.length > 0 && (
                <section>
                    <Heading action={files.length > 1 && <Button size="sm" onClick={saveAll} disabled={saving} className="h-11">{saving ? <Spinner /> : <Download size={15} />} Download all<span className="max-sm:sr-only"> approved</span></Button>}>{waiting.length ? 'Everything else' : 'Made for you'}</Heading>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-4">
                        {(all ? rest : rest.slice(0, PAGE)).map(c => (
                            <button key={c.id} type="button" onClick={() => show(c.id)} className="min-w-0 text-left">
                                <CreativeThumb creative={c} className="aspect-[4/5] w-full rounded-2xl" />
                                <span className="mt-2.5 block truncate text-[15px] font-bold">{c.title}</span>
                                <Badge tone={CREATIVE_STATUSES[c.status].tone} className="mt-1">{c.status === 'changes' ? 'We’re changing it' : CREATIVE_STATUSES[c.status].label}</Badge>
                            </button>
                        ))}
                    </div>
                    {!all && rest.length > PAGE && <Button onClick={() => setAll(true)} className="mt-5 h-12 w-full">Show all {rest.length}</Button>}
                </section>
            )}
            {current && <CreativeSheet key={`${current.id}-${current.versions.length}`} creative={current} me={view.me} act={act} onChange={setCreative} onClose={() => show('')} />}
        </div>
    );
};

export default Creatives;
