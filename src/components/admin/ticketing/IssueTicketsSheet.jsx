import React, { useMemo, useState } from 'react';
import Minus from 'lucide-react/dist/esm/icons/minus';
import Plus from 'lucide-react/dist/esm/icons/plus';
import TicketIcon from 'lucide-react/dist/esm/icons/ticket';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import CheckCircle2 from 'lucide-react/dist/esm/icons/check-circle-2';
import { callTicketApi } from '../../../lib/ticketApi';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { eventTiers, computeAvailability, MAX_PER_ORDER_CAP } from '../../../lib/ticketing';
import Sheet from '../Sheet';
import { Button } from '../ui';
import { accent } from '../theme';
import { Field, Choice, Toggle, fieldCls } from '../uploads/UploadKit';
import { CopyChip } from './kit';
import { inr } from './format';

/*
 * Make a ticket by hand: a guest of the team, a door sale, someone who paid
 * another way. The server (ticket-issue) saves the order and its pass; the
 * ticket is sent only where the team says: by email, on WhatsApp, both or neither.
 */

const EMPTY = { name: '', phone: '', email: '', price: 'free', amount: '', note: '', sendEmail: true, sendWhatsApp: true };

const Stepper = ({ value, onChange, label }) => (
    <div className="flex shrink-0 items-center gap-1">
        <button type="button" aria-label={`One fewer ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-black/10 disabled:opacity-30 dark:border-white/10"><Minus size={15} /></button>
        <span className="w-8 text-center text-[15px] font-extrabold tabular-nums" aria-live="polite">{value}</span>
        <button type="button" aria-label={`One more ${label}`} disabled={value >= MAX_PER_ORDER_CAP} onClick={() => onChange(value + 1)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-black/10 disabled:opacity-30 dark:border-white/10"><Plus size={15} /></button>
    </div>
);

const IssueTicketsSheet = ({ open, onClose, event, orders, issued = [] }) => {
    const addToast = useStore(s => s.addToast);
    const [form, setForm] = useState(EMPTY);
    const [cart, setCart] = useState({});
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [over, setOver] = useState(''); // the server's "only N left" message, waiting for a yes
    const [done, setDone] = useState(null);

    const tiers = useMemo(() => eventTiers(event), [event]);
    const availability = useMemo(() => computeAvailability(event, orders, new Date(), issued), [event, orders, issued]);
    const count = tiers.reduce((a, t) => a + (cart[t.id] || 0), 0);
    const listPrice = tiers.reduce((a, t) => a + (cart[t.id] || 0) * (Number(t.price) || 0), 0);
    const viaEmail = form.sendEmail && Boolean(form.email.trim());
    const viaWhatsApp = form.sendWhatsApp && Boolean(form.phone.trim());
    const sending = viaEmail || viaWhatsApp;
    const set = (patch) => { setForm(f => ({ ...f, ...patch })); setError(''); setOver(''); };

    const reset = () => { setForm(f => ({ ...EMPTY, sendEmail: f.sendEmail, sendWhatsApp: f.sendWhatsApp })); setCart({}); setError(''); setOver(''); setDone(null); };
    const close = () => { if (!saving) { onClose(); reset(); } };

    const submit = async (e, allowOver = false) => {
        e?.preventDefault?.();
        if (saving) return;
        setSaving(true);
        setError('');
        const res = await callTicketApi('ticket-issue', {
            eventId: event.id,
            customer: { name: form.name, email: form.email, phone: form.phone },
            items: tiers.filter(t => cart[t.id] > 0).map(t => ({ id: t.id, count: cart[t.id] })),
            amount: form.price === 'paid' ? Number(form.amount === '' ? listPrice : form.amount) || 0 : 0,
            note: form.note,
            send: sending,
            channels: [viaEmail && 'email', viaWhatsApp && 'whatsapp'].filter(Boolean),
            allowOver,
        }, { timeoutMs: 30000 });
        setSaving(false);
        if (!res.ok) {
            if (res.code === 'SOLD_OUT') { setOver(res.error); return; }
            setError(res.unavailable ? "Couldn't reach the server. Check the Orders list before trying again, in case it went through." : res.error || "That didn't go through.");
            return;
        }
        setOver('');
        setDone({ ...res.data, name: form.name, wantedSend: sending, to: [viaEmail && form.email.trim(), viaWhatsApp && form.phone.trim()].filter(Boolean).join(' or ') });
        addToast(`${count} ${count === 1 ? 'ticket' : 'tickets'} made for ${form.name.trim()}.`, 'success');
    };

    const footer = done ? (
        <div className="flex gap-2">
            <Button variant="secondary" className="h-12 flex-1" onClick={close}>Done</Button>
            <Button variant="accent" className="h-12 flex-1" onClick={reset}><Plus size={15} /> Make another</Button>
        </div>
    ) : (
        <div className="space-y-2">
            {error && <p role="alert" className="text-[13px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
            {over ? (
                <div className={cn('space-y-2 rounded-2xl border p-3', accent('amber').border, accent('amber').soft)}>
                    <p role="alert" className="text-[13px] font-semibold">{over} Make {count === 1 ? 'this ticket' : 'these tickets'} anyway? The event will be over capacity.</p>
                    <div className="flex gap-2">
                        <Button variant="secondary" className="h-11 flex-1" onClick={() => setOver('')} disabled={saving}>Go back</Button>
                        <Button variant="accent" className="h-11 flex-1" onClick={(e) => submit(e, true)} disabled={saving}>{saving ? 'Making…' : 'Make anyway'}</Button>
                    </div>
                </div>
            ) : (
                <Button type="submit" form="issue-tickets-form" variant="accent" disabled={saving || !form.name.trim() || !count} className="h-12 w-full">
                    <TicketIcon size={15} /> {saving ? 'Making…' : count ? `Make ${count} ${count === 1 ? 'ticket' : 'tickets'}` : 'Make tickets'}
                </Button>
            )}
        </div>
    );

    return (
        <Sheet
            open={open}
            onClose={close}
            size="sm"
            title="Make tickets"
            subtitle="For a guest of the team, a door sale or someone who paid another way. It counts towards capacity like any other order."
            footer={footer}
        >
            {done ? (
                <div className="space-y-4">
                    <div className={cn('rounded-2xl border p-4', accent('green').border, accent('green').soft)}>
                        <p className="flex items-center gap-2 text-[15px] font-bold"><CheckCircle2 size={17} /> Ticket made for {done.name.trim()}</p>
                        <p className="mt-1 text-[13px] text-gray-600 dark:text-zinc-300">
                            {done.sent
                                ? `Sent ${[done.emailed && 'by email', done.whatsapp && 'on WhatsApp'].filter(Boolean).join(' and ')}.`
                                : done.wantedSend
                                    ? `It couldn't be sent to ${done.to}. Share the ticket page yourself, or resend it from the order.`
                                    : 'Nothing was sent. Share the ticket page yourself, or send it from the order later.'}
                            {done.overCapacity ? ' The event is now over capacity.' : ''}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <CopyChip text={done.bookingRef} label="Booking ref" prefix="Ref" />
                        <CopyChip text={done.passUrl} label="Ticket link" prefix="Link" />
                    </div>
                    <Button as="a" href={done.passUrl} target="_blank" rel="noopener noreferrer" variant="secondary" className="h-11"><ExternalLink size={14} /> Open ticket page</Button>
                </div>
            ) : (
                <form id="issue-tickets-form" onSubmit={submit} className="space-y-4" noValidate>
                    <Field label="Name on the ticket">
                        <input className={fieldCls} value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Full name" maxLength={120} autoComplete="off" />
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Phone" optional>
                            <input className={fieldCls} type="tel" inputMode="tel" value={form.phone} onChange={e => set({ phone: e.target.value })} placeholder="98765 43210" autoComplete="off" />
                        </Field>
                        <Field label="Email" optional>
                            <input className={fieldCls} type="email" inputMode="email" value={form.email} onChange={e => set({ email: e.target.value })} placeholder="name@email.com" autoComplete="off" />
                        </Field>
                    </div>

                    <div>
                        <p className="mb-1 text-[12px] font-bold text-gray-500">Tickets</p>
                        <div className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] dark:divide-white/[0.05] dark:border-white/[0.08]">
                            {tiers.map(t => {
                                const left = availability.tiers[t.id]?.remaining;
                                return (
                                    <div key={t.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                                        <div className="min-w-0">
                                            <p className="truncate text-[14px] font-bold">{t.name}{t.admits > 1 ? ` (admits ${t.admits})` : ''}</p>
                                            <p className="text-[12px] text-gray-500">
                                                {Number(t.price) > 0 ? inr(t.price) : 'Free'}
                                                {left !== null && left !== undefined ? ` · ${left} left` : ''}
                                                {t.hidden ? ' · hidden from buyers' : ''}
                                            </p>
                                        </div>
                                        <Stepper value={cart[t.id] || 0} label={t.name} onChange={(n) => { setCart(c => ({ ...c, [t.id]: Math.max(0, n) })); setError(''); setOver(''); }} />
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <Field label="Price">
                        <Choice value={form.price} onChange={(v) => set({ price: v })} options={[
                            { value: 'free', label: 'Free', hint: 'A guest of the team' },
                            { value: 'paid', label: 'Already paid', hint: 'Counts in sales' },
                        ]} />
                    </Field>
                    {form.price === 'paid' && (
                        <Field label="Amount received (₹)" hint="Only recorded here. No payment is taken or asked for.">
                            <input className={fieldCls} type="number" inputMode="decimal" min="0" value={form.amount} onChange={e => set({ amount: e.target.value })} placeholder={String(listPrice || 0)} />
                        </Field>
                    )}
                    <Field label="Note for the team" optional>
                        <input className={fieldCls} value={form.note} onChange={e => set({ note: e.target.value })} placeholder="Artist's guest, paid cash at the door…" maxLength={300} />
                    </Field>

                    <div>
                        <p className="mb-1 text-[12px] font-bold text-gray-500">Send the ticket</p>
                        <div className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] px-3.5 py-1.5 dark:divide-white/[0.05] dark:border-white/[0.08]">
                            <div className={cn('py-1.5', !form.email.trim() && 'opacity-50')}>
                                <Toggle label="By email" hint={form.email.trim() ? `To ${form.email.trim()}` : 'Add an email above to use this'}
                                    checked={viaEmail} onChange={(v) => form.email.trim() && set({ sendEmail: v })} />
                            </div>
                            <div className={cn('py-1.5', !form.phone.trim() && 'opacity-50')}>
                                <Toggle label="On WhatsApp" hint={form.phone.trim() ? `To ${form.phone.trim()}` : 'Add a phone number above to use this'}
                                    checked={viaWhatsApp} onChange={(v) => form.phone.trim() && set({ sendWhatsApp: v })} />
                            </div>
                        </div>
                        {!sending && <p className="mt-1.5 text-[12px] text-gray-500">Nothing will be sent. You get a ticket link to share yourself.</p>}
                    </div>
                </form>
            )}
        </Sheet>
    );
};

export default IssueTicketsSheet;
