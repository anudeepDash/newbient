import React, { useState } from 'react';
import ThemedDate from '../ThemedDate';
import Upload from '../../../icons/upload';
import Plus from '../../../icons/plus';
import BarChart3 from '../../../icons/bar-chart-3';
import { useStore } from '../../../lib/store';
import { parseDelimited } from '../../../lib/outreach/importSheet';
import { AD_PLATFORMS, adTotals, adsTableText, explainAds, readAdsTable, rupees } from '../../../lib/clientDashboard';
import Sheet from '../Sheet';
import { Badge, Button, Card, EmptyState, SegmentedTabs, Select } from '../ui';
import { Spinner } from '../campaigns/parts';
import { Field, Toggle, areaCls, fieldCls } from '../uploads/UploadKit';
import { useConfirm } from '../ticketing/kit';
import { day } from '../../../pages/Client/parts';

/** The rows of a CSV, TSV or Excel file. Google Ads saves its "Excel .csv" as UTF-16. */
const readTable = async (file) => {
    const buffer = await file.arrayBuffer();
    if (/\.xlsx$/i.test(file.name)) {
        const { readXlsx } = await import('../../../lib/xlsxRead');
        return readXlsx(buffer);
    }
    const [a, b] = new Uint8Array(buffer.slice(0, 2));
    const encoding = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8';
    return parseDelimited(adsTableText(new TextDecoder(encoding).decode(buffer)));
};

const NUMBERS = [['spend', 'Spent (₹)'], ['impressions', 'Times shown'], ['clicks', 'Clicks'], ['results', 'Results'], ['value', 'Sales from ads (₹)']];
const BLANK = { title: '', platform: 'meta', from: '', to: '', resultLabel: '', reach: '', note: '', link: '' };

const ReportSheet = ({ report, call, onClose, onDone, ask }) => {
    const [form, setForm] = useState(() => (report ? { ...BLANK, ...report, reach: report.reach || '' } : BLANK));
    const single = report?.rows.length === 1 ? report.rows[0] : null;
    const [mode, setMode] = useState(report ? (single ? 'type' : 'file') : 'file');
    const [rows, setRows] = useState(report?.rows || []);
    const [typed, setTyped] = useState(() => Object.fromEntries(NUMBERS.map(([k]) => [k, single?.[k] || ''])));
    const [problem, setProblem] = useState('');
    const [tell, setTell] = useState(!report);
    const [busy, setBusy] = useState(false);
    const field = (k, cls = fieldCls) => ({ className: cls, value: form[k], onChange: (e) => setForm(f => ({ ...f, [k]: e.target.value })) });
    const read = async (file) => {
        if (!file) return;
        setProblem('');
        try {
            const table = await readTable(file);
            const r = readAdsTable(table);
            if (r.error) { setProblem(r.error); return; }
            setRows(r.rows);
            const type = String(r.resultType || '').replace(/^actions:|offsite_conversion\.fb_pixel_|onsite_conversion\./g, '').replace(/_/g, ' ');
            // Only Google calls spend “Cost” and impressions “Impr.”
            const google = table.slice(0, 15).some(row => row.some(c => /^impr\.?$/i.test(String(c).trim())));
            setForm(f => ({ ...f, platform: google ? 'google' : f.platform, from: r.from || f.from, to: r.to || f.to, reach: r.reach || f.reach, resultLabel: f.resultLabel || (/^[a-z ]{3,40}$/i.test(type) ? type : '') }));
        } catch (err) {
            console.warn('[client-report]', err);
            setProblem('We couldn’t open this file. Export it as CSV or Excel (.xlsx) and try again.');
        }
    };
    const current = { ...form, reach: Number(form.reach) || 0, rows: mode === 'file' ? rows : [Object.fromEntries(NUMBERS.map(([k]) => [k, Number(String(typed[k]).replace(/,/g, '')) || 0]))] };
    const lines = explainAds(current);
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
        <Sheet open onClose={onClose} title={report ? 'Edit report' : 'New ads report'} size="lg" footer={<div className="space-y-3"><Toggle label="Email the client" hint="With the summary below" checked={tell} onChange={setTell} /><Button variant="primary" onClick={save} disabled={busy || !lines.length || !form.from || !form.to} className="h-12 w-full">{busy && <Spinner />} {report ? 'Save' : 'Add report'}</Button></div>}>
            <div className="space-y-5">
                <SegmentedTabs value={mode} onChange={setMode} items={[{ value: 'file', label: 'From a file' }, { value: 'type', label: 'Type the numbers' }]} />
                {mode === 'file' ? (
                    <div>
                        <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); read(e.dataTransfer.files?.[0]); }} className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-black/20 px-4 text-center dark:border-white/20">
                            <Upload size={20} className="text-gray-400" />
                            <span className="text-[14px] font-semibold">{rows.length ? `${rows.length} ${rows.length === 1 ? 'row' : 'rows'} read. Choose another file to replace them` : 'Export from Meta Ads Manager or Google Ads'}</span>
                            <span className="text-[13px] text-gray-500">CSV or Excel. Break it down by day to get the daily chart.</span>
                            <input type="file" accept=".csv,.tsv,.txt,.xlsx" className="sr-only" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                        {problem && <p role="alert" className="mt-2 text-[13px] font-semibold text-red-700 dark:text-red-300">{problem}</p>}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3">{NUMBERS.map(([k, label]) => <Field key={k} label={label} optional={k !== 'spend'}><input inputMode="decimal" className={fieldCls} value={typed[k]} onChange={(e) => setTyped(t => ({ ...t, [k]: e.target.value }))} /></Field>)}</div>
                )}
                <div className="grid grid-cols-2 gap-3">
                    <Field label="From"><ThemedDate type="date" {...field('from')} /></Field>
                    <Field label="To"><ThemedDate type="date" {...field('to')} /></Field>
                    <div><p className="mb-1 text-[12px] font-bold text-gray-500">Where they ran</p><Select label="Where the ads ran" value={form.platform} onChange={(v) => setForm(f => ({ ...f, platform: v }))} options={Object.entries(AD_PLATFORMS).map(([value, label]) => ({ value, label }))} className="w-full" /></div>
                    <Field label="People reached" optional><input inputMode="numeric" {...field('reach')} /></Field>
                </div>
                <Field label="What a result is" optional hint="Such as purchases, leads or messages"><input maxLength={40} {...field('resultLabel')} /></Field>
                <Field label="Title" optional><input maxLength={160} placeholder={`${AD_PLATFORMS[form.platform]} ads`} {...field('title')} /></Field>
                <Field label="Your note" optional hint="What worked, and what you’ll do next"><textarea rows={4} {...field('note', areaCls)} /></Field>
                <Field label="Link to the full report" optional><input placeholder="https://" inputMode="url" {...field('link')} /></Field>
                {lines.length > 0 && <div className="rounded-xl bg-black/[0.03] p-4 dark:bg-white/[0.04]"><p className="text-[13px] font-bold">What the client reads</p><ul className="mt-1.5 space-y-1 text-[14px]">{lines.map(l => <li key={l}>{l}</li>)}</ul></div>}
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
            {reports.length === 0 ? <Card><EmptyState icon={BarChart3} title="No ad reports yet" description="Upload an export from Meta or Google, or type the numbers. The client reads it in plain words." action={add} /></Card> : (
                <>
                    <div className="flex justify-end">{add}</div>
                    <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                        {reports.map(r => (
                            <button key={r.id} type="button" onClick={() => setEditing(r)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{r.title}</span><span className="block text-[13px] text-gray-500 dark:text-zinc-400">{day(r.from)} to {day(r.to)}</span></span>
                                <Badge tone="blue">{AD_PLATFORMS[r.platform]}</Badge>
                                <span className="text-[15px] font-bold tabular-nums">{rupees(adTotals(r).spend)}</span>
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
