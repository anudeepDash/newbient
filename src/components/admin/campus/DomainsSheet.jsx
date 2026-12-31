import React, { useEffect, useState } from 'react';
import Plus from '../../../icons/plus';
import Trash2 from '../../../icons/trash-2';
import Sheet from '../Sheet';
import { Button } from '../ui';
import { fieldCls } from '../uploads/UploadKit';
import { campusApi } from '../../../lib/showsApi';
import { Problem, toast } from './kit';

/* Email endings that belong to a college beyond the usual ones (api/_lib/campus.js adminDomains). */
const DomainsSheet = ({ open, domains, onClose, onDone }) => {
    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    // Only when it opens: a refresh behind it mustn't wipe what's being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { if (open) { setError(''); setRows([...Object.entries(domains || {}), ['', '']]); } }, [open]);
    const set = (i, k, v) => setRows(list => list.map((r, n) => (n === i ? (k ? [r[0], v] : [v, r[1]]) : r)));
    const save = async () => {
        setBusy(true); setError('');
        const r = await campusApi('admin-domains', { domains: Object.fromEntries(rows.map(([d, c]) => [d.trim(), c.trim()]).filter(([d, c]) => d || c)) });
        setBusy(false);
        if (!r.ok) { setError(r.error); return; }
        toast('Saved.');
        onDone();
        onClose();
    };
    return (
        <Sheet open={open} onClose={onClose} title="College emails" subtitle="Anyone with one of these addresses can verify by themselves" footer={<div className="space-y-2.5"><Problem>{error}</Problem><Button variant="primary" className="w-full" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button></div>}>
            <div className="space-y-4">
                <p className="text-[14px] text-gray-600 dark:text-zinc-400">Addresses ending in .ac.in, .edu.in and .edu already work. Add a college here when its students’ emails end in something else.</p>
                {rows.map(([d, c], i) => (
                    <div key={i} className="flex items-center gap-2">
                        <input className={fieldCls} value={d} onChange={e => set(i, 0, e.target.value)} placeholder="christuniversity.in" aria-label="Email ending" autoCapitalize="none" />
                        <input className={fieldCls} value={c} onChange={e => set(i, 1, e.target.value)} placeholder="Christ University" aria-label="College" />
                        <Button variant="ghost" className="w-11 px-0" aria-label={`Remove ${d || 'row'}`} onClick={() => setRows(list => list.filter((_, n) => n !== i))}><Trash2 size={16} /></Button>
                    </div>
                ))}
                <Button onClick={() => setRows(list => [...list, ['', '']])}><Plus size={15} /> Add a college</Button>
            </div>
        </Sheet>
    );
};

export default DomainsSheet;
