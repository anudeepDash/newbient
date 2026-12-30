import React from 'react';
import { Link } from 'react-router-dom';
import Check from '../../icons/check';
import ChevronRight from '../../icons/chevron-right';
import ChevronDown from '../../icons/chevron-down';
import Navigation from '../../icons/navigation';
import MapPin from '../../icons/map-pin';
import CalendarDays from '../../icons/calendar-days';
import Clock from '../../icons/clock';
import ShieldCheck from '../../icons/shield-check';
import { isPresent } from '../../lib/present';
import { sizedImage } from '../../lib/image';
import { useT } from '../../i18n';
import { appPath } from '../host';
import { clock, dayLabel, timeRange } from './eventDetails';
import { rupees } from './ticketParts';
import { onlyGenderOf, onlyGenderShort, platformFeeWhen, tripFeePerPerson } from '../../lib/trips';
import { GSection, STICKER, TripCarousel, TripDates, TripIncluded, TripPackages, TripPlaces, TripPlan } from './tripParts';
import SquadRow from '../squads/SquadRow';

/*
 * A Ghumi Ghumi India trip's page (/tickets/:id for a trip), in its own look
 * from the logo kit and brochure: a cobalt cover with the trip's cover photo
 * as a tilted print, the name in lime and cream, the dates on a sticker; then,
 * on cream (ink in dark mode), the dates to pick from, the photos as a
 * one-at-a-time carousel, the places, what's included, the plan, the packages,
 * and the practical bits. EventPage draws it inside ExpandedPage with
 * theme="ghumi", which sets the colours (index.css .theme-ghumi).
 */

const COBALT = '#3D3BF3';
const LIME = '#D4FF3F';
const PINK = '#FF6BB5';
const INK = '#0E0E12';
const CREAM = '#FFF6E8';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/* "2–5 jan" / "30 jan – 2 feb" for the date sticker. */
const shortDates = (e) => {
    const a = String(e?.date || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    const b = String(e?.endDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!a) return '';
    const fa = `${+a[3]} ${MONTHS[+a[2] - 1]}`;
    if (!b || b[0] === a[0]) return fa;
    return a[2] === b[2] ? `${+a[3]}–${+b[3]} ${MONTHS[+a[2] - 1]}` : `${fa} – ${+b[3]} ${MONTHS[+b[2] - 1]}`;
};
const daysOf = (e) => {
    const a = String(e?.date || '').slice(0, 10);
    const b = String(e?.endDate || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b) && b >= a ? Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1 : 0;
};

/* The cover: cobalt, the lockup, the cover photo as a print with its stickers, the name, the one-liner and the price. */
export const TripHero = ({ event, cover, included, prices, hold, statusChip }) => {
    const t = useT();
    const title = String(event.title || '').trim();
    const [lead, ...rest] = title.split(/\s+(?=×|x\s)/i);
    const dates = shortDates(event);
    const days = daysOf(event);
    return (
        <div className="relative overflow-hidden px-5 pb-7 pt-5 sm:px-7" style={{ background: COBALT, color: CREAM }}>
            <span aria-hidden="true" className="absolute -right-16 -top-20 h-56 w-56 rounded-full" style={{ background: 'rgba(255,255,255,0.07)' }} />
            <div className="relative flex items-center justify-between gap-3 pr-12">
                <img src="/brand/ghumi-logo.png" alt="Ghumi Ghumi India" width="187" height="40" className="h-[40px] w-auto" />
                {statusChip && <span className="rounded-full px-3 py-1 font-heading text-[12px] font-extrabold lowercase" style={{ background: PINK, color: INK, border: `2px solid ${INK}` }}>{statusChip}</span>}
            </div>

            <div className="relative mx-auto mt-5 max-w-[520px] pr-3 pt-3">
                <div className="rotate-[1.5deg] rounded-[26px] p-2" style={{ background: CREAM, boxShadow: `6px 7px 0 ${INK}` }}>
                    <div className="aspect-video overflow-hidden rounded-[20px]" style={{ background: LIME }}>
                        {cover
                            ? <img src={sizedImage(cover, 1080)} alt="" fetchPriority="high" className="h-full w-full object-cover" />
                            : <span className="flex h-full items-center justify-center font-heading text-[28px] font-extrabold lowercase" style={{ color: INK }}>let&rsquo;s roam together</span>}
                    </div>
                </div>
                {dates && (
                    <span className="absolute -right-1 -top-1 rotate-[5deg] rounded-2xl px-3.5 py-2 text-center leading-none" style={{ background: LIME, color: INK, border: `3px solid ${INK}` }}>
                        <span className="block font-heading text-[22px] font-extrabold lowercase">{dates}</span>
                        {event.city && <span className="mt-1 block font-heading text-[11px] font-bold lowercase">{t('from {city}', { city: String(event.city).toLowerCase() })}</span>}
                    </span>
                )}
                {days > 1 && (
                    <span className="absolute -bottom-3 left-3 -rotate-[5deg] rounded-full px-3 py-1 font-heading text-[14px] font-extrabold lowercase" style={{ background: PINK, color: INK, border: `3px solid ${INK}` }}>{t('{n} days', { n: days })}</span>
                )}
            </div>

            <h1 className="relative mt-7 font-heading text-[46px] font-extrabold lowercase leading-[0.92] tracking-[-0.05em] sm:text-[56px]">
                <span style={{ color: LIME }}>{lead}</span>
                {rest.length > 0 && <><br /><span style={{ color: CREAM }}>{rest.join(' ')}</span></>}
            </h1>
            {isPresent(event.description) && <p className="relative mt-3 text-[15.5px] leading-snug" style={{ color: 'rgba(255,246,232,0.92)' }}>{event.description}</p>}
            {onlyGenderOf(event) && (
                <span className="relative mt-4 inline-block -rotate-[2deg] rounded-full px-3.5 py-1.5 font-heading text-[15px] font-extrabold lowercase" style={{ background: PINK, color: INK, border: `3px solid ${INK}` }}>
                    {t(onlyGenderShort(onlyGenderOf(event)))}
                </span>
            )}
            {included.length > 0 && (
                <div className="relative mt-4 flex flex-wrap gap-2">
                    {included.slice(0, 6).map((i) => <span key={i.title} className="rounded-full px-3 py-1 font-heading text-[13px] font-bold lowercase" style={{ border: `2px solid ${CREAM}` }}>{i.title}</span>)}
                </div>
            )}
            {prices.length > 0 && (
                <div className="relative mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="rounded-full px-4 py-2 font-heading text-[18px] font-extrabold lowercase" style={{ background: LIME, color: INK, border: `3px solid ${INK}` }}>{t('from {amount}', { amount: rupees(Math.min(...prices)) })}</span>
                    {hold && <span className="font-heading text-[15px] font-bold lowercase">{t('book with {amount}', { amount: rupees(hold) })}</span>}
                </div>
            )}
        </div>
    );
};

const Row = ({ icon: Icon, label, children }) => (
    <div className="flex items-start gap-3 py-3">
        <Icon size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--g-accent)' }} aria-hidden="true" />
        <div className="min-w-0 flex-1">
            <p className="font-heading text-[12px] font-extrabold lowercase" style={{ color: 'var(--g-muted)' }}>{label}</p>
            <div className="text-[15px] font-semibold leading-snug">{children}</div>
        </div>
    </div>
);

const Disclosure = ({ title, icon: Icon, children }) => (
    <details className="group border-b last:border-0" style={{ borderColor: 'var(--g-line)' }}>
        <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 flex-1 gap-3 text-[15px]">
                {Icon && <Icon size={16} className="icon-first-line" style={{ color: 'var(--g-accent)' }} />}
                <span className="min-w-0 flex-1 font-bold">{title}</span>
            </span>
            <ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180" style={{ color: 'var(--g-muted)' }} />
        </summary>
        <div className="pb-4 text-[14px] leading-relaxed" style={{ color: 'var(--g-muted)' }}>{children}</div>
    </details>
);

/* Everything under the cover. */
export const TripBody = ({ event, sale, tiers, photos, departures, places, included, notIncluded, plan, hold, myPass, onBook, location, facts, things, faqs, terms, venue, directions, presenters }) => {
    const t = useT();
    const pickup = [event.venueAddress, event.city].filter(isPresent).join(', ');
    const report = /^\d{2}:\d{2}$/.test(String(event.doorsOpen || '')) ? clock(event.doorsOpen) : '';
    // Packages can each have their own booking amount; hold is the lowest, so it's only "per person" when they all match.
    const sameHold = tiers.every(x => x.admits <= 1 && Number(x.bookingAmount) === hold);
    const smallFacts = facts.filter(f => !['duration', 'doors'].includes(f.key));
    return (
        <div className="space-y-8 pt-6">
            {myPass && (
                <Link to={appPath(`/p/${myPass.ref}`)} className="flex min-h-[56px] items-center gap-3 rounded-2xl px-4 py-3 text-[14.5px] font-bold" style={{ background: LIME, color: INK, border: `2px solid ${INK}`, borderBottomWidth: 4 }}>
                    <span className="flex min-w-0 flex-1 gap-3">
                        <Check size={18} className="icon-first-line" />
                        <span className="min-w-0 flex-1">{myPass.status === 'pending' ? t('Your booking is being verified') : t('You’re booked on this trip. Open your booking')}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0" />
                </Link>
            )}

            <SquadRow kind="event" id={event.id} trip />

            {departures.length > 1 && (
                <GSection title={t('pick your dates')}>
                    <TripDates departures={departures} currentId={event.id} hrefFor={(e) => appPath(`/tickets/${encodeURIComponent(e.id)}`)} linkState={location.state} />
                </GSection>
            )}

            {photos.length > 0 && <GSection title={t('photos')}><TripCarousel images={photos} title={event.title} /></GSection>}

            {places.length > 0 && <GSection title={t('where you’re going')}><TripPlaces places={places} /></GSection>}

            {(included.length > 0 || notIncluded.length > 0) && <GSection title={t('what’s included')}><TripIncluded items={included} notIncluded={notIncluded} /></GSection>}

            {plan.length > 0 && <GSection title={t('the plan')}><TripPlan days={plan} startDate={event.date} /></GSection>}

            {tiers.length > 0 && (
                <GSection title={t('packages')}>
                    {onlyGenderOf(event) && <p className="rounded-2xl px-4 py-3 text-[14px] font-semibold leading-snug" style={{ background: 'var(--g-soft)' }}>{onlyGenderOf(event) === 'female' ? t('A women-only trip: only women can book, and every traveller on a booking must be a woman.') : t('A men-only trip: only men can book, and every traveller on a booking must be a man.')}</p>}
                    {hold && <p className="rounded-2xl px-4 py-3 text-[14px] font-semibold leading-snug" style={{ background: 'var(--g-soft)' }}>{t(sameHold ? 'Book with {amount} per person now and pay the rest by {date}.' : 'Book from {amount} now, depending on the package, and pay the rest by {date}.', { amount: rupees(hold), date: dayLabel({ date: event.balanceDueDate }) })}</p>}
                    {tripFeePerPerson(event) > 0 && tiers.some(x => x.price > 0) && <p className="px-1 text-[13px] font-semibold leading-snug" style={{ color: 'var(--g-muted)' }}>{hold && platformFeeWhen(event) === 'balance' ? t('Plus a {fee} platform fee per person, paid once with the final payment.', { fee: rupees(tripFeePerPerson(event)) }) : t('Plus a {fee} platform fee per person, paid once when you book.', { fee: rupees(tripFeePerPerson(event)) })}</p>}
                    <TripPackages tiers={tiers} canBook={sale.state === 'open'} onBook={onBook} partPay={Boolean(hold)} />
                </GSection>
            )}

            <GSection title={t('the details')}>
                <div className="divide-y rounded-3xl px-4" style={{ ...STICKER, borderBottomWidth: 2 }}>
                    <Row icon={CalendarDays} label={t('when')}>{[dayLabel(event, true), timeRange(event)].filter(isPresent).join(' · ')}</Row>
                    <Row icon={MapPin} label={t('where')}>
                        {venue && <span className="block">{venue}</span>}
                        {pickup && <span className="block text-[13.5px] font-medium" style={{ color: 'var(--g-muted)' }}>{t('Pickup')}: {pickup}</span>}
                        {directions && (isPresent(event.locationUrl) || isPresent(event.venueAddress)) && (
                            <a href={directions} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-[32px] items-center gap-1.5 text-[14px] font-bold" style={{ color: 'var(--g-accent)' }}>
                                <span className="flex gap-1.5"><Navigation size={14} className="icon-first-line" /> <span>{t('Directions to the pickup point')}</span></span>
                            </a>
                        )}
                    </Row>
                    {report && <Row icon={Clock} label={t('report by')}>{report}</Row>}
                </div>
                {smallFacts.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                        {smallFacts.map(f => <li key={f.key} className="rounded-full px-3 py-1 text-[13px] font-bold" style={{ ...STICKER, borderBottomWidth: 2 }}>{t(f.value)}</li>)}
                    </ul>
                )}
            </GSection>

            {things.length > 0 && (
                <GSection title={t('things to carry')}>
                    <ul className="space-y-2 rounded-3xl px-4 py-3.5" style={{ ...STICKER, borderBottomWidth: 2 }}>
                        {things.map((line, i) => <li key={i} className="flex gap-2.5 text-[14.5px]"><Check size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--g-accent)' }} /> {line}</li>)}
                    </ul>
                </GSection>
            )}

            {(faqs.length > 0 || terms.length > 0) && (
                <GSection title={faqs.length ? t('questions') : t('terms')}>
                    <div className="rounded-3xl px-4" style={{ ...STICKER, borderBottomWidth: 2 }}>
                        {faqs.map((f, i) => <Disclosure key={i} title={f.q}>{isPresent(f.a) && <p className="whitespace-pre-line">{f.a}</p>}</Disclosure>)}
                        {terms.length > 0 && <Disclosure title={t('Cancellation and terms')} icon={ShieldCheck}><ul className="list-disc space-y-1 pl-5">{terms.map((line, i) => <li key={i}>{line}</li>)}</ul></Disclosure>}
                    </div>
                </GSection>
            )}

            <div className="pb-2 text-center">
                <p className="font-heading text-[20px] font-extrabold lowercase tracking-tight" style={{ color: 'var(--g-accent)' }}>let&rsquo;s roam together<span style={{ color: PINK }}>.</span></p>
                <p className="mt-1 text-[12.5px]" style={{ color: 'var(--g-muted)' }}>{t('A {name} trip, booked through Newbi', { name: presenters.map(p => p.name).filter(Boolean).join(' × ') || 'Ghumi Ghumi India' })}</p>
            </div>
        </div>
    );
};
