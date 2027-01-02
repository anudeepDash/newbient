import React, { useEffect, useRef, useState } from 'react';
import ArrowUpRight from '../../../icons/arrow-up-right';
import { Button, Card } from '../../../components/admin/ui';
import { Spinner } from '../../../components/admin/campaigns/parts';
import { useStore } from '../../../lib/store';
import { sharedDocPost } from '../../../lib/passesApi';
import { loadRazorpay, preloadRazorpay, razorpayBrand } from '../../../lib/razorpayCheckout';
import { rupees } from '../../../lib/clientDashboard';
import { Empty, Heading, day } from '../parts';
import { Tile } from '../icons';

const Billing = ({ view, reload }) => {
    const [paying, setPaying] = useState('');
    const [problem, setProblem] = useState({ id: '', text: '' });
    const lock = useRef(false);
    const toPay = view.invoices.filter(i => i.due > 0 && i.state !== 'verifying');
    const paid = view.invoices.filter(i => !toPay.includes(i));
    const toAnswer = view.documents.filter(d => d.needsYou);
    const past = [
        ...paid.map(i => ({ id: i.id, title: i.title || `Invoice ${i.number}`, hint: i.state === 'verifying' ? 'Checking your payment' : `Paid ${rupees(i.total)}`, href: `/invoice/${i.id}`, icon: 'billing' })),
        ...view.documents.filter(d => !d.needsYou).map(d => ({ id: d.id, title: d.title, hint: [d.kind === 'agreement' ? 'Contract' : 'Proposal', d.label].filter(Boolean).join(' · '), href: d.url, icon: d.kind === 'agreement' ? 'sign' : 'proposal' })),
    ];
    const canPay = !view.me.preview;
    useEffect(() => { if (canPay && toPay.length) preloadRazorpay(); }, [canPay, toPay.length]);

    // The same payment as on the invoice page: the server sets the amount and checks Razorpay's answer.
    const pay = async (inv) => {
        if (lock.current) return;
        lock.current = true;
        setPaying(inv.id);
        setProblem({ id: '', text: '' });
        const fail = (text) => setProblem({ id: inv.id, text });
        try {
            const [Razorpay, started] = await Promise.all([loadRazorpay().catch(() => null), sharedDocPost('razorpay-start', { id: inv.id })]);
            if (!started.ok) { fail(started.error || 'Online payment isn’t working right now. Please try again in a moment.'); return; }
            if (!Razorpay) { fail('The payment window didn’t load. Check your connection and try again.'); return; }
            const s = started.data;
            await new Promise((resolve) => {
                const rzp = new Razorpay({
                    key: s.keyId, order_id: s.gatewayOrderId, amount: s.amount, currency: s.currency, name: s.name, description: s.description, prefill: s.prefill,
                    ...razorpayBrand(),
                    handler: async (resp) => {
                        const done = await sharedDocPost('razorpay-confirm', { id: inv.id, ...resp }, { timeoutMs: 25000 });
                        if (done.ok) useStore.getState().addToast(`Invoice ${inv.number} is ${done.data.paid ? 'paid' : 'part paid'}. Thank you.`, 'success', { title: 'Payment received' });
                        else fail(done.error || 'Payment received, but we couldn’t confirm it yet. It will show here shortly; no need to pay again.');
                        await reload();
                        resolve();
                    },
                    modal: { confirm_close: true, ondismiss: () => resolve() },
                });
                rzp.on('payment.failed', (e) => fail(e?.error?.description || 'The payment didn’t go through. Please try again.'));
                rzp.open();
            });
        } finally {
            lock.current = false;
            setPaying('');
        }
    };

    if (!view.invoices.length && !view.documents.length) return <Empty icon="billing" title="Nothing here yet">Invoices, proposals and contracts will show here.</Empty>;
    return (
        <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-8 ${past.length && (toPay.length || toAnswer.length) ? 'lg:grid-cols-2' : ''}`}>
            {(toPay.length > 0 || toAnswer.length > 0) && <div className="space-y-8">
            {toPay.length > 0 && (
                <section>
                    <Heading>To pay</Heading>
                    <div className="space-y-3">
                        {toPay.map(i => (
                            <Card key={i.id} className="p-5">
                                <p className="text-[34px] font-extrabold leading-tight tracking-tight tabular-nums">{rupees(i.due)}</p>
                                <p className="mt-1 text-[15px] font-semibold">{i.title || `Invoice ${i.number}`}</p>
                                <p className={`text-[14px] ${i.state === 'overdue' ? 'font-semibold text-red-600 dark:text-red-300' : 'text-gray-500 dark:text-zinc-400'}`}>
                                    {[i.dueDate ? `${i.state === 'overdue' ? 'Was due' : 'Due'} ${day(i.dueDate)}` : (i.state === 'overdue' ? 'Overdue' : ''), i.paid > 0 && `${rupees(i.paid)} already paid`].filter(Boolean).join(' · ')}
                                </p>
                                <div className="mt-4 flex flex-wrap gap-2">
                                    {i.payOnline && canPay && <Button variant="primary" onClick={() => pay(i)} disabled={Boolean(paying)} className="h-12 flex-1 sm:flex-none sm:px-8">{paying === i.id && <Spinner />} Pay now</Button>}
                                    <Button as="a" href={`/invoice/${i.id}`} target="_blank" rel="noopener noreferrer" className="h-12 max-[359px]:flex-1">See invoice</Button>
                                </div>
                                {!i.payOnline && <p className="mt-3 text-[14px] text-gray-500 dark:text-zinc-400">Online payment is off for this one. Message us to pay it.</p>}
                                {problem.id === i.id && <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-[14px] font-semibold text-red-600 dark:text-red-300">{problem.text}</p>}
                            </Card>
                        ))}
                    </div>
                </section>
            )}
            {toAnswer.length > 0 && (
                <section>
                    <Heading>To sign or answer</Heading>
                    <Card className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        {toAnswer.map(d => (
                            <div key={d.id} className="flex items-center gap-3.5 px-4 py-3.5">
                                <Tile name={d.kind === 'agreement' ? 'sign' : 'proposal'} />
                                <span className="min-w-0 flex-1"><span className="block break-words text-[16px] font-bold">{d.title}</span><span className="block text-[14px] text-gray-500 dark:text-zinc-400">{[d.kind === 'agreement' ? 'Contract' : 'Proposal', d.value ? rupees(d.value) : ''].filter(Boolean).join(' · ')}</span></span>
                                <Button as="a" href={d.url} target="_blank" rel="noopener noreferrer">{d.kind === 'agreement' ? 'Sign' : 'Reply'}</Button>
                            </div>
                        ))}
                    </Card>
                </section>
            )}
            </div>}
            {past.length > 0 && (
                <section>
                    <Heading>Done</Heading>
                    <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                        {past.map(d => (
                            <a key={d.id} href={d.href} target="_blank" rel="noopener noreferrer" className="flex min-h-[4.75rem] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                                <Tile name={d.icon} />
                                <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-bold">{d.title}</span><span className="block text-[14px] text-gray-500 dark:text-zinc-400">{d.hint}</span></span>
                                <ArrowUpRight size={18} className="shrink-0 text-gray-400" />
                            </a>
                        ))}
                    </Card>
                </section>
            )}
        </div>
    );
};

export default Billing;
