import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Plane from 'lucide-react/dist/esm/icons/plane';
import Plus from 'lucide-react/dist/esm/icons/plus';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import Pencil from 'lucide-react/dist/esm/icons/pencil';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import Copy from 'lucide-react/dist/esm/icons/copy';
import Check from 'lucide-react/dist/esm/icons/check';
import Download from 'lucide-react/dist/esm/icons/download';
import Users from 'lucide-react/dist/esm/icons/users';
import Receipt from 'lucide-react/dist/esm/icons/receipt';
import IndianRupee from 'lucide-react/dist/esm/icons/indian-rupee';
import Clock from 'lucide-react/dist/esm/icons/clock';
import TriangleAlert from 'lucide-react/dist/esm/icons/triangle-alert';
import Bell from 'lucide-react/dist/esm/icons/bell';
import CalendarClock from 'lucide-react/dist/esm/icons/calendar-clock';
import Ban from 'lucide-react/dist/esm/icons/ban';
import Pin from 'lucide-react/dist/esm/icons/pin';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Phone from 'lucide-react/dist/esm/icons/phone';
import IdCard from 'lucide-react/dist/esm/icons/id-card';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import Sheet from '../../components/admin/Sheet';
import { Button, Badge, SearchInput, SegmentedTabs, EmptyState, StatTile } from '../../components/admin/ui';
import { Panel, useConfirm } from '../../components/admin/ticketing/kit';
import { fieldCls } from '../../components/admin/uploads/UploadKit';
import TripBuilder from '../../components/admin/ghumi/TripBuilder';
import TripMenu from '../../components/admin/ghumi/TripMenu';
import TripTools from '../../components/admin/ghumi/TripTools';
import { GhumiLockup, GHUMI } from '../../components/app/GhumiBrand';
import { useStore } from '../../lib/store';
import { callTicketApi } from '../../lib/ticketApi';
import { toCsv } from '../../lib/ticketing';
import { BOOKING_STATE_LABEL, GHUMI_ONLY_ROLE, ID_RETENTION_DAYS, genderLabel, idTypeLabel, istDay } from '../../lib/trips';
import { sizedImage } from '../../lib/image';
import { APP_ORIGIN } from '../../app/host';
import { cn } from '../../lib/utils';

/*
 * Ghumi Ghumi India's own admin: its trips, and for each trip the bookings,
 * what's been collected and what's still due, the travellers' details, and the
 * overdue bookings to chase or cancel.
 *
 * Everything here goes through the trips API (api/_lib/trips.js), never the
 * database directly: the 'ghumi_admin' role isn't Newbi staff, so this is the
 * one part of the admin it can open, and it sees nothing of Newbi's events,
 * creators or finance. Newbi's own admins and founders can open it too.
 *
 * ?trip=<id> opens a trip; ?new=1 starts a new one.
 */

const inr = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;
const day = (d, withYear = false) => {
    const v = String(d || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
    return new Date(`${v}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
};
const dates = (t) => (t.endDate && t.endDate > t.date ? `${day(t.date)} – ${day(t.endDate, true)}` : day(t.date, true));
const STATE_TONE = { ready: 'green', due: 'amber', overdue: 'red', cancelled: 'gray', pending: 'gray' };

const useApi = () => {
    const addToast = useStore(s => s.addToast);
    return useCallback(async (action, body, { quiet = false } = {}) => {
        const res = await callTicketApi(action, body, { timeoutMs: 30000 });
        if (!res.ok && !quiet) addToast(res.unavailable ? 'Check your connection and try again.' : res.error || 'Please try again.', 'error', { title: 'That didn’t work' });
        return res;
    }, [addToast]);
};

const StateBadge = ({ row }) => (
    <Badge tone={STATE_TONE[row.state]}>
        {row.state === 'due' && row.daysLeft !== null ? `${BOOKING_STATE_LABEL.due} · ${row.daysLeft === 0 ? 'due today' : `${row.daysLeft}d left`}`
            : row.state === 'overdue' ? `Overdue by ${Math.abs(row.daysLeft)}d` : BOOKING_STATE_LABEL[row.state]}
    </Badge>
);

/* What a booking still owes, in words. */
const owes = (row) => [row.needsPay ? `Balance ${inr(row.balance)}` : '', row.needsDetails ? 'Traveller details' : ''].filter(Boolean).join(' · ');

const Line = ({ label, children }) => (children ? (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[13.5px]">
        <span className="shrink-0 text-gray-500 dark:text-zinc-400">{label}</span>
        <span className="min-w-0 text-right font-semibold">{children}</span>
    </div>
) : null);

const BookingSheet = ({ orderId, trip, onClose, onChanged }) => {
    const api = useApi();
    const addToast = useStore(s => s.addToast);
    const [ask, confirmSheet] = useConfirm();
    const [data, setData] = useState(null);
    const [mode, setMode] = useState(null); // 'extend' | 'paid' | 'cancel'
    const [value, setValue] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        setData(null); setMode(null); setValue('');
        if (!orderId) return;
        api('ghumi-booking', { orderId }).then(res => { if (res.ok) setData(res.data); });
    }, [orderId, api]);

    const b = data?.booking;
    const act = async (body, done) => {
        setBusy(true);
        const res = await api('ghumi-booking-action', { orderId, ...body });
        setBusy(false);
        if (!res.ok) return false;
        setData(d => ({ ...d, booking: res.data.booking }));
        onChanged();
        setMode(null); setValue('');
        addToast(done, 'success');
        return true;
    };

    const remind = () => ask({
        title: `Remind ${b.name.split(' ')[0] || 'them'}?`,
        body: `They get an email and an app notification now${b.phone ? ', and a WhatsApp message once Meta approves the reminder template' : ''}: ${owes(b).toLowerCase() || 'their booking'}${b.dueDate ? `, due by ${day(b.dueDate)}` : ''}.`,
        confirmLabel: 'Send reminder',
        action: async () => { if (!(await act({ do: 'remind' }, 'Reminder sent.'))) throw new Error('not sent'); },
    });

    return (
        <Sheet open={Boolean(orderId)} onClose={busy ? () => {} : onClose} size="lg" title={b ? b.name || 'Booking' : 'Booking'} subtitle={b ? `${b.ref} · ${b.people} ${b.people === 1 ? 'traveller' : 'travellers'}` : undefined}>
            {!data ? <p className="py-10 text-center text-[14px] text-gray-500">Loading the booking…</p> : (
                <div className="space-y-4">
                    <Panel className="p-4">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                            <StateBadge row={b} />
                            {b.plan === 'part' && <Badge tone="indigo">Part payment</Badge>}
                            {b.coupon && <Badge tone="gray">Coupon {b.coupon}</Badge>}
                        </div>
                        <Line label="Packages">{b.items.map(i => `${i.count}× ${i.name}`).join(', ')}</Line>
                        {b.platformFee > 0 && <Line label="Platform fee">{inr(b.platformFee)}</Line>}
                        <Line label="Trip total">{inr(b.total)}</Line>
                        <Line label="Paid">{inr(b.paid)}</Line>
                        <Line label="Balance">{b.balance > 0 ? inr(b.balance) : 'Nothing left'}</Line>
                        <Line label="Due by">{b.dueDate ? day(b.dueDate, true) : ''}</Line>
                        <Line label="Booked on">{b.createdAt ? new Date(b.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''}</Line>
                        <Line label="Phone">{b.phone && <a className="text-sky-600 dark:text-neon-blue" href={`tel:${b.phone}`}>{b.phone}</a>}</Line>
                        <Line label="Email">{b.email && <a className="break-all text-sky-600 dark:text-neon-blue" href={`mailto:${b.email}`}>{b.email}</a>}</Line>
                        {b.state === 'cancelled' && <Line label="Cancelled">{b.cancelReason || 'By the team'}</Line>}
                        {b.lastReminderAt && <Line label="Last reminder">{new Date(b.lastReminderAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</Line>}
                    </Panel>

                    {b.payments.length > 0 && (
                        <Panel className="p-4">
                            <h3 className="mb-1 text-[14px] font-extrabold">Payments</h3>
                            {b.payments.map(p => (
                                <Line key={p.id} label={`${p.kind === 'booking' ? 'Booking amount' : p.kind === 'manual' ? 'Balance, taken by the team' : 'Balance'} · ${new Date(p.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}>
                                    {inr(p.amount)}<span className="block text-[11.5px] font-normal text-gray-500">{p.kind === 'manual' ? `${p.note}${p.by ? ` · ${p.by}` : ''}` : p.id}</span>
                                </Line>
                            ))}
                        </Panel>
                    )}

                    <Panel className="p-4">
                        <h3 className="flex items-center gap-2 text-[14px] font-extrabold"><IdCard size={16} /> Travellers</h3>
                        {data.purgedAt ? (
                            <p className="mt-2 text-[13px] text-gray-500">The traveller details and ID photos were deleted {ID_RETENTION_DAYS} days after the trip, on {day(data.purgedAt, true)}.</p>
                        ) : data.travellers.length === 0 ? (
                            <>
                                {b.names?.some(Boolean) && (
                                    <ul className="mt-2 divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                                        {b.names.map((n, i) => (
                                            <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                                                <p className="min-w-0 truncate text-[14px] font-bold">{n || `Traveller ${i + 1}`}{b.genders?.[i] ? <span className="font-normal text-gray-500"> · {genderLabel(b.genders[i])}</span> : null}</p>
                                                <Badge tone="amber">No ID yet</Badge>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <p className="mt-2 text-[13px] text-gray-500">IDs and the emergency contact aren’t added yet. {b.state !== 'cancelled' && 'Send a reminder to ask for them.'}</p>
                            </>
                        ) : (
                            <ul className="mt-2 divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                                {data.travellers.map((t, i) => (
                                    <li key={i} className="flex items-start justify-between gap-3 py-2.5">
                                        <div className="min-w-0">
                                            <p className="text-[14px] font-bold">{t.name || `Traveller ${i + 1}`}{(t.age || t.gender || b.genders?.[i]) ? <span className="font-normal text-gray-500"> · {[t.age, genderLabel(t.gender || b.genders?.[i])].filter(Boolean).join(', ')}</span> : null}</p>
                                            <p className="text-[12.5px] text-gray-600 dark:text-zinc-400">{idTypeLabel(t.idType)} <span className="font-mono">{t.idNumber}</span></p>
                                        </div>
                                        {data.photos[i]
                                            ? <Button as="a" href={data.photos[i]} target="_blank" rel="noopener noreferrer" size="sm" className="h-10 shrink-0"><ExternalLink size={13} /> ID photo</Button>
                                            : <Badge tone="amber">No photo</Badge>}
                                    </li>
                                ))}
                            </ul>
                        )}
                        {data.emergency && (
                            <div className="mt-3 rounded-xl bg-black/[0.03] p-3 dark:bg-white/[0.04]">
                                <p className="text-[11px] font-black uppercase tracking-widest text-gray-500">Emergency contact</p>
                                <p className="mt-1 text-[14px] font-bold">{data.emergency.name} <span className="font-normal text-gray-500">· {data.emergency.relation}</span></p>
                                <a className="inline-flex min-h-[32px] items-center gap-1.5 text-[13.5px] font-bold text-sky-600 dark:text-neon-blue" href={`tel:${data.emergency.phone}`}><Phone size={13} /> {data.emergency.phone}</a>
                            </div>
                        )}
                        {data.notes && <p className="mt-3 text-[13px] text-gray-700 dark:text-zinc-300"><span className="font-bold">Note from them:</span> {data.notes}</p>}
                        {data.travellers.length > 0 && !data.purgedAt && <p className="mt-3 text-[12px] text-gray-500">ID photo links stop working after 10 minutes; open the booking again for new ones. Everything here is deleted {ID_RETENTION_DAYS} days after the trip ends.</p>}
                    </Panel>

                    {b.state !== 'cancelled' && (
                        <Panel className="space-y-3 p-4">
                            <h3 className="text-[14px] font-extrabold">Actions</h3>
                            {mode === null && (
                                <div className="grid grid-cols-2 gap-2">
                                    <Button className="h-11" onClick={remind} disabled={!['due', 'overdue'].includes(b.state)}><Bell size={14} /> Remind</Button>
                                    <Button className="h-11" onClick={() => { setMode('extend'); setValue(b.dueDate || ''); }}><CalendarClock size={14} /> {b.dueDate ? 'More time' : 'Set a due date'}</Button>
                                    <Button className="h-11" onClick={() => { setMode('paid'); setValue(''); }} disabled={!b.needsPay}><IndianRupee size={14} /> Balance received</Button>
                                    <Button variant="danger" className="h-11" onClick={() => { setMode('cancel'); setValue(''); }}><Ban size={14} /> Cancel booking</Button>
                                </div>
                            )}
                            {mode === 'extend' && (
                                <div className="space-y-2">
                                    <label className="block text-[13px] font-bold" htmlFor="ghumi-due">New due date (balance and traveller details)</label>
                                    <input id="ghumi-due" type="date" className={fieldCls} min={istDay()} max={trip?.date ? String(trip.date).slice(0, 10) : undefined} value={value} onChange={(e) => setValue(e.target.value)} />
                                    <div className="flex gap-2">
                                        <Button className="h-11 flex-1" onClick={() => setMode(null)} disabled={busy}>Back</Button>
                                        <Button variant="accent" className="h-11 flex-1" disabled={busy || !value} onClick={() => act({ do: 'extend', dueDate: value }, 'Due date changed.')}>{busy ? 'Saving…' : 'Save date'}</Button>
                                    </div>
                                </div>
                            )}
                            {mode === 'paid' && (
                                <div className="space-y-2">
                                    <label className="block text-[13px] font-bold" htmlFor="ghumi-paid">How was the balance of {inr(b.balance)} paid?</label>
                                    <input id="ghumi-paid" className={fieldCls} value={value} maxLength={200} onChange={(e) => setValue(e.target.value)} placeholder="Cash at the pickup point · UPI to the team · Bank transfer" />
                                    <p className="text-[12px] text-gray-500">Use this only for money taken outside the app. The booking is marked paid in full and the traveller is told.</p>
                                    <div className="flex gap-2">
                                        <Button className="h-11 flex-1" onClick={() => setMode(null)} disabled={busy}>Back</Button>
                                        <Button variant="accent" className="h-11 flex-1" disabled={busy || value.trim().length < 3} onClick={() => act({ do: 'mark-paid', note: value }, 'Marked as paid in full.')}>{busy ? 'Saving…' : 'Mark paid in full'}</Button>
                                    </div>
                                </div>
                            )}
                            {mode === 'cancel' && (
                                <div className="space-y-2">
                                    <label className="block text-[13px] font-bold" htmlFor="ghumi-cancel">Reason (the traveller sees this)</label>
                                    <input id="ghumi-cancel" className={fieldCls} value={value} maxLength={300} onChange={(e) => setValue(e.target.value)} placeholder={b.state === 'overdue' ? 'Balance or traveller details not received by the due date' : 'Why it’s being cancelled'} />
                                    <p className="text-[12px] text-gray-500">The spot is released and their pass stops working. They’re told by email and in the app. {b.paid > 0 ? `${inr(b.paid)} already paid is not refunded by this: refund it from Razorpay if your terms say so.` : ''} This can’t be undone here.</p>
                                    <div className="flex gap-2">
                                        <Button className="h-11 flex-1" onClick={() => setMode(null)} disabled={busy}>Back</Button>
                                        <Button variant="danger" className="h-11 flex-1" disabled={busy} onClick={() => act({ do: 'cancel', reason: value }, 'Booking cancelled.')}>{busy ? 'Cancelling…' : 'Cancel this booking'}</Button>
                                    </div>
                                </div>
                            )}
                        </Panel>
                    )}
                </div>
            )}
            {confirmSheet}
        </Sheet>
    );
};

const FILTERS = [['all', 'All'], ['due', 'To finish'], ['overdue', 'Overdue'], ['ready', 'All set'], ['cancelled', 'Cancelled']];

const TripView = ({ tripId, onBack, onEdit, onOpen, onDuplicated }) => {
    const api = useApi();
    const isNewbiStaff = useStore(s => s.user?.role) !== GHUMI_ONLY_ROLE;
    const [missing, setMissing] = useState(false);
    const addToast = useStore(s => s.addToast);
    const [data, setData] = useState(null);
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState(null);
    const [copied, setCopied] = useState(false);
    const [exporting, setExporting] = useState(false);

    const load = useCallback(async () => {
        const res = await api('ghumi-trip', { eventId: tripId });
        if (res.ok) setData(res.data); else setMissing(true);
        return res;
    }, [api, tripId]);
    useEffect(() => { setData(null); setMissing(false); load(); }, [load]);

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (data?.bookings || []).filter(r => r.state !== 'pending')
            .filter(r => filter === 'all' || r.state === filter)
            .filter(r => !q || [r.name, r.ref, r.phone, r.email, ...(r.names || [])].some(v => String(v || '').toLowerCase().includes(q)));
    }, [data, filter, search]);
    const count = (state) => (data?.bookings || []).filter(r => r.state !== 'pending' && (state === 'all' || r.state === state)).length;

    if (!data && missing) {
        return (
            <Panel><EmptyState icon={Plane} title="Couldn’t open this trip" description="It may have been deleted, or the connection dropped."
                action={<div className="flex gap-2"><Button className="h-11" onClick={onBack}><ArrowLeft size={14} /> All trips</Button><Button className="h-11" onClick={load}>Try again</Button></div>} /></Panel>
        );
    }
    if (!data) return <Panel><EmptyState icon={Plane} title="Loading the trip…" description="Fetching its bookings." /></Panel>;
    const { event, numbers: n } = data;
    const visible = !event.draft && !event.hiddenByTeam;
    const url = `${APP_ORIGIN}/tickets/${encodeURIComponent(event.id)}`;
    const copy = async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt('Copy the link', url); }
    };

    // The traveller list for the trip leader: one row per traveller, with ID numbers and emergency contacts.
    const exportTravellers = async () => {
        setExporting(true);
        const res = await api('ghumi-trip', { eventId: tripId, manifest: true });
        setExporting(false);
        if (!res.ok) return;
        const live = res.data.bookings.filter(b => !['cancelled', 'pending'].includes(b.state));
        const out = [];
        live.forEach(b => {
            const list = b.travellers?.length ? b.travellers : Array.from({ length: b.people }, () => ({}));
            list.forEach((t, i) => out.push([
                b.ref, t.name || b.names?.[i] || (i === 0 ? b.name : ''), t.age || '', genderLabel(t.gender || b.genders?.[i]), idTypeLabel(t.idType), t.idNumber || '',
                b.items.map(x => `${x.count}x ${x.name}`).join(', '), b.name, b.phone, b.email,
                b.emergency?.name || '', b.emergency?.phone || '', b.emergency?.relation || '', b.notes || '',
                b.platformFee || 0, b.total, b.paid, b.balance, BOOKING_STATE_LABEL[b.state],
            ]));
        });
        if (!out.length) { addToast('There are no bookings to export yet.', 'warning'); return; }
        const csv = toCsv(['Booking', 'Traveller', 'Age', 'Gender', 'ID', 'ID number', 'Package', 'Booked by', 'Phone', 'Email', 'Emergency contact', 'Emergency phone', 'Relation', 'Note', 'Platform fee', 'Trip total', 'Paid', 'Balance', 'Status'], out);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
        a.download = `${(event.title || 'trip').replace(/[^\w]+/g, '-').toLowerCase()}-travellers.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" onClick={onBack} className="-ml-2 h-10"><ArrowLeft size={15} /> All trips</Button>
                <div className="ml-auto flex flex-wrap justify-end gap-2">
                    <Button className="h-11" onClick={() => onEdit(event)}><Pencil size={14} /> Edit trip</Button>
                    <Button className="h-11" onClick={exportTravellers} disabled={exporting}><Download size={14} /> {exporting ? 'Preparing…' : 'Traveller list'}</Button>
                    {visible && <Button className="h-11" onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy link'}</Button>}
                    {visible && <Button as="a" href={url} target="_blank" rel="noopener noreferrer" variant="accent" className="h-11"><ExternalLink size={14} /> View page</Button>}
                    <TripMenu
                        trip={{ id: event.id, title: event.title, image: event.image, draft: event.draft === true, hidden: event.hiddenByTeam === true, listed: event.listed !== false, salesPaused: event.salesPaused === true, isPinned: event.isPinned === true }}
                        dates={Math.max(1, data.departures?.length || 0)} bookings={data.liveBookings ?? n.bookings} when={dates(event)}
                        onEdit={() => onEdit(event)} onChanged={load} onDeleted={onBack} onDuplicated={onDuplicated}
                    />
                </div>
            </div>

            {data.departures?.length > 1 && (
                // The trip's dates: each has its own bookings. Tap one to see it.
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-black uppercase tracking-widest text-gray-500">Dates</span>
                    {data.departures.map(d => (
                        <button key={d.id} type="button" onClick={() => d.id !== event.id && onOpen(d.id)} aria-current={d.id === event.id ? 'true' : undefined}
                            className={cn('min-h-[36px] rounded-full border-2 px-3.5 text-[13px] font-bold transition-colors', d.id === event.id ? 'border-transparent' : 'border-black/10 hover:border-black/25 dark:border-white/10 dark:hover:border-white/25')}
                            style={d.id === event.id ? { background: GHUMI.lime, color: GHUMI.ink } : undefined}>
                            {d.endDate > d.date ? `${day(d.date)} – ${day(d.endDate)}` : day(d.date)}
                        </button>
                    ))}
                </div>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <StatTile icon={Receipt} tone="indigo" label="Bookings" value={n.bookings} hint={`${n.travellers} ${n.travellers === 1 ? 'traveller' : 'travellers'}`} />
                <StatTile icon={IndianRupee} tone="green" label="Collected" value={inr(n.collected)} hint="Booking amounts and balances" />
                <StatTile icon={Clock} tone="amber" label="Balance to come" value={inr(n.balance)} hint={event.balanceDueDate ? `Due by ${day(event.balanceDueDate)}` : 'No due date set'} />
                <StatTile icon={Users} tone="blue" label="To finish" value={n.toFinish} hint="Balance or details open" onClick={() => setFilter('due')} active={filter === 'due'} />
                <StatTile icon={TriangleAlert} tone="red" label="Overdue" value={n.overdue} hint={n.overdue ? 'Chase or cancel' : 'None'} onClick={() => setFilter('overdue')} active={filter === 'overdue'} className="col-span-2 lg:col-span-1" />
            </div>

            {isNewbiStaff && <TripTools event={event} />}

            {event.hiddenByTeam && !event.draft && (
                <p className="rounded-2xl bg-amber-500/[0.1] px-4 py-3 text-[13px] font-semibold text-amber-800 dark:text-amber-300">
                    This trip is hidden: its page is down and nobody can book. Choose Show the trip in the ••• menu to bring it back.
                </p>
            )}
            {event.draft && (
                <p className="rounded-2xl bg-amber-500/[0.1] px-4 py-3 text-[13px] font-semibold text-amber-800 dark:text-amber-300">
                    This trip is a draft: it’s hidden and can’t be booked. Open Edit trip, fill in what Review lists, and save.
                </p>
            )}
            {!event.balanceDueDate && !event.draft && (
                <p className="rounded-2xl bg-amber-500/[0.08] px-4 py-3 text-[13px] font-semibold text-amber-800 dark:text-amber-300">
                    This trip has no due date for the balance and traveller details, so part payment is off and nothing is ever overdue. Add one in Edit trip → Packages.
                </p>
            )}

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone or booking" className="lg:w-80" />
                <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                    <SegmentedTabs value={filter} onChange={setFilter} items={FILTERS.map(([value, label]) => ({ value, label, count: count(value) }))} />
                </div>
            </div>

            {rows.length === 0 ? (
                <Panel><EmptyState icon={Receipt} title={count('all') ? 'Nothing here' : 'No bookings yet'} description={count('all') ? 'Try another filter or search.' : 'Share the trip’s link. Bookings show up here as they come in.'} /></Panel>
            ) : (
                <Panel className="overflow-hidden">
                    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                        {rows.map(r => (
                            <li key={r.orderId}>
                                <button type="button" onClick={() => setOpen(r.orderId)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02] sm:px-5">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-[15px] font-bold">{r.name || 'Traveller'} <span className="font-normal text-gray-500">· {r.people} {r.people === 1 ? 'traveller' : 'travellers'}</span></p>
                                        <p className="truncate text-[12.5px] text-gray-500 dark:text-zinc-400">{r.ref} · {r.items.map(i => `${i.count}× ${i.name}`).join(', ')}</p>
                                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                            <StateBadge row={r} />
                                            {owes(r) && r.state !== 'cancelled' && <span className="text-[12px] font-semibold text-gray-600 dark:text-zinc-300">{owes(r)}</span>}
                                        </div>
                                    </div>
                                    <div className="shrink-0 text-right">
                                        <p className="text-[15px] font-black tabular-nums">{inr(r.paid)}</p>
                                        <p className="text-[11.5px] text-gray-500">of {inr(r.total)}</p>
                                    </div>
                                    <ChevronRight size={16} className="shrink-0 text-gray-300 dark:text-zinc-600" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </Panel>
            )}

            <BookingSheet orderId={open} trip={event} onClose={() => setOpen(null)} onChanged={load} />
        </div>
    );
};

const GhumiAdmin = () => {
    const api = useApi();
    const [params, setParams] = useSearchParams();
    const tripId = params.get('trip');
    const [trips, setTrips] = useState(null);
    const [failed, setFailed] = useState(false);
    const [editor, setEditor] = useState(null); // { event } | { event: null }
    const [reloadKey, setReloadKey] = useState(0);

    const load = useCallback(async () => {
        const res = await api('ghumi-trips', {}, { quiet: true });
        if (res.ok) { setTrips(res.data.trips); setFailed(false); } else setFailed(true);
    }, [api]);
    useEffect(() => { if (!tripId) load(); }, [load, tripId]);

    // ?new=1 (the quick action) starts a new trip.
    useEffect(() => {
        if (params.get('new') !== '1') return;
        setEditor({ event: null });
        const next = new URLSearchParams(params); next.delete('new');
        setParams(next, { replace: true });
    }, [params, setParams]);

    const openTrip = (id) => { setParams(id ? { trip: id } : {}); window.scrollTo({ top: 0 }); };
    const addToast = useStore(s => s.addToast);
    const saveTrip = async (data, id, departures, { draft = false } = {}) => {
        const res = await callTicketApi('ghumi-trip-save', { eventId: id || null, data, departures, draft }, { timeoutMs: 45000 });
        if (!res.ok) throw new Error(res.error || 'not saved');
        if (res.data.kept?.length) addToast(`${res.data.kept.length === 1 ? 'One date has' : `${res.data.kept.length} dates have`} bookings, so ${res.data.kept.length === 1 ? 'it was' : 'they were'} kept with bookings paused.`, 'warning');
        return res.data.eventId;
    };
    // Editing always opens the trip's first date (it holds the trip), with its other dates.
    const editTrip = async (event) => {
        const firstId = event.tripGroup && event.tripGroup !== event.id ? event.tripGroup : event.id;
        const res = await api('ghumi-trip', { eventId: firstId });
        if (!res.ok) return;
        setEditor({ event: res.data.event, departures: (res.data.departures || []).filter(d => d.id !== firstId) });
        window.scrollTo({ top: 0 });
    };

    const today = istDay();
    // A trip on several dates is one card: its dates are departures of the same trip (tripGroup).
    const groups = useMemo(() => {
        const byKey = new Map();
        (trips || []).forEach((t) => { const k = t.tripGroup || t.id; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(t); });
        return [...byKey.entries()].map(([key, list]) => {
            const dated = [...list].sort((a, b) => String(a.date).localeCompare(String(b.date)));
            const upcoming = dated.filter(t => (t.endDate || t.date) >= today);
            const lead = dated.find(t => t.id === key) || dated[0];
            const sum = (k) => dated.reduce((a, t) => a + (Number(t.numbers?.[k]) || 0), 0);
            return {
                key, lead, dates: dated, open: upcoming[0] || dated[dated.length - 1], past: upcoming.length === 0,
                numbers: { travellers: sum('travellers'), bookings: sum('bookings'), collected: sum('collected'), balance: sum('balance'), toFinish: sum('toFinish'), overdue: sum('overdue') },
            };
        }).sort((a, b) => Number(a.past) - Number(b.past) || Number(Boolean(b.lead.isPinned)) - Number(Boolean(a.lead.isPinned)) || String(a.open.date).localeCompare(String(b.open.date)));
    }, [trips, today]);

    const totals = useMemo(() => (trips || []).reduce((a, t) => ({
        bookings: a.bookings + t.numbers.bookings, travellers: a.travellers + t.numbers.travellers, collected: a.collected + t.numbers.collected,
        balance: a.balance + t.numbers.balance, overdue: a.overdue + t.numbers.overdue,
    }), { bookings: 0, travellers: 0, collected: 0, balance: 0, overdue: 0 }), [trips]);


    return (
        <AdminCommunityHubLayout
            studioHeader={{ title: 'Ghumi Ghumi India', icon: Plane, description: 'Group trips: packages, bookings, balances and traveller details' }}
            hideTabs
            action={!tripId && !editor && <Button variant="accent" className="h-11 w-full sm:w-auto" onClick={() => setEditor({ event: null })}><Plus size={15} /> New trip</Button>}
        >
            {editor ? (
                // The trip builder takes the whole page: it's a thing of its own, not a form over the list.
                <TripBuilder
                    key={editor.event?.id || 'new'}
                    event={editor.event || null}
                    departures={editor.departures || []}
                    onSave={saveTrip}
                    onCancel={() => setEditor(null)}
                    onDone={(id) => { setEditor(null); setReloadKey(k => k + 1); if (id) openTrip(id); else load(); }}
                />
            ) : tripId ? (
                <TripView key={`${tripId}-${reloadKey}`} tripId={tripId} onBack={() => openTrip(null)} onEdit={editTrip} onOpen={openTrip} onDuplicated={(id) => editTrip({ id })} />
            ) : (
                <div className="space-y-5">
                    <div className="relative overflow-hidden rounded-3xl px-5 py-6 sm:px-7" style={{ background: GHUMI.cobalt }}>
                        <GhumiLockup onDark size="lg" />
                        <p className="mt-2 text-[14px] font-semibold" style={{ color: GHUMI.cream }}>let’s roam together · trips are sold through Newbi and show in the app’s Explore</p>
                        <span aria-hidden="true" className="absolute -right-6 -top-6 h-28 w-28 rounded-full opacity-90" style={{ background: GHUMI.lime }} />
                        <span aria-hidden="true" className="absolute right-16 top-14 h-5 w-5 rounded-full" style={{ background: GHUMI.bubblegum }} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <StatTile icon={Plane} tone="indigo" label="Trips" value={groups.filter(g => !g.past).length} hint={`Coming up · ${(trips || []).filter(t => (t.endDate || t.date) >= today).length} departures`} />
                        <StatTile icon={Users} tone="blue" label="Travellers booked" value={totals.travellers} hint={`${totals.bookings} ${totals.bookings === 1 ? 'booking' : 'bookings'}`} />
                        <StatTile icon={IndianRupee} tone="green" label="Collected" value={inr(totals.collected)} hint={`${inr(totals.balance)} balance to come`} />
                        <StatTile icon={TriangleAlert} tone="red" label="Overdue bookings" value={totals.overdue} hint={totals.overdue ? 'Open a trip to chase or cancel' : 'None'} />
                    </div>

                    {trips === null ? (
                        <Panel><EmptyState icon={Plane} title={failed ? 'Couldn’t load the trips' : 'Loading trips…'} description={failed ? 'Check your connection, or ask a Newbi founder to check your Ghumi Ghumi access.' : 'One moment.'}
                            action={failed && <Button className="h-11" onClick={load}>Try again</Button>} /></Panel>
                    ) : trips.length === 0 ? (
                        <Panel><EmptyState icon={Plane} title="No trips yet" description="Add a trip with its photos and packages. Travellers book and pay through Newbi."
                            action={<Button variant="accent" className="h-11" onClick={() => setEditor({ event: null })}><Plus size={14} /> New trip</Button>} /></Panel>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {groups.map(({ key, lead, dates: list, open, past, numbers: n }) => (
                                <div key={key} className="group relative flex">
                                <button type="button" onClick={() => openTrip(open.id)}
                                    className={cn('flex w-full flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white text-left transition-colors hover:border-black/20 dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:border-white/20', past && 'opacity-70')}>
                                    <div className="relative aspect-video w-full bg-black/5 dark:bg-white/5">
                                        {lead.image ? <img src={sizedImage(lead.image, 480)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="absolute inset-0 flex items-center justify-center text-gray-400"><Plane size={24} /></span>}
                                        {list.length > 1 && <span className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-[12px] font-extrabold" style={{ background: GHUMI.lime, color: GHUMI.ink }}>{list.length} dates</span>}
                                    </div>
                                    <div className="flex flex-1 flex-col gap-2 p-4">
                                        <p className="line-clamp-2 text-[15px] font-bold leading-snug">{lead.title || 'Untitled trip'}</p>
                                        <p className="truncate text-[12px] text-gray-500 dark:text-zinc-400">{[lead.location, lead.city && `from ${lead.city}`].filter(Boolean).join(' · ')}</p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {list.map(d => <span key={d.id} className={cn('rounded-lg px-2 py-0.5 text-[11.5px] font-bold', (d.endDate || d.date) < today ? 'bg-black/[0.04] text-gray-400 line-through dark:bg-white/[0.05]' : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300')}>{d.endDate > d.date ? `${day(d.date)} – ${day(d.endDate)}` : day(d.date)}</span>)}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <Badge tone="indigo">{n.travellers} booked</Badge>
                                            {n.toFinish > 0 && <Badge tone="amber">{n.toFinish} to finish</Badge>}
                                            {n.overdue > 0 && <Badge tone="red">{n.overdue} overdue</Badge>}
                                            {lead.isPinned && <Badge tone="blue"><Pin size={10} /> Pinned</Badge>}
                                            {lead.hidden && !lead.draft && <Badge tone="gray">Hidden</Badge>}
                                            {lead.draft && <Badge tone="amber">Draft</Badge>}
                                            {past && !lead.draft && <Badge tone="gray">Over</Badge>}
                                            {!lead.listed && !past && <Badge tone="gray">Link only</Badge>}
                                            {lead.salesPaused && !past && !lead.draft && <Badge tone="gray">Paused</Badge>}
                                        </div>
                                        <p className="mt-auto text-[12.5px] font-semibold text-gray-600 dark:text-zinc-300">{inr(n.collected)} collected{n.balance > 0 ? ` · ${inr(n.balance)} to come` : ''}</p>
                                    </div>
                                </button>
                                {/* Beside the card's button, not inside it. */}
                                <div className="absolute right-3 top-3">
                                    <TripMenu
                                        trip={lead} dates={list.length} bookings={n.bookings} when={dates(open)}
                                        className="bg-white/95 text-gray-900 shadow-md hover:bg-white dark:bg-[#0d0f15]/90 dark:text-white"
                                        onEdit={() => editTrip(lead)} onChanged={load} onDuplicated={(id) => editTrip({ id })}
                                    />
                                </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </AdminCommunityHubLayout>
    );
};

export default GhumiAdmin;
