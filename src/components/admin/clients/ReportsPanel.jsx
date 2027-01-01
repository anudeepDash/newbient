import React, { useState } from 'react';
import ThemedDate from '../ThemedDate';
import Upload from '../../../icons/upload';
import Plus from '../../../icons/plus';
import BarChart3 from '../../../icons/bar-chart-3';
import { useStore } from '../../../lib/store';
import { parseDelimited } from '../../../lib/outreach/importSheet';
import { AD_BREAKDOWNS, AD_PLATFORMS, adGoals, adHeadline, adMetric, adTotals, adsTableText, adsTitleDates, countWords, hasAdNumbers, readAdsTable, rupees } from '../../../lib/clientDashboard';
import Sheet from '../Sheet';
import { Badge, Button, Card, EmptyState, SegmentedTabs, Select } from '../ui';
import { Spinner } from '../campaigns/parts';
import { Field, Toggle, UploadProgress, areaCls, fieldCls, formatBytes } from '../uploads/UploadKit';
import { useConfirm } from '../ticketing/kit';
import { uploadMedia } from '../../../lib/media';
import X from '../../../icons/x';
import FileText from '../../../icons/file-text';
import { period } from '../../../pages/Client/parts';

/** The rows of a CSV, TSV or Excel file. Google Ads saves its "Excel .csv" as UTF-16. */
const readTable = async (file) => {
    const buffer = await file.arrayBuffer();
    if (/\.xlsx$/i.test(file.name)) {
        const { readXlsx } = await import('../../../lib/xlsxRead');
        return { table: await readXlsx(buffer), title: {} };
    }
    const [a, b] = new Uint8Array(buffer.slice(0, 2));
    const encoding = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8';
    const text = new TextDecoder(encoding).decode(buffer);
    // Google writes the days above the table.
    return { table: parseDelimited(adsTableText(text)), title: adsTitleDates(text.split(/\r\n?|\n/)) };
};

const NUMBERS = [['spend', 'Spent (₹)'], ['impressions', 'Times shown'], ['clicks', 'Clicks'], ['results', 'Results'], ['value', 'Sales from ads (₹)']];
const BLANK = { title: '', platform: 'meta', from: '', to: '', resultLabel: '', reach: '', note: '', next: '', link: '', files: [] };
const MAX_FILES = 5;
const MAX_MB = 50;

const ReportSheet = ({ report, call, onClose, onDone, ask }) => {
    const [form, setForm] = useState(() => (report ? { ...BLANK, ...report, reach: report.reach || '' } : BLANK));
    const single = report?.rows.length === 1 ? report.rows[0] : null;
    const [mode, setMode] = useState(report ? (single ? 'type' : 'file') : 'file');
    const [rows, setRows] = useState(report?.rows || []);
    // What the export had besides the rows, and how it read.
    const [found, setFound] = useState({ breakdowns: report?.breakdowns || {}, extras: report?.extras || {} });
    const [readName, setReadName] = useState('');
    const [uploading, setUploading] = useState(null); // { name, percent }
    const [fileProblem, setFileProblem] = useState('');
    const [typed, setTyped] = useState(() => Object.fromEntries(NUMBERS.map(([k]) => [k, single?.[k] || ''])));
    const [problem, setProblem] = useState('');
    const [tell, setTell] = useState(!report);
    const [busy, setBusy] = useState(false);
    const field = (k, cls = fieldCls) => ({ className: cls, value: form[k], onChange: (e) => setForm(f => ({ ...f, [k]: e.target.value })) });
    const read = async (file) => {
        if (!file) return;
        setProblem('');
        try {
            const { table, title } = await readTable(file);
            const r = readAdsTable(table);
            if (r.error) { setProblem(r.error); return; }
            setRows(r.rows);
            setReadName(file.name);
            setFound({ breakdowns: r.breakdowns, extras: r.extras });
            // A new file brings its own days, reach and kind of result: the last one's would be wrong.
            setForm(f => ({ ...f, platform: r.google ? 'google' : f.platform === 'google' ? 'meta' : f.platform, from: r.from || title.from || '', to: r.to || title.to || '', reach: r.reach || '', resultLabel: r.resultLabel }));
        } catch (err) {
            console.warn('[client-report]', err);
            setProblem('We couldn’t open this file. Export it as CSV or Excel (.xlsx) and try again.');
        }
    };
    const addFiles = async (list) => {
        const picked = Array.from(list || []);
        setFileProblem('');
        for (const file of picked) {
            if (file.size > MAX_MB * 1024 * 1024) { setFileProblem(`${file.name} is over ${MAX_MB} MB.`); continue; }
            setUploading({ name: file.name, percent: 0 });
            try {
                const url = await uploadMedia(file, { resize: false, onProgress: (percent) => setUploading({ name: file.name, percent }) });
                setForm(f => (f.files.length < MAX_FILES ? { ...f, files: [...f.files, { url, name: file.name, type: file.type, size: file.size }] } : f));
            } catch (err) {
                console.warn('[client-report] upload', err);
                setFileProblem(`${file.name} didn’t upload. Check your connection and try again.`);
            }
        }
        setUploading(null);
    };
    const typedRow = Object.fromEntries(NUMBERS.map(([k]) => [k, Number(String(typed[k]).replace(/,/g, '')) || 0]));
    const current = {
        ...form, reach: Number(String(form.reach).replace(/,/g, '')) || 0,
        ...(mode === 'file' ? { rows, breakdowns: found.breakdowns, extras: found.extras } : { rows: Object.values(typedRow).some(Boolean) ? [typedRow] : [], breakdowns: {}, extras: {} }),
    };
    const ready = (hasAdNumbers(current) || form.files.length > 0) && form.from && form.to && !uploading;
    const totals = adTotals(current);
    const metric = adMetric(current);
    const goals = adGoals(current);
    const splits = Object.keys(current.breakdowns).filter(k => current.breakdowns[k].length > 1).map(k => AD_BREAKDOWNS[k].label.toLowerCase());
    const save = async () => {
        setBusy(true);
        const data = await call('client-admin-report', { op: 'save', report: current, tell });
        setBusy(false);
        if (!data) return;
        if (data.emailed != null) useStore.getState().addToast(data.emailed ? 'The client was emailed.' : 'Saved, but no email went out.', data.emailed ? 'success' : 'info');
        onDone();
        onClose();
    };
    return (
        <Sheet open onClose={onClose} title={report ? 'Edit report' : 'New ads report'} size="lg" footer={<div className="space-y-3"><Toggle label="Email the client" hint="With the main numbers and a link to the report" checked={tell} onChange={setTell} /><Button variant="primary" onClick={save} disabled={busy || !ready} className="h-12 w-full">{busy && <Spinner />} {report ? 'Save' : 'Add report'}</Button></div>}>
            <div className="space-y-5">
                <SegmentedTabs value={mode} onChange={setMode} items={[{ value: 'file', label: 'From a file' }, { value: 'type', label: 'Type the numbers' }]} />
                {mode === 'file' ? (
                    <div>
                        <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); read(e.dataTransfer.files?.[0]); }} className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-black/20 px-4 text-center dark:border-white/20">
                            <Upload size={20} className="text-gray-400" />
                            <span className="text-[14px] font-semibold">{rows.length ? `${readName ? `${readName} is in` : 'The numbers are in'}. Choose another file to replace them` : 'Export from Meta Ads Manager or Google Ads'}</span>
                            <span className="text-[13px] text-gray-500">CSV or Excel. We turn it into a full report.</span>
                            <input type="file" accept=".csv,.tsv,.txt,.xlsx" className="sr-only" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                        {!rows.length && <p className="mt-2 text-[13px] text-gray-500 dark:text-zinc-400">For the fullest report, export by day, with ad name, age and platform.</p>}
                        {problem && <p role="alert" className="mt-2 text-[13px] font-semibold text-red-700 dark:text-red-300">{problem}</p>}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3">{NUMBERS.map(([k, label]) => <Field key={k} label={label} optional={k !== 'spend'}><input inputMode="decimal" className={fieldCls} value={typed[k]} onChange={(e) => setTyped(t => ({ ...t, [k]: e.target.value }))} /></Field>)}</div>
                )}
                {hasAdNumbers(current) && (
                    <div className="rounded-2xl bg-[#0b0d10] p-5 text-white dark:ring-1 dark:ring-inset dark:ring-white/10">
                        <p className="text-[13px] font-semibold text-white/70">What the client reads first</p>
                        <p className="mt-1 text-balance text-[20px] font-extrabold leading-tight tracking-[-0.02em]">{adHeadline(current)}</p>
                        <p className="mt-2 text-[14px] text-white/75">{[`${rupees(totals.spend)} spent`, metric.cost ? `${rupees(metric.cost)} for each ${metric.one}` : '', splits.length ? `also split by ${splits.join(', ')}` : ''].filter(Boolean).join(' · ')}</p>
                    </div>
                )}
                {goals.length > 0 && <p className="rounded-2xl bg-black/[0.035] px-4 py-3 text-[14px] text-gray-700 dark:bg-white/[0.05] dark:text-zinc-200"><b>These campaigns had different goals,</b> so each is shown on its own: {goals.map(g => `${countWords(g.results)} ${g.kind}`).join(' · ')}.</p>}
                <div>
                    <p className="mb-1 text-[12px] font-bold text-gray-500">Report file to download <span className="font-medium">(optional)</span></p>
                    {form.files.length > 0 && (
                        <ul className="mb-2 divide-y divide-black/[0.06] rounded-2xl border border-black/10 dark:divide-white/[0.07] dark:border-white/10">
                            {form.files.map((f, i) => (
                                <li key={f.url} className="flex items-center gap-3 py-1 pl-4 pr-1">
                                    <FileText size={18} className="shrink-0 text-gray-400" />
                                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{f.name}</span>
                                    <span className="shrink-0 text-[13px] text-gray-500">{formatBytes(f.size)}</span>
                                    <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setForm(x => ({ ...x, files: x.files.filter((_, n) => n !== i) }))} className="flex h-11 w-11 shrink-0 items-center justify-center text-gray-400 hover:text-red-500"><X size={16} /></button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {uploading ? <UploadProgress percent={uploading.percent} step={`Uploading ${uploading.name}`} /> : form.files.length < MAX_FILES && (
                        <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }} className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-black/20 px-4 text-center text-[14px] font-semibold focus-within:ring-2 focus-within:ring-emerald-500/40 dark:border-white/20">
                            <Upload size={16} className="text-gray-400" /> {form.files.length ? 'Add another file' : 'Add a PDF, Excel or slides file'}
                            <input type="file" multiple accept=".pdf,.xlsx,.xls,.csv,.ppt,.pptx,.doc,.docx,image/*" className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                        </label>
                    )}
                    {fileProblem && <p role="alert" className="mt-2 text-[13px] font-semibold text-red-700 dark:text-red-300">{fileProblem}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="From"><ThemedDate type="date" {...field('from')} /></Field>
                    <Field label="To"><ThemedDate type="date" {...field('to')} /></Field>
                    <div><p className="mb-1 text-[12px] font-bold text-gray-500">Where they ran</p><Select label="Where the ads ran" value={form.platform} onChange={(v) => setForm(f => ({ ...f, platform: v }))} options={Object.entries(AD_PLATFORMS).map(([value, label]) => ({ value, label }))} className="w-full" /></div>
                    <Field label="People reached" optional><input inputMode="numeric" {...field('reach')} /></Field>
                </div>
                {!goals.length && <Field label="What a result is" optional hint="Such as purchases, leads or messages"><input maxLength={40} {...field('resultLabel')} /></Field>}
                <Field label="Title" optional><input maxLength={160} placeholder={`${AD_PLATFORMS[form.platform]} ads`} {...field('title')} /></Field>
                <Field label="What you think" optional hint="What worked and why, in plain words"><textarea rows={3} {...field('note', areaCls)} /></Field>
                <Field label="What you’ll do next" optional hint="One step on each line"><textarea rows={3} {...field('next', areaCls)} /></Field>
                <Field label="Link to a report elsewhere" optional><input placeholder="https://" inputMode="url" {...field('link')} /></Field>
                {report && <Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => ask({ title: 'Delete this report?', body: 'The client won’t see it any more. This can’t be undone.', confirmLabel: 'Delete', danger: true, action: async () => { if (await call('client-admin-report', { op: 'delete', report: { id: report.id } })) { onClose(); onDone(); } } })}>Delete report</Button>}
            </div>
        </Sheet>
    );
};

const ReportsPanel = ({ reports, call, reload }) => {
    const [editing, setEditing] = useState(null); // a report, or {} for a new one
    const [ask, confirmSheet] = useConfirm();
    const add = <Button variant="primary" onClick={() => setEditing({})}><Plus size={16} /> New report</Button>;
    return (
        <div className="space-y-4">
            {reports.length === 0 ? <Card><EmptyState icon={BarChart3} title="No ad reports yet" description="Upload an export from Meta or Google and it becomes a full report. You can also add a finished PDF for the client to download." action={add} /></Card> : (
                <>
                    <div className="flex justify-end">{add}</div>
                    <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                        {reports.map(r => (
                            <button key={r.id} type="button" onClick={() => setEditing(r)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{r.title}</span><span className="block text-[13px] text-gray-500 dark:text-zinc-400">{[period(r.from, r.to), hasAdNumbers(r) ? `${countWords(adMetric(r).total)} ${adMetric(r).word}` : '', r.files?.length ? `${r.files.length} ${r.files.length === 1 ? 'file' : 'files'} to download` : ''].filter(Boolean).join(' · ')}</span></span>
                                <Badge tone="blue">{AD_PLATFORMS[r.platform]}</Badge>
                                {hasAdNumbers(r) && <span className="text-[15px] font-bold tabular-nums">{rupees(adTotals(r).spend)}</span>}
                            </button>
                        ))}
                    </Card>
                </>
            )}
            {editing && <ReportSheet report={editing.id ? editing : null} call={call} onClose={() => setEditing(null)} onDone={reload} ask={ask} />}
            {confirmSheet}
        </div>
    );
};

export default ReportsPanel;
