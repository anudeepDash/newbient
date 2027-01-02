import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import CalendarPlus from '../../icons/calendar-plus';
import Navigation from '../../icons/navigation';
import { Button } from '../../components/app';
import { copyToClipboard } from '../../lib/clipboard';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { eventTiers, isTrip, ticketDeliveryOf } from '../../lib/ticketing';
import { orderPassDays } from '../../lib/ticketSegments';
import { landingUrl } from '../host';
import { HAIR, MUTED, TEXT_LINK } from '../creator/home/plain';
import PassView from '../passes/PassView';
import { directionsUrl, googleCalendarUrl, icsDataUrl, platform } from './eventDetails';
import { Line, LINK, rupees, Section } from './ticketParts';

/*
 * Booking done. A free or card-paid order has its pass at /p/{ref} already;
 * an order whose payment isn't confirmed yet waits ("on verification"), then
 * the pass appears there and is sent by email and WhatsApp.
 *
 * The screen is the ticket itself: the same one the pass page opens (PassView),
 * with the show's poster, the QR code on its stub and the reference. The sheet's
 * header says how it went (DoneHeading), and under the ticket is what's left to
 * do and what was paid.
 */

const day = (d) => format(new Date(`${String(d).slice(0, 10)}T12:00:00`), 'EEE, d MMM');
const isConfirmed = (result) => result.status !== 'pending';

/* The ticket, drawn from the order just placed: the same shape as the pass the server makes (ensureOrderPass in api/_lib/passes.js). */
const passFrom = (result, event = {}) => {
    const lines = result.lines || [];
    const delivery = ticketDeliveryOf(event);
    const trip = isTrip(event);
    const date = String(event.date || '').slice(0, 10);
    const when = orderPassDays({ date: event.date }, eventTiers(event), lines.map(l => ({ id: l.id, count: l.count })));
    const back = String(event.endDate || '').slice(0, 10);
    return {
        ref: result.bookingRef,
        source: 'order',
        status: isConfirmed(result) ? 'issued' : 'pending',
        qr: delivery === 'qr',
        mode: delivery,
        qty: result.people || result.count,
        holderName: result.name,
        tier: lines.map(l => (lines.length > 1 || l.count > 1 ? `${l.count}× ${l.name}` : l.name)).join(', '),
        event: {
            trip,
            title: event.title,
            date: when?.date || event.date,
            lastDate: when?.multiDay ? when.days[when.days.length - 1] : trip && back > date ? back : undefined,
            time: event.time,
            venue: event.location || event.venue,
            city: event.city,
            image: event.hubImage || event.image || event.poster,
            ambientColor: event.ambientColor,
        },
    };
};

/* The sheet's header on this step: how it went, in one big line, and where the ticket went. */
export const DoneHeading = ({ result, event }) => {
    const t = useT();
    const trip = isTrip(event);
    const confirmed = isConfirmed(result);
    return (
        <div role="status">
            <h2 className="font-heading text-[32px] font-black leading-[1.05] tracking-[-0.03em]">
                {!confirmed ? t('Confirming your payment') : trip ? t('Your trip is booked!') : t('You’re in!')}
            </h2>
            <p className={cn('mt-1.5 text-[15px] leading-snug [overflow-wrap:anywhere]', MUTED)}>
                {confirmed
                    ? (result.emailed && result.email ? t('Also sent to {email}', { email: result.email }) : t('It’s saved in the app, under You.'))
                    // An order the team has to look at can take longer, so it isn't promised in minutes.
                    : result.flagged ? t('The team will look at this order first, and will contact you if anything needs sorting out.') : t('This usually takes a few minutes.')}
            </p>
        </div>
    );
};

const TicketDone = ({ result, event }) => {
    const t = useT();
    const [copied, setCopied] = useState(false);
    const confirmed = isConfirmed(result);
    // A Ghumi Ghumi India trip: a booking and a pickup point, not a ticket and a gate.
    const trip = isTrip(event);
    const directions = event ? directionsUrl(event) : '';
    const apple = platform() === 'ios';
    const calendar = !event ? '' : apple
        ? icsDataUrl(event, { ref: result.bookingRef, url: typeof window !== 'undefined' ? window.location.origin : '' })
        : googleCalendarUrl(event, { ref: result.bookingRef });

    // A little celebration when the ticket is ready (skipped for reduced motion). Above the sheet, which sits at 400.
    useEffect(() => {
        if (!confirmed || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        import('canvas-confetti').then(m => m.default({ particleCount: 110, spread: 80, startVelocity: 42, origin: { y: 0.3 }, colors: trip ? ['#D4FF3F', '#3D3BF3', '#FF6BB5', '#ffffff'] : ['#39FF14', '#22c55e', '#ffffff', '#facc15'], zIndex: 1000 })).catch(() => {});
    }, [confirmed, trip]);

    const copy = async () => {
        if (await copyToClipboard(result.bookingRef)) { setCopied(true); setTimeout(() => setCopied(false), 1800); }
    };

    return (
        <div className="space-y-9 pb-2 pt-3">
            <div className="motion-safe:animate-dialog-in">
                <PassView
                    bare
                    pass={passFrom(result, event)}
                    pendingText={trip ? t('Your booking comes to the app, email and WhatsApp as soon as the payment is confirmed.') : t('Your ticket comes to the app, email and WhatsApp as soon as the payment is confirmed.')}
                />
            </div>

            {/* They share the row, and wrap on a narrow phone. */}
            <div className="flex flex-wrap gap-2">
                {calendar && (
                    <Button variant="secondary" icon={CalendarPlus} className="flex-auto whitespace-nowrap px-4" href={calendar} {...(apple ? { download: 'newbi-event.ics' } : { target: '_blank', rel: 'noopener noreferrer' })}>{t('Add to calendar')}</Button>
                )}
                {directions && <Button variant="secondary" icon={Navigation} className="flex-auto whitespace-nowrap px-4" href={directions} target="_blank" rel="noopener noreferrer">{t('Directions')}</Button>}
            </div>

            {trip && confirmed && (
                // What's left before the trip: the balance (if they paid part) and every traveller's details.
                <Section
                    title={result.balance > 0 ? t('{amount} left to pay', { amount: rupees(result.balance) }) : t('One thing left')}
                    note={result.balance > 0
                        ? t('Pay the balance and add every traveller’s ID and an emergency contact{by}. Open your booking to do it; we’ll remind you too.', { by: result.dueDate ? ` ${t('by')} ${day(result.dueDate)}` : '' })
                        : t('Add every traveller’s ID and an emergency contact from your booking{by}.', { by: event?.balanceDueDate ? ` ${t('by')} ${day(event.balanceDueDate)}` : ` ${t('before the trip')}` })}
                />
            )}

            <div>
                <div className={cn(HAIR, 'border-y border-black/[0.08] dark:border-white/[0.1]')}>
                    {result.total > 0 && <Line label={!confirmed ? t('Amount') : result.balance > 0 ? t('Paid now') : t('Paid')} value={rupees(result.total)} />}
                    {/* The code itself is on the ticket's stub, just above. */}
                    {result.bookingRef && (
                        <Line label={t('Booking reference')}>
                            <button type="button" onClick={copy} aria-label={t('Copy booking reference')} className={LINK}>{copied ? t('Copied') : t('Copy')}</button>
                        </Line>
                    )}
                </div>
                <p className={cn('mt-3 text-[14px]', MUTED)}>
                    {t('Something not right?')} <a href={landingUrl('/contact')} target="_blank" rel="noopener noreferrer" className={cn(TEXT_LINK, '!text-[14px]')}>{t('Get help')}</a>
                </p>
            </div>
        </div>
    );
};

export default TicketDone;
