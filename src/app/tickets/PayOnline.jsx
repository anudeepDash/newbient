import React from 'react';
import CalendarDays from '../../icons/calendar-days';
import MapPin from '../../icons/map-pin';
import ShieldCheck from '../../icons/shield-check';
import Lock from '../../icons/lock';
import Zap from '../../icons/zap';
import Ticket from '../../icons/ticket';
import { Notice } from '../creator/ui';
import PayMethodButtons from '../../components/PayMethodButtons';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { useT } from '../../i18n';
import { dayLabel, timeRange, venueName } from './eventDetails';
import { PriceLine, rupees } from './ticketParts';
import { sizedImage } from '../../lib/image';
import { format } from 'date-fns';
import { platformFeeWhen, tripFeePerPerson } from '../../lib/trips';

/*
 * Booking step 3, paying. Razorpay is the only way to pay: UPI, cards,
 * netbanking and wallets all happen inside its checkout, and the order
 * confirms itself. The Pay button lives in the sheet's footer (TicketSheet),
 * so it is always in view; this is the order summary above it.
 */

const Box = ({ children, className }) => (
    <section className={cn('rounded-3xl border border-black/[0.07] bg-white/70 p-4 dark:border-white/[0.08] dark:bg-white/[0.04]', className)}>{children}</section>
);

const NEXT = [
    ['Pay in Razorpay’s secure window', Lock],
    ['Your booking confirms instantly', Zap],
    ['Your pass arrives in the app, email and WhatsApp', Ticket],
];

const PayOnline = ({ event, co, onPay }) => {
    const t = useT();
    const amount = co.payNow;
    const whole = co.amountDue || co.total;
    const dueLabel = co.part?.dueDate ? format(new Date(`${co.part.dueDate}T12:00:00`), 'EEE, d MMM') : '';
    const when = [dayLabel(event), timeRange(event)].filter(isPresent).join(' · ');
    const where = [venueName(event), event?.city].filter(isPresent).join(', ');
    const image = event?.hubImage || event?.image || event?.poster;

    if (co.availability && !co.payments.gateway) {
        return <Notice tone="error" title={t('Payments aren’t set up for this show yet')}>{t('Please try again later, or contact us on WhatsApp.')}</Notice>;
    }

    return (
        <div className="space-y-4">
            <Box className="overflow-hidden p-0">
                <div className="flex gap-3 p-4">
                    {image && <img src={sizedImage(image, 320)} alt="" className="aspect-video w-24 shrink-0 self-start rounded-xl object-cover" />}
                    <div className="min-w-0 space-y-1">
                        <p className="line-clamp-2 text-[16px] font-extrabold leading-tight">{event?.title}</p>
                        {when && <p className="flex items-center gap-1.5 text-[13px] text-gray-600 dark:text-zinc-400"><CalendarDays size={13} className="icon-first-line" /> {when}</p>}
                        {where && <p className="flex gap-1.5 text-[13px] text-gray-600 dark:text-zinc-400"><MapPin size={13} className="icon-first-line" /> <span className="line-clamp-2 min-w-0">{where}</span></p>}
                    </div>
                </div>
                <div className="space-y-2 border-t border-black/[0.06] bg-black/[0.02] px-4 py-3.5 dark:border-white/[0.08] dark:bg-white/[0.02]">
                    {co.lines.map(l => (
                        <PriceLine key={l.id} label={`${l.name} × ${l.count}`} value={l.price > 0 ? rupees(l.count * l.price) : t('Free')} />
                    ))}
                    {co.discount > 0 && <PriceLine label={t('Coupon {code}', { code: co.coupon?.code || '' })} value={`− ${rupees(co.discount)}`} tone="accent" />}
                    {co.platformFee > 0 && <PriceLine label={t('Platform fee ({fee} × {n})', { fee: rupees(tripFeePerPerson(event)), n: co.people })} value={rupees(co.platformFee)} />}
                    {co.part && <PriceLine label={t('Trip total')} value={rupees(whole)} />}
                    {co.part && co.payPlan === 'part' && <PriceLine label={t('Balance, due by {date}', { date: dueLabel })} value={rupees(co.part.balance)} />}
                    <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-black/10 pt-3 dark:border-white/15">
                        <span className="text-[14px] font-extrabold">{co.part ? t('To pay now') : t('Amount to pay')}</span>
                        <span className="font-heading text-[28px] font-black leading-none tracking-tight tabular-nums">{rupees(amount)}</span>
                    </div>
                    <p className="text-[12px] text-gray-600 dark:text-zinc-400">
                        {co.platformFee > 0
                            ? (co.part && co.payPlan === 'part' ? (platformFeeWhen(event) === 'balance' ? t('The platform fee is in the balance, not in this payment.') : t('Includes the platform fee. The balance has no extra fee.')) : t('Platform fee included. Nothing else is added.'))
                            : t('No booking fee. This is all you pay.')}{co.bookingRef && <> · {t('Booking')} <span className="font-mono font-bold text-gray-700 dark:text-zinc-300">{co.bookingRef}</span></>}
                    </p>
                </div>
            </Box>

            {co.part && (
                // Pay the booking amount now and the rest later, or all of it now.
                <Box>
                    <h3 className="text-[14px] font-extrabold">{t('How much to pay now')}</h3>
                    <div className="mt-3 space-y-2" role="radiogroup" aria-label={t('How much to pay now')}>
                        {[
                            ['part', t('Pay {amount} now', { amount: rupees(co.part.payNow) }), t('Then {balance} by {date}', { balance: rupees(co.part.balance), date: dueLabel })],
                            ['full', t('Pay in full: {amount}', { amount: rupees(whole) }), t('Nothing left to pay later')],
                        ].map(([value, title, hint]) => {
                            const on = co.payPlan === value;
                            return (
                                <button key={value} type="button" role="radio" aria-checked={on} disabled={co.busy} onClick={() => co.setPayPlan(value)}
                                    className={cn('flex min-h-[60px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors',
                                        on ? 'border-emerald-500/60 bg-emerald-500/[0.06] dark:border-neon-green/50 dark:bg-neon-green/[0.06]' : 'border-black/[0.08] dark:border-white/[0.1]')}>
                                    <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-emerald-600 dark:border-neon-green' : 'border-gray-300 dark:border-zinc-600')}>
                                        {on && <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-neon-green" />}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-[15px] font-extrabold tabular-nums">{title}</span>
                                        <span className="block text-[12.5px] text-gray-600 dark:text-zinc-400">{hint}</span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    <p className="mt-3 text-[12.5px] leading-snug text-gray-600 dark:text-zinc-400">
                        {t('Either way, by {date} you add every traveller’s ID and an emergency contact from your booking. A booking that isn’t complete by then can be cancelled.', { date: dueLabel })}
                    </p>
                </Box>
            )}

            <Box>
                <h3 className="text-[14px] font-extrabold">{t('Choose how to pay')}</h3>
                <p className="mt-0.5 text-[12.5px] text-gray-600 dark:text-zinc-400">{t('Tap one to pay. Razorpay opens right on it.')}</p>
                <PayMethodButtons className="mt-3" onPick={onPay} disabled={co.busy || !co.payments.gateway} label={t} />
            </Box>

            <Box>
                <h3 className="text-[14px] font-extrabold">{t('What happens next')}</h3>
                <ol className="mt-3 space-y-3">
                    {NEXT.map(([text, Icon], i) => (
                        <li key={text} className="flex items-center gap-3 text-[13.5px] text-gray-700 dark:text-zinc-300">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:bg-neon-green/15 dark:text-neon-green"><Icon size={14} /></span>
                            <span><span className="font-black text-gray-600 dark:text-zinc-400">{i + 1}.</span> {t(text)}</span>
                        </li>
                    ))}
                </ol>
            </Box>

            <p className="flex justify-center gap-1.5 pb-1 text-[12px] text-gray-600 dark:text-zinc-400">
                <ShieldCheck size={14} className="icon-first-line" /> <span>{t('Secured by Razorpay. Your payment details never reach Newbi.')}</span>
            </p>
        </div>
    );
};

export default PayOnline;
