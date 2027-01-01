import React, { useEffect, useMemo, useRef, useState } from 'react';
import SuggestInput from '../../ui/SuggestInput';
import QrCode from '../../../icons/qr-code';
import FileSpreadsheet from '../../../icons/file-spreadsheet';
import Download from '../../../icons/download';
import Upload from '../../../icons/upload';
import FileText from '../../../icons/file-text';
import Link2 from '../../../icons/link-2';
import Send from '../../../icons/send';
import X from '../../../icons/x';
import Users from '../../../icons/users';
import Search from '../../../icons/search';
import { cn } from '../../../lib/utils';
import { useStore } from '../../../lib/store';
import { downloadCsv, fileDate } from '../../../lib/xlsx';
import GoogleSheetsButton from '../GoogleSheetsButton';
import { passesPost, fileToBase64 } from '../../../lib/passesApi';
import { usePanelJob } from '../../../lib/backgroundJobs';
import Sheet from '../Sheet';
import { Avatar, Badge, Button, SegmentedTabs } from '../ui';
import { Field, JobProgress, fieldCls, Choice } from '../uploads/UploadKit';
import { creatorPhotoOf, formatDay } from './campaignModel';
import {
    TEMPLATE_COLUMNS, ROW_STATUS, canGetTicket, evaluateRows, passFor, passesByCreator, readTicketCsv, templateRows,
    cleanPassTiers, followerTier, followersLabel, ticketAudience, isTaskDone, isInPersonOnly, inPersonCount, qrStillDue,
    passCategoryOptions, remainingDue,
} from './ticketModel';
import { DeliveryDots } from './CampaignTickets';
import TicketSaleLink from './TicketSaleLink';
import ThemedSelect from '../ThemedSelect';

/*
 * "Send tickets" for a campaign's shortlisted creators (all of them, or only those
 * who finished every deliverable or one of them). Two ways:
 *
 *   Newbi pass          one per creator: a QR pass (the gate scanner checks it), a
 *                       confirmation without a QR, or "on the guestlist" (their name is
 *                       added to the venue's list; no ticket, they're told it's there),
 *                       or "in person": a record that a pass was handed to them, nothing
 *                       sent. Their QR pass, sent later with everyone's, is for the rest.
 *                       Each row has its own category (the campaign's follower categories
 *                       and the linked event's own, from the editor) and its own count, so
 *                       one creator can get fewer now than they're due (1 of 2). The pass
 *                       remembers the full count; the Tickets tab sends the remaining later.
 *                       For the linked event, or without one the campaign's own event
 *                       name, date and venue.
 *   Official tickets    a CSV from the ticketing partner (links or PDFs dropped in alongside):
 *                       preview → fix or skip rows → "Send N tickets"
 *
 * Every ticket goes out in the creator's campaign, by email (PDF attached) and
 * on WhatsApp; the result per channel is shown at the end and on the Tickets tab.
 * Every send is logged in ticket_uploads.
 */

const QR_BATCH = 10;

/* Whether this creator's existing pass rules out sending them another of `kind`: a QR pass can
   still upgrade a confirmation, a guestlist place or a partner ticket; the others need no pass at all.
   Someone who got passes in person can get a QR pass only while `wanted` (their count) leaves some due. */
const blocks = (kind, pass, wanted = 1) => {
    if (!pass) return false;
    if (kind !== 'qr' || pass.qr !== false) return true;
    return isInPersonOnly(pass) && qrStillDue(pass, wanted) < 1;
};
const passLabel = (pass) => (!pass ? null : remainingDue(pass) > 0 ? `${pass.qty || 1} of ${pass.qtyDue} sent` : pass.qr !== false ? 'Has a QR pass' : pass.externalTicket ? 'Has partner ticket' : pass.mode === 'guestlist' ? 'On guestlist' : isInPersonOnly(pass) ? `Got ${inPersonCount(pass)} in person` : 'Confirmed');
const KINDS = ['qr', 'confirmation', 'guestlist'];
const CSV_BATCH = 5;

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

const Results = ({ results, byCreator, onSendAnyway }) => {
    const full = results.filter(r => r.code === 'SOLD_OUT');
    const ok = results.filter(r => ['issued', 'updated', 'resent'].includes(r.outcome)).length;
    const saved = results.some(r => r.inPerson && !r.channels); // given in person: on record, nothing sent
    const unchanged = results.filter(r => r.outcome === 'unchanged').length;
    const skipped = results.filter(r => r.outcome === 'skipped').length;
    const failed = results.filter(r => r.outcome === 'failed');
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
                <Badge tone="green">{ok} {saved ? 'saved' : 'sent'}</Badge>
                {unchanged > 0 && <Badge tone="gray">{unchanged} unchanged</Badge>}
                {skipped > 0 && <Badge tone="gray">{skipped} skipped</Badge>}
                {failed.length > 0 && <Badge tone="rose">{failed.length} failed</Badge>}
            </div>
            {full.length > 0 && (
                <div className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3.5 sm:flex-row sm:items-center">
                    <p className="flex-1 text-[13px]"><span className="font-bold">The ticket sale is full.</span> {full.length === 1 ? 'One creator' : `${full.length} creators`} didn’t get theirs. Raise its limit in Ticket sales, or go over it.</p>
                    <Button variant="secondary" className="h-11" onClick={() => onSendAnyway(full.map(r => r.creatorId))}>Send anyway</Button>
                </div>
            )}
            <ul className="divide-y divide-black/[0.05] rounded-xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                {results.map((r, i) => {
                    const entry = byCreator.get(r.creatorId);
                    return (
                        <li key={`${r.creatorId}-${i}`} className="flex items-center gap-3 px-3 py-2.5">
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[14px] font-semibold">{entry?.creator?.name || r.creatorId || `Row ${r.row}`}</span>
                                {r.error && <span className="block truncate text-[12px] text-gray-500">{r.error}</span>}
                            </span>
                            {r.channels ? <DeliveryDots delivery={Object.fromEntries(Object.entries(r.channels).map(([k, v]) => [k, { status: v }]))} /> : <Badge tone={r.outcome === 'failed' ? 'rose' : 'gray'}>{r.inPerson && r.outcome === 'issued' ? 'Given in person' : r.outcome}</Badge>}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};

const TicketsSheet = ({ open, onClose, campaign, applicants, preselected, passes }) => {
    const addToast = useStore(s => s.addToast);
    const existing = useMemo(() => passesByCreator(passes), [passes]);
    const byCreator = useMemo(() => {
        const m = new Map();
        applicants.forEach(a => { m.set(a.creator.id, a); if (a.creator.uid) m.set(a.creator.uid, a); });
        return m;
    }, [applicants]);
    const eligible = useMemo(() => applicants.filter(canGetTicket), [applicants]);
    const tasks = (campaign?.tasks || []).filter(t => t?.id);

    const [mode, setMode] = useState('qr');
    const [phase, setPhase] = useState('edit'); // edit | done
    const { job, run } = usePanelJob({ open, key: `campaign-tickets:${campaign?.id}` });
    const sending = Boolean(job);
    const [results, setResults] = useState([]);

    // Who gets them: 'all' shortlisted, 'done-all' (every required deliverable) or 'task:<id>'.
    const [who, setWho] = useState('all');
    const [inReview, setInReview] = useState(false); // count work still waiting for review as done
    const audience = useMemo(() => ticketAudience(eligible, campaign, { who, inReview }), [eligible, campaign, who, inReview]);

    // Newbi pass mode: 'qr', 'confirmation' (no QR) or 'guestlist' (no QR, name on the list)
    const [passKind, setPassKind] = useState('qr');
    const [qrPicked, setQrPicked] = useState(() => new Set());
    const [tierPick, setTierPick] = useState({}); // creator key → category name ('' = default), to upgrade someone
    const [qtyPick, setQtyPick] = useState({}); // creator key → how many this send is for, when not their usual count
    const [qty, setQty] = useState('1');
    const [handQty, setHandQty] = useState('1'); // "In person": how many each was handed
    const [tier, setTier] = useState('');
    const [note, setNote] = useState('');

    // CSV mode
    const [csvName, setCsvName] = useState('');
    const [csvRows, setCsvRows] = useState([]);
    const [csvError, setCsvError] = useState('');
    const [files, setFiles] = useState([]);
    const [overrides, setOverrides] = useState({});
    const csvInput = useRef(null);
    const pdfInput = useRef(null);

    const preKey = (preselected || []).map(e => e.key).join('|');
    useEffect(() => {
        if (!open) return;
        const start = (preselected || []).filter(canGetTicket);
        const kind = KINDS.includes(campaign?.passKind) ? campaign.passKind : 'qr';
        setPassKind(kind);
        setWho('all');
        setInReview(false);
        setTierPick({});
        setQtyPick({});
        const each = Number(campaign?.ticketsPerCreator) || 1;
        // Everyone ticked by default, minus those who already have this kind of pass.
        setQrPicked(new Set((start.length ? start : eligible).filter(e => !blocks(kind, passFor(existing, e.creator), followerTier(campaign?.passTiers, e.creator)?.qty || each)).map(e => e.key)));
        setQty(String(each));
        setHandQty('1');
        setTier('');
        setNote('');
        setPhase('edit');
        setResults([]);
        setCsvRows([]); setCsvName(''); setCsvError(''); setFiles([]); setOverrides({});
        setMode('qr');
        // Only when the sheet opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, preKey]);

    const evaluated = useMemo(() => evaluateRows({ rows: csvRows, applicants, files, passes, overrides }), [csvRows, applicants, files, passes, overrides]);
    const counts = useMemo(() => {
        const c = { ready: 0, unmatched: 0, duplicate: 0, problem: 0 };
        evaluated.forEach(r => { c[r.status] += 1; });
        return c;
    }, [evaluated]);
    const toSend = evaluated.filter(r => r.status === 'ready' && !r.skip);
    const passTiers = useMemo(() => cleanPassTiers(campaign?.passTiers), [campaign?.passTiers]);
    // Every category to pick from: the follower ones, then the linked event's (editor → Event passes).
    const categories = useMemo(() => passCategoryOptions(campaign), [campaign]);
    // Each creator's category: one picked here (an upgrade), else from their followers
    // (editor → Event passes), else the default tier and count typed below.
    const earnedTier = (e) => followerTier(passTiers, e.creator);
    const tierOf = (e) => (e.key in tierPick ? categories.find(t => t.name === tierPick[e.key]) || null : earnedTier(e));
    const rank = (t) => (t && passTiers.some(x => x.name === t.name) ? passTiers.length - passTiers.findIndex(x => x.name === t.name) : 0);
    const isUpgrade = (e) => e.key in tierPick && rank(tierOf(e)) > rank(earnedTier(e));
    // How many passes this creator is due in all; a QR pass covers what they didn't get in person.
    const usualFor = (e) => tierOf(e)?.qty || Math.max(1, Math.floor(Number(qty)) || 1);
    const wantedFor = (e) => qtyPick[e.key] || usualFor(e);
    const pickQty = (e, value) => setQtyPick(p => {
        // Never below what they already hold in person: a QR pass is for the rest, so that would send nothing.
        const n = Math.min(20, Math.max(Math.floor(Number(value)), inPersonCount(passFor(existing, e.creator)) + 1));
        const next = { ...p };
        if (n >= 1 && n !== usualFor(e)) next[e.key] = n; else delete next[e.key];
        return next;
    });
    const isBlocked = (e, kind = passKind) => blocks(kind, passFor(existing, e.creator), wantedFor(e));
    const qrList = audience.filter(e => qrPicked.has(e.key) && !isBlocked(e));
    const pickable = audience.filter(e => !isBlocked(e));
    // Search narrows the list on screen; ticks outside it stay as they are.
    const [find, setFind] = useState('');
    const shown = useMemo(() => {
        const q = find.trim().toLowerCase().replace(/^@/, '');
        if (!q) return audience;
        const digits = q.replace(/\D/g, '');
        return audience.filter((e) => {
            const c = e.creator || {};
            const text = [c.name, c.instagram, c.instagramHandle, c.instagramUsername, c.email, c.city].filter(Boolean).join(' ').toLowerCase();
            return text.includes(q) || (digits.length >= 4 && String(c.whatsapp || c.phone || '').replace(/\D/g, '').includes(digits));
        });
    }, [audience, find]);
    const searching = Boolean(find.trim());
    // Changing who gets them ticks everyone in the new list who can get this kind.
    const tickAll = (list, kind = passKind) => setQrPicked(new Set(list.filter(e => !isBlocked(e, kind)).map(e => e.key)));
    const chooseWho = (next, review = inReview) => {
        setWho(next);
        setInReview(review);
        tickAll(ticketAudience(eligible, campaign, { who: next, inReview: review }));
    };
    const doneCount = (taskId) => eligible.filter(e => isTaskDone(e.progress?.items?.find(i => i.task.id === taskId)?.status, inReview)).length;

    const setOverride = (row, patch) => setOverrides(o => ({ ...o, [row]: { ...(o[row] || {}), ...patch } }));

    const readCsv = async (file) => {
        if (!file) return;
        setCsvError('');
        const text = await file.text();
        const { rows, error } = readTicketCsv(text);
        if (error) { setCsvError(error); setCsvRows([]); return; }
        setCsvName(file.name);
        setCsvRows(rows);
        setOverrides({});
    };

    const addPdfs = (list) => {
        const pdfs = Array.from(list || []).filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
        if (!pdfs.length) return;
        setFiles(prev => {
            const names = new Set(pdfs.map(f => f.name.toLowerCase()));
            return [...prev.filter(f => !names.has(f.name.toLowerCase())), ...pdfs];
        });
    };

    const templateSpec = () => {
        const rows = templateRows(audience.length ? audience : eligible, campaign);
        return {
            filename: `tickets_${(campaign?.title || 'campaign').replace(/[^\w]+/g, '-').toLowerCase()}_${fileDate()}`,
            columns: TEMPLATE_COLUMNS.map(key => ({ header: key, key })),
            rows: rows.length ? rows : [{ creator: 'creator@example.com', name: '', ticket_url: 'https://', ticket_file: '', qty: '1', tier: '', note: '' }],
        };
    };
    const downloadTemplate = () => downloadCsv(templateSpec());

    const startLog = async (totals, fileName) => {
        const res = await passesPost('upload-start', { campaignId: campaign.id, mode, totals, fileName });
        return res.ok ? res.data.uploadId : null;
    };

    const settledHere = useRef(false); // the send ended with the sheet that started it still open
    /** work sends and resolves to each person's result: the list here, or a line in the corner tray if this was closed. */
    const send = (work, title, allSent) => {
        settledHere.current = false;
        setPhase('edit'); // sending again starts from the results
        const split = (all) => ({ all, failed: all.filter(r => r.outcome === 'failed') });
        run({
            title,
            work,
            retry: false,
            say: (all) => {
                const { failed } = split(all);
                if (!failed.length) return allSent;
                const names = failed.slice(0, 3).map(r => `${byCreator.get(r.creatorId)?.creator.name || 'A creator'}: ${r.error || 'not sent'}`).join('. ');
                return { problem: true, text: `Sent ${all.length - failed.length} of ${all.length}. ${names}${failed.length > 3 ? `. And ${failed.length - 3} more` : ''}.` };
            },
            onDone: (list) => {
                settledHere.current = true;
                const { all, failed } = split(list);
                setResults(all);
                setPhase('done');
                if (failed.length) addToast(`${failed.length} couldn't be sent. Check the list below and try those again.`, 'warning', { title: `Sent ${all.length - failed.length} of ${all.length}` });
                else addToast(allSent, 'success');
            },
            onError: (err) => { settledHere.current = true; addToast(err.message, 'error', { title: 'Sending stopped' }); },
        });
    };

    // Opened again while it was still sending: who's ticked is out of date by the end, so close
    // (the tray has the result) instead of offering to send to them twice.
    const wasSending = useRef(false);
    useEffect(() => {
        if (wasSending.current && open && !sending && !settledHere.current) onClose();
        wasSending.current = open && sending;
        if (!open) settledHere.current = false;
    }, [open, sending]); // eslint-disable-line react-hooks/exhaustive-deps

    // `only` and `allowOver`: sending again to those the full ticket sale refused.
    const sendQr = ({ only = null, allowOver = false } = {}) => {
        const list = only ? eligible.filter(e => only.includes(e.creator.id)) : qrList;
        const ids = list.map(e => e.creator.id);
        if (!ids.length) return;
        const inPerson = passKind === 'inperson';
        const verb = inPerson ? 'Saved' : 'Sent';
        const work = async ({ count }) => {
            count(0, ids.length, verb);
            // Passes given in person aren't a send, so they stay out of the send log.
            const uploadId = inPerson ? null : await startLog({ rows: ids.length, matched: ids.length, sending: ids.length });
            // One request group per category, so each gets its own tier and ticket count.
            const groups = new Map();
            list.forEach(e => {
                const t = tierOf(e);
                // A category set on their in-person record (an upgrade) stays unless another is picked here.
                const kept = e.key in tierPick ? '' : passFor(existing, e.creator)?.tier || '';
                const g = inPerson
                    ? { tier: e.key in tierPick && t ? t.name : tier, qty: handQty }
                    // Fewer now than they're due: the pass keeps their full count, for sending the remaining later.
                    : { tier: kept || (t ? t.name : tier), qty: String(wantedFor(e)), due: wantedFor(e) < usualFor(e) ? usualFor(e) : undefined };
                const key = `${g.tier}|${g.qty}|${g.due || ''}`;
                if (!groups.has(key)) groups.set(key, { ...g, ids: [] });
                groups.get(key).ids.push(e.creator.id);
            });
            const all = [];
            for (const g of groups.values()) {
                for (const batch of chunks(g.ids, QR_BATCH)) {
                    const res = await passesPost('issue-campaign', { campaignId: campaign.id, creatorIds: batch, kind: passKind, qty: g.qty, due: g.due, tier: g.tier, note, uploadId, allowOver }, { timeoutMs: 60000 });
                    if (res.ok) all.push(...res.data.results);
                    else all.push(...batch.map(creatorId => ({ creatorId, outcome: 'failed', error: res.error })));
                    count(all.length, ids.length, verb);
                }
            }
            if (uploadId) await passesPost('upload-finish', { uploadId });
            return all;
        };
        send(work, `${inPerson ? 'Saving' : 'Sending'} ${ids.length} ${passWord(ids.length)}`, inPerson ? 'Saved. Their QR pass later will be for the rest.' : passKind === 'guestlist' ? "Added to the guestlist. They've been told." : passKind === 'confirmation' ? 'Confirmations sent.' : 'Passes sent.');
    };

    // Switching QR ↔ confirmation drops anyone who can't get that kind.
    const chooseKind = (kind) => {
        setPassKind(kind);
        setQrPicked(s => new Set([...s].filter(key => { const e = eligible.find(x => x.key === key); return e && !isBlocked(e, kind); })));
    };
    const passWord = (n) => (passKind === 'confirmation' ? (n === 1 ? 'confirmation' : 'confirmations') : (n === 1 ? 'pass' : 'passes'));
    const sendLabel = (n) => (passKind === 'inperson' ? `Mark ${n} as given in person` : passKind === 'guestlist' ? `Add ${n} to the guestlist` : `Send ${n} ${passWord(n)}`);

    const sendRows = async ({ report }) => {
        const pdfRows = toSend.filter(r => r.kind === 'pdf');
        const total = toSend.length + pdfRows.length;
        let done = 0;
        const step = (n, label) => { done += n; report((done / total) * 100, label); };
        step(0, pdfRows.length ? 'Uploading PDFs' : 'Sending tickets');
        const uploadId = await startLog({ rows: evaluated.length, matched: counts.ready, unmatched: counts.unmatched, duplicate: counts.duplicate, problem: counts.problem, sending: toSend.length }, csvName);

        const failed = [];
        const ready = [];
        for (const r of toSend) {
            const base = {
                row: r.row, creatorId: r.entry.creator.id, qty: r.qty, tier: r.tier || undefined, note: r.note || undefined, provider: r.provider || undefined,
            };
            if (r.kind === 'pdf') {
                try {
                    const data = await fileToBase64(r.file);
                    const up = await passesPost('upload-pdf', { campaignId: campaign.id, creatorId: r.entry.creator.id, filename: r.file.name, data }, { timeoutMs: 60000 });
                    if (!up.ok) { failed.push({ ...base, outcome: 'failed', error: up.error }); continue; }
                    ready.push({ ...base, kind: 'pdf', storagePath: up.data.storagePath, filename: up.data.filename, size: up.data.size });
                } catch {
                    failed.push({ ...base, outcome: 'failed', error: 'Could not read the PDF' });
                } finally {
                    step(1, 'Uploading PDFs');
                }
            } else {
                ready.push({ ...base, kind: 'link', url: r.url });
            }
        }
        step(0, 'Sending tickets');
        const all = [...failed];
        for (const batch of chunks(ready, CSV_BATCH)) {
            const res = await passesPost('issue-campaign-external', { campaignId: campaign.id, uploadId, rows: batch }, { timeoutMs: 60000 });
            if (res.ok) all.push(...res.data.results);
            else all.push(...batch.map(b => ({ creatorId: b.creatorId, row: b.row, outcome: 'failed', error: res.error })));
            step(batch.length, 'Sending tickets');
        }
        if (uploadId) await passesPost('upload-finish', { uploadId });
        return all;
    };
    const sendCsv = () => { if (toSend.length) send(sendRows, `Sending ${toSend.length} ${toSend.length === 1 ? 'ticket' : 'tickets'}`, 'Tickets sent.'); };

    const footer = phase === 'done' ? (
        <Button variant="accent" onClick={onClose} className="h-11 w-full">Done</Button>
    ) : sending ? <JobProgress job={job} /> : mode === 'qr' ? (
        <Button variant="accent" onClick={() => sendQr()} disabled={!qrList.length} className="h-11 w-full">
            <Send size={14} /> {sendLabel(qrList.length)}
        </Button>
    ) : (
        <Button variant="accent" onClick={sendCsv} disabled={!toSend.length} className="h-11 w-full">
            <Send size={14} /> Send {toSend.length} {toSend.length === 1 ? 'ticket' : 'tickets'}
        </Button>
    );

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="Send tickets"
            subtitle="In the app, by email and on WhatsApp. A failed WhatsApp never holds up the rest."
            size="lg"
            footer={footer}
        >
            {phase === 'done' ? (
                <Results results={results} byCreator={byCreator} onSendAnyway={(ids) => sendQr({ only: ids, allowOver: true })} />
            ) : (
                <div className="space-y-5">
                    <SegmentedTabs
                        value={mode}
                        onChange={(v) => !sending && setMode(v)}
                        items={[{ value: 'qr', label: 'Newbi pass', icon: QrCode }, { value: 'csv', label: 'Official tickets (CSV)', icon: FileSpreadsheet }]}
                        className="w-full [&>button]:flex-1 [&>button]:justify-center"
                    />

                    {eligible.length > 0 && tasks.length > 0 && (
                        <div className="space-y-2">
                            <Field label="Who gets them">
                                <ThemedSelect className={cn(fieldCls, 'h-11 text-[14px]')} value={who} disabled={sending} onChange={e => chooseWho(e.target.value)}>
                                    <option value="all">Everyone shortlisted ({eligible.length})</option>
                                    <option value="done-all">Finished all {tasks.some(t => t.priority === 'optional' || t.required === false) ? 'required ' : ''}deliverables ({ticketAudience(eligible, campaign, { who: 'done-all', inReview }).length})</option>
                                    {tasks.length > 1 && tasks.map(t => <option key={t.id} value={`task:${t.id}`}>Finished: {t.title || 'Deliverable'} ({doneCount(t.id)})</option>)}
                                </ThemedSelect>
                            </Field>
                            {who !== 'all' && (
                                <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-[13px] text-gray-600 dark:text-zinc-400">
                                    <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={inReview} disabled={sending} onChange={e => chooseWho(who, e.target.checked)} />
                                    Also count work still waiting for review
                                </label>
                            )}
                        </div>
                    )}

                    {mode === 'qr' ? (
                        eligible.length === 0 ? (
                            <p className="rounded-xl bg-black/[0.03] px-3.5 py-3 text-[13px] text-gray-500 dark:bg-white/[0.04]">Shortlist creators first. Only shortlisted creators can get tickets or go on the guestlist.</p>
                        ) : audience.length === 0 ? (
                            <p className="rounded-xl bg-black/[0.03] px-3.5 py-3 text-[13px] text-gray-500 dark:bg-white/[0.04]">Nobody shortlisted has finished that yet{inReview ? '' : '. Tick “Also count work still waiting for review” to include work you haven’t checked'}.</p>
                        ) : (
                            <>
                                <Choice
                                    value={passKind}
                                    onChange={(v) => !sending && chooseKind(v)}
                                    options={[
                                        { value: 'qr', label: 'QR pass', hint: 'Scanned at the gate' },
                                        { value: 'confirmation', label: 'Confirmation', hint: 'Confirms their place, no QR' },
                                        { value: 'guestlist', label: 'Guestlist', hint: 'Name added to the list, no ticket' },
                                        { value: 'inperson', label: 'In person', hint: 'Handed over, nothing sent' },
                                    ]}
                                    columns={2}
                                />
                                {passKind === 'inperson' && (
                                    <p className="text-[13px] text-gray-500">For creators you handed a pass to yourself. Nothing is sent; it shows in their campaign as collected. When you send QR passes to everyone, they get a QR pass for the rest only: 2 each with 1 in hand is a QR pass for 1.</p>
                                )}
                                {passKind === 'guestlist' && (
                                    <p className="text-[13px] text-gray-500">They get a message that their name is on the guestlist (as “Name + guests” when they get more than one), by email, on WhatsApp and in the app. Nothing to scan: the door checks the name. Export the list from the Tickets tab for the venue.</p>
                                )}
                                <TicketSaleLink campaign={campaign} />
                                {!campaign?.eventId && (
                                    <p className="text-[13px] text-gray-500">
                                        No linked event: the pass shows <span className="font-semibold text-gray-700 dark:text-zinc-300">{campaign?.eventName || campaign?.title || 'the campaign'}</span>{[formatDay(campaign?.eventDate), campaign?.venue].filter(Boolean).length ? ` · ${[formatDay(campaign?.eventDate), campaign?.venue].filter(Boolean).join(' · ')}` : ''}. Change it in the editor (Event passes).
                                    </p>
                                )}
                                <div className="flex items-center gap-2 text-[13px]">
                                    <span className="flex items-center gap-1.5 font-semibold text-gray-600 dark:text-zinc-400"><Users size={13} /> {qrList.length} of {audience.length} ticked</span>
                                    <span className="ml-auto flex gap-1">
                                        <button type="button" disabled={sending || (searching ? shown.every(e => isBlocked(e) || qrPicked.has(e.key)) : qrList.length === pickable.length)} onClick={() => (searching ? setQrPicked(s => new Set([...s, ...shown.filter(e => !isBlocked(e)).map(e => e.key)])) : tickAll(audience))} className="h-9 rounded-lg px-2.5 font-semibold text-gray-600 hover:bg-black/5 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-white/5">{searching ? 'Tick these' : 'Select all'}</button>
                                        <button type="button" disabled={sending || (searching ? !shown.some(e => qrPicked.has(e.key)) : !qrList.length)} onClick={() => (searching ? setQrPicked(s => { const n = new Set(s); shown.forEach(e => n.delete(e.key)); return n; }) : setQrPicked(new Set()))} className="h-9 rounded-lg px-2.5 font-semibold text-gray-600 hover:bg-black/5 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-white/5">{searching ? 'Untick these' : 'Clear'}</button>
                                    </span>
                                </div>
                                {audience.length > 6 && (
                                    <div className="relative">
                                        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                                        <input
                                            type="search"
                                            className={cn(fieldCls, 'pl-10', searching && 'pr-11')}
                                            value={find}
                                            onChange={(e) => setFind(e.target.value)}
                                            placeholder="Search by name, Instagram, phone or city"
                                            aria-label="Search creators"
                                        />
                                        {searching && (
                                            <button type="button" onClick={() => setFind('')} aria-label="Clear search" className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-gray-500 hover:bg-black/5 dark:hover:bg-white/5"><X size={15} /></button>
                                        )}
                                    </div>
                                )}
                                {searching && <p className="text-[13px] text-gray-500">{shown.length ? `Showing ${shown.length} of ${audience.length}. Everyone ticked still gets a pass, shown or not.` : `No one matches “${find.trim()}”.`}</p>}
                                <ul className={cn('divide-y divide-black/[0.05] rounded-xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08] sm:max-h-[38dvh] sm:overflow-y-auto', !shown.length && 'hidden')}>
                                    {shown.map(e => {
                                        const has = passFor(existing, e.creator);
                                        const blocked = isBlocked(e);
                                        const inHand = inPersonCount(has);
                                        const checked = qrPicked.has(e.key);
                                        return (
                                            <li key={e.key}>
                                                <label className={cn('flex min-h-[52px] cursor-pointer items-center gap-3 px-3 py-2', blocked && 'text-gray-500')}>
                                                    <input type="checkbox" className="h-5 w-5 accent-emerald-600" disabled={blocked || sending} checked={checked && !blocked} onChange={() => setQrPicked(s => { const n = new Set(s); if (n.has(e.key)) n.delete(e.key); else n.add(e.key); return n; })} />
                                                    <Avatar src={creatorPhotoOf(e.creator)} name={e.creator.name} size={30} />
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-[14px] font-semibold">{e.creator.name || 'Creator'}</span>
                                                        {passTiers.length > 0 && (
                                                            <span className="block truncate text-[12px] text-gray-500">
                                                                {Number(e.creator.instagramFollowers) > 0 ? `${followersLabel(e.creator.instagramFollowers)} followers` : 'No follower count'}
                                                                {earnedTier(e) ? ` · earns ${earnedTier(e).name}` : ''}
                                                            </span>
                                                        )}
                                                    </span>
                                                    {categories.length > 0 && !blocked && (
                                                        // The category this creator gets; pick a higher one to upgrade them.
                                                        <ThemedSelect
                                                            aria-label={`Category for ${e.creator.name || 'creator'}`}
                                                            className={cn(fieldCls, 'h-9 w-auto max-w-[9.5rem] shrink-0 py-0 pr-7 text-[13px]', isUpgrade(e) && 'border-emerald-500 text-emerald-700 dark:border-neon-green dark:text-neon-green')}
                                                            value={tierOf(e)?.name || ''}
                                                            disabled={sending}
                                                            onClick={(ev) => ev.stopPropagation()}
                                                            onChange={(ev) => { setTierPick(p => ({ ...p, [e.key]: ev.target.value })); setQtyPick(({ [e.key]: _drop, ...rest }) => rest); }}
                                                        >
                                                            <option value="">{tier || 'Default'}</option>
                                                            {categories.map(t => <option key={t.name} value={t.name}>{t.name}{t.qty ? ` · ${t.qty}` : ''}</option>)}
                                                        </ThemedSelect>
                                                    )}
                                                    {passKind !== 'inperson' && !blocked && (
                                                        // How many this creator gets in this send; fewer than usual is fine (1 of 2).
                                                        <input
                                                            aria-label={`Passes to send ${e.creator.name || 'creator'} now`}
                                                            title="Passes to send now"
                                                            className={cn(fieldCls, 'h-9 w-14 shrink-0 px-2 py-0 text-center text-[13px]', e.key in qtyPick && 'border-amber-500 text-amber-700 dark:border-amber-400 dark:text-amber-300')}
                                                            type="number" min="1" max="20" inputMode="numeric"
                                                            value={wantedFor(e)}
                                                            disabled={sending}
                                                            onClick={(ev) => ev.stopPropagation()}
                                                            onChange={(ev) => pickQty(e, ev.target.value)}
                                                        />
                                                    )}
                                                    {e.key in qtyPick && !blocked && passKind !== 'inperson' && <Badge tone="amber">{qtyPick[e.key] < usualFor(e) ? `${qtyPick[e.key]} of ${usualFor(e)} now` : `${qtyPick[e.key]} passes`}</Badge>}
                                                    {isUpgrade(e) && <Badge tone="green">Upgraded</Badge>}
                                                    {has && <Badge tone={has.qr !== false ? 'green' : has.externalTicket ? 'blue' : inHand ? 'amber' : 'gray'}>{passLabel(has)}{inHand > 0 && passKind === 'qr' ? (blocked ? ' · none due' : ` · ${qrStillDue(has, wantedFor(e))} more`) : ''}</Badge>}
                                                </label>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <div className="grid gap-3 sm:grid-cols-3">
                                    {passKind === 'inperson'
                                        ? <Field label="Given to each"><input className={fieldCls} type="number" min="1" max="20" inputMode="numeric" value={handQty} onChange={e => setHandQty(e.target.value)} /></Field>
                                        : <Field label={`${passKind === 'guestlist' ? 'Admit each' : 'Tickets each'}${passTiers.length ? ' (default)' : ''}`}><input className={fieldCls} type="number" min="1" max="20" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} /></Field>}
                                    <Field label={categories.length ? 'Category (default)' : 'Category'} optional>
                                        <SuggestInput className={fieldCls} value={tier} onChange={e => setTier(e.target.value)} placeholder="e.g. VIP" options={categories.map(t => t.name)} />
                                    </Field>
                                    <Field label="Note" optional><input className={fieldCls} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Entry from Gate 2" /></Field>
                                </div>
                                {categories.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-[13px] text-gray-500">Category for everyone:</span>
                                        {categories.map(t => (
                                            <button key={t.name} type="button" disabled={sending} aria-pressed={tier === t.name} onClick={() => setTier(tier === t.name ? '' : t.name)} className={cn('min-h-10 rounded-full px-3.5 text-[13px] font-bold', tier === t.name ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] text-gray-700 dark:bg-white/[0.06] dark:text-zinc-300')}>{t.name}</button>
                                        ))}
                                    </div>
                                )}
                                {passKind !== 'inperson' && (
                                    <p className="text-[13px] text-gray-500">The number on each row is how many go out now. Lower it to send some now (1 of their 2, say); the Tickets tab then shows “Send the remaining”.</p>
                                )}
                            </>
                        )
                    ) : (
                        <div className="space-y-4">
                            <div className="grid grid-cols-3 gap-2">
                                <Button onClick={downloadTemplate} className="h-11 px-2 sm:justify-start sm:px-4"><Download size={14} /> Template</Button>
                                <Button onClick={() => csvInput.current?.click()} className="h-11 px-2 sm:justify-start sm:px-4" disabled={sending}><Upload size={14} /> {csvName ? 'CSV' : 'Choose CSV'}</Button>
                                <Button onClick={() => pdfInput.current?.click()} className="h-11 px-2 sm:justify-start sm:px-4" disabled={sending}><FileText size={14} /> PDFs{files.length ? ` (${files.length})` : ''}</Button>
                                <input ref={csvInput} type="file" accept=".csv,text/csv" className="hidden" onChange={e => { readCsv(e.target.files?.[0]); e.target.value = ''; }} />
                                <input ref={pdfInput} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={e => { addPdfs(e.target.files); e.target.value = ''; }} />
                                <GoogleSheetsButton getSpec={templateSpec} format="csv" label="Fill the template in Google Sheets" className="col-span-3 h-11 sm:justify-start" />
                            </div>
                            <div
                                onDragOver={e => e.preventDefault()}
                                onDrop={e => { e.preventDefault(); const list = Array.from(e.dataTransfer.files || []); const csv = list.find(f => /\.csv$/i.test(f.name)); if (csv) readCsv(csv); addPdfs(list); }}
                                className="rounded-xl border-black/10 text-[13px] text-gray-500 dark:border-white/10 sm:border-2 sm:border-dashed sm:px-4 sm:py-4 sm:text-center"
                            >
                                <span className="hidden sm:inline">Drop the CSV and the ticket PDFs here. </span>PDFs are matched to rows by <code className="font-mono">ticket_file</code> and must be under 3 MB. The template lists everyone in “Who gets them”.
                            </div>
                            {csvError && <p role="alert" className="text-[13px] font-semibold text-rose-700 dark:text-rose-300">{csvError}</p>}

                            {evaluated.length > 0 && (
                                <>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="truncate text-[13px] font-semibold">{csvName}</span>
                                        {Object.entries(counts).filter(([, n]) => n > 0).map(([k, n]) => <Badge key={k} tone={ROW_STATUS[k].tone}>{n} {ROW_STATUS[k].label.toLowerCase()}</Badge>)}
                                    </div>
                                    <ul className="space-y-2 sm:max-h-[42dvh] sm:overflow-y-auto">
                                        {evaluated.map(r => (
                                            <li key={r.row} className={cn('rounded-xl border px-3 py-2.5', r.status === 'ready' && !r.skip ? 'border-black/[0.08] dark:border-white/[0.1]' : 'border-black/[0.05] bg-black/[0.02] dark:border-white/[0.06] dark:bg-white/[0.02]')}>
                                                <div className="flex items-center gap-2">
                                                    <span className="w-10 shrink-0 text-[11px] font-semibold text-gray-500">Row {r.row}</span>
                                                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{r.entry?.creator?.name || r.creator || 'Unknown creator'}</span>
                                                    <Badge tone={ROW_STATUS[r.status].tone}>{r.status === 'ready' && r.replaces ? 'Update' : ROW_STATUS[r.status].label}</Badge>
                                                    {r.status === 'ready' && (
                                                        <button type="button" aria-label={r.skip ? 'Include row' : 'Skip row'} onClick={() => setOverride(r.row, { skip: !r.skip })} className="flex h-9 shrink-0 items-center rounded-lg px-2 text-[12px] font-semibold text-gray-500 hover:bg-black/5 dark:hover:bg-white/5">
                                                            {r.skip ? 'Include' : <><X size={13} /> Skip</>}
                                                        </button>
                                                    )}
                                                </div>
                                                <p className="mt-1 flex items-center gap-1.5 truncate pl-12 text-[12px] text-gray-500">
                                                    {r.kind === 'pdf' ? <FileText size={12} /> : r.kind === 'link' ? <Link2 size={12} /> : null}
                                                    <span className="truncate">{r.fileName || r.url || 'No ticket'}</span>
                                                    {r.qty > 1 && <span>· {r.qty} tickets</span>}
                                                    {r.tier && <span>· {r.tier}</span>}
                                                </p>
                                                {(r.reason || r.notSelected) && <p className={cn('mt-1 pl-12 text-[12px] font-medium', r.status === 'ready' ? 'text-amber-700 dark:text-amber-300' : 'text-rose-700 dark:text-rose-300')}>{r.reason || 'Applied but not selected yet'}</p>}

                                                {r.status === 'unmatched' && (
                                                    <div className="mt-2 pl-12">
                                                        <ThemedSelect className={cn(fieldCls, 'h-10 text-[14px]')} value={overrides[r.row]?.creatorKey || ''} onChange={e => setOverride(r.row, { creatorKey: e.target.value || undefined })} aria-label={`Pick the creator for row ${r.row}`}>
                                                            <option value="">Pick the creator…</option>
                                                            {applicants.map(a => <option key={a.key} value={a.key}>{a.creator.name || a.creator.email || a.key}</option>)}
                                                        </ThemedSelect>
                                                    </div>
                                                )}
                                                {r.status === 'problem' && (
                                                    <div className="mt-2 grid gap-2 pl-12 sm:grid-cols-2">
                                                        {files.length > 0 && (
                                                            <ThemedSelect className={cn(fieldCls, 'h-10 text-[14px]')} value={overrides[r.row]?.file ?? ''} onChange={e => setOverride(r.row, { file: e.target.value || undefined })} aria-label={`PDF for row ${r.row}`}>
                                                                <option value="">Use a dropped PDF…</option>
                                                                {files.map(f => <option key={f.name} value={f.name}>{f.name}</option>)}
                                                            </ThemedSelect>
                                                        )}
                                                        <input className={cn(fieldCls, 'h-10 text-[14px]')} placeholder="…or paste a ticket link" value={overrides[r.row]?.url ?? ''} onChange={e => setOverride(r.row, { url: e.target.value, file: '' })} inputMode="url" autoCapitalize="off" />
                                                    </div>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                    <p className="text-[12px] text-gray-500">Nothing is sent until you tap Send. Unmatched, duplicate and problem rows are left out unless you fix them.</p>
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}
        </Sheet>
    );
};

export default TicketsSheet;
