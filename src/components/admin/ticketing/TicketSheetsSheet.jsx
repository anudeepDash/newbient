import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Plus from 'lucide-react/dist/esm/icons/plus';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import Copy from 'lucide-react/dist/esm/icons/copy';
import Send from 'lucide-react/dist/esm/icons/send';
import Download from 'lucide-react/dist/esm/icons/download';
import Ban from 'lucide-react/dist/esm/icons/ban';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import MoreHorizontal from 'lucide-react/dist/esm/icons/ellipsis';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import TableIcon from 'lucide-react/dist/esm/icons/table-2';
import Sheet from '../Sheet';
import { Badge, Button, EmptyState, Menu, MenuItem, Select } from '../ui';
import { Field, fieldCls } from '../uploads/UploadKit';
import { useConfirm } from './kit';
import { formatDateTime } from './format';
import { passesPost } from '../../../lib/passesApi';
import { copyToClipboard } from '../../../lib/clipboard';
import { downloadCsv, fileDate } from '../../../lib/xlsx';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';

/*
 * Ticket sheets: tickets made up front for the team's POCs to hand out. No form,
 * no sending: making a sheet downloads it at once, one line per QR link.
 * Each row is a name (a company, a POC, anything; it goes on every ticket in
 * the row), a category, how many tickets and how many go on each QR (10 at 4
 * per QR: 3 QRs of 4, 4 and 2). Each link opens straight to its QR code.
 * Server: api/_lib/ticketSheets.js.
 *
 * Used in Ticket sales (an event: categories are the sale's ticket types) and
 * in Campaigns (categories are the campaign's, and any other can be typed).
 *
 * props: open, onClose, eventId | campaignId, label (shown as the subtitle),
 *        categories: [{ id?, name, admits? }], freeCategory (campaigns: type any category)
 */

const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);
const newRow = (category = '', perQr = '1') => ({ key: Math.random().toString(36).slice(2), name: '', category, count: '', perQr });
const perQrOf = (r) => Math.max(1, Math.floor(Number(r.perQr)) || 1);
const qrsOf = (r) => Math.ceil((Math.floor(Number(r.count)) || 0) / perQrOf(r));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The sheet as a spreadsheet: one line per QR link. */
const downloadSheet = (sheet) => downloadCsv({
    filename: `tickets_${(sheet.title || 'sheet').replace(/[^\w]+/g, '-').toLowerCase()}_${fileDate()}`,
    columns: [
        { header: 'Name', key: 'name' }, { header: 'Category', key: 'category' }, { header: 'QR', key: 'n' },
        { header: 'Tickets on this QR', key: 'tickets' }, { header: 'Link', key: 'url' }, { header: 'Code', key: 'ref' }, { header: 'Status', key: 'status' },
    ],
    rows: sheet.rows.flatMap(r => r.tickets.map((t, i) => ({
        name: r.name, category: r.category, n: `${i + 1} of ${r.tickets.length}`, tickets: t.count || 1, url: t.url, ref: t.code || t.ref,
        status: t.status === 'checked_in' ? 'Scanned' : t.status === 'revoked' ? 'Cancelled' : 'Not used yet',
    }))),
});

const rowText = (sheet, row) => [
    `${row.name} · ${row.category} · ${plural(row.count, 'ticket')}`,
    sheet.title,
    '',
    ...row.tickets.filter(t => t.status !== 'revoked').map((t, i) => `${i + 1}. ${t.url}${(t.count || 1) > 1 ? ` (${t.count} tickets)` : ''}`),
    '',
    'Each link opens a QR code for the gate.',
].join('\n');

const usedOf = (tickets) => tickets.filter(t => t.status === 'checked_in').length;
const cancelledOf = (tickets) => tickets.filter(t => t.status === 'revoked').length;

// ── a new sheet ─────────────────────────────────────────────────────────────

const NewSheetForm = ({ eventId, campaignId, label, categories, freeCategory, onCreated, onBack, canGoBack }) => {
    const firstCat = freeCategory ? '' : (categories[0]?.id || '');
    const [title, setTitle] = useState('');
    const [total, setTotal] = useState('');
    const [rows, setRows] = useState(() => [newRow(firstCat)]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [full, setFull] = useState(false); // the event's ticket sale has no room for them

    const catOf = (row) => (freeCategory
        ? categories.find(c => c.name.toLowerCase() === row.category.trim().toLowerCase()) || null
        : categories.find(c => c.id === row.category) || null);
    const admitsOf = (row) => Math.max(1, Number(catOf(row)?.admits) || 1);

    const filled = rows.filter(r => r.name.trim() || Number(r.count) > 0);
    const tickets = filled.reduce((a, r) => a + (Math.floor(Number(r.count)) || 0), 0);
    const qrs = filled.reduce((a, r) => a + qrsOf(r), 0);
    const people = filled.reduce((a, r) => a + (Math.floor(Number(r.count)) || 0) * admitsOf(r), 0);
    const totalNum = Math.floor(Number(total)) || 0;
    const mismatch = totalNum > 0 && people !== totalNum;

    const set = (key, patch) => { setRows(list => list.map(r => (r.key === key ? { ...r, ...patch } : r))); setError(''); };

    const problem = (() => {
        if (!filled.length) return 'Add a row: a name, a category and how many tickets.';
        for (const [i, r] of filled.entries()) {
            if (r.name.trim().length < 2) return `Row ${i + 1}: add the name for these tickets.`;
            if (!freeCategory && !catOf(r)) return `Row ${i + 1}: pick a ticket type.`;
            if (freeCategory && !r.category.trim()) return `Row ${i + 1}: add a category, like VIP or GA.`;
            if (!(Math.floor(Number(r.count)) >= 1)) return `Row ${i + 1}: how many tickets?`;
            const per = Math.floor(Number(r.perQr));
            if (!(per >= 1 && per <= 50)) return `Row ${i + 1}: tickets per QR is 1 to 50.`;
        }
        if (qrs > 1000) return `That's ${qrs} QR codes. One sheet makes up to 1000; put more tickets on each QR.`;
        if (mismatch) return `The rows add up to ${people} ${people === 1 ? 'person' : 'people'}; the total says ${totalNum}.`;
        return '';
    })();

    const submit = async (allowOver = false) => {
        if (busy) return;
        if (problem) { setError(problem); return; }
        setBusy(true);
        setError('');
        const res = await passesPost('sheet-create', {
            ...(campaignId ? { campaignId } : { eventId }),
            title: title.trim(),
            total: totalNum || undefined,
            allowOver,
            rows: filled.map(r => ({
                name: r.name.trim(),
                count: Math.floor(Number(r.count)),
                perQr: perQrOf(r),
                ...(freeCategory ? { category: r.category.trim(), tierId: catOf(r)?.id || undefined } : { tierId: r.category, category: catOf(r)?.name }),
            })),
        }, { timeoutMs: 60000 });
        setBusy(false);
        setFull(res.code === 'SOLD_OUT');
        if (!res.ok) { setError(res.error || "Couldn't make the tickets."); return; }
        toast(`${plural(res.data.ticketCount, 'ticket')} on ${plural(res.data.qrCount, 'QR code')}. The sheet is downloading.`);
        onCreated(res.data.sheetId);
    };

    const catOptions = categories.map(c => ({ value: c.id, label: `${c.name}${Number(c.admits) > 1 ? ` · admits ${c.admits}` : ''}` }));

    return {
        body: (
            <div className="space-y-5">
                {canGoBack && (
                    <Button variant="ghost" className="-ml-2 h-10" onClick={onBack} disabled={busy}><ArrowLeft size={15} /> All sheets</Button>
                )}
                <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
                    <Field label="Sheet name" optional hint={`Shown on the sheet and in the copied text. Leave it empty for “${label}”.`}>
                        <input className={fieldCls} value={title} onChange={e => setTitle(e.target.value)} placeholder={label} maxLength={120} />
                    </Field>
                    <Field label="Total people" optional hint="The rows must add up to it.">
                        <input className={fieldCls} type="number" inputMode="numeric" min="1" value={total} onChange={e => { setTotal(e.target.value); setError(''); }} placeholder="e.g. 100" />
                    </Field>
                </div>

                <div className="space-y-2">
                    <p className="text-[12px] font-bold text-gray-500">Who gets how many</p>
                    {rows.map((r, i) => (
                        <div key={r.key} className="grid grid-cols-[1fr_1fr_40px] items-end gap-2 rounded-2xl border border-black/[0.06] p-2.5 dark:border-white/[0.08] sm:grid-cols-[1.3fr_1fr_76px_76px_40px]">
                            <input className={cn(fieldCls, 'col-span-3 sm:col-span-1')} value={r.name} onChange={e => set(r.key, { name: e.target.value })} placeholder={i === 0 ? 'Name on the tickets, e.g. Red Bull' : 'Name on the tickets'} maxLength={120} aria-label={`Row ${i + 1} name`} />
                            {freeCategory ? (
                                <>
                                    <input className={cn(fieldCls, 'col-span-3 sm:col-span-1')} value={r.category} onChange={e => set(r.key, { category: e.target.value })} placeholder="Category, e.g. VIP" maxLength={60} list="ticket-sheet-categories" aria-label={`Row ${i + 1} category`} />
                                </>
                            ) : (
                                <Select value={r.category} onChange={v => set(r.key, { category: v })} options={catOptions} label={`Row ${i + 1} ticket type`} className="col-span-3 w-full sm:col-span-1 [&_select]:h-12" />
                            )}
                            <label className="block min-w-0">
                                <span className="mb-1 block text-[11px] font-bold text-gray-500">Tickets</span>
                                <input className={cn(fieldCls, 'px-2.5 tabular-nums')} type="number" inputMode="numeric" min="1" value={r.count} onChange={e => set(r.key, { count: e.target.value })} placeholder="0" aria-label={`Row ${i + 1} tickets`} />
                            </label>
                            <label className="block min-w-0">
                                <span className="mb-1 block text-[11px] font-bold text-gray-500">Per QR</span>
                                <input className={cn(fieldCls, 'px-2.5 tabular-nums')} type="number" inputMode="numeric" min="1" max="50" value={r.perQr} onChange={e => set(r.key, { perQr: e.target.value })} placeholder="1" aria-label={`Row ${i + 1} tickets per QR`} />
                            </label>
                            <Button variant="ghost" className="h-12 w-10 px-0" onClick={() => setRows(list => (list.length > 1 ? list.filter(x => x.key !== r.key) : [newRow(firstCat)]))} aria-label={`Remove row ${i + 1}`} disabled={busy}><Trash2 size={15} /></Button>
                        </div>
                    ))}
                    {freeCategory && <datalist id="ticket-sheet-categories">{categories.map(c => <option key={c.name} value={c.name} />)}</datalist>}
                    <Button variant="secondary" className="h-11 w-full" onClick={() => setRows(list => [...list, newRow(list[list.length - 1]?.category ?? firstCat, list[list.length - 1]?.perQr || '1')])} disabled={busy || rows.length >= 100}><Plus size={15} /> Add a row</Button>
                </div>

                <div className={cn('flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-[13px] font-semibold', mismatch ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-black/[0.03] text-gray-700 dark:bg-white/[0.04] dark:text-zinc-300')}>
                    <span>{plural(tickets, 'ticket')} on {plural(qrs, 'QR code')} · {plural(people, 'person', 'people')}</span>
                    {totalNum > 0 && <span>{mismatch ? `${totalNum - people > 0 ? `${totalNum - people} left to assign` : `${people - totalNum} over the total`}` : 'Matches the total'}</span>}
                </div>
                <p className="text-[12px] leading-relaxed text-gray-500 dark:text-zinc-400">
                    Each QR gets its own link that opens straight to the QR code, good for the tickets on it. The sheet downloads as soon as they're made, one line per QR. Nothing is sent to anyone, and these tickets don't count against the sale's capacity.
                </p>
                {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[13px] font-semibold text-red-600 dark:text-red-300">{error}</p>}
                {error && full && <Button variant="secondary" className="h-11 w-full" disabled={busy} onClick={() => submit(true)}>Make them anyway, over the limit</Button>}
            </div>
        ),
        footer: <Button variant="accent" className="h-12 w-full" onClick={() => submit()} disabled={busy || !tickets}>{busy ? 'Making tickets…' : qrs ? `Make ${plural(qrs, 'QR code')} and download` : 'Make tickets'}</Button>,
    };
};

// ── the sheets made so far ──────────────────────────────────────────────────

const SheetRow = ({ sheet, row, index, onCancelRow }) => {
    const [open, setOpen] = useState(false);
    const used = usedOf(row.tickets);
    const cancelled = cancelledOf(row.tickets);
    const live = row.tickets.length - cancelled;
    const copy = async () => {
        const ok = await copyToClipboard(rowText(sheet, row));
        toast(ok ? `${plural(live, 'link')} copied for ${row.name}.` : 'Select the links and copy them by hand.', ok ? 'success' : 'error');
    };
    return (
        <li className="px-3 py-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[14px] font-bold">{row.name}</span>
                        <Badge tone="violet">{row.category}</Badge>
                        {Number(row.admits) > 1 && <Badge tone="gray">admits {row.admits}</Badge>}
                    </div>
                    <p className="mt-0.5 text-[12px] text-gray-500 dark:text-zinc-400">
                        {plural(row.count, 'ticket')} on {plural(row.tickets.length, 'QR')}
                        {Number(row.perQr) > 1 ? ` · ${row.perQr} per QR` : ''}
                        {used ? ` · ${used} scanned` : ''}
                        {cancelled ? ` · ${cancelled} cancelled` : ''}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="secondary" className="h-10 flex-1 sm:flex-none" onClick={copy} disabled={!live}><Copy size={14} /> Copy links</Button>
                    <Button as="a" href={`https://wa.me/?text=${encodeURIComponent(rowText(sheet, row))}`} target="_blank" rel="noopener noreferrer" variant="secondary" className="h-10 w-10 px-0" aria-label={`Share ${row.name}'s links on WhatsApp`}><Send size={14} /></Button>
                    <Button variant="ghost" className="h-10 w-10 px-0" onClick={() => setOpen(v => !v)} aria-label={open ? 'Hide links' : 'Show links'} aria-expanded={open}><ChevronDown size={16} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} /></Button>
                    {!sheet.cancelledAt && live > used && (
                        <Menu title="Row actions" trigger={({ toggle }) => <Button variant="ghost" onClick={toggle} className="h-10 w-10 px-0" aria-label={`More for ${row.name}`}><MoreHorizontal size={16} /></Button>}>
                            <MenuItem icon={Ban} danger onClick={() => onCancelRow(index)}>Cancel unused tickets</MenuItem>
                        </Menu>
                    )}
                </div>
            </div>
            {open && (
                <ol className="mt-2 divide-y divide-black/[0.05] rounded-xl border border-black/[0.06] dark:divide-white/[0.05] dark:border-white/[0.08]">
                    {row.tickets.map((t, i) => (
                        <li key={t.ref} className="flex items-center gap-2 px-3 py-2 text-[12px]">
                            <span className="w-6 shrink-0 tabular-nums text-gray-400">{i + 1}</span>
                            <a href={t.url} target="_blank" rel="noopener noreferrer" className={cn('min-w-0 flex-1 truncate font-mono', t.status === 'revoked' ? 'text-gray-400 line-through' : 'text-gray-800 hover:underline dark:text-zinc-200')}>{t.url}</a>
                            {(t.count || 1) > 1 && <Badge tone="blue">{t.count} tickets</Badge>}
                            {t.status === 'checked_in' && <Badge tone="green">Scanned</Badge>}
                            {t.status === 'revoked' && <Badge tone="gray">Cancelled</Badge>}
                            <a href={t.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ticket ${i + 1}`} className="text-gray-400 hover:text-gray-700 dark:hover:text-white"><ExternalLink size={13} /></a>
                        </li>
                    ))}
                </ol>
            )}
        </li>
    );
};

const SheetCard = ({ sheet, highlight, onCancel }) => {
    const all = sheet.rows.flatMap(r => r.tickets);
    const used = usedOf(all);
    const cancelled = cancelledOf(all);
    return (
        <div className={cn('overflow-hidden rounded-2xl border', highlight ? 'border-emerald-500/40 bg-emerald-500/[0.03]' : 'border-black/[0.06] dark:border-white/[0.08]')}>
            <div className="flex items-start gap-3 border-b border-black/[0.05] px-4 py-3 dark:border-white/[0.06]">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[15px] font-bold">{sheet.title}</p>
                        {sheet.cancelledAt && <Badge tone="gray">Cancelled</Badge>}
                        {sheet.status === 'failed' && <Badge tone="red">Not finished</Badge>}
                    </div>
                    <p className="mt-0.5 text-[12px] text-gray-500 dark:text-zinc-400">
                        {plural(sheet.ticketCount, 'ticket')} on {plural(sheet.qrCount || all.length, 'QR')} · {plural(sheet.people, 'person', 'people')}{used ? ` · ${used} scanned` : ''}{cancelled ? ` · ${cancelled} cancelled` : ''}
                        {' · '}{formatDateTime(sheet.createdAt)}{sheet.createdBy ? ` · ${sheet.createdBy}` : ''}
                    </p>
                </div>
                <Button variant="secondary" className="h-10" onClick={() => downloadSheet(sheet)}><Download size={14} /><span className="hidden sm:inline"> Sheet</span></Button>
                {!sheet.cancelledAt && all.length - cancelled > used && (
                    <Menu title="Sheet actions" trigger={({ toggle }) => <Button variant="ghost" onClick={toggle} className="h-10 w-10 px-0" aria-label={`More for ${sheet.title}`}><MoreHorizontal size={16} /></Button>}>
                        <MenuItem icon={Ban} danger onClick={() => onCancel(sheet, null)}>Cancel every unused ticket</MenuItem>
                    </Menu>
                )}
            </div>
            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                {sheet.rows.map((r, i) => <SheetRow key={`${sheet.id}-${i}`} sheet={sheet} row={r} index={i} onCancelRow={(row) => onCancel(sheet, row)} />)}
            </ul>
        </div>
    );
};

const TicketSheetsSheet = ({ open, onClose, eventId = null, campaignId = null, label = 'Tickets', categories = [], freeCategory = false }) => {
    const [sheets, setSheets] = useState(null);
    const [error, setError] = useState('');
    const [making, setMaking] = useState(false);
    const [fresh, setFresh] = useState(null);
    const [ask, confirmSheet] = useConfirm();

    const load = useCallback(async () => {
        const res = await passesPost('sheet-list', campaignId ? { campaignId } : { eventId }, { timeoutMs: 30000 });
        if (!res.ok) { setError(res.error || "Couldn't load the sheets."); setSheets(s => s || []); return null; }
        setError('');
        setSheets(res.data.sheets || []);
        return res.data.sheets || [];
    }, [campaignId, eventId]);

    useEffect(() => {
        if (!open) return;
        setSheets(null); setFresh(null); setMaking(false);
        load().then(list => { if (list && !list.length) setMaking(true); });
    }, [open, load]);

    const cancel = (sheet, row) => {
        const r = row === null ? null : sheet.rows[row];
        ask({
            title: r ? `Cancel ${r.name}'s unused tickets?` : 'Cancel every unused ticket?',
            body: r
                ? `Their ${r.category} links stop working at the gate. Tickets already scanned stay as they are.`
                : `Every link on “${sheet.title}” that hasn't been scanned stops working at the gate. This can't be undone.`,
            confirmLabel: 'Cancel tickets',
            cancelLabel: 'Keep them',
            danger: true,
            busyLabel: 'Cancelling…',
            action: async () => {
                const res = await passesPost('sheet-cancel', { sheetId: sheet.id, ...(r ? { row } : {}) });
                if (!res.ok) throw new Error(res.error || "Couldn't cancel the tickets.");
                toast(`${res.data.cancelled} ticket${res.data.cancelled === 1 ? '' : 's'} cancelled.`);
                await load();
            },
        });
    };

    const form = NewSheetForm({
        eventId, campaignId, label, categories, freeCategory,
        canGoBack: Boolean(sheets?.length),
        onBack: () => setMaking(false),
        // Straight to the spreadsheet: one line per QR link.
        onCreated: async (id) => {
            const list = await load();
            const made = (list || []).find(s => s.id === id);
            if (made) downloadSheet(made);
            setFresh(id);
            setMaking(false);
        },
    });

    const totals = useMemo(() => {
        const all = (sheets || []).flatMap(s => s.rows.flatMap(r => r.tickets));
        return { qrs: all.length, used: usedOf(all) };
    }, [sheets]);

    return (
        <>
            <Sheet
                open={open}
                onClose={onClose}
                size="lg"
                title={making ? 'New ticket sheet' : 'Ticket sheets'}
                subtitle={making ? `${label} · tickets for your POCs to hand out` : `${label}${totals.qrs ? ` · ${plural(totals.qrs, 'QR')} made · ${totals.used} scanned` : ''}`}
                footer={making ? form.footer : (sheets !== null && (sheets.length || error) ? <Button variant="accent" className="h-12 w-full" onClick={() => setMaking(true)}><Plus size={15} /> New ticket sheet</Button> : null)}
            >
                {making ? form.body : sheets === null ? (
                    <p className="py-10 text-center text-[13px] text-gray-500">Loading sheets…</p>
                ) : (
                    <div className="space-y-4">
                        {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[13px] font-semibold text-red-600 dark:text-red-300">{error}</p>}
                        {!sheets.length && !error && (
                            <EmptyState icon={TableIcon} title="No ticket sheets yet" description="Make tickets in bulk for your POCs: a name, a category and a count per row. Each ticket gets a link straight to its QR."
                                action={<Button variant="accent" className="h-11" onClick={() => setMaking(true)}><Plus size={14} /> New ticket sheet</Button>} />
                        )}
                        {sheets.map(s => <SheetCard key={s.id} sheet={s} highlight={s.id === fresh} onCancel={cancel} />)}
                    </div>
                )}
            </Sheet>
            {confirmSheet}
        </>
    );
};

export default TicketSheetsSheet;
