import React, { useState } from 'react';
import UserPlus from '../../../icons/user-plus';
import { useStore } from '../../../lib/store';
import { Badge, Button, Panel } from '../ui';
import { Spinner } from '../campaigns/parts';
import { Field, Toggle, fieldCls } from '../uploads/UploadKit';
import { CopyChip, useConfirm } from '../ticketing/kit';
import { LANDING_ORIGIN } from '../../../app/host';
import { dayTime } from '../../../pages/Client/parts';

const AGREED = 'Only if they’ve agreed to get updates there.';

/* Their WhatsApp number, for the same updates the emails carry. Save shows once it's changed. */
const PhoneField = ({ saved, disabled, onSave }) => {
    const [value, setValue] = useState(saved);
    const changed = value.trim() !== saved;
    return (
        <div className="flex items-end gap-2 sm:col-span-2">
            <div className="min-w-0 flex-1 sm:max-w-sm"><Field label="WhatsApp number" optional hint={AGREED}><input type="tel" className={fieldCls} value={value} onChange={(e) => setValue(e.target.value)} placeholder="98765 43210" maxLength={30} /></Field></div>
            {changed && <Button variant="primary" disabled={disabled} onClick={() => onSave(value)} className="h-12">Save</Button>}
        </div>
    );
};

/** Who can open the dashboard, and what each of them may do. */
const PeoplePanel = ({ client, can, call }) => {
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [busy, setBusy] = useState('');
    const [ask, confirmSheet] = useConfirm();
    const change = async (key, body) => {
        setBusy(key);
        const data = await call('client-admin-people', body);
        setBusy('');
        return data;
    };
    const add = async (e) => {
        e.preventDefault();
        if (busy || !email.trim()) return;
        const data = await change('add', { op: 'add', email, name, phone });
        if (!data) return;
        useStore.getState().addToast(data.emailed ? `We emailed ${email.trim()} the link.` : 'They have access, but the email didn’t go out. Send them the link yourself.', data.emailed ? 'success' : 'warning', { title: 'Added' });
        setEmail('');
        setName('');
        setPhone('');
    };
    return (
        <div className="space-y-4">
            <Panel title="People" hint="They sign in with this email. Google sign-in works too." action={<CopyChip text={`${LANDING_ORIGIN}/client/${client.id}`} label="Link" className="max-w-44" />}>
                {client.people.length === 0 && <p className="text-[14px] text-gray-500 dark:text-zinc-400">Nobody has access yet.{can.manage ? ' Add the client below when the dashboard is ready.' : ''}</p>}
                <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {client.people.map(p => {
                        const set = (patch) => change(p.email, { op: 'update', email: p.email, ...patch });
                        return (
                            <li key={p.email} className="py-4 first:pt-0 last:pb-0">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="truncate text-[15px] font-bold">{p.name || p.email}</p>
                                        <p className="truncate text-[13px] text-gray-500 dark:text-zinc-400">{[p.name ? p.email : '', p.lastSeen ? `opened ${dayTime(p.lastSeen)}` : 'hasn’t opened it yet'].filter(Boolean).join(' · ')}</p>
                                    </div>
                                    {can.manage
                                        ? <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => ask({ title: `Remove ${p.name || p.email}?`, body: 'They lose access right away. You can add them again later.', confirmLabel: 'Remove', danger: true, action: async () => { await change(p.email, { op: 'remove', email: p.email }); } })} className="h-11 text-red-600 dark:text-red-400">Remove</Button>
                                        : <span className="flex gap-1.5">{p.approve !== false && <Badge tone="green">Approves</Badge>}{p.billing !== false && <Badge tone="blue">Billing</Badge>}</span>}
                                </div>
                                {can.manage && (
                                    <div className="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-2">
                                        <PhoneField key={p.phone || ''} saved={p.phone || ''} disabled={Boolean(busy)} onSave={(v) => set({ phone: v })} />
                                        <Toggle label="Can approve" hint="Creatives and creator posts" checked={p.approve !== false} onChange={(v) => set({ approve: v })} />
                                        <Toggle label="Sees money" hint="Invoices, documents and payouts" checked={p.billing !== false} onChange={(v) => set({ billing: v })} />
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </Panel>
            {can.manage && (
                <Panel title="Add someone" hint="We email them the link straight away.">
                    <form onSubmit={add} className="grid gap-3 sm:grid-cols-2 sm:items-end">
                        <Field label="Email"><input type="email" className={fieldCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" autoCapitalize="none" /></Field>
                        <Field label="Name" optional><input className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></Field>
                        <Field label="WhatsApp number" optional hint={AGREED}><input type="tel" className={fieldCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" maxLength={30} /></Field>
                        <Button type="submit" variant="primary" disabled={Boolean(busy) || !email.trim()} className="h-12">{busy === 'add' ? <Spinner /> : <UserPlus size={16} />} Add</Button>
                    </form>
                </Panel>
            )}
            {confirmSheet}
        </div>
    );
};

export default PeoplePanel;
