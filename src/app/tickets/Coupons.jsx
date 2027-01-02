import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import TicketPercent from '../../icons/ticket-percent';
import ChevronRight from '../../icons/chevron-right';
import CircleCheck from '../../icons/circle-check';
import PartyPopper from '../../icons/party-popper';
import { INPUT, ERROR_RING, Sheet } from '../../components/app';
import { applyCoupon, couponExpiryMoment } from '../../lib/ticketing';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { useT } from '../../i18n';
import { MUTED, TEXT_LINK } from '../creator/home/plain';
import { ACCENT, ErrorText, rupees } from './ticketParts';

/*
 * Coupons at checkout, the way District and Zomato do them:
 *
 *   CouponRow    one row on the review step. It leads with the coupon that saves the
 *                most on this booking ("Save ₹500 with NEWBI500", one tap to apply),
 *                and opens the sheet for the rest or to type a code. Once a coupon is
 *                on, it says so and how to take it off.
 *   CouponsSheet the code box, then every coupon the team chose to show at checkout
 *                (CouponsPanel → Show at checkout) as a ticket: what it takes off on
 *                the stub, the code, what it saves here, until when.
 *   CouponCheer  a moment when one goes on: what was saved. It closes itself.
 *
 * The rules and the server call are in useTicketCheckout (co.applyCode).
 */

const THEME = { ghumi: 'theme-ghumi theme-ghumi-panel' };
// Outlined, like the Add button on a ticket type: a list of them doesn't shout.
const APPLY = 'flex h-10 shrink-0 items-center rounded-full border-2 border-gray-900 px-4 text-[13px] font-extrabold text-gray-900 transition-colors hover:bg-gray-900 hover:text-white disabled:opacity-40 dark:border-neon-green dark:text-neon-green dark:hover:bg-neon-green dark:hover:text-black';

const offerLabel = (t, o) => (o.discountType === 'flat'
    ? t('{amount} off', { amount: rupees(o.discountValue) })
    : t('{n}% off', { n: o.discountValue }));

/* The shown coupons, with what each takes off this booking, the biggest saving first. */
const useOffers = (co) => useMemo(
    () => (co.offers || [])
        .map(o => ({ ...o, saves: applyCoupon(co.subtotal, o).discount }))
        .sort((a, b) => b.saves - a.saves),
    [co.offers, co.subtotal],
);

// The two bites out of a ticket, where the stub meets the rest (44px in).
const NOTCHES = {
    WebkitMaskImage: 'radial-gradient(circle 7px at 44px 0, transparent 97%, #000), radial-gradient(circle 7px at 44px 100%, transparent 97%, #000)',
    maskImage: 'radial-gradient(circle 7px at 44px 0, transparent 97%, #000), radial-gradient(circle 7px at 44px 100%, transparent 97%, #000)',
    WebkitMaskComposite: 'source-in',
    maskComposite: 'intersect',
};

const CouponTicket = ({ offer, busy, applying, onApply }) => {
    const t = useT();
    const until = couponExpiryMoment(offer.expiryDate);
    return (
        <li style={NOTCHES} className="flex min-h-[92px] overflow-hidden rounded-2xl bg-white ring-1 ring-inset ring-black/[0.07] dark:bg-white/[0.07] dark:ring-white/[0.08]">
            <div className="flex w-11 shrink-0 items-center justify-center bg-emerald-600 text-white dark:bg-neon-green dark:text-black">
                <span className="rotate-180 whitespace-nowrap text-[12px] font-black uppercase tracking-[0.08em] [writing-mode:vertical-rl]">{offerLabel(t, offer)}</span>
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-3 border-l border-dashed border-black/15 py-3.5 pl-4 pr-3.5 dark:border-white/20">
                <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[16px] font-bold leading-tight">{offer.code}</p>
                    <p className={cn('mt-1 text-[14px] font-semibold leading-snug', ACCENT)}>{t('You save {amount}', { amount: rupees(offer.saves) })}</p>
                    {until && <p className={cn('mt-0.5 text-[12.5px]', MUTED)}>{t('Valid till {date}', { date: format(until, 'EEE, d MMM') })}</p>}
                </div>
                <button type="button" disabled={busy} onClick={() => onApply(offer.code)} aria-label={t('Apply {code}', { code: offer.code })} className={APPLY}>
                    {applying ? t('Applying') : t('Apply')}
                </button>
            </div>
        </li>
    );
};

export const CouponsSheet = ({ open, onClose, co, theme }) => {
    const t = useT();
    const offers = useOffers(co);
    return (
        <Sheet
            open={open}
            onClose={onClose}
            dismissible={!co.couponBusy}
            title={t('Coupons')}
            subtitle={offers.length ? t('Pick one, or type a code. One coupon a booking.') : t('Type your code. One coupon a booking.')}
            className={THEME[theme]}
            backdrop={theme === 'ghumi' ? <div className="h-full w-full" style={{ background: 'var(--g-bg)' }} /> : undefined}
        >
            {/* The code box, with its button inside it. */}
            <form className="relative mt-2" onSubmit={(e) => { e.preventDefault(); co.applyCode(); }}>
                <input
                    aria-label={t('Coupon code')}
                    value={co.couponInput}
                    onChange={(e) => co.setCouponInput(e.target.value.toUpperCase())}
                    placeholder={t('Enter coupon code')}
                    autoFocus={!offers.length}
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className={cn(INPUT, 'h-[54px] pl-4 pr-24 font-mono uppercase placeholder:font-sans placeholder:normal-case', isPresent(co.couponError) && ERROR_RING)}
                />
                <button type="submit" disabled={co.couponBusy || !co.couponInput.trim()}
                    className={cn('absolute inset-y-0 right-0 px-5 text-[14px] font-extrabold uppercase tracking-[0.04em] transition-opacity disabled:opacity-35', ACCENT)}>
                    {co.couponBusy && !offers.some(o => o.code === co.couponInput) ? t('Applying') : t('Apply')}
                </button>
            </form>
            <ErrorText className="mt-2 px-1">{co.couponError}</ErrorText>

            {offers.length > 0 && (
                <>
                    <h3 className="mt-7 font-heading text-[17px] font-extrabold tracking-[-0.02em]">{t('For this booking')}</h3>
                    <ul className="mt-3 space-y-3">
                        {offers.map(o => (
                            <CouponTicket key={o.code} offer={o} busy={co.couponBusy} applying={co.couponBusy && co.couponInput === o.code} onApply={co.applyCode} />
                        ))}
                    </ul>
                </>
            )}
        </Sheet>
    );
};

/* What was just saved, for a moment. A tap anywhere, or two and a half seconds, and it's gone. */
const CouponCheer = ({ code, amount, theme, onDone }) => {
    const t = useT();
    useEffect(() => {
        const id = setTimeout(onDone, 2600);
        return () => clearTimeout(id);
    }, [onDone]);
    if (typeof document === 'undefined') return null;
    return createPortal(
        <div role="status" aria-live="polite" onClick={onDone} className="fixed inset-0 z-[450] flex items-center justify-center bg-black/55 p-8 motion-safe:animate-shade-in dark:bg-black/75">
            <div className={cn('w-full max-w-[19rem] rounded-[2rem] bg-[#f7f7f3] px-6 pb-5 pt-8 text-center text-gray-900 shadow-2xl ring-1 ring-black/[0.06] motion-safe:animate-dialog-in dark:bg-[#14161c] dark:text-white dark:ring-white/[0.12]', THEME[theme])}>
                <PartyPopper size={40} className={cn('mx-auto', ACCENT)} />
                <p className={cn('mt-4 text-[14px] font-semibold', MUTED)}><span className="font-mono font-bold text-gray-900 dark:text-white">{code}</span> {t('applied')}</p>
                <p className="mt-2 whitespace-nowrap font-heading text-[40px] font-black leading-none tracking-[-0.03em] tabular-nums">{rupees(amount)}</p>
                <p className={cn('mt-2 text-[14px]', MUTED)}>{t('saved on this booking')}</p>
                <button type="button" onClick={onDone} className={cn(TEXT_LINK, 'mt-3')}>{t('Nice, thanks')}</button>
            </div>
        </div>,
        document.body,
    );
};

/* The coupon row on the review step, and everything it opens. Nothing on a free booking. */
export const CouponRow = ({ co, theme }) => {
    const t = useT();
    const offers = useOffers(co);
    const [open, setOpen] = useState(false);
    const [cheer, setCheer] = useState(false);
    // A coupon that was already on when this step opened (a booking picked up again) isn't cheered again.
    const was = useRef(co.coupon?.code || null);
    const endCheer = useCallback(() => setCheer(false), []);

    useEffect(() => {
        const now = co.coupon?.code || null;
        if (now && now !== was.current) { setOpen(false); setCheer(true); }
        was.current = now;
    }, [co.coupon?.code]);

    if (!(co.subtotal > 0)) return null;
    const best = offers[0];

    return (
        <div>
            {co.coupon ? (
                <div className="flex items-start gap-3 py-4">
                    <CircleCheck size={22} aria-hidden="true" className={cn('mt-px shrink-0', ACCENT)} />
                    <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-bold leading-snug"><span className="font-mono">{co.coupon.code}</span> {t('applied')}</p>
                        <button type="button" onClick={co.removeCoupon} className={cn(TEXT_LINK, '-my-2 !text-[14px] !font-semibold', MUTED)}>{t('Remove')}</button>
                    </div>
                    <span className={cn('shrink-0 text-[15px] font-bold tabular-nums', ACCENT)}>− {rupees(co.discount)}</span>
                </div>
            ) : best ? (
                <div className="flex items-start gap-3 py-4">
                    <TicketPercent size={22} aria-hidden="true" className={cn('mt-px shrink-0', ACCENT)} />
                    <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-bold leading-snug">{t('Save {amount} with', { amount: rupees(best.saves) })} <span className="whitespace-nowrap font-mono">{best.code}</span></p>
                        <button type="button" onClick={() => setOpen(true)} className={cn('-my-2 inline-flex min-h-11 items-center gap-0.5 text-[14px] font-semibold transition-opacity active:opacity-60', MUTED)}>
                            {offers.length > 1 ? t('View all {n} coupons', { n: offers.length }) : t('Have another code?')} <ChevronRight size={15} />
                        </button>
                    </div>
                    <button type="button" disabled={co.couponBusy} onClick={() => co.applyCode(best.code)} aria-label={t('Apply {code}', { code: best.code })} className={APPLY}>
                        {co.couponBusy && !open ? t('Applying') : t('Apply')}
                    </button>
                </div>
            ) : (
                <button type="button" onClick={() => setOpen(true)} className="flex min-h-[56px] w-full items-center gap-3 py-3 text-left transition-opacity active:opacity-60">
                    <TicketPercent size={22} aria-hidden="true" className={cn('shrink-0', ACCENT)} />
                    <span className="min-w-0 flex-1 text-[15px] font-bold">{t('Apply a coupon')}</span>
                    <ChevronRight size={18} className="shrink-0 text-gray-400" />
                </button>
            )}
            {/* A one-tap coupon that failed (used up a moment ago) says why here; the sheet shows its own. */}
            {!open && !co.coupon && <ErrorText className="-mt-1 pb-3 pl-[34px]">{co.couponError}</ErrorText>}

            {/* Closed without a coupon: a half-typed or wrong code isn't kept, so its error doesn't follow you back. */}
            <CouponsSheet open={open} onClose={() => { setOpen(false); if (!co.coupon) co.removeCoupon(); }} co={co} theme={theme} />
            {cheer && co.coupon && <CouponCheer code={co.coupon.code} amount={co.discount} theme={theme} onDone={endCheer} />}
        </div>
    );
};
