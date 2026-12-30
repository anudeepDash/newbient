import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import CheckCircle from 'lucide-react/dist/esm/icons/check-circle';
import RotateCw from 'lucide-react/dist/esm/icons/rotate-cw';
import { useStore } from '../../../lib/store';
import Sheet from '../Sheet';
import { Badge, Button, EmptyState } from '../ui';
import { callOutreach } from '../campaigns/outreach/outreachApi';
import { formatDay } from './money';
import { inr } from '../ticketing/format';

/*
 * Creators marked paid in a campaign before that added a Spend by itself.
 * Some were logged by hand, so nothing is added until someone says so: each
 * one shows the Spends it could be, with "Add to Spends" and "Already logged".
 * (Rules and server side: api/_lib/creatorPayouts.js.)
 */
const keyOf = (p) => `${p.campaignId}:${p.creatorId}`;

const MissingPayoutsSheet = ({ open, onClose }) => {
    const addToast = useStore(s => s.addToast);
    const [state, setState] = useState({ loading: false, error: '', payouts: null });
    const [busy, setBusy] = useState('');

    const load = useCallback(async () => {
        setState({ loading: true, error: '', payouts: null });
        const r = await callOutreach('creator-payouts-missing');
        setState({ loading: false, error: r.ok ? '' : r.error, payouts: r.ok ? r.data.payouts : null });
    }, []);
    useEffect(() => { if (open) load(); }, [open, load]);

    const settle = async (list, add, key) => {
        if (busy) return;
        setBusy(key);
        const saved = new Set();
        // The server takes 100 at a time.
        for (let i = 0; i < list.length; i += 100) {
            const r = await callOutreach('creator-payouts-settle', { add, items: list.slice(i, i + 100).map(p => ({ creatorId: p.creatorId, campaignId: p.campaignId })) });
            if (r.ok) r.data.results.filter(x => x.ok).forEach(x => saved.add(keyOf(x)));
        }
        setBusy('');
        setState(s => ({ ...s, payouts: (s.payouts || []).filter(p => !saved.has(keyOf(p))) }));
        const failed = list.length - saved.size;
        if (failed) addToast('Check your connection and try those again.', 'error', { title: `${failed} not saved` });
        else addToast(add ? `${saved.size === 1 ? 'Added' : `${saved.size} added`} to Spends.` : 'Taken off this list. Nothing was added.', 'success');
    };

    const payouts = state.payouts || [];
    const clear = payouts.filter(p => p.matches.length === 0);
    const sum = (list) => list.reduce((a, p) => a + p.amount, 0);

    return (
        <Sheet
            open={open}
            onClose={busy ? () => {} : onClose}
            size="lg"
            title="Creator payouts not in Spends"
            subtitle="Marked paid in a campaign before that added a Spend by itself."
            footer={clear.length > 1 ? (
                <Button variant="accent" className="h-12 w-full" disabled={Boolean(busy)} onClick={() => settle(clear, true, 'all')}>
                    {busy === 'all' ? 'Adding…' : `Add the ${clear.length} with no match · ${inr(sum(clear))}`}
                </Button>
            ) : null}
        >
            {state.loading ? <div className="h-40 animate-pulse rounded-2xl bg-black/[0.04] dark:bg-white/[0.05]" role="status" aria-label="Looking for payouts" />
                : state.error ? (
                    <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl bg-red-500/10 p-4 text-[13px]">
                        <p>{state.error}</p>
                        <Button className="h-11" onClick={load}><RotateCw size={14} /> Try again</Button>
                    </div>
                ) : payouts.length === 0 ? <EmptyState icon={CheckCircle} title="All in Spends" description="Every creator marked paid has a Spend, or was marked as already logged." />
                    : (
                        <div className="space-y-4">
                            <p className="text-[13px] text-gray-600 dark:text-zinc-300">{payouts.length} {payouts.length === 1 ? 'payout' : 'payouts'}, {inr(sum(payouts))} in all. Adding one uses the day it was paid, so it changes that month’s totals.</p>
                            <ul className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.08]">
                                {payouts.map(p => {
                                    const key = keyOf(p);
                                    return (
                                        <li key={key} className="space-y-3 p-4">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="truncate text-[15px] font-bold">{p.name}</p>
                                                    <p className="text-[12px] text-gray-500"><Link to={`/admin/campaigns/manage/${encodeURIComponent(p.campaignId)}`} className="underline underline-offset-2">{p.campaign}</Link>{p.paidAt ? ` · ${formatDay(p.paidAt)}` : ''}{p.note ? ` · ${p.note}` : ''}</p>
                                                </div>
                                                <p className="shrink-0 text-[15px] font-extrabold tabular-nums">{inr(p.amount)}</p>
                                            </div>
                                            {p.matches.length > 0 && (
                                                <div className="rounded-xl bg-amber-500/10 px-3 py-2.5 text-[12px]">
                                                    <Badge tone="amber">Could already be there</Badge>
                                                    <ul className="mt-1.5 space-y-1">
                                                        {p.matches.map(m => <li key={m.id}>{m.title || 'Spend'}{m.to ? ` · ${m.to}` : ''} · {inr(m.amount)}{m.date ? ` · ${formatDay(m.date)}` : ''}</li>)}
                                                    </ul>
                                                </div>
                                            )}
                                            <div className="flex gap-2">
                                                <Button className="h-11 flex-1 sm:flex-none" disabled={Boolean(busy)} onClick={() => settle([p], true, key)}>{busy === key ? 'Saving…' : 'Add to Spends'}</Button>
                                                <Button variant="ghost" className="h-11 flex-1 sm:flex-none" disabled={Boolean(busy)} onClick={() => settle([p], false, key)}>Already logged</Button>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}
        </Sheet>
    );
};

export default MissingPayoutsSheet;
