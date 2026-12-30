import React, { useState } from 'react';
import ThemedDate from '../ThemedDate';
import Plus from '../../../icons/plus';
import Trash2 from '../../../icons/trash-2';
import { WORK_STATUSES } from '../../../lib/clientDashboard';
import { Button, Panel, Select } from '../ui';
import { Spinner } from '../campaigns/parts';
import { fieldCls } from '../uploads/UploadKit';

/* A short list edited in place and saved together. */
const ListEditor = ({ title, hint, addLabel, value, blank, render, onSave }) => {
    const [draft, setDraft] = useState(null); // null: showing what's saved
    const [busy, setBusy] = useState(false);
    const rows = draft || value;
    const set = (i, patch) => setDraft(rows.map((r, x) => (x === i ? { ...r, ...patch } : r)));
    const save = async () => { setBusy(true); const ok = await onSave(rows); setBusy(false); if (ok) setDraft(null); };
    return (
        <Panel title={title} hint={hint}>
            <div className="space-y-4">
                {rows.map((r, i) => (
                    <div key={r.id || i} className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">{render(r, (patch) => set(i, patch))}</div>
                        <button type="button" onClick={() => setDraft(rows.filter((_, x) => x !== i))} aria-label="Remove" className="flex h-12 w-11 shrink-0 items-center justify-center text-gray-400 hover:text-red-500"><Trash2 size={16} /></button>
                    </div>
                ))}
                <div className="flex flex-wrap gap-2">
                    <Button onClick={() => setDraft([...rows, { ...blank }])}><Plus size={15} /> {addLabel}</Button>
                    {draft && <Button variant="primary" onClick={save} disabled={busy}>{busy && <Spinner />} Save</Button>}
                    {draft && <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy}>Undo changes</Button>}
                </div>
            </div>
        </Panel>
    );
};

const WorkPanel = ({ client, save }) => (
    <div className="space-y-4">
        <ListEditor
            title="What we’re working on" hint="Shows on the client’s home page" addLabel="Add work"
            value={client.work || []} blank={{ title: '', status: 'doing', due: '', note: '' }} onSave={(work) => save({ work })}
            render={(r, set) => (
                <div className="grid gap-2 sm:grid-cols-[1.6fr_150px_160px]">
                    <input className={fieldCls} value={r.title} onChange={(e) => set({ title: e.target.value })} placeholder="Such as: Teaser video edit" aria-label="Work" maxLength={160} />
                    <Select label="Status" value={r.status} onChange={(status) => set({ status })} options={Object.entries(WORK_STATUSES).map(([value, s]) => ({ value, label: s.label }))} className="w-full [&_button]:h-12" />
                    <ThemedDate type="date" className={fieldCls} value={r.due || ''} onChange={(e) => set({ due: e.target.value })} aria-label="Due date" />
                    <input className={`${fieldCls} sm:col-span-3`} value={r.note || ''} onChange={(e) => set({ note: e.target.value })} placeholder="Note for the client (optional)" aria-label="Note" maxLength={400} />
                </div>
            )}
        />
        {client.sections.includes('files') ? (
            <ListEditor
                title="Files and Drive folders" hint="In Drive, share the folder with the client or with anyone who has the link" addLabel="Add a folder or link"
                value={client.drives || []} blank={{ title: '', url: '', note: '' }} onSave={(drives) => save({ drives })}
                render={(r, set) => (
                    <div className="grid gap-2 sm:grid-cols-[1fr_1.6fr]">
                        <input className={fieldCls} value={r.title} onChange={(e) => set({ title: e.target.value })} placeholder="Such as: Shoot, 12 December" aria-label="Name" maxLength={120} />
                        <input className={fieldCls} value={r.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://drive.google.com/…" aria-label="Link" inputMode="url" />
                        <input className={`${fieldCls} sm:col-span-2`} value={r.note || ''} onChange={(e) => set({ note: e.target.value })} placeholder="Note (optional)" aria-label="Note" maxLength={300} />
                    </div>
                )}
            />
        ) : <Panel title="Files and Drive folders"><p className="text-[14px] text-gray-500 dark:text-zinc-400">The Files section is off for this client. Switch it on in Settings to share Drive folders.</p></Panel>}
    </div>
);

export default WorkPanel;
