import React, { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Check from 'lucide-react/dist/esm/icons/check';
import Download from 'lucide-react/dist/esm/icons/download';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import Copy from 'lucide-react/dist/esm/icons/copy';
import { cn } from '../../../lib/utils';
import { copyToClipboard } from '../../../lib/clipboard';
import { useStore } from '../../../lib/store';
import Sheet from '../../../components/admin/Sheet';
import { Badge, Button, SegmentedTabs } from '../../../components/admin/ui';
import { Spinner } from '../../../components/admin/campaigns/parts';
import { areaCls, formatBytes } from '../../../components/admin/uploads/UploadKit';
import { CREATIVE_STATUSES, latestVersion } from '../../../lib/clientDashboard';
import { CreativeThumb, Empty, Heading, day, dayTime, downloadFile } from '../parts';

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

const PAGE = 9;
const GROUPS = [['review', 'To approve'], ['changes', 'We’re changing these'], ['approved', 'Approved']];

const Creatives = ({ view, act, setCreative }) => {
    const [params, setParams] = useSearchParams();
    const [saving, setSaving] = useState(false);
    const [all, setAll] = useState(false);
    const current = view.creatives.find(c => c.id === params.get('open'));
    const files = view.creatives.filter(c => c.status === 'approved' && latestVersion(c)?.kind !== 'link');
    const saveAll = async () => {
        setSaving(true);
        for (const c of files) await downloadFile(latestVersion(c), c.title);
        setSaving(false);
    };
    const show = (id) => setParams(id ? { open: id } : {}, { replace: true });
    if (!view.creatives.length) return <Empty icon="creatives" title="Nothing here yet">Graphics and videos we make for you will show here.</Empty>;
    return (
        <div className="space-y-8">
            {GROUPS.map(([status, title]) => {
                const list = view.creatives.filter(c => c.status === status);
                if (!list.length) return null;
                const shown = status === 'approved' && !all ? list.slice(0, PAGE) : list;
                return (
                    <section key={status}>
                        <Heading action={status === 'approved' && files.length > 1 && <Button size="sm" onClick={saveAll} disabled={saving} className="h-11">{saving ? <Spinner /> : <Download size={15} />} Download all</Button>}>{title}</Heading>
                        <div className={cn('grid gap-3', status === 'review' ? 'grid-cols-2' : 'grid-cols-3')}>
                            {shown.map(c => (
                                <button key={c.id} type="button" onClick={() => show(c.id)} className="min-w-0 text-left">
                                    <CreativeThumb creative={c} className="aspect-square w-full rounded-2xl" />
                                    <span className="mt-2 block truncate text-[14px] font-semibold">{c.title}</span>
                                </button>
                            ))}
                        </div>
                        {shown.length < list.length && <Button onClick={() => setAll(true)} className="mt-4 h-12 w-full">Show all {list.length}</Button>}
                    </section>
                );
            })}
            {current && <CreativeSheet key={`${current.id}-${current.versions.length}`} creative={current} me={view.me} act={act} onChange={setCreative} onClose={() => show('')} />}
        </div>
    );
};

export default Creatives;
