import React, { useEffect, useMemo, useState } from 'react';
import Send from '../../../icons/send';
import AlertTriangle from '../../../icons/alert-triangle';
import Sheet from '../Sheet';
import { Button, Badge } from '../ui';
import { Toggle } from '../uploads/UploadKit';
import { Spinner } from '../campaigns/parts';
import { callOutreach } from '../campaigns/outreach/outreachApi';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { inr } from './format';
import { useConfirm } from './kit';

/*
 * Ticketing → an event → Left before paying: people who got as far as the price, or opened the
 * payment window, and didn't book. One WhatsApp reminder each (booking_left_reminder: what they
 * picked, a Finish booking button, Stop updates), sent from here or by itself an hour after they
 * leave when the switch is on. The server (api/_lib/ticketLeft.js) decides who is listed: nobody
 * who has booked since, is paying right now, turned WhatsApp off or replied STOP.
 */

const STAGE = { summary: 'Saw the price', payment: 'Opened payment' };
const TOLD = { sent: ['Reminded', 'green'], queued: ['Sending', 'blue'], failed: ['Didn’t deliver', 'red'] };

/* "25 min ago", "3 h ago", "2 days ago". */
export const agoLabel = (iso, now = Date.now()) => {
    const min = Math.max(0, Math.round((now - (Date.parse(iso || '') || now)) / 60000));
    if (min < 60) return `${min} min ago`;
    if (min < 48 * 60) return `${Math.round(min / 60)} h ago`;
    return `${Math.round(min / 1440)} days ago`;
};

const first = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';

const preview = (facts, person) => `🎟️ Hi ${first(person?.name || 'Riya')}, your booking for ${facts.title} isn't finished\n\nWhen: ${facts.when}\nWhere: ${facts.where}\nYou picked: ${person?.picked || '2× General'}\n\nIt isn't booked yet. Tap Finish booking to pick up where you left off, while it's still available.`;

const LeftBookingsSheet = ({ open, onClose, event }) => {
    const addToast = useStore(s => s.addToast);
    const [ask, confirmSheet] = useConfirm();
    const [data, setData] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [picked, setPicked] = useState(() => new Set());
    const [sending, setSending] = useState(false);
    const [switching, setSwitching] = useState(false);

    const load = async () => {
        setLoadError('');
        const r = await callOutreach('left-booking-list', { eventId: event.id });
        if (r.ok) setData(r.data); else setLoadError(r.error);
    };

    useEffect(() => {
        if (!open || !event?.id) return;
        setData(null);
        load();
    }, [open, event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const people = useMemo(() => data?.people || [], [data]);
    // One reminder per person per show: anyone already reminded (or on the way) can't be ticked again.
    const waiting = useMemo(() => people.filter(p => !['sent', 'queued'].includes(p.told)), [people]);
    useEffect(() => { setPicked(new Set(waiting.map(p => p.key))); }, [waiting]);

    const toggle = (key) => setPicked((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
    const total = picked.size;
    const live = Boolean(data?.live);
    const problem = data?.event?.problem;
    const sk = data?.skipped || {};
    const notListed = [
        data?.booking && `${data.booking} still booking or paying`,
        sk.noNumber && `${sk.noNumber} without a verified WhatsApp number`,
        sk.whatsappOff && `${sk.whatsappOff} turned WhatsApp off`,
        sk.optedOut && `${sk.optedOut} asked to stop`,
    ].filter(Boolean);

    const doSend = async () => {
        setSending(true);
        const r = await callOutreach('left-booking-send', { eventId: event.id, keys: [...picked] });
        setSending(false);
        if (!r.ok) { addToast(r.error, 'error', { title: 'Not sent' }); return; }
        const s = r.data.skipped || {};
        const skipped = [s.already && `${s.already} already reminded`, s.paid && `${s.paid} had paid after all, so their ticket went out instead`, s.notListed && `${s.notListed} booked or left the list`].filter(Boolean);
        addToast(`${r.data.queued} queued to send on WhatsApp.${skipped.length ? ` Skipped: ${skipped.join(', ')}.` : ''}`, 'success', { title: 'Sending' });
        load();
    };

    const send = () => ask({
        title: `Remind ${total} ${total === 1 ? 'person' : 'people'}?`,
        body: 'Each gets one WhatsApp message with what they picked, a Finish booking button and Stop updates. Nobody is reminded twice about the same show. This can’t be unsent.',
        confirmLabel: 'Send',
        action: doSend,
    });

    const setAuto = async (on) => {
        setSwitching(true);
        const r = await callOutreach('left-booking-auto', { eventId: event.id, on });
        setSwitching(false);
        if (!r.ok) { addToast(r.error, 'error', { title: 'Not saved' }); return; }
        setData(d => (d ? { ...d, auto: r.data.auto } : d));
        addToast(on ? 'From now on the reminder goes out without you sending it.' : 'Reminders only go when you send them.', 'success', { title: on ? 'Switched on' : 'Switched off' });
    };

    const rate = data?.rate;
    const footer = (
        <div className="flex w-full flex-wrap items-center gap-2">
            <p className="mr-auto text-[12px] text-gray-500">
                {rate ? `Goes out at ${rate.perMinute} a minute, up to ${rate.dailyCap} a day (${rate.sentToday} sent today).` : ''}
            </p>
            <Button variant="accent" className="h-11" onClick={send} disabled={!data || !live || !total || sending || Boolean(problem)}>
                {sending ? <Spinner /> : <Send size={14} />} {total ? `Remind ${total}` : 'Remind'}
            </Button>
        </div>
    );

    return (
        <Sheet open={open} onClose={onClose} title="Left before paying" subtitle={event ? `${event.title}${event.city ? ` · ${event.city}` : ''}` : ''} footer={footer} size="lg">
            {!data && !loadError && <div className="flex justify-center py-16"><Spinner /></div>}
            {loadError && <p className="rounded-2xl bg-red-500/[0.06] p-4 text-[14px] text-red-700 dark:text-red-300">{loadError}</p>}
            {data && (
                <div className="space-y-5">
                    <p className="text-[13px] leading-relaxed text-gray-600 dark:text-zinc-400">
                        People who were signed in, got as far as the price or the payment window for this {data.event.trip ? 'trip' : 'show'}, and left at least half an hour ago without booking.
                    </p>

                    <div className="space-y-2">
                        <p className="text-[13px] font-bold">The reminder</p>
                        <pre className="whitespace-pre-wrap rounded-2xl bg-emerald-500/[0.06] p-4 font-sans text-[13px] leading-relaxed text-gray-800 dark:bg-neon-green/[0.05] dark:text-zinc-200">{preview(data.event.facts, waiting[0] || people[0])}</pre>
                        {!live && (
                            <p className="flex gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-3 text-[13px]">
                                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-300" />
                                <span>Meta hasn’t approved <b>{data.template}</b> yet. Submit it from WhatsApp → Templates; it switches on here by itself once Meta approves it (it can take up to 10 minutes to show). Until then nothing is sent, by you or by itself.</span>
                            </p>
                        )}
                        {problem && <p className="text-[13px] font-semibold text-red-700 dark:text-red-400">{problem}</p>}
                    </div>

                    <div className={cn('rounded-2xl border border-black/[0.06] px-3 py-2 dark:border-white/[0.08]', switching && 'pointer-events-none opacity-60')}>
                        <Toggle
                            label="Remind people by itself"
                            hint={`One message, ${data.auto.afterMinutes >= 60 ? `${Math.round(data.auto.afterMinutes / 60)} hour` : `${data.auto.afterMinutes} minutes`} after someone leaves, only between ${data.auto.from} am and ${data.auto.to - 12} pm. Never twice for a show, and nobody gets more than one a day.`}
                            checked={Boolean(data.auto.on)}
                            onChange={setAuto}
                        />
                    </div>

                    <div className="space-y-2">
                        <div className="flex flex-wrap items-baseline gap-2">
                            <p className="text-[13px] font-bold">Who left</p>
                            <span className="text-[12px] text-gray-500">
                                {people.length ? `${waiting.length} to remind${people.length > waiting.length ? ` · ${people.length - waiting.length} already reminded` : ''}` : 'Nobody yet'}
                            </span>
                            {waiting.length > 1 && (
                                <Button variant="ghost" size="sm" className="ml-auto h-9" onClick={() => setPicked(picked.size === waiting.length ? new Set() : new Set(waiting.map(p => p.key)))}>
                                    {picked.size === waiting.length ? 'Untick all' : 'Tick all'}
                                </Button>
                            )}
                        </div>
                        {people.length > 0 ? (
                            <ul className="max-h-[360px] divide-y divide-black/[0.05] overflow-y-auto rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                                {people.map((p) => {
                                    const told = TOLD[p.told];
                                    const done = ['sent', 'queued'].includes(p.told);
                                    return (
                                        <li key={p.key}>
                                            <label className={cn('flex min-h-[56px] items-start gap-3 px-3 py-2.5', done ? 'opacity-60' : 'cursor-pointer')}>
                                                <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-emerald-500" disabled={done} checked={!done && picked.has(p.key)} onChange={() => toggle(p.key)} />
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                        <span className="truncate text-[14px] font-semibold">{p.name || 'No name'}</span>
                                                        <span className="text-[12px] text-gray-500">{p.phone}</span>
                                                        {told && <Badge tone={told[1]}>{told[0]}</Badge>}
                                                    </span>
                                                    <span className="mt-0.5 block text-[12.5px] leading-snug text-gray-600 dark:text-zinc-400">
                                                        {p.picked}{p.amount > 0 ? ` · ${inr(p.amount)}` : ''}
                                                    </span>
                                                    <span className="block text-[12px] text-gray-500">{STAGE[p.stage] || STAGE.summary} · left {agoLabel(p.leftAt)}</span>
                                                </span>
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <p className="rounded-2xl border border-dashed border-black/10 p-5 text-center text-[13px] text-gray-500 dark:border-white/10">
                                Nobody has left this checkout without booking. They show up here half an hour after they stop.
                            </p>
                        )}
                        {notListed.length > 0 && <p className="text-[12px] text-gray-500">Not listed: {notListed.join(', ')}.</p>}
                    </div>
                </div>
            )}
            {confirmSheet}
        </Sheet>
    );
};

export default LeftBookingsSheet;
