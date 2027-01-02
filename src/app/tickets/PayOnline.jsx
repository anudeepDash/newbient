import React from 'react';
import { format } from 'date-fns';
import ChevronRight from '../../icons/chevron-right';
import { Notice } from '../creator/ui';
import { HAIR, MUTED } from '../creator/home/plain';
import { METHODS } from '../../components/PayMethodButtons';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { isTrip } from '../../lib/ticketing';
import { platformFeeWhen, tripFeePerPerson } from '../../lib/trips';
import { Assurance, Line, rupees, Section, ShowHeader } from './ticketParts';

/*
 * Booking step 3, paying. Razorpay is the only way to pay: UPI, cards,
 * netbanking and wallets all happen inside its checkout, and the order
 * confirms itself. The Pay button lives in the sheet's footer (TicketSheet),
 * so it is always in view; this is the order above it, what to pay now and
 * the ways to pay, in the same plain look as the review step (./ticketParts).
 */

const PayOnline = ({ event, co, onPay }) => {
    const t = useT();
    const trip = isTrip(event);
    const amount = co.payNow;
    const whole = co.amountDue || co.total;
    const dueLabel = co.part?.dueDate ? format(new Date(`${co.part.dueDate}T12:00:00`), 'EEE, d MMM') : '';
    const partNow = co.part && co.payPlan === 'part';

    if (co.availability && !co.payments.gateway) {
        return <Notice tone="error" title={t('Payments aren’t set up for this show yet')}>{t('Please try again later, or contact us on WhatsApp.')}</Notice>;
    }

    return (
        <div className="space-y-10 pb-2 pt-1">
            <ShowHeader event={event} />

            <Section title={trip ? t('Your booking') : t('Your tickets')}>
                <div className={HAIR}>
                    {co.lines.map(l => (
                        <Line key={l.id} label={`${l.name} × ${l.count}`} value={l.price > 0 ? rupees(l.count * l.price) : t('Free')} />
                    ))}
                    {co.platformFee > 0 && <Line quiet label={t('Platform fee ({fee} × {n})', { fee: rupees(tripFeePerPerson(event)), n: co.people })} value={rupees(co.platformFee)} />}
                    {co.discount > 0 && <Line quiet label={t('Coupon {code}', { code: co.coupon?.code || '' })} value={`− ${rupees(co.discount)}`} tone="accent" />}
                    {co.part && <Line quiet label={t('Trip total')} value={rupees(whole)} />}
                    {partNow && <Line quiet label={t('Balance, due by {date}', { date: dueLabel })} value={rupees(co.part.balance)} />}

                    <div className="pt-5">
                        <div className="flex items-baseline justify-between gap-4">
                            <span className="text-[15px] font-bold">{co.part ? t('To pay now') : t('Amount to pay')}</span>
                            <span className="font-heading text-[34px] font-black leading-none tracking-[-0.03em] tabular-nums">{rupees(amount)}</span>
                        </div>
                        <p className={cn('mt-4 text-[13px] leading-snug', MUTED)}>
                            {co.platformFee > 0
                                ? (partNow ? (platformFeeWhen(event) === 'balance' ? t('The platform fee is in the balance, not in this payment.') : t('Includes the platform fee. The balance has no extra fee.')) : t('Platform fee included. Nothing else is added.'))
                                : t('No booking fee. This is all you pay.')}{co.bookingRef && <> · {t('Booking')} <span className="whitespace-nowrap font-mono font-bold text-gray-800 dark:text-zinc-200">{co.bookingRef}</span></>}
                        </p>
                    </div>
                </div>
            </Section>

            {co.part && (
                // Pay the booking amount now and the rest later, or all of it now.
                <Section title={t('How much to pay now')}>
                    <div className={HAIR} role="radiogroup" aria-label={t('How much to pay now')}>
                        {[
                            ['part', t('Pay {amount} now', { amount: rupees(co.part.payNow) }), t('Then {balance} by {date}', { balance: rupees(co.part.balance), date: dueLabel })],
                            ['full', t('Pay in full: {amount}', { amount: rupees(whole) }), t('Nothing left to pay later')],
                        ].map(([value, title, hint]) => {
                            const on = co.payPlan === value;
                            return (
                                <button key={value} type="button" role="radio" aria-checked={on} disabled={co.busy} onClick={() => co.setPayPlan(value)}
                                    style={{ WebkitTapHighlightColor: 'transparent' }}
                                    className="flex w-full items-start gap-3.5 py-4 text-left transition-opacity active:opacity-60 disabled:opacity-50">
                                    <span className={cn('mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2', on ? 'border-emerald-600 dark:border-neon-green' : 'border-gray-300 dark:border-zinc-600')}>
                                        {on && <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-neon-green" />}
                                    </span>
                                    <span className="min-w-0">
                                        <span className={cn('block text-[16px] leading-snug tabular-nums', on ? 'font-bold' : 'font-semibold')}>{title}</span>
                                        <span className={cn('mt-0.5 block text-[14px] leading-snug', MUTED)}>{hint}</span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    <p className={cn('mt-3 text-[13px] leading-snug', MUTED)}>
                        {t('Either way, by {date} you add every traveller’s ID and an emergency contact from your booking. A booking that isn’t complete by then can be cancelled.', { date: dueLabel })}
                    </p>
                </Section>
            )}

            <Section title={t('Choose how to pay')} note={t('Tap one to pay. Razorpay opens right on it.')}>
                <div className={HAIR}>
                    {METHODS.map(([key, Icon, name, hint]) => (
                        <button key={key} type="button" onClick={() => onPay(key)} disabled={co.busy || !co.payments.gateway}
                            style={{ WebkitTapHighlightColor: 'transparent' }}
                            className="flex w-full items-center gap-4 py-3.5 text-left transition-opacity active:opacity-60 disabled:opacity-50">
                            <Icon size={22} aria-hidden="true" className="shrink-0" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-[16px] font-bold leading-snug">{t(name)}</span>
                                <span className={cn('block text-[14px] leading-snug', MUTED)}>{t(hint)}</span>
                            </span>
                            <ChevronRight size={18} className="shrink-0 text-gray-400" />
                        </button>
                    ))}
                </div>
            </Section>

            {/* No "what happens next" list: the booked screen says what happened, for this kind of sale. */}
            <Assurance />
        </div>
    );
};

export default PayOnline;
