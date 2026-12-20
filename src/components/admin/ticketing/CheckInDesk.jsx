import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ScanLine from 'lucide-react/dist/esm/icons/scan-line';
import UserCheck from 'lucide-react/dist/esm/icons/user-check';
import Undo2 from 'lucide-react/dist/esm/icons/undo-2';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import Users from 'lucide-react/dist/esm/icons/users';
import Search from 'lucide-react/dist/esm/icons/search';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { Button, Badge, SearchInput, SegmentedTabs, EmptyState } from '../ui';
import { accent } from '../theme';
import { Panel, Meter, useConfirm, useBusy } from './kit';
import { formatDateTime } from './format';
import { passesPost } from '../../../lib/passesApi';
import { buildCheckInRows, eventCheckInDays, defaultCheckInDay, checkInSummary, isInOn, istToday, dayLabel, SOURCE_LABELS } from './checkins';

const SOURCE_TONES = { order: 'orange', sheet: 'blue', campaign: 'violet', guestlist: 'fuchsia' };

/*
 * Door check-in for one event: ticket buyers, guestlist entries, ticket-sheet
 * QRs and creator tickets in one list, for when a QR won't scan or someone
 * gives their name. Writes the same fields as the camera scanner (passes go
 * through the same server check-in), so both always agree.
 */
const PAGE = 300;

const CheckInDesk = ({ event, eventId, guestlistIds = [], orders, guestEntries, passes = [], sheetTitles = {} }) => {
    const addToast = useStore(s => s.addToast);
    const setTicketCheckIn = useStore(s => s.setTicketCheckIn);
    const setGuestCheckIn = useStore(s => s.setGuestCheckIn);
    const [search, setSearch] = useState('');
    const [pickedView, setView] = useState(null);
    const [kind, setKind] = useState(null); // only bought tickets, ticket sheets, creator tickets or guestlist
    const [limit, setLimit] = useState(PAGE);
    const [busy, run] = useBusy();
    const [ask, confirmSheet] = useConfirm();

    const rows = useMemo(() => buildCheckInRows({ orders, guestEntries, passes, sheetTitles }), [orders, guestEntries, passes, sheetTitles]);
    const days = useMemo(() => eventCheckInDays(event, rows, passes), [event, rows, passes]);
    const [pickedDay, setDay] = useState(null);
    // A show over several days opens on today while it runs; a finished one on every day.
    const day = pickedDay && (pickedDay === 'all' || days.includes(pickedDay)) ? pickedDay : defaultCheckInDay(days);
    const today = istToday();
    // Check-ins are written for today; on another day's view the list is read-only.
    const canAct = day === 'all' ? !(days.length > 1 && days.includes(today)) : day === today;
    const people = useMemo(() => rows.map(r => ({ ...r, in: isInOn(r, day) })), [rows, day]);
    const summary = useMemo(() => checkInSummary(rows, day, days), [rows, day, days]);

    const admitted = people.filter(p => p.admissible);
    const { expected, arrived } = summary;
    const anyDayIn = useMemo(() => rows.reduce((a, r) => a + (isInOn(r, 'all') ? r.count : 0), 0), [rows]);

    const scannedCount = admitted.filter(p => p.checkedIn).length;
    // While the show is on, the desk opens on who hasn't arrived; after it, on everyone scanned.
    const view = pickedView || (scannedCount > 0 && !days.includes(today) ? 'scanned' : 'waiting');

    const q = search.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    const visible = people.filter(p => {
        if (q) {
            // Searching shows everyone, including unpaid, so staff can explain why.
            return [p.name, p.email, p.ref].some(v => v.toLowerCase().includes(q))
                || (digits.length >= 3 && p.phone.replace(/\D/g, '').includes(digits));
        }
        if (!p.admissible) return false;
        if (kind && p.source !== kind) return false;
        if (view === 'scanned') return p.checkedIn;
        if (view === 'waiting') return !p.in;
        if (view === 'in') return p.in;
        return true;
    })
        // Scanned on any day: the newest scan first, and shown as in whatever day is picked.
        .map(p => (view === 'scanned' && !q ? { ...p, in: p.checkedIn } : p));
    if (view === 'scanned' && !q) visible.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));

    // A pass goes through the scanner's own server check-in (it can't be undone here).
    const checkInPass = async (p) => {
        // p.ref is the code on its QR now (a pass sent again with a new QR refuses its old one).
        const res = await passesPost('checkin', { code: p.ref, eventId, guestlistIds }, { timeoutMs: 15000 });
        if (!res.ok) throw new Error(res.error || 'Check-in failed');
        const r = res.data;
        if (r.reason === 'admitted' || r.reason === 'already') return r.reason;
        throw new Error(r.message || "This pass can't be checked in.");
    };

    const multi = days.length > 1;
    const write = (p, on) => {
        const forDay = multi ? today : null;
        return p.kind === 'ticket' ? setTicketCheckIn(p.id, on, forDay) : setGuestCheckIn(p.glId, p.id, on, forDay);
    };

    const toggle = (p) => {
        if (!p.admissible) return;
        if (view === 'scanned' && p.in) { addToast(`Scanned ${p.days.map(dayLabel).join(', ') || ''}`.trim(), 'info', { title: p.name }); return; }
        if (!canAct) { addToast(day === 'all' ? 'Pick today to check people in.' : `This is ${dayLabel(day)}. Check-ins are for today.`, 'info'); return; }
        // A QR scan is kept on the pass itself, so it can't be undone from the desk.
        if (p.in && (p.kind === 'pass' || p.scanned)) { addToast('QR check-ins can’t be undone from here.', 'info'); return; }
        if (p.kind === 'pass') {
            run(p.key, 'in', async () => {
                const outcome = await checkInPass(p);
                if (outcome === 'already') addToast('Someone already checked this pass in.', 'info', { title: `${p.name}: already in` });
                else addToast(p.count > 1 ? `All ${p.count} people on this pass are in.` : `${p.name} checked in.`, 'success', p.count > 1 ? { title: `${p.name} checked in` } : undefined);
            }, { errorTitle: "Couldn't check them in", errorMessage: 'Check your connection and try again.' });
            return;
        }
        if (p.in) {
            ask({
                title: `Undo check-in for ${p.name}?`,
                body: 'Use this if they were checked in by mistake. Their pass will scan as valid again.',
                confirmLabel: 'Undo check-in',
                danger: true,
                action: async () => { await write(p, false); addToast('Check-in undone.', 'info'); },
            });
            return;
        }
        run(p.key, 'in', async () => {
            await write(p, true);
            addToast(p.count > 1 ? `All ${p.count} people on this pass are in.` : `${p.name} checked in.`, 'success', p.count > 1 ? { title: `${p.name} checked in` } : undefined);
        }, { errorTitle: "Couldn't check them in", errorMessage: 'Check your connection and try again.' });
    };

    const pct = expected ? Math.round((arrived / expected) * 100) : 0;

    return (
        <div className="space-y-4">
            {multi && (
                <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                    <SegmentedTabs value={day} onChange={setDay} items={[
                        ...days.map((d, i) => ({ value: d, label: `Day ${i + 1} · ${dayLabel(d)}${d === today ? ' (today)' : ''}`, count: summary.perDay[i]?.in })),
                        { value: 'all', label: 'All days', count: anyDayIn },
                    ]} />
                </div>
            )}
            <Panel className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-4">
                    <div>
                        <p className="text-[12px] font-bold text-gray-500">{multi ? (day === 'all' ? 'People in, any day' : `People in on ${dayLabel(day)}`) : 'People in'}</p>
                        <p className="text-[32px] font-extrabold leading-none tracking-tight tabular-nums">{arrived}<span className="text-gray-400"> / {expected}</span></p>
                        <p className="mt-1 text-[12px] text-gray-500">{pct}% arrived · {expected - arrived} {canAct ? 'still to come' : 'didn’t come'}</p>
                        {multi && day !== 'all' && (
                            <button type="button" onClick={() => setDay('all')} className="mt-1 text-left text-[12px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {anyDayIn} checked in across all days ({summary.perDay.map((d, i) => `Day ${i + 1}: ${d.in}`).join(' · ')}) ›
                            </button>
                        )}
                    </div>
                    <Button as={Link} to={`/admin/scanner?eventId=${encodeURIComponent(eventId)}`} variant="accent" className="h-12 px-5">
                        <ScanLine size={17} /> Scan QR
                    </Button>
                </div>
                <Meter className="mt-4 h-3" max={expected || 1} label="Arrivals" segments={['order', 'sheet', 'campaign', 'guestlist'].map(k => ({ value: summary.bySource[k].in, tone: SOURCE_TONES[k] }))} />
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {/* Tap one to list only that kind of ticket. */}
                    {['order', 'sheet', 'campaign', 'guestlist'].filter(k => summary.bySource[k].passes > 0).map(k => (
                        <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(kind === k ? null : k); setLimit(PAGE); }}
                            className={cn('rounded-xl px-3 py-2 text-left transition-colors', kind === k ? cn(accent(SOURCE_TONES[k]).soft, 'ring-2 ring-current', accent(SOURCE_TONES[k]).text) : 'bg-black/[0.03] hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.07]')}>
                            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-gray-500"><span className={cn('h-2 w-2 rounded-full', accent(SOURCE_TONES[k]).dot)} />{SOURCE_LABELS[k]}</p>
                            <p className="text-[18px] font-extrabold tabular-nums text-gray-900 dark:text-white">{summary.bySource[k].in}<span className="text-[13px] text-gray-400"> / {summary.bySource[k].expected}</span></p>
                        </button>
                    ))}
                </div>
            </Panel>

            <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 -mx-4 space-y-3 bg-[#f6f7f9]/95 px-4 py-2 backdrop-blur dark:bg-[#07080b]/95 sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
                <SearchInput value={search} onChange={setSearch} placeholder="Name, phone, email or booking ref" />
                {!q && (
                    <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                        <SegmentedTabs value={view} onChange={(v) => { setView(v); setLimit(PAGE); }} items={[
                            { value: 'waiting', label: 'Not arrived', count: admitted.filter(p => !p.in && (!kind || p.source === kind)).length },
                            { value: 'in', label: multi && day !== 'all' ? `Checked in ${dayLabel(day)}` : 'Checked in', count: admitted.filter(p => p.in && (!kind || p.source === kind)).length },
                            ...(multi || scannedCount ? [{ value: 'scanned', label: multi ? 'Scanned, all days' : 'Scanned', count: admitted.filter(p => p.checkedIn && (!kind || p.source === kind)).length }] : []),
                            { value: 'all', label: 'Everyone', count: admitted.filter(p => !kind || p.source === kind).length },
                        ]} />
                        {kind && (
                            <p className="mt-2 text-[12px] text-gray-500">Only {SOURCE_LABELS[kind].toLowerCase()} · <button type="button" className="font-semibold underline" onClick={() => setKind(null)}>show all kinds</button></p>
                        )}
                    </div>
                )}
            </div>

            {visible.length === 0 ? (
                <Panel>
                    <EmptyState
                        icon={q ? Search : UserCheck}
                        tone="green"
                        title={q ? 'Nobody matches' : view === 'waiting' ? (admitted.length ? 'Everyone is in' : 'Nobody to check in yet') : 'Nobody yet'}
                        description={q ? 'Check the spelling, or try their phone number or booking ref.' : view === 'waiting' ? (admitted.length ? 'All admitted guests have checked in.' : 'Verified ticket buyers and approved guests show up here.') : 'Checked-in guests show up here.'}
                    />
                </Panel>
            ) : (
                <Panel className="overflow-hidden">
                    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                        {visible.slice(0, limit).map(p => (
                            <li key={p.key} className={cn('flex items-center gap-2.5 px-3 py-3 sm:gap-3 sm:px-4', p.in && accent('green').soft)}>
                                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11',
                                    p.in ? accent('green').chip : p.kind !== 'guest' ? accent('orange').chip : accent('fuchsia').chip)}>
                                    {p.in ? <UserCheck size={18} /> : p.kind === 'guest' ? <Users size={18} /> : <Ticket size={18} />}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[15px] font-bold">{p.name}</p>
                                    <p className="truncate text-[12px] text-gray-500">{p.detail}</p>
                                    {/* The code on its own line, so it can be matched against a pass even on a narrow phone. */}
                                    {p.ref && <p className="truncate font-mono text-[12px] font-semibold tracking-wide text-gray-500">{p.ref}</p>}
                                    {p.in && p.at && <p className={cn('text-[12px] font-semibold', accent('green').text)}>In at {formatDateTime(p.at)}{multi && p.days.length > 0 ? ` · ${p.days.map(d => `Day ${days.indexOf(d) + 1}`).join(', ')}` : ''}</p>}
                                    {!p.in && multi && p.days.length > 0 && <p className="text-[12px] font-semibold text-gray-500">Came on {p.days.map(d => `Day ${days.indexOf(d) + 1}`).join(', ')}</p>}
                                    {!p.admissible && <Badge tone="amber" className="mt-1">{p.kind === 'ticket' ? "Payment not verified" : 'Not approved yet'}</Badge>}
                                </div>
                                {p.admissible && (canAct || p.in) && (
                                    <Button
                                        variant={p.in ? 'ghost' : 'success'}
                                        onClick={() => toggle(p)}
                                        disabled={Boolean(busy[p.key])}
                                        className={cn('h-12 shrink-0', p.in ? 'min-w-[76px] px-3' : 'min-w-[100px] sm:min-w-[112px]')}
                                    >
                                        {p.in ? (p.kind === 'pass' || p.scanned || !canAct || view === 'scanned' ? <><UserCheck size={15} /> In</> : <><Undo2 size={15} /> Undo</>) : <><UserCheck size={16} /> {busy[p.key] ? 'Saving…' : p.count > 1 ? `Admit ${p.count}` : 'Check in'}</>}
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                    {visible.length > limit && (
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <p className="text-[12px] text-gray-500">Showing {limit} of {visible.length}.</p>
                            <Button variant="secondary" className="h-10" onClick={() => setLimit(l => l + PAGE)}>Show {Math.min(PAGE, visible.length - limit)} more</Button>
                        </div>
                    )}
                </Panel>
            )}
            {confirmSheet}
        </div>
    );
};

export default CheckInDesk;
