import React, { useEffect, useState } from 'react';
import UserPlus from 'lucide-react/dist/esm/icons/user-plus';
import Copy from 'lucide-react/dist/esm/icons/copy';
import X from 'lucide-react/dist/esm/icons/x';
import Lock from 'lucide-react/dist/esm/icons/lock';
import Check from 'lucide-react/dist/esm/icons/check';
import Sheet from '../Sheet';
import { Avatar, Badge, Button } from '../ui';
import { Field, fieldCls } from '../uploads/UploadKit';
import { useStore } from '../../../lib/store';
import { copyToClipboard } from '../../../lib/clipboard';
import { callPoc, reviewUrl } from '../../../lib/pocApi';
import { POC_MAX } from '../../../lib/campaignPoc';
import { Spinner } from './parts';
import { formatDay } from './campaignModel';

/*
 * Client access: the brand's people (POCs) who can open this one campaign on
 * the website admin to shortlist its applicants and approve or ask for changes
 * on its deliverables. Nothing else. Founders, super admins and developers only; it ends by
 * itself when the campaign is closed. See src/lib/campaignPoc.js.
 */
const ClientAccessSheet = ({ open, onClose, campaign }) => {
    const addToast = useStore(s => s.addToast);
    const [state, setState] = useState({ loading: true, people: [], active: true, error: '' });
    const [email, setEmail] = useState('');
    const [fieldError, setFieldError] = useState('');
    const [busy, setBusy] = useState('');

    // Each time it opens: a clean form and a fresh list.
    const openFor = open ? campaign?.id || null : null;
    const [shownFor, setShownFor] = useState(null);
    if (shownFor !== openFor) {
        setShownFor(openFor);
        if (openFor) {
            setState(s => ({ ...s, loading: true, error: '' }));
            setEmail('');
            setFieldError('');
        }
    }
    useEffect(() => {
        if (!openFor) return undefined;
        let live = true;
        callPoc('poc-access', { campaignId: openFor }).then(res => {
            if (!live) return;
            if (res.ok) setState({ loading: false, people: res.data.people || [], active: res.data.active !== false, error: '' });
            else setState(s => ({ ...s, loading: false, error: res.error }));
        });
        return () => { live = false; };
    }, [openFor]);

    const link = campaign ? reviewUrl(campaign.id) : '';
    const copyLink = async () => {
        if (await copyToClipboard(link)) addToast('Send it to them. They sign in with the email you added.', 'success', { title: 'Review link copied' });
        else addToast('Select the link and copy it yourself.', 'error', { title: 'Couldn’t copy' });
    };

    const change = async (action, value) => {
        if (busy) return;
        setBusy(value);
        setFieldError('');
        const res = await callPoc(action, { campaignId: campaign.id, email: value });
        setBusy('');
        if (!res.ok) {
            if (res.field === 'email') setFieldError(res.error);
            else addToast(res.error, 'error', { title: action === 'poc-access-add' ? 'Access not given' : 'Access not removed' });
            return;
        }
        setState(s => ({ ...s, people: res.data.people || [], active: res.data.active !== false }));
        if (action === 'poc-access-add') {
            setEmail('');
            if (res.data.emailed) addToast(`We emailed ${value} the link. They sign in with that email.`, 'success', { title: 'Access given' });
            else addToast(`The email to ${value} didn’t go out. Copy the link below and send it to them.`, 'warning', { title: 'Access given' });
        } else {
            addToast(`${value} can’t open this campaign any more.`, 'success', { title: 'Access removed' });
        }
    };

    const add = (e) => {
        e?.preventDefault();
        const value = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) { setFieldError('Enter a valid email address.'); return; }
        change('poc-access-add', value);
    };

    const full = state.people.length >= POC_MAX;

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="Client access"
            subtitle={campaign?.title || ''}
            size="md"
        >
            <div className="space-y-5">
                <div className="rounded-2xl bg-black/[0.03] p-4 text-[13px] leading-relaxed text-gray-600 dark:bg-white/[0.04] dark:text-zinc-300">
                    The people you add can open <span className="font-semibold text-gray-900 dark:text-white">only this campaign</span>, to:
                    <ul className="mt-2 space-y-1">
                        <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-emerald-500" /> Shortlist applicants</li>
                        <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-emerald-500" /> Approve reels and other deliverables, or ask for changes</li>
                    </ul>
                    <p className="mt-2">They can’t send tickets, pay, message creators, edit the campaign or see phone numbers and emails. Their access ends when you close the campaign.</p>
                </div>

                {!state.loading && !state.active && (
                    <div className="flex items-start gap-2 rounded-2xl bg-rose-500/10 p-3 text-[13px] text-rose-700 dark:text-rose-300">
                        <Lock size={15} className="mt-0.5 shrink-0" /> This campaign is closed, so nobody below can open it. Reopen it to give their access back.
                    </div>
                )}

                <form onSubmit={add} className="space-y-2">
                    <Field label="Add by email" hint="The email they sign in with. We email them the link. Google sign-in works.">
                        <div className="flex gap-2">
                            <input
                                type="email"
                                inputMode="email"
                                autoComplete="off"
                                className={fieldCls}
                                value={email}
                                onChange={(e) => { setEmail(e.target.value); setFieldError(''); }}
                                placeholder="name@brand.com"
                                disabled={full || state.loading}
                            />
                            <Button type="submit" variant="accent" className="h-12 shrink-0" disabled={!email.trim() || Boolean(busy) || full || state.loading}>
                                {busy && busy === email.trim().toLowerCase() ? <Spinner /> : <UserPlus size={15} />} Add
                            </Button>
                        </div>
                    </Field>
                    {fieldError && <p className="text-[13px] font-semibold text-rose-600 dark:text-rose-300">{fieldError}</p>}
                    {full && <p className="text-[13px] text-gray-500">That’s the most for one campaign ({POC_MAX}). Remove someone to add another.</p>}
                </form>

                <div>
                    <div className="mb-2 flex items-center justify-between">
                        <p className="text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">With access</p>
                        {state.people.length > 0 && <Badge tone="blue">{state.people.length}</Badge>}
                    </div>
                    {state.loading ? (
                        <div className="flex justify-center py-8 text-gray-400"><Spinner className="h-5 w-5" /></div>
                    ) : state.error ? (
                        <p className="rounded-2xl bg-rose-500/10 p-3 text-[13px] text-rose-700 dark:text-rose-300">{state.error}</p>
                    ) : state.people.length === 0 ? (
                        <p className="rounded-2xl border border-dashed border-black/10 p-4 text-center text-[13px] text-gray-500 dark:border-white/10 dark:text-zinc-400">Nobody outside the team yet.</p>
                    ) : (
                        <ul className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                            {state.people.map(p => (
                                <li key={p.email} className="flex items-center gap-3 px-3 py-2.5">
                                    <Avatar name={p.email} size={34} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-[14px] font-semibold">{p.email}</p>
                                        {p.addedAt && <p className="text-[12px] text-gray-500 dark:text-zinc-400">Added {formatDay(p.addedAt, true)}{p.addedBy ? ` by ${p.addedBy}` : ''}</p>}
                                    </div>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        aria-label={`Remove ${p.email}`}
                                        disabled={Boolean(busy)}
                                        onClick={() => change('poc-access-remove', p.email)}
                                        className="h-10 w-10 shrink-0 px-0 text-gray-500 hover:text-rose-600"
                                    >
                                        {busy === p.email ? <Spinner /> : <X size={16} />}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="space-y-2">
                    <p className="text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Their link</p>
                    <div className="flex gap-2">
                        <input readOnly value={link} className={`${fieldCls} text-[13px] font-medium`} onFocus={(e) => e.target.select()} aria-label="Review link" />
                        <Button variant="secondary" onClick={copyLink} className="h-12 shrink-0"><Copy size={15} /> Copy</Button>
                    </div>
                </div>
            </div>
        </Sheet>
    );
};

export default ClientAccessSheet;
