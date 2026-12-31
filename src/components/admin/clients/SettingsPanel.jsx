import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CLIENT_SECTIONS, CLIENT_TYPES } from '../../../lib/clientDashboard';
import { Button, Panel } from '../ui';
import { Spinner } from '../campaigns/parts';
import { Choice, Field, Toggle, areaCls, fieldCls } from '../uploads/UploadKit';
import { ImagePicker } from '../content/ContentKit';
import { useConfirm } from '../ticketing/kit';

const pick = (c) => ({ name: c.name || '', type: c.type, sections: c.sections, logo: c.logo || '', intro: c.intro || '', contact: { name: '', phone: '', email: '', ...c.contact } });

const SettingsPanel = ({ client, can, save, call }) => {
    const navigate = useNavigate();
    const [form, setForm] = useState(() => pick(client));
    const [busy, setBusy] = useState(false);
    const [ask, confirmSheet] = useConfirm();
    const saved = pick(client);
    const patch = Object.fromEntries(Object.keys(form).filter(k => JSON.stringify(form[k]) !== JSON.stringify(saved[k])).map(k => [k, form[k]]));
    const dirty = Object.keys(patch).length > 0;
    const set = (p) => setForm(f => ({ ...f, ...p }));
    const contact = (k) => ({ className: fieldCls, value: form.contact[k], onChange: (e) => set({ contact: { ...form.contact, [k]: e.target.value } }) });
    const submit = async () => { setBusy(true); await save(patch); setBusy(false); };
    const paused = client.status === 'paused';
    return (
        <div className="space-y-4">
            {can.manage && (
                <Panel title="Kind of dashboard" hint="Decides what the client sees first">
                    <Choice columns={2} value={form.type} onChange={(type) => set({ type, sections: CLIENT_TYPES[type].sections })} options={Object.entries(CLIENT_TYPES).map(([value, t]) => ({ value, label: t.label, hint: t.hint }))} />
                    <div className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                        {Object.entries(CLIENT_SECTIONS).filter(([, s]) => !s.always).map(([k, s]) => (
                            <Toggle key={k} label={s.label} hint={s.hint} checked={form.sections.includes(k)} onChange={(on) => set({ sections: on ? [...form.sections, k] : form.sections.filter(x => x !== k) })} />
                        ))}
                    </div>
                </Panel>
            )}
            <Panel title="Details">
                <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
                    {can.manage && <ImagePicker label="Logo" optional value={form.logo} onChange={(logo) => set({ logo })} aspect="aspect-square" contain hint="Square works best" />}
                    <div className="space-y-4">
                        {can.manage && <Field label="Client’s name"><input className={fieldCls} value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} /></Field>}
                        <Field label="Welcome line" optional><textarea className={areaCls} rows={2} value={form.intro} onChange={(e) => set({ intro: e.target.value })} maxLength={600} placeholder={`Everything we’re doing for ${form.name || 'you'}, in one place.`} /></Field>
                    </div>
                </div>
            </Panel>
            <Panel title="Their contact at Newbi" hint="Shown on their home page with call, WhatsApp and email buttons">
                <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Name" optional><input maxLength={80} {...contact('name')} /></Field>
                    <Field label="Phone" optional><input inputMode="tel" maxLength={20} {...contact('phone')} /></Field>
                    <Field label="Email" optional><input type="email" maxLength={200} {...contact('email')} /></Field>
                </div>
            </Panel>
            <Button variant="primary" onClick={submit} disabled={!dirty || busy || !form.name.trim()} className="h-12 w-full sm:w-auto">{busy && <Spinner />} Save settings</Button>
            {can.manage && (
                <Panel title="Close or delete">
                    <div className="flex flex-wrap gap-2">
                        <Button onClick={() => (paused ? save({ status: 'active' }) : ask({ title: 'Pause this dashboard?', body: 'The client can’t open it until you turn it on again. Nothing is deleted.', confirmLabel: 'Pause', action: async () => { await save({ status: 'paused' }); } }))}>{paused ? 'Turn on again' : 'Pause'}</Button>
                        <Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => ask({ title: `Delete ${client.name}’s dashboard?`, body: 'Its creatives, ad reports and messages are deleted for good. Campaigns, events, invoices and contracts are not touched. This can’t be undone.', confirmLabel: 'Delete', danger: true, action: async () => { if (await call('client-admin-delete', {})) navigate('/admin/clients', { replace: true }); } })}>Delete dashboard</Button>
                    </div>
                </Panel>
            )}
            {confirmSheet}
        </div>
    );
};

export default SettingsPanel;
