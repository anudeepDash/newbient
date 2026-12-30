import React, { useEffect, useState } from 'react';
import ThemedDate from '../ThemedDate';
import Check from '../../../icons/check';
import { cn } from '../../../lib/utils';
import { callPoc } from '../../../lib/pocApi';
import { useStore } from '../../../lib/store';
import { rupees } from '../../../lib/clientDashboard';
import Sheet from '../Sheet';
import { Button, Panel, SearchInput } from '../ui';
import { Spinner } from '../campaigns/parts';
import { Field, Toggle, fieldCls } from '../uploads/UploadKit';
import { day } from '../../../pages/Client/parts';

/* What can be shared: option list → the client's field, the section it shows in, and who may change it. */
const KINDS = [
    { list: 'events', field: 'eventIds', section: 'tickets', title: 'Events', hint: 'Their ticket sales, live', one: 'event' },
    { list: 'campaigns', field: 'campaignIds', section: 'creators', title: 'Creator campaigns', hint: 'Picked creators and their posts', one: 'campaign' },
    { list: 'invoices', field: 'invoiceIds', section: 'invoices', title: 'Invoices', hint: 'To see and pay', one: 'invoice', finance: true },
    { list: 'proposals', field: 'proposalIds', section: 'documents', title: 'Proposals', hint: 'Drafts stay hidden', one: 'proposal' },
    { list: 'agreements', field: 'agreementIds', section: 'documents', title: 'Contracts', hint: 'Drafts stay hidden', one: 'contract' },
];

const Picker = ({ kind, options, chosen, clientName, onClose, onSave }) => {
    const [ids, setIds] = useState(chosen);
    const [q, setQ] = useState('');
    const [tell, setTell] = useState(true);
    const [busy, setBusy] = useState(false);
    const mine = clientName.trim().toLowerCase();
    const theirs = (o) => Boolean(o.match) && (o.match.includes(mine) || mine.includes(o.match));
    const text = q.trim().toLowerCase();
    // Ones made out to this client come first.
    const shown = options.filter(o => `${o.title} ${o.hint}`.toLowerCase().includes(text)).sort((a, b) => Number(theirs(b)) - Number(theirs(a))).slice(0, 200);
    const isNew = kind.finance && ids.some(id => !chosen.includes(id));
    const save = async () => { setBusy(true); const ok = await onSave(ids, isNew && tell); setBusy(false); if (ok) onClose(); };
    return (
        <Sheet open onClose={onClose} title={`Share ${kind.title.toLowerCase()}`} subtitle={`Tick the ones ${clientName} should see`} footer={<div className="space-y-3">{isNew && <Toggle label="Email the client about it" checked={tell} onChange={setTell} />}<Button variant="primary" onClick={save} disabled={busy} className="h-12 w-full">{busy && <Spinner />} Save</Button></div>}>
            <SearchInput value={q} onChange={setQ} placeholder="Search" className="mb-3" />
            {shown.length === 0 && <p className="py-8 text-center text-[14px] text-gray-500">Nothing found.</p>}
            <div className="-mx-2">
                {shown.map(o => {
                    const on = ids.includes(o.id);
                    return (
                        <button key={o.id} type="button" role="checkbox" aria-checked={on} onClick={() => setIds(on ? ids.filter(x => x !== o.id) : [...ids, o.id])} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
                            <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border', on ? 'border-emerald-500 bg-emerald-500 text-white dark:border-neon-green dark:bg-neon-green dark:text-black' : 'border-black/20 dark:border-white/25')}>{on && <Check size={14} strokeWidth={3} />}</span>
                            <span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{o.title}</span><span className="block truncate text-[13px] text-gray-500 dark:text-zinc-400">{o.hint}</span></span>
                        </button>
                    );
                })}
            </div>
        </Sheet>
    );
};

const Settlements = ({ client, save }) => {
    const [form, setForm] = useState({ date: '', amount: '', reference: '' });
    const [busy, setBusy] = useState(false);
    const rows = client.settlements || [];
    const store = async (next) => { setBusy(true); const ok = await save({ settlements: next }); setBusy(false); return ok; };
    const add = async (e) => {
        e.preventDefault();
        if (await store([...rows, form])) setForm({ date: '', amount: '', reference: '' });
    };
    const field = (k) => ({ className: fieldCls, value: form[k], onChange: (e) => setForm(f => ({ ...f, [k]: e.target.value })) });
    return (
        <Panel title="Paid to the client" hint="Ticket money you transferred to them. It shows under Ticket sales.">
            <ul className="mb-4 divide-y divide-black/[0.05] empty:hidden dark:divide-white/[0.06]">
                {rows.map(s => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-[14px]">
                        <span className="min-w-0 truncate"><span className="font-bold tabular-nums">{rupees(s.amount)}</span> on {day(s.date)}{s.reference ? ` · ${s.reference}` : ''}</span>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => store(rows.filter(x => x.id !== s.id))} className="h-11 text-red-600 dark:text-red-400">Remove</Button>
                    </li>
                ))}
            </ul>
            <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr_auto] sm:items-end">
                <Field label="Date"><ThemedDate type="date" {...field('date')} /></Field>
                <Field label="Amount"><input inputMode="decimal" placeholder="₹" {...field('amount')} /></Field>
                <Field label="Reference" optional><input maxLength={80} {...field('reference')} /></Field>
                <Button type="submit" disabled={busy || !form.date || !(Number(form.amount) > 0)} className="h-12">{busy && <Spinner />} Add</Button>
            </form>
        </Panel>
    );
};

const SharedPanel = ({ client, can, save }) => {
    const [options, setOptions] = useState(null);
    const [error, setError] = useState('');
    const [picking, setPicking] = useState(null);
    useEffect(() => {
        let live = true;
        callPoc('client-admin-options').then(res => { if (live) { if (res.ok) setOptions(res.data); else setError(res.error); } });
        return () => { live = false; };
    }, []);
    if (error) return <Panel title="Couldn’t load"><p className="text-[14px] text-gray-500">{error}</p></Panel>;
    if (!options) return <div className="flex justify-center py-16 text-gray-500"><Spinner className="h-6 w-6" /></div>;
    const kinds = KINDS.filter(k => client.sections.includes(k.section) && (!k.finance || can.finance));
    return (
        <div className="space-y-4">
            {kinds.length === 0 && <Panel title="Nothing to share here"><p className="text-[14px] text-gray-500 dark:text-zinc-400">Switch on ticket sales, creators, invoices or documents in Settings first.</p></Panel>}
            {kinds.map(k => {
                const chosen = client[k.field] || [];
                const editable = k.finance ? can.finance : can.manage;
                return (
                    <Panel key={k.field} title={k.title} hint={k.hint} action={editable && <Button onClick={() => setPicking(k)}>Choose</Button>}>
                        {chosen.length === 0 ? <p className="text-[14px] text-gray-500 dark:text-zinc-400">None shared yet.</p> : (
                            <ul className="space-y-2">
                                {chosen.map(id => {
                                    const o = options[k.list].find(x => x.id === id);
                                    return <li key={id} className="text-[14px]"><span className="font-semibold">{o?.title || `A deleted or draft ${k.one}`}</span>{o?.hint && <span className="text-gray-500 dark:text-zinc-400"> · {o.hint}</span>}</li>;
                                })}
                            </ul>
                        )}
                    </Panel>
                );
            })}
            {can.finance && client.sections.includes('tickets') && <Settlements client={client} save={save} />}
            {picking && (
                <Picker
                    kind={picking}
                    options={options[picking.list]}
                    chosen={client[picking.field] || []}
                    clientName={client.name}
                    onClose={() => setPicking(null)}
                    onSave={async (ids, tell) => {
                        const data = await save({ [picking.field]: ids }, tell);
                        if (data && tell) useStore.getState().addToast(data.emailed ? 'The client was emailed.' : 'Shared, but no email went out.', data.emailed ? 'success' : 'info');
                        return Boolean(data);
                    }}
                />
            )}
        </div>
    );
};

export default SharedPanel;
