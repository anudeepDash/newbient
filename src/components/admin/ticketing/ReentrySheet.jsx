import React, { useEffect, useMemo, useState } from 'react';
import QrCode from '../../../icons/qr-code';
import RotateCcw from '../../../icons/rotate-ccw';
import AlertTriangle from '../../../icons/alert-triangle';
import Ban from '../../../icons/ban';
import CalendarPlus from '../../../icons/calendar-plus';
import Download from '../../../icons/download';
import { downloadCsv } from '../../../lib/xlsx';
import { useJobFinished, usePanelJob } from '../../../lib/backgroundJobs';
import Sheet from '../Sheet';
import { Badge, Button, SearchInput, SegmentedTabs } from '../ui';
import { Field, fieldCls, JobProgress } from '../uploads/UploadKit';
import { Spinner } from '../campaigns/parts';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { passesPost } from '../../../lib/passesApi';
import { SelectBox, useConfirm } from './kit';

/*
 * Passes for another day of the show: a show over two days where everyone collects a new band on day 2.
 * The passes already sent through ticket sales (orders, ticket sheets) and creator campaigns got them in
 * once, on day 1. Here the team picks whose passes to let in again, and how:
 *
 *   Same QR, again   the pass is no longer checked in: the QR they have gets in once more.
 *   New QR codes     each pass gets a new code; the old QR is refused at the gate (screenshots passed on
 *                    don't work), and the new pass is what they're sent.
 *
 * Holders are sent their pass again (email, WhatsApp, in the app) with the day's label, unless turned off.
 * Ticket-sheet QRs have no one to send to: with new codes, download the sheet again.
 * Server: api/_lib/passes.js, reentry-state / reentry. Opened from Ticketing → an event (eventId)
 * or a campaign's Tickets tab (campaignId).
 */

const BATCH = 10;
const SOURCE = { order: 'Ticket sale', sheet: 'Ticket sheet', campaign: 'Campaign' };
const FILTERS = [
    { value: 'all', label: 'All' },
    { value: 'order', label: 'Ticket sales' },
    { value: 'campaign', label: 'Campaigns' },
    { value: 'sheet', label: 'Ticket sheets' },
];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// A ticket good on every day of the show: these keep their pass for another day.
export const isSeasonPass = (r) => Boolean(r.multiDay) || /season|all days|every day|full pass|both days/i.test(`${r.tier || ''} ${r.day || ''}`);
const defaultVoidMessage = (day, eventName) => `The ${day || 'extra-day'} pass we sent you for ${eventName || 'the event'} was sent by mistake and is not valid. Your ticket was for an earlier day only, so it won't work at the gate${day ? ` on ${day}` : ''}. Sorry for the confusion.`;

/*
 * Cancel a day: passes for another day that were sent by mistake (only Season Pass holders get in on
 * Day 2, but everyone was sent one). Everyone without a season pass starts ticked; the gate then refuses
 * their pass, and they're told by email, push, in-app and WhatsApp (event_changed, when it's live).
 */
const CancelDayPanel = ({ rows, scope, title, ask, busy, send: start }) => {
    const sent = useMemo(() => rows.filter(r => r.label && !r.voided && r.status !== 'revoked'), [rows]);
    const voided = useMemo(() => rows.filter(r => r.voided), [rows]);
    const day = useMemo(() => {
        const n = {};
        sent.forEach(r => { n[r.label] = (n[r.label] || 0) + 1; });
        return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Day 2';
    }, [sent]);
    const [picked, setPicked] = useState(() => new Set());
    const [message, setMessage] = useState('');
    const [tell, setTell] = useState(true);
    const [results, setResults] = useState(null);
    useEffect(() => { setPicked(new Set(sent.filter(r => !isSeasonPass(r)).map(r => r.ref))); }, [sent]);
    useEffect(() => { setMessage(defaultVoidMessage(day, title)); }, [day, title]);

    const groups = useMemo(() => {
        const m = new Map();
        sent.forEach((r) => {
            const key = `${r.tier || SOURCE[r.source] || 'Ticket'}${r.day && r.day !== r.tier ? ` · ${r.day}` : ''}`;
            if (!m.has(key)) m.set(key, { key, rows: [], season: true });
            const g = m.get(key);
            g.rows.push(r);
            if (!isSeasonPass(r)) g.season = false;
        });
        return [...m.values()].sort((a, b) => Number(a.season) - Number(b.season) || a.key.localeCompare(b.key));
    }, [sent]);
    const targets = sent.filter(r => picked.has(r.ref));
    const keep = sent.length - targets.length;
    const setGroup = (g, on) => setPicked(set => { const n = new Set(set); g.rows.forEach(r => (on ? n.add(r.ref) : n.delete(r.ref))); return n; });
    const toggle = (ref, on) => setPicked(set => { const n = new Set(set); if (on) n.add(ref); else n.delete(ref); return n; });

    const call = (refs, { undo = false } = {}) => {
        const work = async ({ count }) => {
            const out = { done: 0, failed: [], skipped: [], noWhatsApp: [], rows: [] };
            const verb = undo ? 'Restoring passes' : 'Cancelling passes';
            count(0, refs.length, `${verb}:`);
            for (let i = 0; i < refs.length; i += BATCH) {
                const part = refs.slice(i, i + BATCH);
                const r = await passesPost('reentry-void', { ...scope, refs: part, label: day, message: message.trim(), send: tell, undo }, { timeoutMs: 120000 });
                if (!r.ok) out.failed.push(...part.map(ref => ({ ref, error: r.error })));
                else {
                    r.data.results.forEach((x) => {
                        const row = rows.find(y => y.ref === x.ref);
                        if (x.outcome === 'failed') out.failed.push(x);
                        else if (x.outcome === 'skipped') out.skipped.push(x);
                        else {
                            out.done += 1;
                            out.rows.push({ ...row, channels: x.channels });
                            if (!undo && row?.phone && x.channels?.whatsapp !== 'sent') out.noWhatsApp.push(row);
                        }
                    });
                }
                count(Math.min(refs.length, i + BATCH), refs.length, `${verb}:`);
            }
            return { ...out, undo };
        };
        start({
            title: undo ? `Restoring ${day} passes` : `Cancelling ${day} passes`,
            work,
            text: (out) => (undo ? `${plural(out.done, 'pass', 'passes')} valid again.` : `${plural(out.done, 'pass', 'passes')} cancelled for ${day}${out.failed.length ? `, ${out.failed.length} failed` : ''}.`),
            onDone: setResults,
        });
    };

    const confirm = () => ask({
        title: `Cancel ${plural(targets.length, `${day} pass`, `${day} passes`)}?`,
        body: (
            <>
                <p>{`${plural(targets.length, 'pass', 'passes')} stop working at the gate for ${day}: the scanner says it isn't valid, whichever QR they show. ${keep ? `${plural(keep, 'other pass', 'other passes')} (season passes) stay valid.` : ''}`}</p>
                {tell ? <p>Each holder is told by email, push and in the app, and on WhatsApp if the event_changed template is approved.</p> : <p>No one is told.</p>}
            </>
        ),
        confirmLabel: `Cancel ${targets.length} and tell them`,
        danger: true,
        action: () => call(targets.map(r => r.ref)),
    });

    const exportNoWhatsApp = () => downloadCsv({
        filename: `not-reached-on-whatsapp-${day.replace(/\W+/g, '-').toLowerCase()}`,
        columns: [{ header: 'Name', key: 'name' }, { header: 'Phone', key: 'phone' }, { header: 'Email', key: 'email' }, { header: 'Ticket', key: 'tier' }, { header: 'Email sent', key: 'email_status' }],
        rows: results.noWhatsApp.map(r => ({ ...r, email_status: r.channels?.email || '' })),
    });

    return (
        <div className="space-y-5">
            <p className="rounded-2xl bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-800 dark:text-red-200">
                Sent passes for another day to people who shouldn’t have them? Cancel those passes here. The gate refuses them straight away, and each holder is told it isn’t valid. Everyone without a season pass is ticked: check the list before you send.
            </p>
            {sent.length === 0 && voided.length === 0 && <p className="rounded-2xl bg-black/[0.03] px-4 py-3 text-[13px] text-gray-500 dark:bg-white/[0.04]">No passes have been sent for another day yet.</p>}

            {sent.length > 0 && (
                <>
                    <section className="space-y-2">
                        <p className="text-[12px] font-black uppercase tracking-widest text-gray-500">By ticket type</p>
                        <div className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                            {groups.map((g) => {
                                const on = g.rows.filter(r => picked.has(r.ref)).length;
                                return (
                                    <label key={g.key} className="flex min-h-[52px] cursor-pointer items-center gap-3 px-3 py-2">
                                        <input type="checkbox" className="h-4 w-4 accent-red-500" disabled={busy} checked={on === g.rows.length} ref={(el) => { if (el) el.indeterminate = on > 0 && on < g.rows.length; }} onChange={(e) => setGroup(g, e.target.checked)} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[14px] font-semibold">{g.key}</span>
                                            <span className="block text-[12px] text-gray-500">{plural(g.rows.length, 'pass', 'passes')}{on ? ` · ${on} to cancel` : ''}</span>
                                        </span>
                                        {g.season ? <Badge tone="green">Season pass: keeps it</Badge> : <Badge tone="red">Not a season pass</Badge>}
                                    </label>
                                );
                            })}
                        </div>
                    </section>

                    <Field label="Message to them" hint="Email, push and in-app; on WhatsApp too if the event_changed template is approved. Up to 300 characters.">
                        <textarea className={cn(fieldCls, 'h-28 py-3 leading-snug')} maxLength={300} value={message} disabled={busy} onChange={(e) => setMessage(e.target.value)} />
                    </Field>
                    <label className="flex cursor-pointer items-center gap-3 text-[14px] font-semibold">
                        <input type="checkbox" className="h-4 w-4 accent-red-500" checked={tell} disabled={busy} onChange={(e) => setTell(e.target.checked)} />
                        Tell each person their pass isn’t valid
                    </label>

                    <section className="space-y-2">
                        <p className="text-[12px] font-black uppercase tracking-widest text-gray-500">{plural(targets.length, 'pass', 'passes')} to cancel · {keep} kept</p>
                        <ul className="max-h-[360px] divide-y divide-black/[0.05] overflow-y-auto rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                            {sent.map(r => (
                                <li key={r.ref} className="flex items-center gap-2 py-2 pl-1 pr-3">
                                    <SelectBox checked={picked.has(r.ref)} onChange={(on) => !busy && toggle(r.ref, on)} label={`Cancel ${r.name || r.code}`} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[14px] font-semibold">{r.name || 'No name'}</span>
                                        <span className="block truncate text-[12px] text-gray-500">{[SOURCE[r.source], r.tier, r.day, r.phone].filter(Boolean).join(' · ')}</span>
                                    </span>
                                    {isSeasonPass(r) ? <Badge tone="green">Season</Badge> : null}
                                    {r.checkedIn && <Badge tone="amber">In today</Badge>}
                                </li>
                            ))}
                        </ul>
                    </section>
                    <Button variant="danger" className="h-12 w-full" disabled={busy || !targets.length} onClick={confirm}>
                        {busy ? <Spinner /> : <Ban size={15} />} Cancel {targets.length} {day} {targets.length === 1 ? 'pass' : 'passes'}{tell ? ' and tell them' : ''}
                    </Button>
                </>
            )}

            {results && (
                <div className={cn('space-y-1.5 rounded-2xl px-4 py-3 text-[13px]', results.failed.length ? 'bg-amber-500/10 text-amber-800 dark:text-amber-200' : 'bg-emerald-500/10 text-emerald-800 dark:text-neon-green')}>
                    <p className="font-semibold">{results.undo ? `${plural(results.done, 'pass', 'passes')} valid again.` : `${plural(results.done, 'pass', 'passes')} cancelled. The gate refuses them now.`}</p>
                    {!results.undo && results.noWhatsApp.length > 0 && (
                        <p className="flex flex-wrap items-center gap-2">
                            {plural(results.noWhatsApp.length, 'person', 'people')} with a phone weren’t reached on WhatsApp (the template may not be approved).
                            <button type="button" className="inline-flex items-center gap-1 font-semibold underline" onClick={exportNoWhatsApp}><Download size={13} /> Download their numbers</button>
                        </p>
                    )}
                    {results.skipped.length > 0 && <p>{plural(results.skipped.length, 'pass', 'passes')} left as they were: {[...new Set(results.skipped.map(x => x.error).filter(Boolean))].join('; ')}.</p>}
                    {results.failed.slice(0, 6).map(x => <p key={x.ref} className="flex items-center gap-1.5"><AlertTriangle size={13} /> {x.ref}: {x.error || 'Failed'}</p>)}
                </div>
            )}

            {voided.length > 0 && (
                <section className="space-y-2">
                    <p className="text-[12px] font-black uppercase tracking-widest text-gray-500">Already cancelled · {voided.length}</p>
                    <ul className="max-h-[260px] divide-y divide-black/[0.05] overflow-y-auto rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                        {voided.map(r => (
                            <li key={r.ref} className="flex items-center gap-2 px-3 py-2">
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[14px] font-semibold">{r.name || 'No name'}</span>
                                    <span className="block truncate text-[12px] text-gray-500">{[r.tier, `not valid for ${r.voided}`, r.voidSentAt ? 'told' : null].filter(Boolean).join(' · ')}</span>
                                </span>
                                <Button variant="secondary" className="h-9" disabled={busy} onClick={() => ask({ title: `Make ${r.name || 'this pass'} valid again?`, body: 'Their pass works at the gate again. Nothing is sent to them.', confirmLabel: 'Make valid', action: () => call([r.ref], { undo: true }) })}>Undo</Button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
};

const ReentrySheet = ({ open, onClose, eventId, campaignId, title }) => {
    const addToast = useStore(s => s.addToast);
    const [ask, confirmSheet] = useConfirm();
    const [rows, setRows] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [how, setHow] = useState('restart');
    const [label, setLabel] = useState('Day 2');
    const [send, setSend] = useState(true);
    const [filter, setFilter] = useState('all');
    const [onlyIn, setOnlyIn] = useState(false);
    const [search, setSearch] = useState('');
    const [picked, setPicked] = useState(() => new Set());
    const [showAll, setShowAll] = useState(false);
    const key = `reentry:${campaignId || eventId}`;
    const { job, run: runJob } = usePanelJob({ open, key });
    const [results, setResults] = useState(null);
    const [tab, setTab] = useState('again');
    const scope = campaignId ? { campaignId } : { eventId };

    const load = async () => {
        setLoadError('');
        const r = await passesPost('reentry-state', scope, { timeoutMs: 30000 });
        if (r.ok) setRows(r.data.passes || []); else setLoadError(r.error);
        return r;
    };
    useEffect(() => {
        if (!open || !(eventId || campaignId)) return;
        setRows(null); setResults(null); setSearch(''); setFilter('all'); setShowAll(false);
        // Once passes went out for another day, the likely next step is correcting them.
        load().then(r => setTab(r.ok && (r.data.passes || []).some(p => p.label || p.voided) ? 'cancel' : 'again'));
    }, [open, eventId, campaignId]); // eslint-disable-line react-hooks/exhaustive-deps
    useJobFinished(key, () => { if (open) load(); });
    const start = ({ title: name, work, text, onDone }) => runJob({
        title: name,
        work,
        retry: false,
        say: (out) => ({ text: text(out), problem: out.failed.length > 0 }),
        onDone: (out) => { onDone(out); addToast(text(out), out.failed.length ? 'warning' : 'success'); },
        onError: (err) => addToast(err.message, 'error', { title: 'This stopped early' }),
    });

    const usable = useMemo(() => (rows || []).filter(r => !r.blocked), [rows]);
    // Everyone who can be let in again starts ticked.
    useEffect(() => { setPicked(new Set(usable.map(r => r.ref))); }, [usable]);

    const counts = useMemo(() => {
        const c = { all: usable.length };
        usable.forEach(r => { c[r.source] = (c[r.source] || 0) + 1; });
        return c;
    }, [usable]);
    const q = search.trim().toLowerCase();
    const shown = (rows || []).filter(r => (filter === 'all' || r.source === filter)
        && (!onlyIn || r.checkedIn)
        && (!q || [r.name, r.phone, r.email, r.code, r.ref, r.tier, r.campaignTitle].some(v => String(v || '').toLowerCase().includes(q))));
    const shownUsable = shown.filter(r => !r.blocked);
    const visible = showAll ? shown : shown.slice(0, 150);

    const targets = usable.filter(r => picked.has(r.ref));
    const toSend = targets.filter(r => r.source !== 'sheet' && r.reachable);
    const sheetsPicked = targets.filter(r => r.source === 'sheet').length;
    const people = targets.reduce((n, r) => n + (Number(r.qty) || 1), 0);
    const checkedIn = (rows || []).filter(r => r.checkedIn).length;

    const toggle = (ref, on) => setPicked(set => { const n = new Set(set); if (on) n.add(ref); else n.delete(ref); return n; });
    const pickShown = (on) => setPicked(set => { const n = new Set(set); shownUsable.forEach(r => (on ? n.add(r.ref) : n.delete(r.ref))); return n; });

    const run = () => {
        const refs = targets.map(r => r.ref);
        const fresh = how === 'fresh';
        const out = { done: 0, sent: 0, skipped: [], failed: [], sheets: 0 };
        const verb = fresh ? 'Sending new QR codes' : 'Restarting passes';
        setResults(null);
        const work = async ({ count }) => {
            count(0, refs.length, `${verb}:`);
            for (let i = 0; i < refs.length; i += BATCH) {
                const part = refs.slice(i, i + BATCH);
                const r = await passesPost('reentry', { ...scope, refs: part, fresh, send, label: label.trim() }, { timeoutMs: 120000 });
                if (!r.ok) out.failed.push(...part.map(ref => ({ ref, error: r.error })));
                else {
                    r.data.results.forEach((x) => {
                        if (x.outcome === 'failed') out.failed.push(x);
                        else if (x.outcome === 'skipped') out.skipped.push(x);
                        else {
                            out.done += 1;
                            if (x.channels) out.sent += 1;
                            if (fresh && rows.find(row => row.ref === x.ref)?.source === 'sheet') out.sheets += 1;
                        }
                    });
                }
                count(Math.min(refs.length, i + BATCH), refs.length, `${verb}:`);
            }
            return { ...out, fresh };
        };
        start({
            title: fresh ? 'New QR codes' : 'Restarting passes',
            work,
            text: () => `${out.done} ${out.done === 1 ? 'pass' : 'passes'} ${fresh ? 'given a new QR code' : 'restarted'}${out.sent ? `, ${out.sent} sent` : ''}${out.failed.length ? `, ${out.failed.length} failed` : ''}.`,
            onDone: setResults,
        });
    };

    const confirm = () => {
        const day = label.trim();
        const fresh = how === 'fresh';
        ask({
            title: fresh ? `Send ${plural(targets.length, 'new QR code')}?` : `Restart ${plural(targets.length, 'pass', 'passes')}?`,
            body: (
                <>
                    <p>
                        {fresh
                            ? `Each of these ${plural(targets.length, 'pass', 'passes')} (${plural(people, 'person', 'people')}) gets a new QR code${day ? ` for ${day}` : ''}. The QR codes they have now stop working at the gate.`
                            : `These ${plural(targets.length, 'pass', 'passes')} (${plural(people, 'person', 'people')}) are no longer checked in, so the QR codes they already have get them in once more${day ? ` on ${day}` : ''}. Earlier check-ins are kept in the pass's history.`}
                    </p>
                    {send
                        ? <p>{toSend.length ? `${plural(toSend.length, 'holder')} ${toSend.length === 1 ? 'gets' : 'get'} ${fresh ? 'the new pass' : 'their pass again'} by email, WhatsApp and in the app.` : 'No one here has an email or phone to send to.'}</p>
                        : <p>Nothing is sent. {fresh ? 'Holders only see the new code if they open their pass in the app.' : ''}</p>}
                    {fresh && sheetsPicked > 0 && <p className="font-semibold text-amber-700 dark:text-amber-300">{sheetsPicked === 1 ? '1 ticket-sheet QR gets a new code' : `${sheetsPicked} ticket-sheet QRs get new codes`} too: download those sheets again and send the new links to the POCs.</p>}
                </>
            ),
            confirmLabel: fresh ? 'Send new QR codes' : 'Restart passes',
            action: run,
        });
    };

    const busy = Boolean(job);
    const footer = (
        <div className="flex w-full flex-wrap items-center gap-2">
            {job ? <div className="w-full"><JobProgress job={job} /></div>
                : <span className="mr-auto text-[12px] text-gray-500">{targets.length ? `${plural(targets.length, 'pass', 'passes')} · ${plural(people, 'person', 'people')}` : ''}</span>}
            <Button variant="accent" className="h-11" onClick={confirm} disabled={!rows || busy || !targets.length}>
                {busy ? <Spinner /> : how === 'fresh' ? <QrCode size={14} /> : <RotateCcw size={14} />}
                {' '}{how === 'fresh' ? `Send ${targets.length || ''} new QR ${targets.length === 1 ? 'code' : 'codes'}` : `Restart ${targets.length || ''} ${targets.length === 1 ? 'pass' : 'passes'}`}
            </Button>
        </div>
    );

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="Passes for another day"
            subtitle={rows ? `${title ? `${title} · ` : ''}${plural(rows.length, 'pass', 'passes')}, ${checkedIn} checked in` : title}
            footer={tab === 'again' ? footer : (job ? footer : null)}
            size="lg"
        >
            {!rows && !loadError && <div className="flex justify-center py-16"><Spinner /></div>}
            {loadError && <p className="rounded-2xl bg-red-500/[0.06] p-4 text-[14px] text-red-700 dark:text-red-300">{loadError}</p>}
            {rows && (
                <div className="mb-5">
                    <SegmentedTabs value={tab} onChange={(v) => !busy && setTab(v)} items={[{ value: 'again', label: 'Let in again', icon: CalendarPlus }, { value: 'cancel', label: 'Cancel a day', icon: Ban }]} />
                </div>
            )}
            {rows && tab === 'cancel' && (
                <CancelDayPanel rows={rows} scope={scope} title={title} ask={ask} busy={busy} send={start} />
            )}
            {rows && tab === 'again' && (
                <div className="space-y-5">
                    <p className="text-[13px] text-gray-500">
                        For a show over more than one day, when everyone collects a new band each day: let the passes already sent through {campaignId ? 'this campaign' : 'ticket sales and campaigns'} in again.
                    </p>

                    <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                        <Field label="Which day is this for?" hint="Shown on their pass and in the message, e.g. Day 2.">
                            <input className={fieldCls} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Day 2" disabled={busy} />
                        </Field>
                        <SegmentedTabs
                            value={how}
                            onChange={(v) => !busy && setHow(v)}
                            items={[{ value: 'restart', label: 'Same QR, again', icon: RotateCcw }, { value: 'fresh', label: 'New QR codes', icon: QrCode }]}
                        />
                    </div>
                    <p className="rounded-2xl bg-black/[0.03] px-4 py-3 text-[13px] text-gray-600 dark:bg-white/[0.04] dark:text-zinc-300">
                        {how === 'fresh'
                            ? 'Each pass gets a new code. The QR people have now (and any screenshot of it) is refused at the gate, so only the new pass gets in.'
                            : 'The QR people already have gets them in once more. Nothing new to show: the scanner just lets them in again.'}
                    </p>

                    <label className="flex cursor-pointer items-start gap-3">
                        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald-500" checked={send} disabled={busy} onChange={(e) => setSend(e.target.checked)} />
                        <span className="text-[14px]">
                            <span className="font-semibold">Send each person their pass {how === 'fresh' ? '(the new one)' : 'again'}</span>
                            <span className="block text-[12px] text-gray-500">By email, WhatsApp and in the app, with the day’s label. Ticket-sheet QRs aren’t sent to anyone.</span>
                        </span>
                    </label>

                    {results && (
                        <div className={cn('space-y-1 rounded-2xl px-4 py-3 text-[13px]', results.failed.length ? 'bg-amber-500/10 text-amber-800 dark:text-amber-200' : 'bg-emerald-500/10 text-emerald-800 dark:text-neon-green')}>
                            <p className="font-semibold">{plural(results.done, 'pass', 'passes')} {results.fresh ? 'got a new QR code' : 'restarted'}{results.sent ? `, ${results.sent} sent` : ''}.</p>
                            {results.sheets > 0 && <p>Download the ticket sheets again: {plural(results.sheets, 'QR')} on them now have new codes.</p>}
                            {results.skipped.length > 0 && <p>{plural(results.skipped.length, 'pass', 'passes')} left as they were: {[...new Set(results.skipped.map(x => x.error).filter(Boolean))].join('; ')}.</p>}
                            {results.failed.slice(0, 6).map(x => <p key={x.ref} className="flex items-center gap-1.5"><AlertTriangle size={13} /> {x.ref}: {x.error || 'Failed'}</p>)}
                            {results.failed.length > 6 && <p>…and {results.failed.length - 6} more. Try those again.</p>}
                        </div>
                    )}

                    {rows.length === 0 ? (
                        <p className="rounded-2xl bg-black/[0.03] px-4 py-3 text-[13px] text-gray-500 dark:bg-white/[0.04]">No passes have been sent {campaignId ? 'in this campaign' : 'for this event'} yet.</p>
                    ) : (
                        <section className="space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                                {!campaignId && (
                                    <div className="max-w-full overflow-x-auto">
                                        <SegmentedTabs value={filter} onChange={setFilter} items={FILTERS.filter(f => f.value === 'all' || counts[f.value]).map(f => ({ ...f, count: counts[f.value] || 0 }))} />
                                    </div>
                                )}
                                <label className="flex h-9 cursor-pointer items-center gap-2 rounded-xl px-2 text-[13px] font-semibold text-gray-600 dark:text-zinc-300">
                                    <input type="checkbox" className="h-4 w-4 accent-emerald-500" checked={onlyIn} onChange={(e) => setOnlyIn(e.target.checked)} />
                                    Only those checked in
                                </label>
                            </div>
                            <SearchInput value={search} onChange={setSearch} placeholder="Search a name, phone, email or code" />
                            <div className="flex flex-wrap items-center gap-2 text-[12px] text-gray-500">
                                <span>{plural(shownUsable.filter(r => picked.has(r.ref)).length, 'pass', 'passes')} ticked of {shownUsable.length} shown</span>
                                <button type="button" className="font-semibold text-emerald-700 hover:underline disabled:opacity-40 dark:text-neon-green" disabled={busy} onClick={() => pickShown(true)}>Tick all shown</button>
                                <button type="button" className="font-semibold text-gray-600 hover:underline disabled:opacity-40 dark:text-zinc-300" disabled={busy} onClick={() => pickShown(false)}>Untick all shown</button>
                            </div>
                            <ul className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                                {visible.map(r => (
                                    <li key={r.ref} className={cn('flex items-center gap-2 py-2 pl-1 pr-3', r.blocked && 'text-gray-500')}>
                                        {r.blocked ? <span className="w-10 shrink-0" /> : <SelectBox checked={picked.has(r.ref)} onChange={(on) => !busy && toggle(r.ref, on)} label={`Pick ${r.name || r.code}`} />}
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[14px] font-semibold">{r.name || 'No name'}</span>
                                            <span className="block truncate text-[12px] text-gray-500">
                                                {[SOURCE[r.source], r.campaignTitle && !campaignId ? r.campaignTitle : null, r.tier, r.day, (Number(r.qty) || 1) > 1 ? `admits ${r.qty}` : null].filter(Boolean).join(' · ')}
                                            </span>
                                            <span className="block font-mono text-[11px] text-gray-500">{r.code}</span>
                                        </span>
                                        <span className="flex shrink-0 flex-wrap justify-end gap-1">
                                            {r.blocked ? <Badge tone="gray">{r.blocked}</Badge> : null}
                                            {r.checkedIn && <Badge tone="green">Checked in</Badge>}
                                            {r.label && <Badge tone="blue">{r.label}</Badge>}
                                            {!r.blocked && r.source !== 'sheet' && !r.reachable && <Badge tone="amber">No contact</Badge>}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            {!showAll && shown.length > visible.length && (
                                <Button variant="secondary" className="h-10 w-full" onClick={() => setShowAll(true)}>Show all {shown.length}</Button>
                            )}
                        </section>
                    )}
                </div>
            )}
            {confirmSheet}
        </Sheet>
    );
};

export default ReentrySheet;
