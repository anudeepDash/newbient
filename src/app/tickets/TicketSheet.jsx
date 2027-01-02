import React, { useEffect, useRef, useState } from 'react';
import ChevronLeft from '../../icons/chevron-left';
import Ticket from '../../icons/ticket';
import Lock from '../../icons/lock';
import { Button, Sheet } from '../../components/app';
import { useAppStore } from '../../lib/store/appStore';
import { isPresent } from '../../lib/present';
import { appPath } from '../host';
import CompleteProfileSheet from '../profile/CompleteProfileSheet';
import { missingFields, requirementsFor } from '../profile/requirements';
import { useT } from '../../i18n';
import { useTicketCheckout } from './useTicketCheckout';
import { isTrip } from '../../lib/ticketing';
import { bookerGenderCheck, travellerGendersProblem, travellerNamesProblem } from '../../lib/trips';
import PickTickets from './PickTickets';
import ReviewOrder from './ReviewOrder';
import PayOnline from './PayOnline';
import TicketDone, { DoneHeading } from './TicketDone';
import { dayLabel, termsOf, timeRange, venueName } from './eventDetails';
import { ErrorText, rupees, StepDots } from './ticketParts';

/*
 * Booking tickets for one show, in the app's Sheet, the way BookMyShow and
 * District do it:
 *
 *   tickets → ticket types (or the venue map), within every limit
 *   review  → the order, a coupon, who it's for, the terms. Missing profile
 *             fields (name, verified phone) are asked for in CompleteProfileSheet;
 *             the email comes from the account, or is asked for here.
 *   pay     → Razorpay (UPI, card, netbanking)
 *             (skipped when the order is free)
 *   done    → the booking reference; the pass lives at /p/{ref}
 *
 * The rules and server calls are in useTicketCheckout.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const eventSubtitle = (e) => (e
    ? [dayLabel(e), timeRange(e), venueName(e), e.city].filter(isPresent).join(' · ') || undefined
    : undefined);

const TicketSheet = ({ event, open, onClose, startTier = null, theme }) => {
    const t = useT();
    const co = useTicketCheckout(event, { open });
    const profile = useAppStore(s => s.profile);
    const needsEmail = !isPresent(profile?.email);
    const [email, setEmail] = useState('');
    const [emailError, setEmailError] = useState('');
    const [profileOpen, setProfileOpen] = useState(false);
    const [editAll, setEditAll] = useState(false);
    const [namesError, setNamesError] = useState('');
    const [gendersError, setGendersError] = useState('');
    const topRef = useRef(null);
    const seeded = useRef(null);

    useEffect(() => { if (open) { setEmail(''); setEmailError(''); setNamesError(''); setGendersError(''); } }, [open, event?.id]);
    useEffect(() => { topRef.current?.scrollIntoView({ block: 'start' }); }, [co.step]);

    // Opened from a ticket type on the event page: start with one of it.
    useEffect(() => {
        if (!open) { seeded.current = null; return; }
        if (!startTier || seeded.current === startTier || !co.availability) return;
        seeded.current = startTier;
        if (!co.cart[startTier] && co.step === 'tickets') co.changeTier(startTier, 1);
    }, [open, startTier, co.availability]); // eslint-disable-line react-hooks/exhaustive-deps

    // Read the profile fresh: CompleteProfileSheet may have just saved it.
    const customer = () => {
        const p = useAppStore.getState().profile || {};
        return { name: (p.name || '').trim(), email: (p.email || email).trim(), phone: p.phone || '' };
    };

    const toPayment = () => co.goToPayment(customer());
    // A trip for one gender only: who's booking. Their profile says the other gender → they can't book;
    // it says nothing → they tick that they are, on the review step.
    const booker = bookerGenderCheck(co.onlyGender, profile?.gender, co.bookerGenderConfirmed);
    // A Ghumi Ghumi trip: packages and travellers, in place of tickets.
    const trip = isTrip(event);

    // The first traveller starts as the person booking; they can change it.
    useEffect(() => {
        if (trip && co.step === 'review' && !co.travellerNames[0]) {
            const me = (useAppStore.getState().profile?.name || '').trim();
            if (me) co.setTravellerName(0, me);
        }
    }, [trip, co.step]); // eslint-disable-line react-hooks/exhaustive-deps

    // A long booking (four travellers) can have its problem off screen: bring the first one into view.
    const showProblem = () => setTimeout(() => topRef.current?.parentElement?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);

    const confirmReview = () => {
        co.setError('');
        if (needsEmail && !EMAIL_RE.test(email.trim())) { setEmailError(t('Enter the email to send your ticket to.')); return; }
        setEmailError('');
        // A trip: every traveller's full name, one per spot.
        if (trip) {
            if (booker.message) { co.setError(t(booker.message)); return; }
            const missing = travellerNamesProblem(co.travellerNames.map(n => n.trim()));
            setNamesError(missing ? t(missing) : '');
            if (missing) { co.setError(t(missing)); showProblem(); return; }
            const noGender = travellerGendersProblem(co.travellerGenders);
            setGendersError(noGender ? t(noGender) : '');
            if (noGender) { co.setError(t(noGender)); showProblem(); return; }
        }
        if (!co.agreed) { co.setError(t('Tick the box to agree to the terms.')); return; }
        if (missingFields(useAppStore.getState().profile, requirementsFor('tickets')).length) { setEditAll(false); setProfileOpen(true); }
        else toPayment();
    };

    // Free when what's picked costs nothing (or, before picking, when every ticket type is free).
    const free = co.count ? co.total <= 0 : !co.tiers.some(x => x.price > 0);
    const pickLabel = trip ? t('Package') : t('Tickets');
    const steps = free
        ? [['tickets', pickLabel], ['review', t('Review')]]
        : [['tickets', pickLabel], ['review', t('Review')], ['pay', t('Pay')]];

    // Paying part now: the bar leads with what's due now, not the whole trip.
    const dueNow = !co.split ? null : co.step === 'pay' ? (co.payNow < (co.amountDue || co.total) ? co.payNow : null) : co.split.payNow;

    const Summary = () => (
        co.count ? (
            <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-gray-600 dark:text-zinc-400">
                    {trip
                        ? `${co.people} ${co.people === 1 ? t('traveller') : t('travellers')}`
                        : `${co.count} ${co.count === 1 ? t('ticket') : t('tickets')}${co.people > co.count ? ` · ${t('admits {n}', { n: co.people })}` : ''}`}
                </p>
                <p className="flex flex-wrap items-baseline gap-x-2 text-[22px] font-black leading-tight tabular-nums">
                    {free ? t('Free') : rupees(dueNow ?? co.total)}
                    {!free && dueNow !== null && <span className="whitespace-nowrap text-[13px] font-bold text-gray-600 dark:text-zinc-400">{t('now, of {total}', { total: rupees(co.total) })}</span>}
                    {dueNow === null && co.discount > 0 && <span className="text-[14px] font-bold text-gray-600 line-through dark:text-zinc-400">{rupees(co.subtotal + co.platformFee)}</span>}
                </p>
            </div>
        ) : (
            <p className="min-w-0 flex-1 text-[15px] font-semibold text-gray-600 dark:text-zinc-400">
                {co.sale.state !== 'open' ? t('Not on sale') : co.soldOut ? t('Sold out') : trip ? t('Pick a package') : t('Pick your tickets')}
            </p>
        )
    );

    const footer = (() => {
        if (co.step === 'tickets') {
            return (
                <div className="space-y-3">
                    <ErrorText>{co.error}</ErrorText>
                    <div className="flex items-center gap-4">
                        <Summary />
                        <Button size="lg" className="shrink-0 px-7" onClick={co.goToReview} disabled={co.sale.state !== 'open' || !co.count || booker.blocked}>{t('Continue')}</Button>
                    </div>
                </div>
            );
        }
        if (co.step === 'review') {
            // The agreement sits in the footer, so it is always in view next to the button.
            return (
                <div className="space-y-3">
                    <ErrorText>{co.error}</ErrorText>
                    <label className="flex cursor-pointer items-start gap-3 py-0.5">
                        <input type="checkbox" checked={co.agreed} onChange={(e) => { co.setAgreed(e.target.checked); co.setError(''); }}
                            className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded accent-emerald-600" />
                        <span className="text-[14px] font-medium leading-snug text-gray-800 dark:text-zinc-200">
                            {trip
                                ? (termsOf(event).length ? t('I agree to the terms above for this trip.') : t('I understand my spot is confirmed once the booking goes through.'))
                                : termsOf(event).length ? t('I agree to the terms above and that entry needs a valid ticket.') : t('I understand entry needs a valid ticket and the venue’s entry rules apply.')}
                        </span>
                    </label>
                    <div className="flex items-center gap-4">
                        <Summary />
                        <Button size="lg" className="shrink-0 px-7" onClick={confirmReview} loading={co.busy} disabled={!co.count}>
                            {free ? (trip ? t('Confirm booking') : t('Get tickets')) : t('Continue to pay')}
                        </Button>
                    </div>
                </div>
            );
        }
        if (co.step === 'pay') {
            return (
                <div className="space-y-3">
                    <ErrorText>{co.error}</ErrorText>
                    <div className="flex items-center gap-4">
                        <Summary />
                        <Button size="lg" icon={Lock} className="shrink-0 px-7" onClick={() => co.payOnline(customer())} loading={co.busy} disabled={!co.payments.gateway}>
                            {t('Pay {amount}', { amount: rupees(co.payNow) })}
                        </Button>
                    </div>
                </div>
            );
        }
        if (co.step === 'done' && co.result) {
            const confirmed = co.result.status !== 'pending';
            return (
                <div className="flex gap-2">
                    <Button variant="secondary" size="lg" className="flex-1 max-[359px]:flex-auto" onClick={onClose}>{t('Done')}</Button>
                    <Button size="lg" className="flex-[2] whitespace-nowrap px-4 max-[359px]:flex-auto max-[359px]:px-3" icon={Ticket} to={appPath(`/p/${co.result.bookingRef}`)}>
                        {confirmed ? (trip ? t('Open my booking') : t('Open my pass')) : (trip ? t('Track my booking') : t('Track my ticket'))}
                    </Button>
                </div>
            );
        }
        return null;
    })();

    const back = { review: 'tickets', pay: 'review' }[co.step];
    const header = co.step === 'done' ? (co.result ? <DoneHeading result={co.result} event={event} /> : undefined) : (
        <div className="flex min-w-0 items-center gap-2">
            {back && (
                <button
                    type="button"
                    onClick={() => { co.setError(''); co.setStep(back); }}
                    disabled={co.busy}
                    aria-label={t('Back')}
                    className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-600 hover:bg-black/[0.05] dark:text-zinc-300 dark:hover:bg-white/[0.08]"
                >
                    <ChevronLeft size={20} />
                </button>
            )}
            <div className="min-w-0 space-y-1.5">
                <h2 className="truncate text-[17px] font-extrabold tracking-tight">{event?.title}</h2>
                <StepDots steps={steps} current={co.step} />
            </div>
        </div>
    );

    return (
        <>
            <Sheet
                open={open}
                onClose={onClose}
                dismissible={!co.busy}
                size="full"
                width="lg"
                title={event?.title}
                subtitle={eventSubtitle(event)}
                header={header}
                footer={footer}
                // A Ghumi Ghumi trip books in its own colours (index.css .theme-ghumi).
                className={theme === 'ghumi' ? 'theme-ghumi theme-ghumi-panel' : undefined}
                backdrop={theme === 'ghumi' ? <div className="h-full w-full" style={{ background: 'var(--g-bg)' }} /> : undefined}
            >
                <div ref={topRef} className="scroll-mt-4" />
                {event && co.step === 'tickets' && booker.blocked && (
                    <div role="alert" className="mb-7 mt-1">
                        <p className="font-heading text-[20px] font-extrabold leading-tight tracking-[-0.02em] text-red-700 dark:text-red-400">{co.onlyGender === 'female' ? t('This is a women-only trip') : t('This is a men-only trip')}</p>
                        <p className="mt-1 text-[15px] leading-snug text-gray-600 dark:text-zinc-400">
                            {t('Your profile says you’re {gender}, so this trip can’t be booked from your account. If that’s wrong, change it in your profile.', { gender: t(profile?.gender || '') })}
                        </p>
                    </div>
                )}
                {event && co.step === 'tickets' && <PickTickets event={event} co={co} />}
                {event && co.step === 'review' && (
                    <ReviewOrder
                        event={event}
                        co={co}
                        theme={theme}
                        customer={customer()}
                        needsEmail={needsEmail}
                        email={email}
                        onEmail={(v) => { setEmail(v); setEmailError(''); }}
                        emailError={emailError}
                        onEditProfile={() => { setEditAll(true); setProfileOpen(true); }}
                        namesError={namesError}
                        onName={(i, v) => { co.setTravellerName(i, v); setNamesError(''); co.setError(''); }}
                        gendersError={gendersError}
                        onGender={(i, v) => { co.setTravellerGender(i, v); setGendersError(''); co.setError(''); }}
                        bookerNeedsConfirm={booker.needsConfirm}
                        onBookerConfirm={(v) => { co.setBookerGenderConfirmed(v); co.setError(''); }}
                    />
                )}
                {event && co.step === 'pay' && <PayOnline event={event} co={co} onPay={(method) => co.payOnline(customer(), { method })} />}
                {co.step === 'done' && co.result && <TicketDone result={co.result} event={event} />}
            </Sheet>

            <CompleteProfileSheet
                open={profileOpen}
                required={editAll ? ['name', 'phoneVerified'] : requirementsFor('tickets')}
                editAll={editAll}
                title={editAll ? 'Your details' : 'A few details first'}
                reason={trip ? t('for your booking') : t('for your ticket')}
                onClose={() => setProfileOpen(false)}
                onComplete={() => { setProfileOpen(false); if (!editAll) setTimeout(toPayment, 0); }}
            />
        </>
    );
};

export default TicketSheet;
