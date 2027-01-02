import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import FileText from '../../icons/file-text';
import ExternalLink from '../../icons/external-link';
import MapPin from '../../icons/map-pin';
import Navigation from '../../icons/navigation';
import { Button, Field } from '../../components/app';
import { passesPost } from '../../lib/passesApi';
import { isPresent } from '../../lib/present';
import { cn } from '../../lib/utils';
import { useT, t } from '../../i18n';

/* Pieces shared by the pass page, the /t/ ticket link page and "Your ticket". */

/* "16:00" as "4:00 PM"; anything else ("4 PM onwards") as it was written. */
const to12h = (time) => {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(time).trim());
    return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) < 12 ? 'AM' : 'PM'}` : time;
};

/* "Sat 26 Sep 2026 · 7:30 PM" from a pass's event (both dates when it has a last day), or null. */
export const passWhen = (event = {}) => {
    const raw = event.date;
    if (!isPresent(raw)) return null;
    const day = String(raw).slice(0, 10);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(day) && !/T\d\d:/.test(String(raw)) ? new Date(`${day}T00:00:00`) : new Date(raw);
    if (Number.isNaN(date.getTime())) return null;
    const time = isPresent(event.time) ? to12h(event.time) : (/T\d\d:\d\d/.test(String(raw)) && !/T00:00/.test(String(raw)) ? format(date, 'h:mm a') : null);
    // A pass for every day of a show over several days: "Sat 19 – Sun 20 Dec 2026".
    const lastDay = String(event.lastDate || '').slice(0, 10);
    const last = /^\d{4}-\d{2}-\d{2}$/.test(lastDay) && lastDay > day ? new Date(`${lastDay}T00:00:00`) : null;
    const days = last
        ? `${format(date, date.getMonth() === last.getMonth() && date.getFullYear() === last.getFullYear() ? 'EEE d' : date.getFullYear() === last.getFullYear() ? 'EEE d MMM' : 'EEE d MMM yyyy')} – ${format(last, 'EEE d MMM yyyy')}`
        : format(date, 'EEE d MMM yyyy');
    return [days, time].filter(Boolean).join(' · ');
};

/*
 * The same line for a narrow ticket: when it has to wrap, it breaks between the
 * day and the time, never inside "8:00 PM". A long, free-text time still wraps.
 */
export const whenUnbroken = (when) => {
    if (!isPresent(when)) return when;
    const [days, ...rest] = String(when).split(' · ');
    if (!rest.length) return days;
    const time = rest.join(' · ');
    return `${days}\u00a0· ${time.length <= 16 ? time.replace(/ /g, '\u00a0') : time}`;
};

/* "Hard Rock Cafe, Mumbai" from a pass's event (or a guestlist), or null. */
export const venueLine = (event = {}) => (event.trip && event.venue && event.city
    // A trip: where it goes, and the city it leaves from.
    ? `${event.venue} · ${t('leaves from {city}', { city: event.city })}`
    : null) || [event.venue, event.city && !String(event.venue || '').includes(event.city) ? event.city : null].filter(Boolean).join(', ') || null;

/* The Venue row, with a Directions link when the event has a map link. */
export const VenueField = ({ event = {} }) => {
    const tr = useT();
    const venue = venueLine(event);
    const map = /^https:\/\//i.test(String(event.mapUrl || '')) ? event.mapUrl : null;
    if (!venue && !map) return null;
    return (
        <Field icon={MapPin} label={event.trip ? tr('Where') : tr('Venue')}>
            {venue && <span className="block">{venue}</span>}
            {map && (
                <a href={map} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-[32px] items-center gap-1.5 text-[14px] font-bold text-emerald-700 dark:text-neon-green">
                    <span className="flex gap-1.5"><Navigation size={14} className="icon-first-line" /> <span>{event.trip ? tr('Directions to the pickup point') : tr('Get directions')}</span></span>
                </a>
            )}
        </Field>
    );
};

/* Where to go at the venue (campaign editor → Event passes → Entry). */
export const ENTRY_INFO = {
    guestlist: { label: 'Guestlist counter', how: 'Go to the guestlist counter' },
    tickets: { label: 'Ticket counter', how: 'Join the regular ticket holders’ entry' },
};
export const entryLine = (event = {}, hasQr = true) => {
    const e = ENTRY_INFO[event.entry];
    if (!e) return null;
    if (event.entry === 'guestlist') return hasQr ? t('Go to the guestlist counter and show this pass.') : t('Go to the guestlist counter and give your name.');
    return hasQr ? t('Join the regular ticket holders’ entry and show this pass.') : t('Join the regular ticket holders’ entry.');
};

/* The QR code, drawn on the phone (works offline once the page has loaded). */
export const PassQr = ({ value, size = 232, className }) => {
    const tr = useT();
    const [src, setSrc] = useState(null);
    useEffect(() => {
        let cancelled = false;
        if (!value) return undefined;
        const cacheKey = `nb_qr_${value}`;
        try {
            const hit = window.sessionStorage.getItem(cacheKey);
            if (hit) { setSrc(hit); return undefined; }
        } catch { /* blocked */ }
        import('qrcode').then(({ default: QRCode }) => QRCode.toDataURL(value, { margin: 1, width: size * 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }))
            .then((url) => {
                if (cancelled) return;
                setSrc(url);
                try { window.sessionStorage.setItem(cacheKey, url); } catch { /* full */ }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [value, size]);
    return (
        <div data-tour="pass-qr" className={cn('mx-auto rounded-3xl bg-white p-3 shadow-[0_8px_30px_rgba(0,0,0,0.12)]', className)} style={{ width: size + 24, height: size + 24 }}>
            {src ? <img src={src} alt={tr('Pass code {code}', { code: value })} width={size} height={size} className="h-full w-full [image-rendering:pixelated]" />
                : <div className="h-full w-full animate-pulse rounded-2xl bg-black/[0.06]" />}
        </div>
    );
};

/*
 * Opens the ticket itself: the partner's link, or the PDF through a
 * short-lived signed URL. The new tab is opened straight from the tap (Safari
 * blocks tabs opened after an await), then pointed at the file.
 */
export const useOpenTicket = ({ ref, token }) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const open = async (knownUrl) => {
        setError('');
        if (knownUrl) {
            window.open(knownUrl, '_blank', 'noopener');
            return;
        }
        const tab = window.open('', '_blank');
        setBusy(true);
        const res = await passesPost('file', token ? { token } : { ref });
        setBusy(false);
        if (!res.ok) {
            tab?.close();
            setError(res.error);
            return;
        }
        if (tab) tab.location.href = res.data.url;
        else window.location.href = res.data.url;
    };
    return { open, busy, error };
};

/* The partner's ticket: "Open ticket" for a link, "View / Download PDF" for a file. */
export const ExternalTicketButton = ({ pass, token, className }) => {
    const tr = useT();
    const ext = pass?.externalTicket;
    const { open, busy, error } = useOpenTicket({ ref: pass?.ref, token });
    if (!ext || !pass.isHolder) return null;
    const isPdf = ext.kind === 'pdf';
    return (
        <div className={cn('space-y-2', className)}>
            {/* Inside a padded card on a 320px phone this label is the widest there is, so it steps down a size to stay on one line. */}
            <Button className="w-full max-[359px]:px-3 max-[359px]:text-[14px]" size="lg" icon={isPdf ? FileText : ExternalLink} loading={busy} onClick={() => open(isPdf ? null : ext.url)}>
                {isPdf ? tr('View / Download PDF') : tr('Open ticket')}
            </Button>
            {isPresent(ext.provider) && <p className="text-center text-[13px] text-gray-600 dark:text-zinc-400">{tr('Issued by {provider}', { provider: ext.provider })}</p>}
            {error && <p role="alert" className="text-center text-[14px] font-medium text-red-600 dark:text-red-400">{error}</p>}
        </div>
    );
};

export const STATUS_COPY = {
    issued: null,
    checked_in: { label: 'Checked in', tone: 'accent' },
    revoked: { label: 'Cancelled', tone: 'danger' },
    pending: { label: 'Waiting for approval', tone: 'warn' },
};
