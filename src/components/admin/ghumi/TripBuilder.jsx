import React, { useEffect, useMemo, useRef, useState } from 'react';
import ThemedSelect from '../ThemedSelect';
import ThemedDate from '../ThemedDate';
import ArrowLeft from '../../../icons/arrow-left';
import ArrowRight from '../../../icons/arrow-right';
import ArrowUp from '../../../icons/arrow-up';
import ArrowDown from '../../../icons/arrow-down';
import Plus from '../../../icons/plus';
import Trash2 from '../../../icons/trash-2';
import Check from '../../../icons/check';
import Images from '../../../icons/images';
import Upload from '../../../icons/upload';
import Sparkles from '../../../icons/sparkles';
import CircleAlert from '../../../icons/circle-alert';
import ChevronDown from '../../../icons/chevron-down';
import ClipboardPaste from '../../../icons/clipboard-paste';
import Copy from '../../../icons/copy';
import Download from '../../../icons/download';
import Sheet from '../Sheet';
import { parseTripFormat, TRIP_FORMAT, TRIP_FORMAT_EXAMPLE, TRIP_FORMAT_PROMPT } from '../../../lib/tripFormat';
import { Button } from '../ui';
import { fieldCls, areaCls } from '../uploads/UploadKit';
import { GhumiMark, GHUMI } from '../../app/GhumiBrand';
import { useStore } from '../../../lib/store';
import { ONLY_GENDERS, MAX_PLATFORM_FEE, TRIP_PLATFORM_FEE } from '../../../lib/trips';
import { cn } from '../../../lib/utils';
import { sizedImage } from '../../../lib/image';
import {
    EMPTY_SALE, MAX_CAROUSEL, MAX_ITINERARY_DAYS, AGE_LIMITS, TIER_BADGES, blankTier, fromEvent, newRowId, saleProblems, toPayload,
} from '../ticketing/saleModel';

/*
 * The Ghumi Ghumi trip builder: a trip is put together the way its brochure
 * reads, one step at a time, with the trip's card filling in beside it.
 *
 *   1 The trip          name, the one-liner, where from and to, the dates
 *   2 Photos            the swipeable photos travellers see first
 *   3 What's included   travel, stay, food… the same for everyone, and what isn't covered
 *   4 The plan          day by day (a day for each date, made for you)
 *   5 Packages          sharing options and prices, spots, what to pay now
 *   6 Before you go     pickup and timings, the due date, what to carry, terms, FAQs
 *   7 Review            what's missing, who can find it, save
 *
 * Nothing but the name is needed to keep going: every step can be skipped, and
 * a trip with things still missing is saved as a draft (hidden, not bookable)
 * to finish later. "Fill from a format" takes the trip format (src/lib/tripFormat.js),
 * a plain-text sheet filled in once, and fills every step from it.
 *
 * It isn't the ticket-sale editor in different words: there are no ticket
 * types, venue map, line-up or delivery choices here. It reads and writes the
 * same trip document through saleModel (fromEvent / toPayload), so everything
 * the trip page and checkout use stays in one place. Saving goes through
 * `onSave(data, id)` (the Ghumi Ghumi API).
 */

const STEPS = [
    ['trip', 'The trip'],
    ['photos', 'Photos'],
    ['included', 'What’s included'],
    ['plan', 'The plan'],
    ['packages', 'Packages'],
    ['before', 'Before you go'],
    ['review', 'Review'],
];
// Where saleModel's problems belong here.
const stepOfProblem = (p) => (/balance/i.test(p.message) ? 'before'
    : { show: 'trip', when: 'trip', where: 'trip', plan: 'plan', tickets: 'packages', faqs: 'before' }[p.section] || 'review');

const INCLUDED_IDEAS = ['Travel', 'Stay', 'Food', 'Bonfire party', 'Adventures', 'Sightseeing', 'Trek guide', 'Permits', 'Trip captain'];
const KINDS = ['Group trip', 'Weekend getaway', 'Trek', 'Road trip', 'Backpacking', 'Camping'];

const inr = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;
const addDays = (day, n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return d; };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nice = (day, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => (/^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) ? new Date(`${day}T12:00:00`).toLocaleDateString('en-IN', opts) : '');
const tripLength = (f) => (f.date && f.endDate && f.endDate >= f.date ? Math.round((new Date(`${f.endDate}T12:00:00`) - new Date(`${f.date}T12:00:00`)) / 86400000) + 1 : 0);

const Label = ({ children, hint, optional }) => (
    <span className="mb-1.5 block">
        <span className="block text-[13px] font-bold">{children}{optional && <span className="font-medium text-gray-500"> (optional)</span>}</span>
        {hint && <span className="block text-[12px] text-gray-500">{hint}</span>}
    </span>
);
// A field: its label, the input, then any hint underneath, so inputs side by side always line up.
const F = ({ label, hint, optional, className, children }) => (
    <label className={cn('block min-w-0', className)}>
        <Label optional={optional}>{label}</Label>
        {children}
        {hint && <span className="mt-1.5 block text-[12px] leading-snug text-gray-500">{hint}</span>}
    </label>
);

const Block = ({ title, hint, action, children }) => (
    <section className="rounded-3xl border border-black/[0.07] bg-white p-4 dark:border-white/[0.08] dark:bg-white/[0.03] sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
                <h2 className="font-heading text-[22px] font-extrabold lowercase leading-tight tracking-tight">{title}</h2>
                {hint && <p className="mt-1 text-[13.5px] text-gray-500 dark:text-zinc-400">{hint}</p>}
            </div>
            {action}
        </div>
        <div className="space-y-4">{children}</div>
    </section>
);

const Mini = ({ label, onClick, disabled, danger, children }) => (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
        className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-gray-400 transition-colors disabled:opacity-25', danger ? 'hover:bg-red-500/10 hover:text-red-500' : 'hover:bg-black/5 hover:text-gray-800 dark:hover:bg-white/5 dark:hover:text-white')}>
        {children}
    </button>
);

const Chip = ({ on, onClick, children }) => (
    <button type="button" aria-pressed={on} onClick={onClick}
        className={cn('min-h-[36px] rounded-full border-2 px-3.5 text-[13px] font-bold lowercase transition-colors', on ? 'border-transparent' : 'border-black/10 text-gray-700 hover:border-black/25 dark:border-white/10 dark:text-zinc-300 dark:hover:border-white/25')}
        style={on ? { background: GHUMI.lime, color: GHUMI.ink } : undefined}>
        {children}
    </button>
);

const PhotoDrop = ({ url, onFile, uploading, label, className, hint }) => (
    <label className={cn('relative flex cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-black/20 bg-black/[0.02] text-gray-500 dark:border-white/20 dark:bg-white/[0.03]', className)} aria-label={label}>
        {url ? <img src={sizedImage(url, 480)} alt="" className="h-full w-full object-cover" /> : <span className="flex flex-col items-center gap-1 px-2 text-center text-[12px] font-semibold"><Upload size={17} />{hint || 'Photo'}</span>}
        {uploading && <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[11px] font-bold text-white">Uploading…</span>}
        <input type="file" accept="image/*" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </label>
);

/* The trip as travellers will see its card: fills in as the steps are done. */
const TripCard = ({ form }) => {
    const days = tripLength(form);
    const prices = form.tiers.filter(t => !t.hidden && Number(t.price) > 0).map(t => Number(t.price));
    const holds = form.tiers.filter(t => !t.hidden && Number(t.bookingAmount) > 0 && Number(t.bookingAmount) < Number(t.price)).map(t => Number(t.bookingAmount));
    const cover = form.image || form.carousel[0];
    return (
        <div className="overflow-hidden rounded-3xl p-4" style={{ background: GHUMI.cobalt, color: GHUMI.cream }}>
            <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-heading text-[14px] font-extrabold lowercase tracking-tight"><GhumiMark size={24} tone="lime" title="" /> ghumi ghumi</span>
                {form.date && <span className="rounded-full px-2.5 py-1 text-[11px] font-extrabold lowercase" style={{ background: GHUMI.cream, color: GHUMI.cobalt }}>{nice(form.date, { day: 'numeric', month: 'short' })}{form.endDate > form.date ? `–${nice(form.endDate, { day: 'numeric', month: 'short' })}` : ''}{form.city ? ` · from ${form.city}` : ''}</span>}
            </div>
            <div className="mt-3 aspect-video overflow-hidden rounded-2xl border-4" style={{ borderColor: GHUMI.cream, background: 'rgba(255,255,255,0.12)' }}>
                {cover ? <img src={sizedImage(cover, 640)} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-[12px] font-semibold opacity-70">The first photo shows here</span>}
            </div>
            <p className="mt-3 font-heading text-[28px] font-extrabold lowercase leading-[0.95] tracking-[-0.04em]" style={{ color: GHUMI.lime }}>{form.title || 'trip name'}</p>
            <p className="mt-1.5 line-clamp-3 text-[13px] leading-snug opacity-90">{form.description || 'A line or two about the trip.'}</p>
            {form.included.filter(i => i.title).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                    {form.included.filter(i => i.title).slice(0, 6).map(i => <span key={i.id} className="rounded-full border-2 px-2.5 py-0.5 text-[11px] font-bold lowercase" style={{ borderColor: GHUMI.cream }}>{i.title}</span>)}
                </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[[days ? `${days} days` : '—', 'length'], [prices.length ? inr(Math.min(...prices)) : '—', 'per person'], [holds.length ? inr(Math.min(...holds)) : '—', 'book with']].map(([v, k]) => (
                    <div key={k} className="rounded-xl px-1 py-2" style={{ background: 'rgba(255,255,255,0.12)' }}>
                        <p className="text-[15px] font-black tabular-nums">{v}</p>
                        <p className="text-[10px] font-bold lowercase opacity-80">{k}</p>
                    </div>
                ))}
            </div>
        </div>
    );
};

const TripBuilder = ({ event, departures: otherDates = [], onSave, onDone, onCancel }) => {
    const addToast = useStore(s => s.addToast);
    const editing = Boolean(event?.id);
    // A draft was saved with bookings forced off; that isn't the team's choice, so it starts unticked.
    const [form, setForm] = useState(() => (event ? { ...fromEvent(event), ...(event.draft ? { salesPaused: false, listed: true, showOnSite: true, showInApp: true } : {}) } : EMPTY_SALE('trip')));
    const [skipped, setSkipped] = useState(() => new Set());
    const [formatOpen, setFormatOpen] = useState(false);
    const [formatText, setFormatText] = useState('');
    const [formatResult, setFormatResult] = useState(null);
    const [step, setStep] = useState('trip');
    const [uploading, setUploading] = useState('');
    const [saving, setSaving] = useState(false);
    const [showAll, setShowAll] = useState(false);
    const [openTier, setOpenTier] = useState(null);
    // The trip's other dates (cohorts): each is booked on its own, with its own spots. [{ id?, date }]
    const [dates, setDates] = useState(() => otherDates.map(d => ({ key: newRowId('dep'), id: d.id || '', date: d.date })));
    const topRef = useRef(null);

    useEffect(() => { topRef.current?.scrollIntoView({ block: 'start' }); }, [step]);

    const set = (patch) => setForm(f => ({ ...f, ...patch }));
    const setInfo = (patch) => setForm(f => ({ ...f, info: { ...f.info, ...patch } }));
    const setList = (key, fn) => setForm(f => ({ ...f, [key]: fn(f[key]) }));
    const patchRow = (key, i, patch) => setList(key, l => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    const move = (key, i, d) => setList(key, (list) => {
        const j = i + d;
        if (j < 0 || j >= list.length) return list;
        const next = [...list];
        [next[i], next[j]] = [next[j], next[i]];
        return next;
    });

    const problems = useMemo(() => saleProblems(form).map(p => ({ ...p, step: stepOfProblem(p) })), [form]);
    // Not blocking, but worth doing before it's shared.
    const nudges = useMemo(() => [
        !form.carousel.length && ['photos', 'Add photos: the trip page opens with them.'],
        !form.included.some(i => i.title) && ['included', 'Say what’s included.'],
        !form.itinerary.some(d => d.title) && ['plan', 'Add the day-by-day plan.'],
        !form.balanceDueDate && ['before', 'Set the date traveller details (and any balance) are due by.'],
        !form.venueAddress.trim() && ['before', 'Add the pickup point.'],
        !form.ticketingRules.trim() && ['before', 'Add the cancellation terms.'],
        form.tiers.every(t => !t.capacity) && !form.ticketCapacity && ['packages', 'Set how many spots there are, or the trip can overbook.'],
    ].filter(Boolean), [form]);
    const stepState = (id) => (problems.some(p => p.step === id) ? (skipped.has(id) ? 'skipped' : 'fix') : nudges.some(n => n[0] === id) ? (skipped.has(id) ? 'skipped' : 'todo') : 'done');
    // Everything a bookable trip needs is in (a name is needed even for a draft).
    const complete = problems.length === 0;
    const skip = () => { setSkipped(s => new Set(s).add(step)); setStep(STEPS[Math.min(STEPS.length - 1, at + 1)][0]); };

    // Fill the steps from a pasted trip format. Only what the text gave is changed.
    const fillFromFormat = () => {
        const out = parseTripFormat(formatText);
        if (!out.read.length) { setFormatResult({ ...out, nothing: true }); return; }
        const { packages, info, ...rest } = out.patch;
        setForm(f => ({
            ...f, ...rest,
            ...(info ? { info: { ...f.info, ...info } } : {}),
            ...(packages ? { tiers: packages.map(p => ({ ...blankTier(p.name), price: p.price, bookingAmount: p.bookingAmount, capacity: p.capacity, description: p.description })) } : {}),
        }));
        if (out.dates.length) setDates(out.dates.map(d => ({ key: newRowId('dep'), id: '', date: d })));
        setSkipped(new Set());
        setFormatResult(out);
    };
    const copyText = async (text, what) => {
        try { await navigator.clipboard.writeText(text); addToast(`${what} copied.`, 'success'); } catch { addToast('Couldn’t copy. Use Download instead.', 'warning'); }
    };
    const downloadFormat = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([`${TRIP_FORMAT}\n\n--- AN EXAMPLE, FILLED IN ---\n\n${TRIP_FORMAT_EXAMPLE}`], { type: 'text/plain;charset=utf-8' }));
        a.download = 'ghumi-ghumi-trip-format.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    const at = STEPS.findIndex(s => s[0] === step);

    const upload = async (file, key, apply) => {
        if (!file?.type?.startsWith('image/')) { addToast('Pick an image file, like a JPG or PNG.', 'warning'); return; }
        setUploading(key);
        try {
            const url = await useStore.getState().uploadFile(file);
            if (!url) throw new Error('No URL');
            apply(url);
        } catch (err) {
            console.error(err);
            addToast('Check your connection and try again.', 'error', { title: 'Photo not uploaded' });
        } finally {
            setUploading('');
        }
    };
    const addPhotos = async (files) => {
        const images = Array.from(files || []).filter(f => f?.type?.startsWith('image/'));
        const room = MAX_CAROUSEL - form.carousel.length;
        if (!images.length) { addToast('Pick image files, like JPG or PNG.', 'warning'); return; }
        if (room <= 0) { addToast(`A trip can have up to ${MAX_CAROUSEL} photos. Remove one first.`, 'warning'); return; }
        if (images.length > room) addToast(`Only the first ${room} were added: a trip can have up to ${MAX_CAROUSEL} photos.`, 'warning');
        let failed = 0;
        for (const [i, file] of images.slice(0, room).entries()) {
            setUploading(`photo ${i + 1} of ${Math.min(images.length, room)}`);
            try {
                const url = await useStore.getState().uploadFile(file);
                if (!url) throw new Error('No URL');
                setForm(f => ({ ...f, carousel: [...f.carousel, url].slice(0, MAX_CAROUSEL) }));
            } catch (err) { console.error(err); failed += 1; }
        }
        setUploading('');
        if (failed) addToast('Check your connection and add them again.', 'error', { title: `${failed} ${failed === 1 ? 'photo' : 'photos'} not uploaded` });
    };

    // A row per day of the trip, keeping what's already written.
    const makeDays = () => {
        const n = Math.min(MAX_ITINERARY_DAYS, tripLength(form));
        if (!n) { addToast('Add the trip’s start and back dates first (step 1).', 'warning'); return; }
        setList('itinerary', l => Array.from({ length: Math.max(n, l.length) }, (_, i) => l[i] || { id: newRowId('day'), title: '', text: '', image: '' }));
    };
    const toggleIncluded = (title) => setList('included', l => (l.some(x => x.title.toLowerCase() === title.toLowerCase())
        ? l.filter(x => x.title.toLowerCase() !== title.toLowerCase())
        : [...l, { id: newRowId('inc'), title, text: '' }]));

    const save = async () => {
        if (saving) return;
        if (!form.title.trim()) { setShowAll(true); setStep('trip'); addToast('Give the trip a name first. Everything else can wait.', 'warning'); return; }
        // Things still missing: it's kept as a draft (hidden and not bookable) to finish later.
        const draft = !complete;
        setSaving(true);
        try {
            const others = dates.filter(d => d.date && d.date !== form.date).map(d => ({ id: d.id, date: d.date }));
            const id = await onSave(toPayload(form), event?.id || null, form.date ? others : undefined, { draft });
            if (draft) addToast('Saved as a draft. It’s hidden and can’t be booked until the rest is filled in.', 'success', { title: 'Draft saved' });
            else addToast(editing ? 'Trip saved.' : (form.listed ? 'The trip is live in the app’s Explore.' : 'The trip is live. Only people with the link can book.'), 'success', editing ? undefined : { title: 'Trip created' });
            onDone(id, { created: !editing });
        } catch (err) {
            console.error(err);
            addToast(err?.message && err.message !== 'not saved' ? err.message : 'Check your connection and try again.', 'error', { title: 'Couldn’t save the trip' });
        } finally {
            setSaving(false);
        }
    };

    // '0' is off. Blank stays on, so the box doesn't vanish while the amount is being retyped (it saves as no fee).
    const feeOn = String(form.platformFeePerPerson) !== '0';
    const feeLater = form.platformFeeWhen === 'balance';
    const days = tripLength(form);
    const dueQuick = form.date ? [3, 5, 7, 10].map(n => [n, iso(addDays(form.date, -n))]).filter(([, d]) => d > iso(new Date())) : [];
    const stepProblems = problems.filter(p => p.step === step);

    return (
        <div ref={topRef} className="scroll-mt-24 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" className="-ml-2 h-10" onClick={onCancel} disabled={saving}><ArrowLeft size={15} /> {editing ? 'Back to the trip' : 'All trips'}</Button>
                <p className="ml-auto text-[13px] font-semibold text-gray-500">{editing ? (event.draft ? 'Draft' : 'Editing') : 'New trip'} · step {at + 1} of {STEPS.length}</p>
                <Button variant="secondary" className="h-10" onClick={() => { setFormatResult(null); setFormatOpen(true); }}><ClipboardPaste size={14} /> Fill from a format</Button>
            </div>

            {/* The steps, in the order the brochure reads. A tick: done. A dot: something to add. Red: something to fix. */}
            <nav aria-label="Trip builder steps" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                <ol className="flex min-w-max gap-2">
                    {STEPS.map(([id, label], i) => {
                        const on = id === step;
                        const state = stepState(id);
                        return (
                            <li key={id}>
                                <button type="button" onClick={() => setStep(id)} aria-current={on ? 'step' : undefined}
                                    className={cn('flex h-12 items-center gap-2 rounded-2xl border-2 pl-2 pr-3.5 text-[13.5px] font-bold lowercase transition-colors', on ? 'border-transparent text-white' : 'border-black/[0.08] text-gray-600 hover:border-black/20 dark:border-white/10 dark:text-zinc-300 dark:hover:border-white/25')}
                                    style={on ? { background: GHUMI.cobalt } : undefined}>
                                    <span className="flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-black"
                                        title={state === 'skipped' ? 'Skipped for now' : undefined}
                                        style={state === 'done' && id !== 'review' ? { background: GHUMI.lime, color: GHUMI.ink } : state === 'fix' && showAll ? { background: '#ef4444', color: '#fff' } : { background: on ? 'rgba(255,255,255,0.2)' : 'rgba(127,127,127,0.18)' }}>
                                        {state === 'done' && id !== 'review' ? <Check size={14} strokeWidth={3} /> : state === 'skipped' ? '–' : i + 1}
                                    </span>
                                    {label}
                                </button>
                            </li>
                        );
                    })}
                </ol>
            </nav>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="min-w-0 space-y-4">
                    {showAll && stepProblems.length > 0 && (
                        <ul className="space-y-1 rounded-2xl bg-red-500/[0.08] px-4 py-3 text-[13.5px] font-semibold text-red-700 dark:text-red-300" role="alert">
                            {stepProblems.map((p, i) => <li key={i} className="flex gap-2"><CircleAlert size={16} className="mt-0.5 shrink-0" /> {p.message}</li>)}
                        </ul>
                    )}

                    {step === 'trip' && (
                        <Block title="the trip" hint="The cover of the brochure: what it’s called, where it goes and when.">
                            <F label="Trip name">
                                <input className={cn(fieldCls, 'h-14 text-[19px] font-extrabold')} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Manali × Kasol" />
                            </F>
                            <F label="The one-liner" hint="Shown under the name and on the trip page">
                                <textarea className={cn(areaCls, 'min-h-[88px]')} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="4 days of snow, adventures and bonfire nights, straight from Delhi. Bring the gang or make a new one." />
                            </F>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <F label="Leaves from"><input className={fieldCls} value={form.city} onChange={(e) => set({ city: e.target.value })} placeholder="Delhi" /></F>
                                <F label="Going to"><input className={fieldCls} value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder="Manali and Kasol" /></F>
                                <F label="Leaves on"><ThemedDate className={fieldCls} type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} /></F>
                                <F label="Back on" hint={days ? `${days} days · ${days - 1} ${days === 2 ? 'night' : 'nights'}` : undefined}><ThemedDate className={fieldCls} type="date" min={form.date || undefined} value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} /></F>
                            </div>
                            <div className="space-y-2 rounded-2xl border border-black/[0.07] p-3 dark:border-white/[0.08]">
                                <Label hint="Running the same trip again? Add each date it leaves on. Travellers pick one; every date has its own spots, bookings and due date.">More dates for this trip <span className="font-medium text-gray-500">(optional)</span></Label>
                                {dates.map((d, i) => (
                                    <div key={d.key} className="flex items-center gap-2">
                                        <ThemedDate className={cn(fieldCls, 'w-auto')} type="date" value={d.date} aria-label={`Extra date ${i + 1}`} onChange={(e) => setDates(l => l.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
                                        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-gray-600 dark:text-zinc-300">{d.date && days ? `${nice(d.date)} – ${nice(iso(addDays(d.date, days - 1)))}` : d.date ? nice(d.date) : 'Pick the day it leaves'}</span>
                                        <Mini label="Remove this date" onClick={() => setDates(l => l.filter((_, j) => j !== i))} danger><Trash2 size={15} /></Mini>
                                    </div>
                                ))}
                                <Button variant="secondary" className="h-10" onClick={() => setDates(l => [...l, { key: newRowId('dep'), id: '', date: '' }])} disabled={!form.date || dates.length >= 24}><Plus size={14} /> Add a date</Button>
                                {!form.date && <p className="text-[12px] text-gray-500">Add the first date above, then more here.</p>}
                                {dates.some(d => d.id) && <p className="text-[12px] text-gray-500">Removing a date that has bookings keeps it (with bookings paused) so you can sort those out first.</p>}
                            </div>
                            <div className="space-y-2">
                                <Label hint="A photo for each place the trip goes to. Travellers see them as cards.">Places you’ll go <span className="font-medium text-gray-500">(optional)</span></Label>
                                <div className="flex flex-wrap gap-3">
                                    {form.places.map((p, i) => (
                                        <div key={p.id} className="w-36 space-y-1.5">
                                            <PhotoDrop url={p.image} uploading={uploading === `place-${p.id}`} label={`Photo of ${p.name || 'the place'}`} hint="Photo of the place" className="aspect-[4/5] w-full"
                                                onFile={(f) => upload(f, `place-${p.id}`, (url) => setList('places', l => l.map(x => (x.id === p.id ? { ...x, image: url } : x))))} />
                                            <div className="flex items-center gap-1">
                                                <input className={cn(fieldCls, 'h-10 min-w-0 flex-1 px-2.5 text-[13px]')} value={p.name} maxLength={40} onChange={(e) => patchRow('places', i, { name: e.target.value })} placeholder={['Manali', 'Kasol'][i] || 'Place'} aria-label="Place name" />
                                                <Mini label="Remove place" onClick={() => setList('places', l => l.filter((_, j) => j !== i))} danger><Trash2 size={14} /></Mini>
                                            </div>
                                        </div>
                                    ))}
                                    {form.places.length < 8 && (
                                        <button type="button" onClick={() => setList('places', l => [...l, { id: newRowId('place'), name: '', image: '' }])}
                                            className="flex aspect-[4/5] w-36 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed text-[13px] font-extrabold lowercase" style={{ borderColor: GHUMI.cobalt, color: GHUMI.cobalt }}>
                                            <Plus size={20} /> add a place
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div>
                                <Label>What kind of trip</Label>
                                <div className="flex flex-wrap gap-2">{KINDS.map(k => <Chip key={k} on={form.category === k} onClick={() => set({ category: k })}>{k}</Chip>)}</div>
                            </div>
                            <div>
                                <Label hint="A girls’ trip? Choose Women only: every traveller on a booking is then a woman, and checkout won’t take anyone else.">Who can book</Label>
                                <div className="flex flex-wrap gap-2">{ONLY_GENDERS.map(g => <Chip key={g.value || 'all'} on={(form.onlyGender || '') === g.value} onClick={() => set({ onlyGender: g.value })}>{g.label}</Chip>)}</div>
                            </div>
                        </Block>
                    )}

                    {step === 'photos' && (
                        <Block title="photos" hint="Two kinds: one cover photo, and the slides travellers swipe through.">
                            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-start">
                                <div>
                                    <Label hint="16:9, like event banners (1920 × 1080). The big photo at the top of the trip page, on its card in Explore and on shared links. Blank: the first slide.">Cover photo (16:9)</Label>
                                    <div className="relative">
                                        <PhotoDrop url={form.image} uploading={uploading === 'cover'} label="Cover photo" hint="Add the 16:9 cover" className="aspect-video w-full"
                                            onFile={(f) => upload(f, 'cover', (url) => set({ image: url }))} />
                                        {form.image && <Mini label="Remove cover photo" onClick={() => set({ image: '' })} danger><Trash2 size={15} /></Mini>}
                                    </div>
                                </div>
                                <p className="rounded-2xl px-4 py-3 text-[13px] leading-snug" style={{ background: 'rgba(61,59,243,0.08)' }}>
                                    <b>Slides</b> show under the cover, one at a time, like an Instagram post. Your brochure pages work as they are: portrait 4:5 (1080 × 1350). Up to {MAX_CAROUSEL}.
                                </p>
                            </div>
                            <Label>Slides</Label>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
                                onPaste={(e) => { const files = Array.from(e.clipboardData?.items || []).filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile()); if (files.length) { e.preventDefault(); addPhotos(files); } }}>
                                {form.carousel.map((url, i) => (
                                    <div key={url} className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
                                        <div className="relative aspect-[4/5]">
                                            <img src={sizedImage(url, 480)} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                                            <span className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-extrabold" style={{ background: i === 0 ? GHUMI.lime : 'rgba(0,0,0,0.65)', color: i === 0 ? GHUMI.ink : '#fff' }}>{i === 0 ? '1 · cover' : i + 1}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <Mini label="Move earlier" onClick={() => move('carousel', i, -1)} disabled={i === 0}><ArrowLeft size={15} /></Mini>
                                            <Mini label="Move later" onClick={() => move('carousel', i, 1)} disabled={i === form.carousel.length - 1}><ArrowRight size={15} /></Mini>
                                            <Mini label={`Remove photo ${i + 1}`} onClick={() => setList('carousel', l => l.filter((_, j) => j !== i))} danger><Trash2 size={15} /></Mini>
                                        </div>
                                    </div>
                                ))}
                                {form.carousel.length < MAX_CAROUSEL && (
                                    <label className="relative flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-3 text-center" style={{ borderColor: GHUMI.cobalt, color: GHUMI.cobalt }}>
                                        <Images size={24} />
                                        <span className="text-[14px] font-extrabold lowercase">{uploading.startsWith('photo') ? `uploading ${uploading}…` : form.carousel.length ? 'add more' : 'add photos'}</span>
                                        {!uploading && <span className="text-[11.5px] font-semibold opacity-80">Pick several at once, or paste</span>}
                                        <input type="file" accept="image/*" multiple disabled={Boolean(uploading)} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const files = Array.from(e.target.files || []); e.target.value = ''; addPhotos(files); }} />
                                    </label>
                                )}
                            </div>
                        </Block>
                    )}

                    {step === 'included' && (
                        <Block title="what’s included" hint="What every traveller gets, whichever package they pick. Tap to add, then say a little about each.">
                            <div className="flex flex-wrap gap-2">
                                {INCLUDED_IDEAS.map(idea => <Chip key={idea} on={form.included.some(x => x.title.toLowerCase() === idea.toLowerCase())} onClick={() => toggleIncluded(idea)}>{idea}</Chip>)}
                                <Chip on={false} onClick={() => setList('included', l => [...l, { id: newRowId('inc'), title: '', text: '' }])}><Plus size={13} className="mr-1 inline" />something else</Chip>
                            </div>
                            {form.included.map((it, i) => (
                                <div key={it.id} className="flex items-start gap-2 rounded-2xl border border-black/[0.07] p-3 dark:border-white/[0.08]">
                                    <span className="mt-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ background: GHUMI.lime, color: GHUMI.ink }}><Check size={14} strokeWidth={3} /></span>
                                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[180px_minmax(0,1fr)]">
                                        <input className={fieldCls} value={it.title} maxLength={40} onChange={(e) => patchRow('included', i, { title: e.target.value })} placeholder="Travel" aria-label="What’s included" />
                                        <input className={fieldCls} value={it.text} maxLength={160} onChange={(e) => patchRow('included', i, { text: e.target.value })} placeholder="Delhi → Manali → Kasol → Delhi, all rides covered" aria-label="A line about it" />
                                    </div>
                                    <Mini label="Move up" onClick={() => move('included', i, -1)} disabled={i === 0}><ArrowUp size={15} /></Mini>
                                    <Mini label="Remove" onClick={() => setList('included', l => l.filter((_, j) => j !== i))} danger><Trash2 size={15} /></Mini>
                                </div>
                            ))}
                            <F label="Not included" optional hint="One per line. Being clear here saves questions later.">
                                <textarea className={cn(areaCls, 'min-h-[96px]')} value={form.notIncluded} onChange={(e) => set({ notIncluded: e.target.value })} placeholder={'Lunch on travel days\nPersonal shopping\nAnything not listed above'} />
                            </F>
                        </Block>
                    )}

                    {step === 'plan' && (
                        <Block title="the plan" hint="Day by day. Day 1 is the day the trip leaves."
                            action={<Button variant="secondary" className="h-10 shrink-0" onClick={makeDays}><Sparkles size={14} /> {days ? `Make ${days} days` : 'Make the days'}</Button>}>
                            {form.itinerary.length === 0 && <p className="rounded-2xl border border-dashed border-black/15 px-4 py-6 text-center text-[14px] text-gray-500 dark:border-white/15">No days yet. Press “{days ? `Make ${days} days` : 'Make the days'}” to get a row for each date, or add them one by one.</p>}
                            {form.itinerary.map((d, i) => (
                                <div key={d.id} className="flex items-start gap-3 rounded-2xl border border-black/[0.07] p-3 dark:border-white/[0.08]">
                                    <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full font-heading leading-none" style={{ background: i === form.itinerary.length - 1 && form.itinerary.length > 1 ? GHUMI.bubblegum : GHUMI.lime, color: GHUMI.ink }}>
                                        <span className="text-[10px] font-extrabold lowercase">day</span>
                                        <span className="text-[19px] font-black tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                                    </span>
                                    <div className="min-w-0 flex-1 space-y-2">
                                        {form.date && <p className="text-[12px] font-bold lowercase text-gray-500">{nice(iso(addDays(form.date, i)))}</p>}
                                        <input className={cn(fieldCls, 'font-extrabold')} value={d.title} maxLength={80} onChange={(e) => patchRow('itinerary', i, { title: e.target.value })} placeholder={['Delhi → the hills', 'Hello, Manali', 'Adventure day', 'Kasol → home'][i] || 'What the day is'} aria-label={`Day ${i + 1} title`} />
                                        <textarea className={areaCls} rows={2} maxLength={400} value={d.text} onChange={(e) => patchRow('itinerary', i, { text: e.target.value })} placeholder="Evening departure from Delhi. Overnight ride up into the mountains, playlist on." aria-label={`Day ${i + 1} details`} />
                                    </div>
                                    <PhotoDrop url={d.image} uploading={uploading === `day-${d.id}`} label={`Photo for day ${i + 1}`} className="h-20 w-24 shrink-0 max-sm:hidden"
                                        onFile={(f) => upload(f, `day-${d.id}`, (url) => setList('itinerary', l => l.map(x => (x.id === d.id ? { ...x, image: url } : x))))} />
                                    <div className="flex shrink-0 flex-col">
                                        <Mini label="Move up" onClick={() => move('itinerary', i, -1)} disabled={i === 0}><ArrowUp size={15} /></Mini>
                                        <Mini label="Move down" onClick={() => move('itinerary', i, 1)} disabled={i === form.itinerary.length - 1}><ArrowDown size={15} /></Mini>
                                        <Mini label={`Remove day ${i + 1}`} onClick={() => setList('itinerary', l => l.filter((_, j) => j !== i))} danger><Trash2 size={15} /></Mini>
                                    </div>
                                </div>
                            ))}
                            {form.itinerary.length < MAX_ITINERARY_DAYS && <Button variant="secondary" className="h-11" onClick={() => setList('itinerary', l => [...l, { id: newRowId('day'), title: '', text: '', image: '' }])}><Plus size={14} /> Add a day</Button>}
                            {days > 0 && form.itinerary.length > 0 && form.itinerary.length !== days && <p className="text-[12.5px] font-semibold text-amber-700 dark:text-amber-400">The trip runs {days} days but the plan has {form.itinerary.length}.</p>}
                        </Block>
                    )}

                    {step === 'packages' && (
                        <Block title="packages" hint="The ways to book: usually by how the room is shared. Prices are per person."
                            action={<Button variant="secondary" className="h-10 shrink-0" onClick={() => setList('tiers', l => [...l, blankTier('')])}><Plus size={14} /> Add package</Button>}>
                            {form.tiers.map((t, i) => {
                                const more = openTier === t.id;
                                return (
                                    <div key={t.id} className={cn('rounded-2xl border-2 p-3 sm:p-4', t.hidden ? 'border-dashed border-black/15 opacity-70 dark:border-white/15' : 'border-black/[0.08] dark:border-white/[0.1]')}>
                                        {/* One grid of four columns for both rows, so every edge lines up. */}
                                        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
                                            <F label="Package" className="col-span-2"><input className={cn(fieldCls, 'font-extrabold')} value={t.name} onChange={(e) => patchRow('tiers', i, { name: e.target.value })} placeholder={['Triple sharing', 'Double sharing', 'Couple room'][i] || 'Package name'} /></F>
                                            <F label="Price per person (₹)"><input className={fieldCls} type="number" inputMode="decimal" min="0" value={t.price} onChange={(e) => patchRow('tiers', i, { price: e.target.value })} placeholder="9999" /></F>
                                            <F label="Spots"><input className={fieldCls} type="number" inputMode="numeric" min="0" value={t.capacity} onChange={(e) => patchRow('tiers', i, { capacity: e.target.value })} placeholder="12" /></F>
                                            <F label="What’s different about it" optional className="col-span-2"><input className={fieldCls} value={t.description} maxLength={300} onChange={(e) => patchRow('tiers', i, { description: e.target.value })} placeholder="Three to a room" /></F>
                                            <F label="Pay now to book (₹)" className="col-span-2" hint={Number(t.bookingAmount) > 0 && Number(t.price) > Number(t.bookingAmount) ? feeOn && feeLater ? `Then ${inr(Number(t.price) - Number(t.bookingAmount))} and the platform fee by the due date` : `${feeOn ? 'Plus the platform fee. ' : ''}Then ${inr(Number(t.price) - Number(t.bookingAmount))} by the due date` : 'Blank: the full price up front'}>
                                                <input className={fieldCls} type="number" inputMode="decimal" min="0" value={t.bookingAmount} onChange={(e) => patchRow('tiers', i, { bookingAmount: e.target.value })} placeholder="2000" />
                                            </F>
                                        </div>
                                        <div className="mt-2 flex items-center justify-between gap-2">
                                            <button type="button" onClick={() => setOpenTier(more ? null : t.id)} className="flex h-10 items-center gap-1 text-[13px] font-bold text-gray-600 dark:text-zinc-300">More <ChevronDown size={15} className={cn('transition-transform', more && 'rotate-180')} /></button>
                                            <div className="flex">
                                                <Mini label="Move up" onClick={() => move('tiers', i, -1)} disabled={i === 0}><ArrowUp size={15} /></Mini>
                                                <Mini label="Move down" onClick={() => move('tiers', i, 1)} disabled={i === form.tiers.length - 1}><ArrowDown size={15} /></Mini>
                                                <Mini label="Remove package" onClick={() => setList('tiers', l => l.filter((_, j) => j !== i))} disabled={form.tiers.length === 1} danger><Trash2 size={15} /></Mini>
                                            </div>
                                        </div>
                                        {more && (
                                            <div className="mt-1 grid gap-3 rounded-xl bg-black/[0.03] p-3 dark:bg-white/[0.03] sm:grid-cols-3">
                                                <F label="Was (₹)" optional hint="Shown struck through"><input className={fieldCls} type="number" min="0" value={t.originalPrice} onChange={(e) => patchRow('tiers', i, { originalPrice: e.target.value })} /></F>
                                                <F label="Tag" optional>
                                                    <ThemedSelect className={fieldCls} value={t.badge} onChange={(e) => patchRow('tiers', i, { badge: e.target.value })}>{TIER_BADGES.map(b => <option key={b} value={b}>{b || 'None'}</option>)}</ThemedSelect>
                                                </F>
                                                <F label="People per booking" hint="2 if the price is for a couple"><input className={fieldCls} type="number" min="1" max="20" value={t.admits} onChange={(e) => patchRow('tiers', i, { admits: e.target.value })} /></F>
                                                <F label="Extras only in this package" optional hint="One per line" className="sm:col-span-2">
                                                    <textarea className={areaCls} rows={2} value={t.includes} onChange={(e) => patchRow('tiers', i, { includes: e.target.value })} placeholder={'Private room\nRoom heater'} />
                                                </F>
                                                <label className="flex items-center gap-2 self-end pb-3 text-[13px] font-semibold">
                                                    <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={t.hidden} onChange={(e) => patchRow('tiers', i, { hidden: e.target.checked })} /> Hide this package
                                                </label>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            <div>
                                <F label="Total spots on the trip" optional hint="Across every package. The trip shows as full when these are gone.">
                                    <input className={fieldCls} type="number" inputMode="numeric" min="0" value={form.ticketCapacity} onChange={(e) => set({ ticketCapacity: e.target.value })} placeholder="No limit" />
                                </F>
                            </div>
                            {/* Off, or on with one of the two payments. Turning it on starts at the usual fee. */}
                            <div className="space-y-3 border-t border-black/[0.07] pt-4 dark:border-white/[0.08]">
                                <Label>Platform fee</Label>
                                <div className="flex flex-wrap gap-2">
                                    <Chip on={!feeOn} onClick={() => set({ platformFeePerPerson: '0' })}>No fee</Chip>
                                    <Chip on={feeOn && !feeLater} onClick={() => set({ platformFeeWhen: 'booking', ...(feeOn ? {} : { platformFeePerPerson: String(TRIP_PLATFORM_FEE) }) })}>With the first payment</Chip>
                                    <Chip on={feeOn && feeLater} onClick={() => set({ platformFeeWhen: 'balance', ...(feeOn ? {} : { platformFeePerPerson: String(TRIP_PLATFORM_FEE) }) })}>With the final payment</Chip>
                                </div>
                                {feeOn && (
                                    <F label="Fee per person (₹)" hint={Number(form.platformFeePerPerson) > 0 ? undefined : 'Blank saves as no fee'} className="sm:max-w-xs">
                                        <input className={fieldCls} type="number" inputMode="decimal" min="0" max={MAX_PLATFORM_FEE} value={form.platformFeePerPerson} onChange={(e) => set({ platformFeePerPerson: e.target.value })} />
                                    </F>
                                )}
                                <p className="text-[12.5px] text-gray-500 dark:text-zinc-400">
                                    {!feeOn ? 'Travellers pay the package price and nothing else.'
                                        : `Charged once per person. ${feeLater ? 'It’s added to the balance; anyone paying in full pays it then.' : 'It’s added to the amount paid when booking; the balance has no fee.'}`} New bookings only, on every date of this trip.
                                </p>
                            </div>
                        </Block>
                    )}

                    {step === 'before' && (
                        <>
                            <Block title="pickup and timings" hint="Where everyone meets, and when.">
                                <F label="Pickup point"><input className={fieldCls} value={form.venueAddress} onChange={(e) => set({ venueAddress: e.target.value })} placeholder="Kashmere Gate ISBT, gate 3" /></F>
                                <div className="grid gap-4 sm:grid-cols-3">
                                    <F label="Report by" optional><ThemedDate className={fieldCls} type="time" value={form.doorsOpen} onChange={(e) => set({ doorsOpen: e.target.value })} /></F>
                                    <F label="Leaves at" optional><ThemedDate className={fieldCls} type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} /></F>
                                    <F label="Google Maps link" optional><input className={fieldCls} type="url" inputMode="url" value={form.locationUrl} onChange={(e) => set({ locationUrl: e.target.value })} placeholder="https://maps.app.goo.gl/…" /></F>
                                </div>
                            </Block>
                            <Block title="the due date" hint="By the end of this day every booking has to add each traveller’s ID and an emergency contact, and pay any balance. After it, bookings show as Overdue for you to chase or cancel.">
                                <div className="flex flex-wrap items-center gap-2">
                                    <ThemedDate className={cn(fieldCls, 'w-auto')} type="date" max={form.date || undefined} value={form.balanceDueDate} onChange={(e) => set({ balanceDueDate: e.target.value })} aria-label="Due date" />
                                    {dueQuick.map(([n, d]) => <Chip key={n} on={form.balanceDueDate === d} onClick={() => set({ balanceDueDate: d })}>{n} days before</Chip>)}
                                </div>
                                {form.balanceDueDate && <p className="text-[13px] font-semibold text-gray-600 dark:text-zinc-300">Due by {nice(form.balanceDueDate, { weekday: 'long', day: 'numeric', month: 'long' })}. Reminders go out 7, 3 and 1 days before, and on the day.</p>}
                            </Block>
                            <Block title="good to know" hint="What travellers should know and carry.">
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <F label="Age limit" optional>
                                        <ThemedSelect className={fieldCls} value={form.info.ageLimit} onChange={(e) => setInfo({ ageLimit: e.target.value })}>{AGE_LIMITS.map(a => <option key={a} value={a}>{a || 'Not set'}</option>)}</ThemedSelect>
                                    </F>
                                    <F label="Bookings close" optional hint="Blank: the day the trip leaves"><ThemedDate className={fieldCls} type="datetime-local" value={form.salesEnd} onChange={(e) => set({ salesEnd: e.target.value })} /></F>
                                </div>
                                <F label="Things to carry and know" optional hint="One per line">
                                    <textarea className={cn(areaCls, 'min-h-[110px]')} value={form.thingsToKnow} onChange={(e) => set({ thingsToKnow: e.target.value })} placeholder={'A government photo ID\nWarm layers, gloves and a cap\nOne backpack per person'} />
                                </F>
                                <F label="Cancellation and terms" optional hint="One per line. Travellers agree to these before paying.">
                                    <textarea className={cn(areaCls, 'min-h-[110px]')} value={form.ticketingRules} onChange={(e) => set({ ticketingRules: e.target.value })} placeholder={'The booking amount is not refundable\nCancel 7 days before for a refund of the balance\nThe plan can change with the weather'} />
                                </F>
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between"><Label>Questions people ask</Label><Button variant="secondary" size="sm" className="h-10" onClick={() => setList('faqs', l => [...l, { id: newRowId('faq'), q: '', a: '' }])}><Plus size={14} /> Add</Button></div>
                                    {form.faqs.map((f, i) => (
                                        <div key={f.id} className="flex items-start gap-2 rounded-2xl border border-black/[0.07] p-3 dark:border-white/[0.08]">
                                            <div className="min-w-0 flex-1 space-y-2">
                                                <input className={fieldCls} value={f.q} onChange={(e) => patchRow('faqs', i, { q: e.target.value })} placeholder="Can I come alone?" aria-label="Question" />
                                                <textarea className={areaCls} rows={2} value={f.a} onChange={(e) => patchRow('faqs', i, { a: e.target.value })} placeholder="Yes. Most people do, and leave with a gang." aria-label="Answer" />
                                            </div>
                                            <Mini label="Remove question" onClick={() => setList('faqs', l => l.filter((_, j) => j !== i))} danger><Trash2 size={15} /></Mini>
                                        </div>
                                    ))}
                                </div>
                            </Block>
                        </>
                    )}

                    {step === 'review' && (
                        <>
                            <Block title="review" hint={problems.length ? 'These are needed before anyone can book. Until then it saves as a draft: hidden and not bookable.' : nudges.length ? 'You can save now. These would make the trip better:' : 'Everything’s in. Save when you’re ready.'}>
                                {problems.length === 0 && nudges.length === 0 && <p className="flex items-center gap-2 rounded-2xl px-4 py-3 text-[14px] font-bold" style={{ background: GHUMI.lime, color: GHUMI.ink }}><Check size={17} strokeWidth={3} /> The trip is complete.</p>}
                                <ul className="space-y-2">
                                    {problems.map((p, i) => (
                                        <li key={`p${i}`}><button type="button" onClick={() => { setShowAll(true); setStep(p.step); }} className="flex w-full items-center gap-3 rounded-2xl bg-red-500/[0.08] px-4 py-3 text-left text-[14px] font-bold text-red-700 dark:text-red-300"><CircleAlert size={17} className="shrink-0" /><span className="flex-1">{p.message}</span><ArrowRight size={15} /></button></li>
                                    ))}
                                    {nudges.map(([s, text]) => (
                                        <li key={text}><button type="button" onClick={() => setStep(s)} className="flex w-full items-center gap-3 rounded-2xl border border-black/[0.08] px-4 py-3 text-left text-[14px] font-semibold dark:border-white/[0.1]"><span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" /><span className="flex-1">{text}</span><ArrowRight size={15} className="text-gray-400" /></button></li>
                                    ))}
                                </ul>
                            </Block>
                            <Block title="who can find it">
                                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Who can find it">
                                    {[[true, 'In Explore', 'Listed under Trips in the app. Anyone can find it and book.'], [false, 'Link only', 'Not listed anywhere. Only people you send the link to can book.']].map(([val, name, hint]) => {
                                        const on = form.listed === val;
                                        return (
                                            <button key={name} type="button" role="radio" aria-checked={on} onClick={() => set(val ? { listed: true, showOnSite: true, showInApp: true } : { listed: false })}
                                                className={cn('rounded-2xl border-2 px-4 py-3 text-left transition-colors', on ? 'border-transparent text-white' : 'border-black/[0.08] dark:border-white/[0.1]')} style={on ? { background: GHUMI.cobalt } : undefined}>
                                                <span className="block text-[15px] font-extrabold lowercase">{name}</span>
                                                <span className={cn('block text-[12.5px]', on ? 'opacity-90' : 'text-gray-500')}>{hint}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <label className="flex items-start gap-3 text-[14px] font-semibold">
                                    <input type="checkbox" className="mt-0.5 h-5 w-5 accent-indigo-600" checked={form.salesPaused} onChange={(e) => set({ salesPaused: e.target.checked })} />
                                    <span>Pause bookings<span className="block text-[12.5px] font-normal text-gray-500">The page stays up, but nobody can book until you untick this.</span></span>
                                </label>
                            </Block>
                        </>
                    )}

                    <div className="sticky bottom-3 z-10 flex items-center gap-2 rounded-2xl border border-black/[0.08] bg-white/95 p-2 shadow-lg backdrop-blur dark:border-white/[0.1] dark:bg-[#0d0f15]/95">
                        <Button variant="secondary" className="h-12" onClick={() => setStep(STEPS[at - 1][0])} disabled={at === 0 || saving}><ArrowLeft size={15} /> Back</Button>
                        {at < STEPS.length - 1 && <Button variant="ghost" className="h-12" onClick={skip} disabled={saving}>Skip</Button>}
                        {at < STEPS.length - 1 && <Button variant="secondary" className="h-12" onClick={() => setStep(STEPS[at + 1][0])} disabled={saving}><span className="max-sm:hidden">Next: {STEPS[at + 1][1].toLowerCase()}</span><span className="sm:hidden">Next</span> <ArrowRight size={15} /></Button>}
                        <button type="button" onClick={save} disabled={saving || Boolean(uploading)}
                            className="ml-auto flex h-12 items-center gap-2 rounded-xl border-2 px-5 text-[15px] font-extrabold lowercase disabled:opacity-50" style={{ background: GHUMI.lime, color: GHUMI.ink, borderColor: GHUMI.ink }}>
                            {saving ? 'saving…' : uploading ? 'uploading…' : !complete ? 'save as draft' : editing ? 'save trip' : 'create trip'}
                        </button>
                    </div>
                </div>

                <Sheet open={formatOpen} onClose={() => setFormatOpen(false)} size="lg" title="Fill from a format" subtitle="Have Claude fill the trip format from your brochure or notes, paste its reply here, and every step is filled in">
                    {formatResult && !formatResult.nothing ? (
                        <div className="space-y-4">
                            <p className="flex items-start gap-2 rounded-2xl px-4 py-3 text-[14px] font-bold" style={{ background: GHUMI.lime, color: GHUMI.ink }}><Check size={17} strokeWidth={3} className="mt-0.5 shrink-0" /> Filled in: {formatResult.read.join(', ')}.</p>
                            {formatResult.unread.length > 0 && (
                                <div className="rounded-2xl bg-amber-500/[0.1] px-4 py-3">
                                    <p className="text-[13.5px] font-bold text-amber-800 dark:text-amber-300">These lines weren’t understood, so they were left out:</p>
                                    <ul className="mt-1.5 space-y-1 text-[13px] text-gray-700 dark:text-zinc-300">{formatResult.unread.map((l, i) => <li key={i} className="break-words font-mono">{l}</li>)}</ul>
                                </div>
                            )}
                            <p className="text-[13px] text-gray-500">Photos aren’t part of the format: add them in Photos, The plan and Places. Check each step, then save.</p>
                            <Button variant="accent" className="h-12 w-full" onClick={() => { setFormatOpen(false); setStep('trip'); }}>Go through the steps</Button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="space-y-3 rounded-2xl p-4" style={{ background: 'rgba(61,59,243,0.1)' }}>
                                <p className="text-[14px] font-extrabold">The quick way: let Claude fill it</p>
                                <ol className="list-decimal space-y-1 pl-5 text-[13.5px] text-gray-700 dark:text-zinc-300">
                                    <li>Press <b>Copy prompt for Claude</b> and paste it into Claude.</li>
                                    <li>Under it, add the trip: attach the brochure, or paste the itinerary or your rough notes. Send.</li>
                                    <li>Copy Claude’s whole reply, paste it in the box below, and press <b>Fill the trip</b>.</li>
                                </ol>
                                <button type="button" onClick={() => copyText(TRIP_FORMAT_PROMPT, 'Prompt')} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 text-[15px] font-extrabold lowercase" style={{ background: GHUMI.lime, color: GHUMI.ink, borderColor: GHUMI.ink }}>
                                    <Copy size={15} /> copy prompt for claude
                                </button>
                                <p className="text-[12px] text-gray-600 dark:text-zinc-400">Claude is told not to make up prices, spots, dates or the pickup point, and to list what’s still needed. Check the steps after filling.</p>
                            </div>
                            <p className="text-[13px] text-gray-500">Or fill the format in yourself: leave any line blank to skip it.</p>
                            <div className="flex flex-wrap gap-2">
                                <Button className="h-11" onClick={() => copyText(TRIP_FORMAT, 'Blank format')}><Copy size={14} /> Copy blank format</Button>
                                <Button className="h-11" onClick={() => copyText(TRIP_FORMAT_EXAMPLE, 'Example')}><Copy size={14} /> Copy an example</Button>
                                <Button className="h-11" onClick={downloadFormat}><Download size={14} /> Download</Button>
                            </div>
                            <textarea className={cn(areaCls, 'min-h-[300px] font-mono text-[13px]')} value={formatText} onChange={(e) => { setFormatText(e.target.value); setFormatResult(null); }} placeholder={TRIP_FORMAT_EXAMPLE.split('\n').slice(0, 14).join('\n')} aria-label="Claude’s reply, or the filled-in trip format" />
                            {formatResult?.nothing && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[13px] font-semibold text-red-600 dark:text-red-300">Nothing in that could be read. Keep the headings (TRIP, PLAN, PACKAGES…) and write each line as “Label: value”.</p>}
                            <p className="text-[12.5px] text-gray-500">Filling replaces what the format gives (name, plan, packages…) and leaves everything else in the builder as it is.</p>
                            <Button variant="accent" className="h-12 w-full" onClick={fillFromFormat} disabled={!formatText.trim()}>Fill the trip</Button>
                        </div>
                    )}
                </Sheet>

                <aside className="max-lg:order-first lg:sticky lg:top-24 lg:h-fit">
                    <p className="mb-2 text-[11px] font-black uppercase tracking-widest text-gray-500">How it’s shaping up</p>
                    <TripCard form={form} />
                </aside>
            </div>
        </div>
    );
};

export default TripBuilder;
