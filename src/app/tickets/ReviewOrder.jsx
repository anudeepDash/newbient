import React from 'react';
import { isTrip } from '../../lib/ticketing';
import { GENDERS, onlyGenderShort, tripFeePerPerson } from '../../lib/trips';
import { TextInput } from '../../components/app';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { HAIR, MUTED } from '../creator/home/plain';
import { dayLabel, termsOf } from './eventDetails';
import { Assurance, Line, LINK, rupees, Section, ShowHeader } from './ticketParts';
import { CouponRow } from './Coupons';

/*
 * Booking step 2: what you're buying, a coupon (./Coupons), who the tickets are
 * for and the terms. Nothing is charged on top of the ticket price.
 *
 * Written on the sheet itself, like a receipt: the plain pieces are in ./ticketParts.
 */

const ReviewOrder = ({ event, co, theme, customer, needsEmail, email, onEmail, emailError, onEditProfile, namesError, onName, gendersError, onGender, bookerNeedsConfirm, onBookerConfirm }) => {
    const t = useT();
    const trip = isTrip(event);
    const terms = termsOf(event);
    const several = co.travellerNames.length > 1;

    return (
        <div className="space-y-10 pb-2 pt-1">
            <ShowHeader event={event} />

            <Section
                title={trip ? t('Your booking') : t('Your tickets')}
                action={<button type="button" onClick={() => co.setStep('tickets')} className={LINK}>{t('Change')}</button>}
            >
                <div className={HAIR}>
                    {co.lines.map(l => (
                        <Line
                            key={l.id}
                            label={`${l.name} × ${l.count}`}
                            hint={l.admits > 1 ? t('admits {n}', { n: l.count * l.admits }) : undefined}
                            value={l.price > 0 ? rupees(l.count * l.price) : t('Free')}
                        />
                    ))}

                    {co.platformFee > 0 && (
                        <Line quiet label={t('Platform fee ({fee} × {n})', { fee: rupees(tripFeePerPerson(event)), n: co.people })} value={rupees(co.platformFee)} />
                    )}

                    <CouponRow co={co} theme={theme} />

                    <div className="pt-5">
                        <div className="flex items-baseline justify-between gap-4">
                            <span className="text-[15px] font-bold">{t('Total')}</span>
                            <span className="font-heading text-[34px] font-black leading-none tracking-[-0.03em] tabular-nums">{co.total > 0 ? rupees(co.total) : t('Free')}</span>
                        </div>
                        {co.split && (
                            <dl className="mt-4 space-y-1.5 text-[14px]">
                                <div className="flex items-baseline justify-between gap-4">
                                    <dt className="font-semibold">{t('Pay now to book')}</dt>
                                    <dd className="shrink-0 font-bold tabular-nums">{rupees(co.split.payNow)}</dd>
                                </div>
                                <div className="flex items-baseline justify-between gap-4">
                                    {/* Wraps rather than being cut: "Balance, due by Sun, 24 Jan" lost its date on a phone. */}
                                    <dt className={cn('min-w-0 leading-snug', MUTED)}>{t('Balance, due by {date}', { date: dayLabel({ date: co.split.dueDate }) })}</dt>
                                    <dd className={cn('shrink-0 font-bold tabular-nums', MUTED)}>{rupees(co.split.balance)}</dd>
                                </div>
                            </dl>
                        )}
                        {co.total > 0 && (
                            <p className={cn('mt-4 text-[13px] leading-snug', MUTED)}>
                                {co.platformFee > 0 ? t('Platform fee included. Nothing else is added.') : t('No booking fee. This is all you pay.')}
                                {co.split && <> {t('Or pay it all at once on the next step.')}</>}
                            </p>
                        )}
                    </div>
                </div>
            </Section>

            {trip && (
                <Section
                    title={t('Who’s travelling')}
                    note={<>
                        {co.onlyGender && (
                            <span className="font-semibold text-gray-900 dark:text-white">
                                {co.onlyGender === 'female'
                                    ? t('{label}: every traveller on this booking must be a woman.', { label: t(onlyGenderShort('female')) })
                                    : t('{label}: every traveller on this booking must be a man.', { label: t(onlyGenderShort('male')) })}{' '}
                            </span>
                        )}
                        {several
                            ? t('The full name of each of the {n} travellers, as on their ID. You’ll add their IDs before the trip.', { n: co.travellerNames.length })
                            : t('The full name, as on the ID. You’ll add the ID before the trip.')}
                    </>}
                >
                    {co.onlyGender && bookerNeedsConfirm && (
                        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5">
                            <input type="checkbox" checked={Boolean(co.bookerGenderConfirmed)} onChange={(e) => onBookerConfirm?.(e.target.checked)}
                                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded accent-emerald-600" />
                            <span className="text-[14px] font-semibold leading-snug">
                                {co.onlyGender === 'female' ? t('I’m a woman, and so is everyone on this booking.') : t('I’m a man, and so is everyone on this booking.')}
                            </span>
                        </label>
                    )}
                    <div className="mt-3 space-y-5">
                        {co.travellerNames.map((name, i) => {
                            const bad = Boolean(namesError) && name.trim().length < 3 && co.travellerNames.findIndex(n => n.trim().length < 3) === i;
                            const gender = co.travellerGenders?.[i] || '';
                            const badGender = Boolean(gendersError) && !gender && co.travellerGenders.findIndex(g => !g) === i;
                            const label = !several ? t('Traveller') : i === 0 ? t('Traveller 1 (usually you)') : t('Traveller {n}', { n: i + 1 });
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
                                                    'h-11 flex-1 rounded-full border text-[14px] font-bold transition-colors',
                                                    gender === g.value
                                                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-neon-green dark:bg-neon-green dark:text-black'
                                                        : badGender
                                                            ? 'border-red-400 text-gray-700 dark:border-red-500/70 dark:text-zinc-300'
                                                            : 'border-black/[0.12] text-gray-700 hover:bg-black/[0.03] dark:border-white/[0.14] dark:text-zinc-300 dark:hover:bg-white/[0.05]',
                                                )}
                                            >
                                                {t(g.label)}
                                            </button>
                                        ))}
                                    </div>}
                                    {badGender && <p role="alert" className="text-[13px] font-semibold text-red-600 dark:text-red-400">{gendersError}</p>}
                                </div>
                            );
                        })}
                    </div>
                </Section>
            )}

            <Section
                title={trip ? t('Booked by') : t('Tickets for')}
                action={onEditProfile && <button type="button" onClick={onEditProfile} className={LINK}>{t('Edit')}</button>}
            >
                <p className="truncate text-[16px] font-bold leading-snug">{customer.name || t('Your name')}</p>
                {customer.phone && <p className={cn('mt-0.5 truncate text-[14px]', MUTED)}>{customer.phone}</p>}
                {!needsEmail && customer.email && <p className={cn('truncate text-[14px]', MUTED)}>{customer.email}</p>}
                {needsEmail && (
                    <TextInput
                        className="mt-4"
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
                <p className={cn('mt-3 text-[13px] leading-snug', MUTED)}>{trip ? t('Your booking is in the app, by email and on WhatsApp. Only the trip team sees these details.') : t('Your ticket is in the app, by email and on WhatsApp. Only the event team sees these details.')}</p>
            </Section>

            {terms.length > 0 && (
                <details className="group border-y border-black/[0.08] dark:border-white/[0.1]">
                    <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
                        <span className="font-heading text-[17px] font-extrabold tracking-[-0.02em]">{t('Terms and conditions')}</span>
                        <span className="text-[14px] font-bold underline decoration-black/25 underline-offset-4 dark:decoration-white/30">
                            <span className="group-open:hidden">{t('Read')}</span>
                            <span className="hidden group-open:inline">{t('Hide')}</span>
                        </span>
                    </summary>
                    <ul className={cn('list-disc space-y-1.5 pb-4 pl-5 text-[14px] leading-snug', MUTED)}>
                        {terms.map((line, i) => <li key={i}>{line}</li>)}
                    </ul>
                </details>
            )}

            <Assurance paid={co.total > 0} />
        </div>
    );
};

export default ReviewOrder;
