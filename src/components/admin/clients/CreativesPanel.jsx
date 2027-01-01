import React, { useState } from 'react';
import SuggestInput from '../../ui/SuggestInput';
import ThemedDate from '../ThemedDate';
import Upload from '../../../icons/upload';
import Plus from '../../../icons/plus';
import ImageIcon from '../../../icons/image';
import X from '../../../icons/x';
import { useStore } from '../../../lib/store';
import { uploadMedia } from '../../../lib/media';
import { usePanelJob } from '../../../lib/backgroundJobs';
import { CREATIVE_STATUSES, creativeKind, httpsLink, latestVersion } from '../../../lib/clientDashboard';
import Sheet from '../Sheet';
import { Badge, Button, Card, EmptyState, SegmentedTabs } from '../ui';
import { Spinner } from '../campaigns/parts';
import { Field, JobProgress, Toggle, areaCls, fieldCls, formatBytes } from '../uploads/UploadKit';
import { useConfirm } from '../ticketing/kit';
import { CreativeThumb, day, dayTime } from '../../../pages/Client/parts';

const MAX_MB = 99;
const ACCEPT = 'image/*,video/*,application/pdf,.pdf,.zip,.ai,.psd';

/** The original goes up untouched for downloading; pictures also get a small copy to look at. */
const uploadCreative = async (file, onProgress) => {
    const kind = creativeKind(file.type, file.name);
    const url = await uploadMedia(file, { resize: false, onProgress });
    const preview = kind === 'image' ? await uploadMedia(file).catch(() => '') : '';
    return { url, preview, name: file.name, type: file.type, size: file.size };
};

/** Choosing files or a link. value: { files: [File], link } */
const FilesInput = ({ value, onChange, multiple }) => {
    const [problem, setProblem] = useState('');
    const add = (list) => {
        const picked = Array.from(list || []);
        const big = picked.filter(f => f.size > MAX_MB * 1024 * 1024);
        setProblem(big.length ? `${big.map(f => f.name).join(', ')} is over ${MAX_MB} MB. Put it on Drive and paste the link instead.` : '');
        const ok = picked.filter(f => !big.includes(f));
        if (ok.length) onChange({ files: multiple ? [...value.files, ...ok].slice(0, 30) : ok.slice(0, 1), link: '' });
    };
    return (
        <div className="space-y-3">
            <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }} className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-black/20 px-4 text-center dark:border-white/20">
                <Upload size={20} className="text-gray-400" />
                <span className="text-[14px] font-semibold">{multiple ? 'Drop files here or tap to choose' : 'Drop the file here or tap to choose'}</span>
                <span className="text-[13px] text-gray-500">Images, videos, PDFs · up to {MAX_MB} MB each</span>
                <input type="file" accept={ACCEPT} multiple={multiple} className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
            </label>
            {problem && <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{problem}</p>}
            {value.files.map((f, i) => (
                <div key={`${f.name}-${i}`} className="flex items-center gap-2 text-[14px]">
                    <span className="min-w-0 flex-1 truncate font-semibold">{f.name}</span><span className="text-[13px] text-gray-500">{formatBytes(f.size)}</span>
                    <button type="button" onClick={() => onChange({ ...value, files: value.files.filter((_, x) => x !== i) })} aria-label={`Remove ${f.name}`} className="flex h-11 w-11 items-center justify-center text-gray-400 hover:text-gray-900 dark:hover:text-white"><X size={16} /></button>
                </div>
            ))}
            {value.files.length === 0 && <Field label="Or paste a link" hint="For big videos: a Drive, Frame.io or YouTube link"><input className={fieldCls} value={value.link} onChange={(e) => onChange({ files: [], link: e.target.value })} placeholder="https://" inputMode="url" /></Field>}
        </div>
    );
};

/** Uploads what was chosen, then saves it. Goes on in the corner tray once the sheet is closed. */
const useSender = (call, clientId, key = '') => {
    const { job, run } = usePanelJob({ key });
    const send = ({ title, value, body, say, onDone }) => {
        const files = []; // kept between tries, so trying again only uploads what's missing
        run({
            title, say, onDone, scope: `client:${clientId}`,
            work: async (j) => {
                const total = value.files.length;
                for (let i = files.length; i < total; i += 1) {
                    const step = total > 1 ? `Uploading ${i + 1} of ${total}` : 'Uploading';
                    files.push(await uploadCreative(value.files[i], (percent) => j.report(((i + percent / 100) / total) * 100, step)));
                }
                j.report(100, 'Saving');
                const data = await call('client-admin-creative', body(total ? files : [{ url: value.link.trim(), link: true, name: '' }]));
                if (!data) throw new NotSaved('It wasn’t saved.');
                return data;
            },
            // call() already said why it wasn't saved.
            onError: (err) => { if (!(err instanceof NotSaved)) useStore.getState().addToast(err.message, 'error', { title: 'Upload failed' }); },
        });
    };
    return [job, send];
};
class NotSaved extends Error {}
const ready = (v) => v.files.length > 0 || Boolean(httpsLink(v.link));
const mailed = (data) => (data?.emailed == null ? '' : data.emailed ? 'The client was emailed.' : 'Saved, but no email went out. Check who can approve under People.');
const told = (data) => {
    if (mailed(data)) useStore.getState().addToast(mailed(data), data.emailed ? 'success' : 'info');
};

const AddSheet = ({ clientId, groups, call, onClose }) => {
    const [value, setValue] = useState({ files: [], link: '' });
    const [form, setForm] = useState({ title: '', group: '', caption: '', due: '' });
    const [tell, setTell] = useState(true);
    const [job, send] = useSender(call, clientId);
    const single = value.files.length <= 1;
    const field = (k, cls = fieldCls) => ({ className: cls, value: form[k], onChange: (e) => setForm(f => ({ ...f, [k]: e.target.value })) });
    const save = () => send({
        value,
        title: value.files.length > 1 ? `Adding ${value.files.length} creatives` : `Adding ${form.title.trim() || value.files[0]?.name || 'a creative'}`,
        body: (files) => ({ op: 'add', group: form.group, caption: form.caption, due: form.due, tell, files: files.map(f => ({ ...f, title: single ? form.title : '' })) }),
        say: (data) => mailed(data) || 'Added.',
        onDone: (data) => { told(data); onClose(); },
    });
    return (
        <Sheet open onClose={onClose} title="Add creatives" subtitle="The client approves each one" footer={job ? <JobProgress job={job} /> : <div className="space-y-3"><Toggle label="Email the client" hint="One email, even for many files" checked={tell} onChange={setTell} /><Button variant="primary" onClick={save} disabled={!ready(value)} className="h-12 w-full">{value.files.length > 1 ? `Add ${value.files.length} creatives` : 'Add'}</Button></div>}>
            {/* What's being added is settled once it starts uploading. */}
            <fieldset disabled={Boolean(job)} className={`min-w-0 space-y-4 ${job ? 'pointer-events-none opacity-60' : ''}`}>
                <FilesInput value={value} onChange={setValue} multiple />
                {single && <Field label="Title" optional hint="Without one we use the file’s name"><input maxLength={160} {...field('title')} /></Field>}
                <Field label="Group" optional hint="Keeps related ones together, like “Launch posts”"><SuggestInput maxLength={80} options={groups} {...field('group')} /></Field>
                <Field label="Caption" optional><textarea rows={3} {...field('caption', areaCls)} /></Field>
                <Field label="Needed by" optional><ThemedDate type="date" {...field('due')} /></Field>
            </fieldset>
        </Sheet>
    );
};

const DetailSheet = ({ clientId, creative: c, call, onClose, onDone, ask }) => {
    const [value, setValue] = useState({ files: [], link: '' });
    const [text, setText] = useState('');
    const [form, setForm] = useState({ title: c.title, group: c.group, caption: c.caption, due: c.due });
    const [tell, setTell] = useState(true);
    const [busy, setBusy] = useState('');
    const [job, send] = useSender(call, clientId, `creative:${c.id}`);
    const v = latestVersion(c);
    const dirty = ['title', 'group', 'caption', 'due'].some(k => form[k] !== c[k]);
    const field = (k, cls = fieldCls) => ({ className: cls, value: form[k], onChange: (e) => setForm(f => ({ ...f, [k]: e.target.value })) });
    const version = () => send({
        value,
        title: `New version of ${c.title}`,
        body: (files) => ({ op: 'version', creativeId: c.id, tell, file: files[0] }),
        say: (data) => mailed(data) || 'Added.',
        onDone: (data) => { told(data); setValue({ files: [], link: '' }); },
    });
    const run = async (key, action, body) => { setBusy(key); const data = await call(action, { creativeId: c.id, ...body }); setBusy(''); if (data) { setText(''); onDone(); } };
    return (
        <Sheet open onClose={onClose} title={c.title} subtitle={`Version ${v.n} · added ${day(v.at)}`} size="lg">
            <div className="space-y-6">
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="block"><CreativeThumb creative={c} contain width={960} className="h-56 w-full rounded-xl" /></a>
                <div className="flex flex-wrap items-center gap-2"><Badge tone={CREATIVE_STATUSES[c.status].tone}>{CREATIVE_STATUSES[c.status].team}</Badge>{c.decidedAt && <span className="text-[13px] text-gray-500">{c.decidedBy}, {dayTime(c.decidedAt)}</span>}</div>
                <section className="space-y-3">
                    <h3 className="text-[15px] font-bold">Comments</h3>
                    {c.comments.length === 0 && <p className="text-[14px] text-gray-500 dark:text-zinc-400">None yet.</p>}
                    {c.comments.map(m => <div key={m.id} className="text-[14px]"><p className="text-[13px]"><span className="font-bold">{m.name}</span> <span className="text-gray-500">{dayTime(m.at)}</span></p><p className="whitespace-pre-line">{m.text}</p></div>)}
                    <textarea rows={2} className={areaCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply to the client" aria-label="Reply" />
                    <Button onClick={() => run('comment', 'client-comment', { text })} disabled={!text.trim() || Boolean(busy)}>{busy === 'comment' && <Spinner />} Reply</Button>
                </section>
                <section className="space-y-3 border-t border-black/[0.06] pt-5 dark:border-white/[0.07]">
                    <h3 className="text-[15px] font-bold">New version</h3>
                    <p className="text-[13px] text-gray-500 dark:text-zinc-400">It goes back to the client for approval. Older versions stay visible.</p>
                    {!job && <FilesInput value={value} onChange={setValue} />}
                    {job ? <JobProgress job={job} /> : ready(value) && <><Toggle label="Email the client" checked={tell} onChange={setTell} /><Button variant="primary" onClick={version} className="h-12 w-full">Add version {v.n + 1}</Button></>}
                </section>
                <section className="space-y-3 border-t border-black/[0.06] pt-5 dark:border-white/[0.07]">
                    <h3 className="text-[15px] font-bold">Details</h3>
                    <Field label="Title"><input maxLength={160} {...field('title')} /></Field>
                    <Field label="Group" optional><input maxLength={80} {...field('group')} /></Field>
                    <Field label="Caption" optional><textarea rows={3} {...field('caption', areaCls)} /></Field>
                    <Field label="Needed by" optional><ThemedDate type="date" {...field('due')} /></Field>
                    <div className="flex flex-wrap justify-between gap-2">
                        <Button onClick={() => run('edit', 'client-admin-creative', { op: 'edit', ...form })} disabled={!dirty || Boolean(busy)}>{busy === 'edit' && <Spinner />} Save details</Button>
                        <Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => ask({ title: `Delete ${c.title}?`, body: 'The client won’t see it any more, and its comments are deleted too. This can’t be undone.', confirmLabel: 'Delete', danger: true, action: async () => { if (await call('client-admin-creative', { op: 'delete', creativeId: c.id })) { onClose(); onDone(); } } })}>Delete</Button>
                    </div>
                </section>
            </div>
        </Sheet>
    );
};

const CreativesPanel = ({ clientId, creatives, call, reload }) => {
    const [filter, setFilter] = useState('all');
    const [adding, setAdding] = useState(false);
    const [openId, setOpenId] = useState('');
    const [ask, confirmSheet] = useConfirm();
    const current = creatives.find(c => c.id === openId);
    // Ones to change come first, so a filter only earns its place once there are many.
    const ORDER = ['changes', 'review', 'approved'];
    const many = creatives.length > 12;
    const shown = creatives.filter(c => !many || filter === 'all' || c.status === filter).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
    const add = <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} /> Add creatives</Button>;
    return (
        <div className="space-y-4">
            {creatives.length === 0 ? <Card><EmptyState icon={ImageIcon} title="No creatives yet" description="Upload graphics or videos for the client to approve and download." action={add} /></Card> : (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        {many ? <SegmentedTabs value={filter} onChange={setFilter} className="max-w-full overflow-x-auto" items={[{ value: 'all', label: 'All', count: creatives.length }, ...Object.entries(CREATIVE_STATUSES).map(([value, s]) => ({ value, label: s.team, count: creatives.filter(c => c.status === value).length, highlight: value === 'changes' && creatives.some(c => c.status === 'changes') }))]} /> : <span />}
                        {add}
                    </div>
                    {shown.length === 0 && <Card><EmptyState icon={ImageIcon} title="None here" /></Card>}
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                        {shown.map(c => (
                            <button key={c.id} type="button" onClick={() => setOpenId(c.id)} className="overflow-hidden rounded-[1.5rem] border border-black/[0.06] bg-white/80 text-left transition-colors hover:border-black/20 dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:border-white/20">
                                <CreativeThumb creative={c} className="aspect-square w-full" />
                                <span className="block p-3"><span className="block truncate text-[14px] font-bold">{c.title}</span><Badge tone={CREATIVE_STATUSES[c.status].tone} className="mt-1.5">{CREATIVE_STATUSES[c.status].team}</Badge></span>
                            </button>
                        ))}
                    </div>
                </>
            )}
            {adding && <AddSheet clientId={clientId} groups={[...new Set(creatives.map(c => c.group).filter(Boolean))]} call={call} onClose={() => setAdding(false)} />}
            {current && <DetailSheet key={`${current.id}-${current.versions.length}-${current.updatedAt}`} clientId={clientId} creative={current} call={call} onClose={() => setOpenId('')} onDone={reload} ask={ask} />}
            {confirmSheet}
        </div>
    );
};

export default CreativesPanel;
