import React, { useEffect, useState } from 'react';
import Copy from '../../../icons/copy';
import Sheet from '../Sheet';
import { Button } from '../ui';
import { Toggle } from '../uploads/UploadKit';
import { askConfirm } from '../../ui/askConfirm';
import { copyToClipboard } from '../../../lib/clipboard';
import { showsApi } from '../../../lib/showsApi';
import { useStore } from '../../../lib/store';

/*
 * Listed shows → Automatic: let sure matches go live by themselves, and let the
 * computer that makes the weekly list send it here (api/_lib/showAuto.js,
 * scripts/send-show-list.mjs). The key is shown once, when it's made.
 */

const CONNECT = 'node scripts/send-show-list.mjs --connect';
const when = (iso) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);
const copy = async (text, done) => { const ok = await copyToClipboard(text); toast(ok ? done : 'Select it and copy it by hand.', ok ? 'success' : 'error'); };

const Code = ({ text, label, done }) => (
    <div className="flex items-center gap-2 rounded-xl bg-black/[0.04] py-1 pl-3 pr-1 dark:bg-white/[0.06]">
        <code className="min-w-0 flex-1 break-all py-1.5 text-[12px]">{text}</code>
        <Button variant="ghost" className="h-10 w-10 shrink-0 px-0" aria-label={label} onClick={() => copy(text, done)}><Copy size={15} /></Button>
    </div>
);

const AutoShowsSheet = ({ open, auto, onClose, onChange }) => {
    const [busy, setBusy] = useState(false);
    const [key, setKey] = useState('');
    useEffect(() => { if (!open) setKey(''); }, [open]);

    const send = async (action, body) => {
        if (busy) return null;
        setBusy(true);
        const res = await showsApi(action, body);
        setBusy(false);
        if (!res.ok) { toast(res.error, 'error'); return null; }
        onChange(res.data.auto);
        return res.data;
    };
    const makeKey = async () => {
        if (auto.connected && !(await askConfirm({ title: 'Make a new key?', body: 'The one you have now stops working, so the weekly list can’t send itself until you connect again.', confirmLabel: 'Make a new key', cancelLabel: 'Keep this one' }))) return;
        const data = await send('admin-auto-key', {});
        if (data) setKey(data.key);
    };
    const disconnect = async () => {
        if (!(await askConfirm({ title: 'Disconnect the computer?', body: 'The weekly list stops sending itself. You can still add it by hand.', confirmLabel: 'Disconnect', cancelLabel: 'Keep it', danger: true }))) return;
        if (await send('admin-auto-key', { remove: true })) setKey('');
    };
    const last = auto?.last;

    return (
        <Sheet open={open && Boolean(auto)} onClose={onClose} title="Automatic" subtitle="Shows that list themselves">
            {auto && (
                <div className="space-y-7">
                    <section className="space-y-3">
                        <Toggle label="Publish sure matches" hint="No one has to press Publish" checked={auto.on} onChange={on => send('admin-auto', { on })} />
                        <p className="text-[13px] text-gray-500">A show goes live when its own ticket page has the same name, day and venue, and a price. Anything else waits in “To check”, and so do sold-out shows. This covers lists from Claude, pasted or sent.</p>
                        {auto.on && <Toggle label="Publish ones we couldn’t check too" hint="For sites like BookMyShow that don’t let us read their pages. Nobody compares the date, venue or price, so a mistake in the list goes live" checked={auto.unchecked} onChange={unchecked => send('admin-auto', { unchecked })} />}
                    </section>
                    <section className="space-y-3">
                        <h3 className="text-[15px] font-bold">Weekly list</h3>
                        {auto.connected
                            ? <p className="text-[14px]">A computer is connected, so it can send the list itself.{!last && ' Nothing has arrived yet.'}</p>
                            : <p className="text-[14px]">Connect the computer that makes the list, and it sends itself. Nothing to paste.</p>}
                        {last && <p className="text-[14px]"><span className="font-bold">{when(last.at)}:</span> {last.live} went live, {last.waiting} to check, {last.updated} updated.</p>}
                        {key ? (
                            <div className="space-y-3">
                                <p className="text-[13px] font-bold">1. Copy the key. You only see it now.</p>
                                <Code text={key} label="Copy the key" done="Key copied." />
                                <p className="text-[13px] font-bold">2. With the key copied, run this in the Newbi folder on that computer</p>
                                <p className="break-all rounded-xl bg-black/[0.04] px-3 py-2.5 font-mono text-[12px] dark:bg-white/[0.06]">{CONNECT}</p>
                                <p className="text-[13px] text-gray-500">Type it instead of copying it, so the key stays copied. The key can only add shows and update their details.</p>
                            </div>
                        ) : (
                            <div className="flex gap-2">
                                <Button variant={auto.connected ? 'secondary' : 'accent'} className="h-11 flex-1" disabled={busy} onClick={makeKey}>{auto.connected ? 'Make a new key' : 'Make a key'}</Button>
                                {auto.connected && <Button variant="ghost" className="h-11" disabled={busy} onClick={disconnect}>Disconnect</Button>}
                            </div>
                        )}
                    </section>
                </div>
            )}
        </Sheet>
    );
};

export default AutoShowsSheet;
