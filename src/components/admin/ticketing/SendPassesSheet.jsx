import React, { useEffect, useMemo, useState } from 'react';
import QrCode from 'lucide-react/dist/esm/icons/qr-code';
import FileStack from 'lucide-react/dist/esm/icons/files';
import RotateCw from 'lucide-react/dist/esm/icons/rotate-cw';
import Send from 'lucide-react/dist/esm/icons/send';
import Upload from 'lucide-react/dist/esm/icons/upload';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import AlertTriangle from 'lucide-react/dist/esm/icons/alert-triangle';
import Sheet from '../Sheet';
import ThemedSelect from '../ThemedSelect';
import { Button, Badge, SegmentedTabs } from '../ui';
import { Field, fieldCls } from '../uploads/UploadKit';
import { Spinner } from '../campaigns/parts';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { passesPost } from '../../../lib/passesApi';
import { eventTiers } from '../../../lib/ticketing';
import { loadPdfjs, isPdfFile } from '../../../lib/pdfInspect';
import { allocatePages, groupSegments, matchPageTier, orderSegments, pageKey } from '../../../lib/ticketSegments';
import { useConfirm } from './kit';

/*
 * Ticketing → an event → Send passes: before the show, give every buyer a real ticket, one per
 * ticket type they bought, sorted by day and type (src/lib/ticketSegments.js).
 *
 *   Newbi QR passes  a QR pass per buyer per type, by email, WhatsApp and in the app.
 *   Ticket sheets    upload the partner's PDFs (e.g. District, one ticket a page). Each page is
 *                    read for its ticket type (or set the type for a whole file), pages already
 *                    sent are left out, and each buyer gets their pages as one PDF, attached to an
 *                    email and sent on WhatsApp. The earliest bookings get tickets first.
 *
 * The server (api/_lib/passes.js, order-passes-*) checks every buyer against the event's paid
 * orders and never sends the same pass twice.
 */

const BATCH = 10;
const PARALLEL = 3;

const toBase64 = (bytes) => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
};

/* Reads one PDF: each page's text, its key, and the ticket type it looks like. */
const readSheet = async (file, tiers) => {
    const pdfjs = await loadPdfjs();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p += 1) {
        const page = await doc.getPage(p);
        const text = (await page.getTextContent()).items.map(i => i.str).join(' ').replace(/\s+/g, ' ').trim();
        const tier = text ? matchPageTier(text, tiers) : null;
        pages.push({ n: p, key: text ? pageKey(text) : `${file.name}#${p}#${file.size}`, detected: tier?.id || null, hasText: Boolean(text) });
    }
    doc.destroy?.();
    return { id: `${file.name}-${file.size}-${file.lastModified}`, name: file.name, bytes, pages, fallback: '', force: '' };
};

const runLimited = async (items, limit, fn) => {
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) { const i = next++; await fn(items[i], i); }
    }));
};

const Stat = ({ label, value, tone }) => (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', tone === 'green' ? 'bg-emerald-500/10 text-emerald-700 dark:text-neon-green' : tone === 'amber' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-black/[0.05] text-gray-600 dark:bg-white/[0.07] dark:text-zinc-300')}>
        {value} {label}
    </span>
);

const SendPassesSheet = ({ open, onClose, event, orders = [] }) => {
    const addToast = useStore(s => s.addToast);
    const [ask, confirmSheet] = useConfirm();
    const [mode, setMode] = useState('qr');
    const [state, setState] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [pickedTypes, setPickedTypes] = useState(() => new Set());
    const [sheets, setSheets] = useState([]);
    const [reading, setReading] = useState(false);
    const [provider, setProvider] = useState('District');
    const [progress, setProgress] = useState(null); // { done, total, label }
    const [results, setResults] = useState(null);
    const [again, setAgain] = useState(() => new Set());
    const [againSearch, setAgainSearch] = useState('');

    const tiers = useMemo(() => (event ? eventTiers(event) : []), [event]);
    const segments = useMemo(() => orderSegments(orders, tiers), [orders, tiers]);
    const groups = useMemo(() => groupSegments(segments, tiers), [segments, tiers]);
    const tierName = (id) => tiers.find(t => t.id === id)?.name || segments.find(s => s.tierId === id)?.tierName || 'Ticket';

    const load = async () => {
        setLoadError('');
        const r = await passesPost('order-passes-state', { eventId: event.id });
        if (r.ok) setState(r.data); else setLoadError(r.error);
    };
    useEffect(() => {
        if (!open || !event?.id) return;
        setState(null); setResults(null); setProgress(null); setSheets([]); setMode('qr');
        load();
    }, [open, event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const passByRef = useMemo(() => new Map((state?.passes || []).map(p => [p.ref, p])), [state]);
    const hasQr = (s) => { const p = passByRef.get(s.ref); return Boolean(p?.segment && p.qr && !p.partner); };
    const hasPartner = (s) => Boolean(passByRef.get(s.ref)?.partner);
    const covered = (s) => hasQr(s) || hasPartner(s);

    // Every type where someone still has no ticket starts ticked.
    useEffect(() => {
        if (!state) return;
        setPickedTypes(new Set(groups.flatMap(d => d.types).filter(t => t.segments.some(s => !covered(s))).map(t => t.tierId)));
    }, [state, groups]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── QR passes ──
    const qrTargets = segments.filter(s => pickedTypes.has(s.tierId) && !covered(s));
    const qrTickets = qrTargets.reduce((n, s) => n + s.count, 0);

    const sendQr = async () => {
        const refs = qrTargets.map(s => s.ref);
        const out = { sent: 0, skipped: 0, failed: [] };
        setProgress({ done: 0, total: refs.length, label: 'Sending QR passes' });
        for (let i = 0; i < refs.length; i += BATCH) {
            const r = await passesPost('order-passes-qr', { eventId: event.id, refs: refs.slice(i, i + BATCH) }, { timeoutMs: 60000 });
            if (!r.ok) { out.failed.push(...refs.slice(i, i + BATCH).map(ref => ({ ref, error: r.error }))); continue; }
            r.data.results.forEach((x) => {
                if (x.outcome === 'failed') out.failed.push(x); else if (x.outcome === 'skipped') out.skipped += 1; else out.sent += 1;
            });
            setProgress({ done: Math.min(refs.length, i + BATCH), total: refs.length, label: 'Sending QR passes' });
        }
        setProgress(null);
        setResults(out);
        addToast(`${out.sent} QR ${out.sent === 1 ? 'pass' : 'passes'} sent${out.failed.length ? `, ${out.failed.length} failed` : ''}.`, out.failed.length ? 'warning' : 'success');
        load();
    };

    // ── send again: people who already have a QR pass or a partner ticket ──
    const sentSegments = segments.filter(covered);
    useEffect(() => { setAgain(new Set()); }, [state]);
    const aq = againSearch.trim().toLowerCase();
    const againList = aq ? sentSegments.filter(s => [s.order?.customerName, s.order?.customerEmail, s.order?.customerPhone, s.ref, s.tierName].some(v => String(v || '').toLowerCase().includes(aq))) : sentSegments;
    const toggleAgain = (ref) => setAgain(set => { const n = new Set(set); if (n.has(ref)) n.delete(ref); else n.add(ref); return n; });

    const sendAgain = async () => {
        const refs = [...again];
        const out = { sent: 0, skipped: 0, failed: [] };
        setProgress({ done: 0, total: refs.length, label: 'Sending tickets again' });
        for (let i = 0; i < refs.length; i += BATCH) {
            const r = await passesPost('order-passes-resend', { eventId: event.id, refs: refs.slice(i, i + BATCH) }, { timeoutMs: 90000 });
            if (!r.ok) { out.failed.push(...refs.slice(i, i + BATCH).map(ref => ({ ref, error: r.error }))); continue; }
            r.data.results.forEach((x) => {
                if (x.outcome === 'failed') out.failed.push(x); else if (x.outcome === 'skipped') out.skipped += 1; else out.sent += 1;
            });
            setProgress({ done: Math.min(refs.length, i + BATCH), total: refs.length, label: 'Sending tickets again' });
        }
        setProgress(null);
        setResults(out);
        addToast(`Sent again to ${out.sent} ${out.sent === 1 ? 'buyer' : 'buyers'}${out.failed.length ? `, ${out.failed.length} failed` : ''}.`, out.failed.length ? 'warning' : 'success');
        load();
    };
    const confirmAgain = () => ask({
        title: `Send ${again.size} ${again.size === 1 ? 'ticket' : 'tickets'} again?`,
        body: 'Each person gets the same ticket they already have (the QR pass, or the partner’s PDF) again, by email, WhatsApp and in the app. Nothing new is issued.',
        confirmLabel: 'Send again',
        action: sendAgain,
    });

    // ── ticket sheets ──
    const used = useMemo(() => new Set(state?.usedPages || []), [state]);
    const addFiles = async (files) => {
        const pdfs = [...files].filter(isPdfFile);
        if (!pdfs.length) { addToast('Pick PDF ticket sheets.', 'warning'); return; }
        setReading(true);
        try {
            const read = [];
            for (const f of pdfs) read.push(await readSheet(f, tiers));
            setSheets(list => [...list.filter(s => !read.some(r => r.id === s.id)), ...read]);
        } catch (err) {
            console.error(err);
            addToast('One of those PDFs couldn’t be read. Is it password protected?', 'error');
        } finally {
            setReading(false);
        }
    };
    const patchSheet = (id, patch) => setSheets(list => list.map(s => (s.id === id ? { ...s, ...patch } : s)));

    // Every usable page with its ticket type: the file's forced type, else what was read on it, else the file's fallback.
    const pages = useMemo(() => {
        const seen = new Set();
        return sheets.flatMap(sh => sh.pages.map((p) => {
            const tierId = sh.force || p.detected || sh.fallback || '';
            const dup = seen.has(p.key);
            seen.add(p.key);
            return { id: `${sh.id}::${p.n}`, sheet: sh.id, n: p.n, key: p.key, tierId, used: used.has(p.key), dup };
        }));
    }, [sheets, used]);
    const usable = pages.filter(p => p.tierId && !p.used && !p.dup);
    const plan = useMemo(() => allocatePages(segments, usable, { done: new Set(segments.filter(covered).map(s => s.ref)) }), [segments, usable, state]); // eslint-disable-line react-hooks/exhaustive-deps
    const pageById = useMemo(() => new Map(pages.map(p => [p.id, p])), [pages]);
    const sheetById = useMemo(() => new Map(sheets.map(s => [s.id, s])), [sheets]);

    const buildPdf = async (pageIds) => {
        const { PDFDocument } = await import('pdf-lib');
        const out = await PDFDocument.create();
        const cache = new Map();
        for (const id of pageIds) {
            const p = pageById.get(id);
            const sh = sheetById.get(p.sheet);
            if (!cache.has(sh.id)) cache.set(sh.id, await PDFDocument.load(sh.bytes, { ignoreEncryption: true }));
            const [copy] = await out.copyPages(cache.get(sh.id), [p.n - 1]);
            out.addPage(copy);
        }
        return out.save();
    };

    const sendSheets = async () => {
        const give = plan.give;
        const out = { sent: 0, skipped: 0, failed: [] };
        const ready = [];
        setProgress({ done: 0, total: give.length, label: 'Preparing each buyer’s PDF' });
        let done = 0;
        await runLimited(give, PARALLEL, async (g) => {
            const s = g.segment;
            try {
                const bytes = await buildPdf(g.pages);
                const safe = `${event.title || 'tickets'}-${s.tierName}`.replace(/[^\w-]+/g, '-').slice(0, 60);
                const up = await passesPost('order-upload-pdf', { eventId: event.id, ref: s.ref, data: toBase64(bytes), filename: `${safe}-${s.ref}.pdf` }, { timeoutMs: 60000 });
                if (!up.ok) throw new Error(up.error);
                ready.push({ ref: s.ref, storagePath: up.data.storagePath, filename: up.data.filename, size: up.data.size, provider, pageKeys: g.pages.map(id => pageById.get(id).key) });
            } catch (err) {
                out.failed.push({ ref: s.ref, error: err.message || 'Upload failed' });
            }
            done += 1;
            setProgress({ done, total: give.length, label: 'Preparing each buyer’s PDF' });
        });
        setProgress({ done: 0, total: ready.length, label: 'Sending by email and WhatsApp' });
        for (let i = 0; i < ready.length; i += BATCH) {
            const r = await passesPost('order-passes-sheet', { eventId: event.id, rows: ready.slice(i, i + BATCH) }, { timeoutMs: 90000 });
            if (!r.ok) { out.failed.push(...ready.slice(i, i + BATCH).map(x => ({ ref: x.ref, error: r.error }))); continue; }
            r.data.results.forEach((x) => {
                if (x.outcome === 'failed') out.failed.push(x); else if (x.outcome === 'skipped') out.skipped += 1; else out.sent += 1;
            });
            setProgress({ done: Math.min(ready.length, i + BATCH), total: ready.length, label: 'Sending by email and WhatsApp' });
        }
        setProgress(null);
        setResults(out);
        addToast(`Tickets sent to ${out.sent} ${out.sent === 1 ? 'buyer' : 'buyers'}${out.failed.length ? `, ${out.failed.length} failed` : ''}.`, out.failed.length ? 'warning' : 'success');
        load();
    };

    const nameOf = (s) => s.order?.customerName || s.order?.customerEmail || s.ref;
    const busy = Boolean(progress);
    const confirmQr = () => ask({
        title: `Send ${qrTargets.length} QR ${qrTargets.length === 1 ? 'pass' : 'passes'}?`,
        body: `${qrTickets} ${qrTickets === 1 ? 'ticket' : 'tickets'} for ${new Set(qrTargets.map(s => s.orderId)).size} buyers, one pass per ticket type, by email, WhatsApp and in the app. A confirmation they already have becomes that QR pass.`,
        confirmLabel: 'Send passes',
        action: sendQr,
    });
    const confirmSheets = () => ask({
        title: `Send tickets to ${plan.give.length} ${plan.give.length === 1 ? 'buyer' : 'buyers'}?`,
        body: `${plan.give.reduce((n, g) => n + g.pages.length, 0)} pages from your sheets go out, each buyer’s as one PDF, attached to an email and on WhatsApp. Pages that go out are remembered, so they’re never sent twice.`,
        confirmLabel: 'Send tickets',
        action: sendSheets,
    });

    const footer = (
        <div className="flex w-full flex-wrap items-center gap-2">
            {progress ? (
                <div className="mr-auto min-w-[200px] flex-1">
                    <p className="text-[12px] font-semibold text-gray-600 dark:text-zinc-300">{progress.label} · {progress.done}/{progress.total}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
                        <div className="h-full bg-emerald-500 transition-[width]" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
                    </div>
                </div>
            ) : <span className="mr-auto" />}
            {mode === 'again'
                ? <Button variant="accent" className="h-11" onClick={confirmAgain} disabled={!state || busy || !again.size}>{busy ? <Spinner /> : <RotateCw size={14} />} {again.size ? `Send ${again.size} again` : 'Send again'}</Button>
                : mode === 'qr'
                ? <Button variant="accent" className="h-11" onClick={confirmQr} disabled={!state || busy || !qrTargets.length}>{busy ? <Spinner /> : <QrCode size={14} />} {qrTargets.length ? `Send ${qrTargets.length} QR ${qrTargets.length === 1 ? 'pass' : 'passes'}` : 'Send QR passes'}</Button>
                : <Button variant="accent" className="h-11" onClick={confirmSheets} disabled={!state || busy || !plan.give.length}>{busy ? <Spinner /> : <Send size={14} />} {plan.give.length ? `Send to ${plan.give.length} ${plan.give.length === 1 ? 'buyer' : 'buyers'}` : 'Send tickets'}</Button>}
        </div>
    );

    const qrHave = segments.filter(hasQr).length;
    const partnerHave = segments.filter(hasPartner).length;

    return (
        <Sheet open={open} onClose={busy ? () => {} : onClose} title="Send passes" subtitle={event ? `${event.title} · ${segments.length} ${segments.length === 1 ? 'ticket type bought' : 'ticket types bought'} across ${new Set(segments.map(s => s.orderId)).size} paid orders` : ''} footer={footer} size="lg">
            {!state && !loadError && <div className="flex justify-center py-16"><Spinner /></div>}
            {loadError && <p className="rounded-2xl bg-red-500/[0.06] p-4 text-[14px] text-red-700 dark:text-red-300">{loadError}</p>}
            {state && (
                <div className="space-y-5">
                    <div className="flex flex-wrap gap-1.5">
                        <Stat value={segments.length - qrHave - partnerHave} label="still on a confirmation" tone={segments.length - qrHave - partnerHave ? 'amber' : undefined} />
                        <Stat value={qrHave} label="have a QR pass" tone="green" />
                        <Stat value={partnerHave} label="have a partner ticket" tone="green" />
                    </div>

                    <SegmentedTabs value={mode} onChange={(v) => !busy && setMode(v)} items={[{ value: 'qr', label: 'Newbi QR passes', icon: QrCode }, { value: 'sheets', label: 'Ticket sheets', icon: FileStack }, { value: 'again', label: 'Send again', icon: RotateCw }]} />

                    {segments.length === 0 && <p className="rounded-2xl bg-black/[0.03] px-4 py-3 text-[13px] text-gray-500 dark:bg-white/[0.04]">No paid orders yet.</p>}

                    {mode === 'qr' && segments.length > 0 && (
                        <div className="space-y-4">
                            <p className="text-[13px] text-gray-500">Each buyer gets one QR pass per ticket type they bought, for its day. A ticket for every day gets in once a day. Tick the types to send.</p>
                            {groups.map(d => (
                                <section key={d.day.key} className="space-y-2">
                                    <p className="text-[12px] font-black uppercase tracking-widest text-gray-500">{d.day.label}</p>
                                    <div className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                                        {d.types.map((t) => {
                                            const left = t.segments.filter(s => !covered(s));
                                            return (
                                                <label key={t.tierId} className="flex min-h-[52px] cursor-pointer items-center gap-3 px-3 py-2">
                                                    <input type="checkbox" className="h-4 w-4 accent-emerald-500" disabled={!left.length || busy} checked={pickedTypes.has(t.tierId) && left.length > 0}
                                                        onChange={(e) => setPickedTypes(set => { const n = new Set(set); if (e.target.checked) n.add(t.tierId); else n.delete(t.tierId); return n; })} />
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-[14px] font-semibold">{t.tierName}</span>
                                                        <span className="block text-[12px] text-gray-500">{t.segments.length} {t.segments.length === 1 ? 'buyer' : 'buyers'} · {t.tickets} {t.tickets === 1 ? 'ticket' : 'tickets'}</span>
                                                    </span>
                                                    {left.length ? <Badge tone="amber">{left.length} to send</Badge> : <Badge tone="green">All sent</Badge>}
                                                </label>
                                            );
                                        })}
                                    </div>
                                </section>
                            ))}
                        </div>
                    )}

                    {mode === 'sheets' && segments.length > 0 && (
                        <div className="space-y-4">
                            <p className="text-[13px] text-gray-500">Upload the partner’s ticket PDFs, one ticket a page. Each page is matched to a ticket type by what’s printed on it; set the type for a file when it can’t be read. The earliest bookings get tickets first, and each buyer gets theirs as one PDF.</p>
                            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                                <Field label="Ticketing partner" hint="Shown to buyers: “your tickets from District”">
                                    <input className={fieldCls} value={provider} maxLength={60} onChange={(e) => setProvider(e.target.value)} placeholder="District" />
                                </Field>
                                <Button as="label" variant="secondary" className="h-11 cursor-pointer self-end">
                                    {reading ? <Spinner /> : <Upload size={14} />} {reading ? 'Reading…' : 'Add ticket sheets'}
                                    <input type="file" accept="application/pdf,.pdf" multiple className="hidden" disabled={reading || busy} onChange={(e) => { const f = e.target.files; if (f?.length) addFiles(f); e.target.value = ''; }} />
                                </Button>
                            </div>

                            {sheets.map((sh) => {
                                const mine = pages.filter(p => p.sheet === sh.id);
                                const unread = sh.pages.filter(p => !p.detected).length;
                                const byType = new Map();
                                mine.forEach(p => { if (p.tierId) byType.set(p.tierId, (byType.get(p.tierId) || 0) + 1); });
                                const usedHere = mine.filter(p => p.used).length;
                                return (
                                    <div key={sh.id} className="space-y-2 rounded-2xl border border-black/[0.06] p-3 dark:border-white/[0.08]">
                                        <div className="flex items-center gap-2">
                                            <FileStack size={16} className="shrink-0 text-gray-400" />
                                            <p className="min-w-0 flex-1 truncate text-[14px] font-semibold">{sh.name}</p>
                                            <span className="text-[12px] text-gray-500">{sh.pages.length} pages</span>
                                            <button type="button" aria-label={`Remove ${sh.name}`} onClick={() => setSheets(l => l.filter(x => x.id !== sh.id))} disabled={busy} className="flex h-10 w-10 items-center justify-center rounded-xl text-gray-400 hover:text-red-500"><Trash2 size={15} /></button>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {[...byType.entries()].map(([id, n]) => <Stat key={id} value={n} label={tierName(id)} />)}
                                            {usedHere > 0 && <Stat value={usedHere} label="already sent, left out" tone="amber" />}
                                        </div>
                                        <div className="grid gap-2 sm:grid-cols-2">
                                            <Field label="Every page in this file is" optional>
                                                <ThemedSelect className={fieldCls} value={sh.force} onChange={(e) => patchSheet(sh.id, { force: e.target.value })}>
                                                    <option value="">Read from each page</option>
                                                    {tiers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                                </ThemedSelect>
                                            </Field>
                                            {!sh.force && unread > 0 && (
                                                <Field label={`${unread} ${unread === 1 ? 'page' : 'pages'} couldn’t be read, they’re`}>
                                                    <ThemedSelect className={fieldCls} value={sh.fallback} onChange={(e) => patchSheet(sh.id, { fallback: e.target.value })}>
                                                        <option value="">Left out</option>
                                                        {tiers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                                    </ThemedSelect>
                                                </Field>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            {sheets.length > 0 && (
                                <div className="space-y-2">
                                    <p className="text-[13px] font-bold">Who gets what</p>
                                    <div className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                                        {groups.flatMap(d => d.types).map((t) => {
                                            const gets = plan.give.filter(g => g.segment.tierId === t.tierId);
                                            const waiting = t.segments.filter(s => !covered(s));
                                            if (!waiting.length && !plan.spare[t.tierId]) return null;
                                            return (
                                                <div key={t.tierId} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                                                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{t.tierName}</span>
                                                    <Stat value={gets.length} label={gets.length === 1 ? 'buyer gets tickets' : 'buyers get tickets'} tone={gets.length ? 'green' : undefined} />
                                                    {plan.short[t.tierId] > 0 && <Stat value={plan.short[t.tierId]} label={plan.short[t.tierId] === 1 ? 'more page needed' : 'more pages needed'} tone="amber" />}
                                                    {plan.spare[t.tierId] > 0 && <Stat value={plan.spare[t.tierId]} label={plan.spare[t.tierId] === 1 ? 'page spare' : 'pages spare'} />}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    {Object.keys(plan.short).length > 0 && (
                                        <p className="flex gap-2 text-[12px] text-amber-700 dark:text-amber-300"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> Some buyers wait for more pages. Send these now and add the rest later: nobody gets a page twice.</p>
                                    )}
                                    {plan.give.length > 0 && (
                                        <details className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
                                            <summary className="flex min-h-[44px] cursor-pointer list-none items-center px-3 text-[13px] font-bold [&::-webkit-details-marker]:hidden">See each buyer ({plan.give.length})</summary>
                                            <ul className="max-h-[280px] divide-y divide-black/[0.05] overflow-y-auto dark:divide-white/[0.06]">
                                                {plan.give.map(g => (
                                                    <li key={g.segment.ref} className="flex items-center gap-2 px-3 py-2 text-[13px]">
                                                        <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(g.segment)}</span>
                                                        <span className="truncate text-gray-500">{g.segment.tierName}</span>
                                                        <Badge tone="gray">{g.pages.length} {g.pages.length === 1 ? 'page' : 'pages'}</Badge>
                                                    </li>
                                                ))}
                                            </ul>
                                        </details>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {mode === 'again' && (
                        <div className="space-y-3">
                            <p className="text-[13px] text-gray-500">Send people the ticket they already have, again: if they lost the message, changed phones or the email didn’t arrive. Nothing new is issued.</p>
                            {sentSegments.length === 0 ? (
                                <p className="rounded-2xl bg-black/[0.03] px-4 py-3 text-[13px] text-gray-500 dark:bg-white/[0.04]">Nobody has a QR pass or a partner ticket yet.</p>
                            ) : (
                                <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
                                    <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] p-2 dark:border-white/[0.08]">
                                        <input className={cn(fieldCls, 'min-w-[180px] flex-1')} value={againSearch} onChange={(e) => setAgainSearch(e.target.value)} placeholder="Search name, phone, email or pass code" aria-label="Search people" />
                                        <Button variant="ghost" size="sm" className="h-10" onClick={() => setAgain(set => (againList.every(x => set.has(x.ref)) ? new Set([...set].filter(r => !againList.some(x => x.ref === r))) : new Set([...set, ...againList.map(x => x.ref)])))}>
                                            {againList.length && againList.every(x => again.has(x.ref)) ? 'Untick these' : `Tick ${againList.length === sentSegments.length ? 'all' : 'these'} (${againList.length})`}
                                        </Button>
                                    </div>
                                    <ul className="max-h-[360px] divide-y divide-black/[0.05] overflow-y-auto dark:divide-white/[0.06]">
                                        {againList.map((sg) => {
                                            const p = passByRef.get(sg.ref);
                                            return (
                                                <li key={sg.ref}>
                                                    <label className="flex min-h-[52px] cursor-pointer items-center gap-3 px-3 py-2">
                                                        <input type="checkbox" className="h-4 w-4 shrink-0 accent-emerald-500" checked={again.has(sg.ref)} onChange={() => toggleAgain(sg.ref)} disabled={busy} />
                                                        <span className="min-w-0 flex-1">
                                                            <span className="block truncate text-[14px] font-semibold">{nameOf(sg)}</span>
                                                            <span className="block truncate text-[12px] text-gray-500">{sg.tierName} · {sg.ref}</span>
                                                        </span>
                                                        <Badge tone={p?.partner ? 'gray' : 'green'}>{p?.partner ? (p.partner.provider || 'Partner ticket') : 'QR pass'}</Badge>
                                                        {(p?.whatsapp === 'failed' || p?.email === 'failed') && <Badge tone="red">Last send failed</Badge>}
                                                    </label>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}

                    {results && (
                        <div className="rounded-2xl border border-black/[0.06] p-3 text-[13px] dark:border-white/[0.08]">
                            <p className="font-bold">Last send: {results.sent} sent{results.skipped ? `, ${results.skipped} already had one` : ''}{results.failed.length ? `, ${results.failed.length} failed` : ''}.</p>
                            {results.failed.slice(0, 8).map(f => <p key={f.ref} className="text-red-600 dark:text-red-400">{f.ref}: {f.error}</p>)}
                        </div>
                    )}
                </div>
            )}
            {confirmSheet}
        </Sheet>
    );
};

export default SendPassesSheet;
