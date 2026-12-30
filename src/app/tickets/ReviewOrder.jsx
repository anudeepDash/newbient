import React from 'react';
import TicketPercent from '../../icons/ticket-percent';
import X from '../../icons/x';
import CalendarDays from '../../icons/calendar-days';
import MapPin from '../../icons/map-pin';
import UserRound from '../../icons/user-round';
import Pencil from '../../icons/pencil';
import ShieldCheck from '../../icons/shield-check';
import BadgePercent from '../../icons/badge-percent';
import MessageCircle from '../../icons/message-circle';
import QrCode from '../../icons/qr-code';
import CircleCheck from '../../icons/circle-check';
import Lock from '../../icons/lock';
import newbiLogo from '../../assets/logo/newbi-logo.svg';
import { isTrip } from '../../lib/ticketing';
import { GENDERS, onlyGenderShort, tripFeePerPerson } from '../../lib/trips';
import { Button, TextInput } from '../../components/app';
import { cn } from '../../lib/utils';
import { isPresent } from '../../lib/present';
import { useT } from '../../i18n';
import { dayLabel, termsOf, timeRange, venueName } from './eventDetails';
import { ErrorText, PriceLine, rupees } from './ticketParts';
import { sizedImage } from '../../lib/image';

/*
 * Booking step 2: what you're buying, a coupon, who the tickets are for and
 * the terms. Nothing is charged on top of the ticket price.
 */

const Box = ({ title, action, children, className }) => (
    <section className={cn('rounded-3xl border border-black/[0.07] bg-white/60 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]', className)}>
        {(title || action) && (
            <div className="mb-3 flex items-center justify-between gap-3">
                {title && <h3 className="text-[14px] font-extrabold">{title}</h3>}
                {action}
            </div>
        )}
        {children}
    </section>
);

const offerLabel = (t, o) => (o.discountType === 'flat'
    ? t('{amount} off', { amount: rupees(o.discountValue) })
    : t('{n}% off', { n: o.discountValue }));

/*
 * Newbi's own banner at checkout: why booking here is good, and the live
 * coupons the team chose to show (CouponsPanel → Show at checkout), each one
 * tap to apply. Always dark, so it uses the white-lettered logo. Its colours
 * are written as #39FF14, not neon-green, so a Ghumi Ghumi trip's theme
 * (index.css .theme-ghumi recolours neon-green) leaves it Newbi's.
 */
const NewbiBanner = ({ co, showOffers, trip }) => {
    const t = useT();
    const perks = trip
        ? [
            { icon: BadgePercent, label: t('Every charge shown upfront') },
            { icon: Lock, label: t('Secure payment on Razorpay') },
            { icon: MessageCircle, label: t('Track your booking in the app') },
        ]
        : [
            { icon: BadgePercent, label: t('No booking fee') },
            { icon: MessageCircle, label: t('Ticket on WhatsApp & email') },
            { icon: QrCode, label: t('Quick QR entry') },
        ];
    return (
        <section className="relative overflow-hidden rounded-3xl border border-[#39FF14]/25 bg-[#0b0f0b] p-4 text-white shadow-[0_10px_40px_-18px_rgba(57,255,20,0.45)]">
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-[#39FF14]/20 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-10 h-40 w-40 rounded-full bg-neon-purple/20 blur-3xl" />
            <div className="relative">
                <img src={newbiLogo} alt="newbi.live" width={1433} height={697} className="h-7 w-auto" />
                <p className="mt-3 text-[17px] font-black leading-tight">
                    {showOffers ? t('Offers for you on Newbi') : t('You’re booking on Newbi')}
                </p>
                <p className="mt-1 text-[13px] text-zinc-400">
                    {showOffers ? t('Tap Apply and the discount comes off your total.') : co.platformFee > 0 ? t('Your full price is below, platform fee included.') : t('The price you see is the price you pay.')}
                </p>

                {showOffers && (
                    <div className="mt-3 space-y-2">
                        {co.offers.map(o => (
                            <div key={o.code} className="flex items-center gap-3 rounded-2xl border border-dashed border-[#39FF14]/40 bg-white/[0.04] px-3.5 py-2.5">
                                <TicketPercent size={18} className="icon-first-line text-[15px] text-[#39FF14]" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-mono text-[15px] font-bold">{o.code}</p>
                                    <p className="text-[12px] font-semibold text-[#39FF14]">{offerLabel(t, o)}</p>
                                </div>
                                <button type="button" disabled={co.couponBusy} onClick={() => co.applyCode(o.code)}
                                    className="h-10 shrink-0 rounded-full bg-[#39FF14] px-4 text-[13px] font-extrabold text-black transition-opacity hover:opacity-90 disabled:opacity-50">
                                    {t('Apply')}
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {co.coupon && (
                    <p className="mt-3 flex items-center gap-2 rounded-2xl bg-[#39FF14]/10 px-3.5 py-2.5 text-[13px] font-bold text-[#39FF14]">
                        <CircleCheck size={16} className="shrink-0" />
                        <span className="min-w-0 truncate">{t('{code} applied · you save {amount}', { code: co.coupon.code, amount: rupees(co.discount) })}</span>
                    </p>
                )}

                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-white/10 pt-3 text-[12px] font-semibold text-zinc-300">
                    {perks.map(({ icon: Icon, label }) => (
                        <li key={label} className="flex items-center gap-1.5"><Icon size={13} className="icon-first-line text-[#39FF14]" /> {label}</li>
                    ))}
                </ul>
            </div>
        </section>
    );
};

const ReviewOrder = ({ event, co, customer, needsEmail, email, onEmail, emailError, onEditProfile, namesError, onName, gendersError, onGender, bookerNeedsConfirm, onBookerConfirm }) => {
    const t = useT();
    const trip = isTrip(event);
    const terms = termsOf(event);
    const when = [dayLabel(event), timeRange(event)].filter(isPresent).join(' · ');
    const where = [venueName(event), event.city].filter(isPresent).join(', ');
    const image = event.hubImage || event.image || event.poster;
    const showOffers = co.subtotal > 0 && !co.coupon && co.offers?.length > 0;

    return (
        <div className="space-y-4">
            <Box>
                <div className="flex gap-3">
                    {/* A smaller picture on the narrowest phones, so the title and venue beside it aren't cut short. */}
                    {image && <img src={sizedImage(image, 320)} alt="" className="aspect-video w-28 shrink-0 self-start rounded-xl object-cover max-[359px]:w-20" />}
                    <div className="min-w-0 space-y-1">
                        <p className="line-clamp-3 text-[16px] font-extrabold leading-tight">{event.title}</p>
                        {when && <p className="flex items-center gap-1.5 text-[13px] text-gray-600 dark:text-zinc-400"><CalendarDays size={13} className="icon-first-line" /> {when}</p>}
                        {where && <p className="flex gap-1.5 text-[13px] text-gray-600 dark:text-zinc-400"><MapPin size={13} className="icon-first-line" /> <span className="line-clamp-2 min-w-0">{where}</span></p>}
                    </div>
                </div>
            </Box>

            <NewbiBanner co={co} showOffers={showOffers} trip={trip} />

            <Box title={trip ? t('Your booking') : t('Your tickets')} action={<button type="button" onClick={() => co.setStep('tickets')} className="flex h-9 items-center gap-1 rounded-full px-2 text-[13px] font-bold text-emerald-700 dark:text-neon-green"><Pencil size={13} /> {t('Change')}</button>}>
                <div className="space-y-2">
                    {co.lines.map(l => (
                        <PriceLine key={l.id} label={`${l.name} × ${l.count}${l.admits > 1 ? ` (${t('admits {n}', { n: l.count * l.admits })})` : ''}`} value={l.price > 0 ? rupees(l.count * l.price) : t('Free')} />
                    ))}
                </div>

                {co.subtotal > 0 && (
                    <div className="mt-4 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                        {co.coupon ? (
                            <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] px-4 py-3 dark:border-neon-green/30 dark:bg-neon-green/[0.06]">
                                <TicketPercent size={18} className="icon-first-line text-[15px] text-emerald-600 dark:text-neon-green" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-mono text-[15px] font-bold">{co.coupon.code}</p>
                                    <p className="text-[13px] text-emerald-700 dark:text-neon-green">{t('{amount} off', { amount: rupees(co.discount) })}</p>
                                </div>
                                <button type="button" onClick={co.removeCoupon} aria-label={t('Remove coupon')}
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-black/[0.05] dark:text-zinc-400 dark:hover:bg-white/[0.08]">
                                    <X size={17} />
                                </button>
                            </div>
                        ) : (
                            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); co.applyCode(); }}>
                                <TextInput
                                    label={t('Coupon code')}
                                    className="flex-1"
                                    value={co.couponInput}
                                    onChange={(e) => co.setCouponInput(e.target.value.toUpperCase())}
                                    placeholder={t('Optional')}
                                    autoCapitalize="characters"
                                    autoComplete="off"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    inputClassName="font-mono uppercase placeholder:font-sans placeholder:normal-case"
                                />
                                <Button type="submit" variant="secondary" loading={co.couponBusy} disabled={!co.couponInput.trim()}>{t('Apply')}</Button>
                            </form>
                        )}
                        <ErrorText className="mt-2">{co.couponError}</ErrorText>
                    </div>
                )}

                <div className="mt-4 space-y-1.5 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                    {co.discount > 0 && <PriceLine label={t('Tickets')} value={rupees(co.subtotal)} />}
                    {co.discount > 0 && <PriceLine label={t('Coupon {code}', { code: co.coupon?.code || '' })} value={`− ${rupees(co.discount)}`} tone="accent" />}
                    {co.platformFee > 0 && <PriceLine label={t('Platform fee ({fee} × {n})', { fee: rupees(tripFeePerPerson(event)), n: co.people })} value={rupees(co.platformFee)} />}
                    <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[15px] font-extrabold">{t('Total')}</span>
                        <span className="text-[22px] font-black tabular-nums">{co.total > 0 ? rupees(co.total) : t('Free')}</span>
                    </div>
                    {co.split && (
                        <div className="space-y-1.5 rounded-2xl bg-black/[0.035] px-3 py-2.5 dark:bg-white/[0.05]">
                            <PriceLine label={t('Pay now to book')} value={rupees(co.split.payNow)} />
                            <PriceLine label={t('Balance, due by {date}', { date: dayLabel({ date: co.split.dueDate }) })} value={rupees(co.split.balance)} />
                            <p className="text-[12px] text-gray-600 dark:text-zinc-400">{t('Or pay it all at once on the next step.')}</p>
                        </div>
                    )}
                    {co.total > 0 && <p className="text-[12px] text-gray-600 dark:text-zinc-400">{co.platformFee > 0 ? t('Platform fee included. Nothing else is added.') : t('No booking fee. This is all you pay.')}</p>}
                </div>
            </Box>

            {trip && (
                <Box title={t('Who’s travelling')}>
                    {co.onlyGender && (
                        <p className="-mt-1 mb-3 rounded-2xl bg-black/[0.04] px-3 py-2.5 text-[13px] font-semibold leading-snug text-gray-800 dark:bg-white/[0.06] dark:text-zinc-200">
                            {co.onlyGender === 'female'
                                ? t('{label}: every traveller on this booking must be a woman.', { label: t(onlyGenderShort('female')) })
                                : t('{label}: every traveller on this booking must be a man.', { label: t(onlyGenderShort('male')) })}
                        </p>
                    )}
                    {co.onlyGender && bookerNeedsConfirm && (
                        <label className="mb-3 flex cursor-pointer items-start gap-3 rounded-2xl border border-black/[0.08] px-3 py-2.5 dark:border-white/[0.1]">
                            <input type="checkbox" checked={Boolean(co.bookerGenderConfirmed)} onChange={(e) => onBookerConfirm?.(e.target.checked)}
                                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded accent-emerald-600" />
                            <span className="text-[13.5px] font-semibold leading-snug">
                                {co.onlyGender === 'female' ? t('I’m a woman, and so is everyone on this booking.') : t('I’m a man, and so is everyone on this booking.')}
                            </span>
                        </label>
                    )}
                    <p className="-mt-1 mb-3 text-[12.5px] text-gray-600 dark:text-zinc-400">
                        {co.travellerNames.length > 1
                            ? t('The full name of each of the {n} travellers, as on their ID. You’ll add their IDs before the trip.', { n: co.travellerNames.length })
                            : t('The full name, as on the ID. You’ll add the ID before the trip.')}
                    </p>
                    <div className="space-y-4">
                        {co.travellerNames.map((name, i) => {
                            const bad = Boolean(namesError) && name.trim().length < 3 && co.travellerNames.findIndex(n => n.trim().length < 3) === i;
                            const gender = co.travellerGenders?.[i] || '';
                            const badGender = Boolean(gendersError) && !gender && co.travellerGenders.findIndex(g => !g) === i;
                            const label = co.travellerNames.length === 1 ? t('Traveller') : i === 0 ? t('Traveller 1 (usually you)') : t('Traveller {n}', { n: i + 1 });
                            return (
                                <div key={i} className="space-y-2">
                                    <TextInput
                                        label={label}
                                        value={name}
                                        onChange={(e) => onName?.(i, e.target.value)}
                                        placeholder={t('Full name')}
                                        autoComplete={i === 0 ? 'name' : 'off'}
                                        autoCapitalize="words"
                                        maxLength={80}
                                        error={bad ? namesError : undefined}
                                    />
                                    {!co.onlyGender && <div role="radiogroup" aria-label={`${label}: ${t('Gender')}`} className="flex gap-2">
                                        {GENDERS.map(g => (
                                            <button
                                                key={g.value}
                                                type="button"
                                                role="radio"
                                                aria-checked={gender === g.value}
                                                onClick={() => onGender?.(i, g.value)}
                                                className={cn(
                                                    'h-10 flex-1 rounded-full border text-[13.5px] font-bold transition-colors',
                                                    gender === g.value
                                                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-neon-green dark:bg-neon-green dark:text-black'
                                                        : badGender
                                                            ? 'border-red-400 text-gray-700 dark:border-red-500/70 dark:text-zinc-300'
                                                            : 'border-black/[0.1] text-gray-700 hover:bg-black/[0.03] dark:border-white/[0.12] dark:text-zinc-300 dark:hover:bg-white/[0.05]',
                                                )}
                                            >
                                                {t(g.label)}
                                            </button>
                                        ))}
                                    </div>}
                                    {badGender && <p role="alert" className="text-[12.5px] font-semibold text-red-600 dark:text-red-400">{gendersError}</p>}
                                </div>
                            );
                        })}
                    </div>
                </Box>
            )}

            <Box title={trip ? t('Booked by') : t('Tickets for')} action={onEditProfile && <button type="button" onClick={onEditProfile} className="flex h-9 items-center gap-1 rounded-full px-2 text-[13px] font-bold text-emerald-700 dark:text-neon-green"><Pencil size={13} /> {t('Edit')}</button>}>
                <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-gray-500 dark:bg-white/[0.06] dark:text-zinc-400"><UserRound size={18} /></span>
                    <div className="min-w-0 text-[14px]">
                        <p className="truncate font-bold">{customer.name || t('Your name')}</p>
                        {customer.phone && <p className="truncate text-gray-600 dark:text-zinc-400">{customer.phone}</p>}
                        {!needsEmail && customer.email && <p className="truncate text-gray-600 dark:text-zinc-400">{customer.email}</p>}
                    </div>
                </div>
                {needsEmail && (
                    <TextInput
                        className="mt-3"
                        label={t('Email for your ticket')}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => onEmail(e.target.value)}
                        error={emailError}
                        hint={t('Your account has no email, so we’ll send the ticket here.')}
                    />
                )}
                <p className="mt-3 text-[12px] text-gray-600 dark:text-zinc-400">{trip ? t('Your booking is in the app, by email and on WhatsApp. Only the trip team sees these details.') : t('Your ticket is in the app, by email and on WhatsApp. Only the event team sees these details.')}</p>
            </Box>

            {terms.length > 0 && (
                <Box>
                    <details className="group">
                        <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-[14px] font-extrabold [&::-webkit-details-marker]:hidden">
                            <ShieldCheck size={16} className="shrink-0 text-gray-500 dark:text-zinc-400" /> {t('Terms and conditions')}
                            <span className="ml-auto text-[12px] font-semibold text-gray-600 dark:text-zinc-400 group-open:hidden">{t('Read')}</span>
                        </summary>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-gray-600 dark:text-zinc-400">
                            {terms.map((line, i) => <li key={i}>{line}</li>)}
                        </ul>
                    </details>
                </Box>
            )}
        </div>
    );
};

export default ReviewOrder;
