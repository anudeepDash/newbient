import React, { useCallback, useEffect, useRef, useState } from 'react';
import GlassSelect from '../../components/ui/GlassSelect';
import { format } from 'date-fns';
import Check from '../../icons/check';
import Camera from '../../icons/camera';
import ShieldCheck from '../../icons/shield-check';
import TriangleAlert from '../../icons/triangle-alert';
import Lock from '../../icons/lock';
import { Button, Sheet, TextInput, INPUT } from '../../components/app';
import { cn } from '../../lib/utils';
import { noteTrip } from '../home/useTripBookings';
import { callTicketApi } from '../../lib/ticketApi';
import { loadRazorpay, razorpayBrand } from '../../lib/razorpayCheckout';
import { ID_TYPES, ID_RETENTION_DAYS, cleanTripDetails, detailsSeed, tripDetailsProblems } from '../../lib/trips';
import { useT } from '../../i18n';
import { rupees, ErrorText } from './ticketParts';

/*
 * A Ghumi Ghumi India trip booking, for the person who made it (shown on the
 * pass page, /p/REF): what's paid, what's left and by when, and the two things
 * every booking has to finish before the due date:
 *
 *   1. Traveller details: for each traveller a name, age, ID type and number
 *      and a photo of the ID, plus one emergency contact who isn't on the trip.
 *   2. The balance, on Razorpay, when they booked with part payment. The
 *      details come first: the Pay button opens once they're in.
 *
 * ID photos go straight to the server (trip-id-upload) and are never shown
 * back here: only "added". Rules and wording live in src/lib/trips.js.
 */

// INPUT is only the look; a dropdown needs the text boxes' height and padding too.
const SELECT = cn(INPUT, 'h-[52px] px-4');

const day = (d) => (d ? format(new Date(`${String(d).slice(0, 10)}T12:00:00`), 'EEE, d MMM') : '');

/* A photo from the camera or gallery → a JPEG data URL at most 1600px on its long side. */
const toJpegDataUrl = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    img.src = url;
});

const Step = ({ done, n, title, children }) => (
    <li className="flex gap-3">
        <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-black',
            done ? 'bg-emerald-500 text-white dark:bg-neon-green dark:text-black' : 'bg-black/[0.08] text-gray-700 dark:bg-white/[0.12] dark:text-zinc-200')}>
            {done ? <Check size={14} /> : n}
        </span>
        <div className="min-w-0 flex-1">
            <p className={cn('text-[14.5px] font-bold', done && 'text-gray-600 dark:text-zinc-400')}>{title}</p>
            {children}
        </div>
    </li>
);

const DetailsSheet = ({ open, onClose, bookingRef, data, onSaved }) => {
    const t = useT();
    const people = data.booking.people;
    const [form, setForm] = useState(() => cleanTripDetails(detailsSeed(data.details, data.booking.names, data.customer?.name, data.booking.genders), people));
    const [hasPhoto, setHasPhoto] = useState(data.hasPhoto || []);
    const [uploading, setUploading] = useState(-1);
    const [consent, setConsent] = useState(Boolean(data.details));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [problems, setProblems] = useState([]);
    const formRef = useRef(null);
    // The first thing to fix, brought into view (a booking of four is a long form).
    const showProblem = (selector = '[role="alert"]') => setTimeout(() => formRef.current?.querySelector(selector)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);

    useEffect(() => {
        if (!open) return;
        setForm(cleanTripDetails(detailsSeed(data.details, data.booking.names, data.customer?.name, data.booking.genders), people));
        setHasPhoto(data.hasPhoto || []);
        setConsent(Boolean(data.details));
        setError(''); setProblems([]);
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    const setTraveller = (i, patch) => setForm(f => ({ ...f, travellers: f.travellers.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
    const setEmergency = (patch) => setForm(f => ({ ...f, emergency: { ...f.emergency, ...patch } }));
    const bad = (field) => problems.find(p => p.field === field)?.message;

    const addPhoto = async (i, file) => {
        if (!file?.type?.startsWith('image/')) { setError(t('Add the ID as a photo (JPG or PNG).')); return; }
        setUploading(i); setError('');
        try {
            const photo = await toJpegDataUrl(file);
            const res = await callTicketApi('trip-id-upload', { ref: bookingRef, index: i, photo }, { timeoutMs: 45000 });
            if (!res.ok) { setError(res.error || t('The photo didn’t upload. Check your connection and try again.')); return; }
            setHasPhoto(list => { const next = [...list]; next[i] = true; return next; });
            setProblems(list => list.filter(p => p.field !== `t${i}.photo`));
        } catch {
            setError(t('We couldn’t read that photo. Try another one.'));
        } finally {
            setUploading(-1);
        }
    };

    const save = async () => {
        const details = cleanTripDetails(form, people);
        const found = tripDetailsProblems(details, hasPhoto, data.customer?.phone);
        setProblems(found);
        if (found.length) { setError(found[0].message); showProblem(found.every(p => p.field.endsWith('.photo')) ? '[data-photo-missing]' : undefined); return; }
        if (!consent) { setError(t('Tick the box to share these details for the trip.')); showProblem('[data-consent]'); return; }
        setBusy(true); setError('');
        const res = await callTicketApi('trip-details-save', { ref: bookingRef, details, consent: true }, { timeoutMs: 25000 });
        setBusy(false);
        if (!res.ok) { setProblems(res.errors || []); setError(res.error || t('We couldn’t save that. Check your connection and try again.')); return; }
        onSaved(res.data.booking);
        onClose();
    };

    return (
        <Sheet open={open} onClose={onClose} dismissible={!busy && uploading < 0} size="full" width="lg"
            title={t('Traveller details')} subtitle={t('For everyone on this booking')}
            footer={(
                <div className="space-y-3">
                    <ErrorText>{error}</ErrorText>
                    <Button size="lg" className="w-full" onClick={save} loading={busy} disabled={uploading >= 0}>{t('Save details')}</Button>
                </div>
            )}>
            <div ref={formRef} className="space-y-5">
                {form.travellers.map((tr, i) => (
                    <section key={i} className="space-y-3 rounded-3xl border border-black/[0.07] p-4 dark:border-white/[0.08]">
                        <h3 className="text-[15px] font-extrabold">
                            {people > 1 ? t('Traveller {n}', { n: i + 1 }) : t('Traveller')}
                            {(data.booking.names?.[i] || tr.name) && <span className="font-semibold text-gray-600 dark:text-zinc-400"> · {data.booking.names?.[i] || tr.name}</span>}
                        </h3>
                        <TextInput label={t('Full name, as on the ID')} value={tr.name} onChange={(e) => setTraveller(i, { name: e.target.value })} error={bad(`t${i}.name`)} autoComplete="off" />
                        <div className="grid grid-cols-2 gap-3">
                            <TextInput label={t('Age')} type="number" inputMode="numeric" min="1" max="110" value={tr.age} onChange={(e) => setTraveller(i, { age: e.target.value })} error={bad(`t${i}.age`)} />
                            <label className="block">
                                <span className="mb-1.5 block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{t('Gender')} {!data.booking.onlyGender && <span className="font-normal text-gray-600 dark:text-zinc-400">({t('optional')})</span>}</span>
                                <GlassSelect className={SELECT} value={data.booking.onlyGender || tr.gender} disabled={Boolean(data.booking.onlyGender)} onChange={(e) => setTraveller(i, { gender: e.target.value })}>
                                    <option value="">{t('Prefer not to say')}</option>
                                    <option value="female">{t('Female')}</option>
                                    <option value="male">{t('Male')}</option>
                                    <option value="other">{t('Other')}</option>
                                </GlassSelect>
                            </label>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="block">
                                <span className="mb-1.5 block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{t('Government ID')}</span>
                                <GlassSelect className={cn(SELECT, bad(`t${i}.idType`) && 'ring-2 ring-red-500/60')} value={tr.idType} onChange={(e) => setTraveller(i, { idType: e.target.value })}>
                                    <option value="">{t('Choose one')}</option>
                                    {ID_TYPES.map(o => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
                                </GlassSelect>
                                {bad(`t${i}.idType`) && <span role="alert" className="mt-1 block text-[12.5px] font-medium text-red-600 dark:text-red-400">{bad(`t${i}.idType`)}</span>}
                            </label>
                            <TextInput label={t('ID number')} value={tr.idNumber} onChange={(e) => setTraveller(i, { idNumber: e.target.value })} error={bad(`t${i}.idNumber`)} autoCapitalize="characters" autoComplete="off" />
                        </div>
                        <div>
                            <label data-photo-missing={bad(`t${i}.photo`) ? '' : undefined} className={cn('relative flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl border border-dashed px-4 py-3 text-[14px] font-bold',
                                hasPhoto[i] ? 'border-emerald-500/50 text-emerald-700 dark:border-neon-green/40 dark:text-neon-green' : bad(`t${i}.photo`) ? 'border-red-500/60 text-red-600 dark:text-red-400' : 'border-black/20 dark:border-white/20')}>
                                <span className="flex min-w-0 flex-1 gap-3">
                                    {hasPhoto[i] ? <Check size={18} className="icon-first-line" /> : <Camera size={18} className="icon-first-line" />}
                                    <span className="min-w-0 flex-1">
                                        {uploading === i ? t('Uploading…') : hasPhoto[i] ? t('ID photo added. Tap to replace it') : t('Add a photo of the ID')}
                                        {!hasPhoto[i] && uploading !== i && <span className="block text-[12px] font-medium text-gray-600 dark:text-zinc-400">{t('The side with the name and number, all four corners in view')}</span>}
                                    </span>
                                </span>
                                <input type="file" accept="image/*" disabled={uploading >= 0} className="absolute inset-0 cursor-pointer opacity-0" aria-label={t('Photo of the ID for traveller {n}', { n: i + 1 })}
                                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) addPhoto(i, f); }} />
                            </label>
                        </div>
                    </section>
                ))}

                <section className="space-y-3 rounded-3xl border border-black/[0.07] p-4 dark:border-white/[0.08]">
                    <div>
                        <h3 className="text-[15px] font-extrabold">{t('Emergency contact')}</h3>
                        <p className="text-[12.5px] text-gray-600 dark:text-zinc-400">{t('Someone who isn’t on the trip. We call them only in an emergency.')}</p>
                    </div>
                    <TextInput label={t('Their name')} value={form.emergency.name} onChange={(e) => setEmergency({ name: e.target.value })} error={bad('emergency.name')} autoComplete="off" />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <TextInput label={t('Their phone number')} type="tel" inputMode="tel" value={form.emergency.phone} onChange={(e) => setEmergency({ phone: e.target.value })} error={bad('emergency.phone')} autoComplete="off" />
                        <TextInput label={t('How they’re related')} value={form.emergency.relation} onChange={(e) => setEmergency({ relation: e.target.value })} error={bad('emergency.relation')} placeholder={t('Mother · Brother · Friend')} autoComplete="off" />
                    </div>
                    <label className="block">
                        <span className="mb-1.5 block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{t('Anything the trip team should know')} <span className="font-normal text-gray-600 dark:text-zinc-400">({t('optional')})</span></span>
                        <textarea className={cn(INPUT, 'min-h-[84px] px-4 py-3')} maxLength={300} value={form.notes} onChange={(e) => setForm(f => ({ ...f, notes: e.target.value }))} placeholder={t('Allergies, medicines, food you don’t eat')} />
                    </label>
                </section>

                {/* At the end of the form, not in the pinned footer: seven lines there took half a small phone's screen. */}
                <label data-consent="" className="flex cursor-pointer items-start gap-3 rounded-2xl bg-black/[0.035] px-3 py-2.5 dark:bg-white/[0.05]">
                    <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setError(''); }} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded accent-emerald-600" />
                    <span className="text-[13px] leading-snug text-gray-700 dark:text-zinc-300">
                        {t('I’m sharing these details, with each traveller’s OK, so Ghumi Ghumi India can run this trip (stays, permits and emergencies). Only the trip team sees them, and they’re deleted {days} days after the trip ends.', { days: ID_RETENTION_DAYS })}
                    </span>
                </label>
                <p className="flex items-start gap-2 px-1 text-[12.5px] leading-snug text-gray-600 dark:text-zinc-400">
                    <ShieldCheck size={15} className="mt-0.5 shrink-0" />
                    {t('ID photos are stored privately, opened only by the Ghumi Ghumi trip team, and deleted {days} days after the trip ends.', { days: ID_RETENTION_DAYS })}
                </p>
            </div>
        </Sheet>
    );
};

const TripBooking = ({ bookingRef }) => {
    const t = useT();
    const [data, setData] = useState(null);
    const [missing, setMissing] = useState(false);
    const [editing, setEditing] = useState(false);
    const [paying, setPaying] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        const res = await callTicketApi('trip-booking', { ref: bookingRef });
        if (res.ok) setData(res.data);
        else if (!res.unavailable) setMissing(true);
    }, [bookingRef]);
    useEffect(() => { load(); }, [load]);
    // Home's "Your move" follows what's paid and filled in here.
    useEffect(() => { if (data?.booking) noteTrip(bookingRef, data.booking); }, [bookingRef, data]);

    // Not the booker (a shared pass link), or not a trip booking: nothing to show.
    if (missing || !data) return null;
    const b = data.booking;
    if (b.state === 'pending') return null;

    const verify = async (tries) => {
        let last = null;
        for (let i = 0; i < tries; i++) {
            last = await callTicketApi('trip-balance-confirm', { ref: bookingRef, sync: true }, { timeoutMs: 20000 });
            if (last.ok && last.data?.paid) return last;
            if (i < tries - 1) await new Promise(r => setTimeout(r, 2500));
        }
        return last;
    };
    const paid = (conf) => { setData(d => ({ ...d, booking: conf.data.booking })); setError(''); };

    const payBalance = async () => {
        setPaying(true); setError('');
        try {
            const [Razorpay, res] = await Promise.all([loadRazorpay().catch(() => null), callTicketApi('trip-balance-start', { ref: bookingRef })]);
            if (!res.ok) { setError(res.error || t('Online payment isn’t working right now. Please try again in a moment.')); if (res.code === 'PAID') load(); return; }
            if (!Razorpay) { setError(t('The payment window didn’t load. Check your connection and try again.')); return; }
            const start = res.data;
            await new Promise((resolve) => {
                const rzp = new Razorpay({
                    key: start.keyId, order_id: start.gatewayOrderId, amount: start.amount, currency: start.currency, name: start.name, description: start.description,
                    prefill: { name: data.customer?.name, contact: data.customer?.phone },
                    notes: { bookingRef },
                    ...razorpayBrand(),
                    handler: async (resp) => {
                        let conf = await callTicketApi('trip-balance-confirm', { ref: bookingRef, ...resp }, { timeoutMs: 25000 });
                        if (!conf.ok || !conf.data?.paid) conf = await verify(4);
                        if (conf?.ok && conf.data?.paid) paid(conf);
                        else setError(t('Payment received, but we couldn’t confirm it yet. It will show here shortly; keep your booking reference {ref}.', { ref: bookingRef }));
                        resolve();
                    },
                    modal: {
                        confirm_close: true,
                        ondismiss: async () => { const conf = await verify(2); if (conf?.ok && conf.data?.paid) paid(conf); resolve(); },
                    },
                });
                rzp.on('payment.failed', (e) => setError(e?.error?.description || t('The payment didn’t go through. Please try again.')));
                rzp.open();
            });
        } finally {
            setPaying(false);
        }
    };

    if (b.state === 'cancelled') {
        return (
            <section className="rounded-3xl border border-red-500/30 bg-red-500/[0.06] p-4" aria-label={t('Trip booking')}>
                <p className="flex items-center gap-2 text-[15px] font-extrabold text-red-700 dark:text-red-300"><TriangleAlert size={17} className="icon-first-line" /> {t('This booking was cancelled')}</p>
                {b.cancelReason && <p className="mt-1 text-[13.5px] text-gray-700 dark:text-zinc-300">{b.cancelReason}</p>}
            </section>
        );
    }

    const overdue = b.state === 'overdue';
    const done = b.state === 'ready';
    return (
        <section aria-label={t('Trip booking')}
            className={cn('space-y-4 rounded-3xl border p-4',
                done ? 'border-emerald-500/30 bg-emerald-500/[0.05] dark:border-neon-green/25 dark:bg-neon-green/[0.04]' : overdue ? 'border-red-500/40 bg-red-500/[0.06]' : 'border-amber-500/40 bg-amber-500/[0.07]')}>
            <div>
                <p className="text-[16px] font-extrabold">
                    {done ? t('Your booking is complete') : overdue ? t('Overdue: finish your booking') : t('Finish your booking{by}', { by: b.dueDate ? ` ${t('by')} ${day(b.dueDate)}` : '' })}
                </p>
                {!done && <p className="mt-0.5 text-[13px] leading-snug text-gray-700 dark:text-zinc-300">
                    {overdue ? t('This was due by {date}. The team can cancel an overdue booking, so finish it now.', { date: day(b.dueDate) }) : t('A booking that isn’t complete by the due date can be cancelled.')}
                </p>}
            </div>

            <dl className="grid grid-cols-3 gap-2 text-center">
                {[[t('Total'), rupees(b.total)], [t('Paid'), rupees(b.paid)], [t('Balance'), b.balance > 0 ? rupees(b.balance) : t('None')]].map(([k, v]) => (
                    <div key={k} className="rounded-2xl bg-white/60 px-1 py-2.5 dark:bg-white/[0.05]">
                        <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-600 dark:text-zinc-400">{k}</dt>
                        <dd className="mt-0.5 text-[16px] font-black tabular-nums">{v}</dd>
                    </div>
                ))}
            </dl>
            {b.platformFee > 0 && <p className="text-[12.5px] text-gray-600 dark:text-zinc-400">{b.platformFeeWith === 'balance' && b.balance > 0
                ? t('The balance includes a {amount} platform fee.', { amount: rupees(b.platformFee) })
                : t('The trip total includes a {amount} platform fee.', { amount: rupees(b.platformFee) })}</p>}

            <ol className="space-y-3">
                <Step n={1} done={!b.needsDetails} title={b.needsDetails ? t('Add traveller details') : t('Traveller details added')}>
                    <p className="text-[12.5px] text-gray-600 dark:text-zinc-400">{b.people > 1 ? t('An ID and its photo for each of the {n} travellers, and an emergency contact.', { n: b.people }) : t('Your ID with its photo, and an emergency contact.')}</p>
                    {b.names?.some(Boolean) && b.people > 1 && (
                        <p className="mt-1 text-[12.5px] font-semibold text-gray-700 dark:text-zinc-300">{t('Travelling: {names}', { names: b.names.filter(Boolean).join(', ') })}</p>
                    )}
                    <Button variant={b.needsDetails ? 'primary' : 'secondary'} size="sm" className="mt-2" onClick={() => setEditing(true)}>{b.needsDetails ? t('Add details') : t('Change details')}</Button>
                </Step>
                {(b.plan === 'part' || b.balance > 0) && (
                    <Step n={2} done={!b.needsPay} title={b.needsPay ? t('Pay the balance of {amount}', { amount: rupees(b.balance) }) : t('Paid in full')}>
                        {b.needsPay && (
                            <>
                                {b.needsDetails && <p className="text-[12.5px] text-gray-600 dark:text-zinc-400">{t('Opens once the traveller details are in.')}</p>}
                                <Button size="sm" icon={Lock} className="mt-2" onClick={payBalance} loading={paying} disabled={b.needsDetails}>{t('Pay {amount}', { amount: rupees(b.balance) })}</Button>
                            </>
                        )}
                    </Step>
                )}
            </ol>
            <ErrorText>{error}</ErrorText>

            <DetailsSheet open={editing} onClose={() => setEditing(false)} bookingRef={bookingRef} data={data}
                onSaved={(booking) => { setData(d => ({ ...d, booking })); load(); }} />
        </section>
    );
};

export default TripBooking;
