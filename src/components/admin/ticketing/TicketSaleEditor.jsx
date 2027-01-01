import React, { useEffect, useMemo, useRef, useState } from 'react';
import { askConfirm } from '../../ui/askConfirm';
import SuggestInput from '../../ui/SuggestInput';
import ThemedDate from '../ThemedDate';
import Plus from '../../../icons/plus';
import Trash2 from '../../../icons/trash-2';
import ArrowUp from '../../../icons/arrow-up';
import ArrowDown from '../../../icons/arrow-down';
import ChevronDown from '../../../icons/chevron-down';
import ExternalLink from '../../../icons/external-link';
import EyeOff from '../../../icons/eye-off';
import Copy from '../../../icons/copy';
import Check from '../../../icons/check';
import Upload from '../../../icons/upload';
import AlertTriangle from '../../../icons/alert-triangle';
import ArrowLeft from '../../../icons/arrow-left';
import ArrowRight from '../../../icons/arrow-right';
import Images from '../../../icons/images';
import Ticket from '../../../icons/ticket';
import CalendarClock from '../../../icons/calendar-clock';
import Mic2 from '../../../icons/mic-2';
import Info from '../../../icons/info';
import MapIcon from '../../../icons/map';
import Route from '../../../icons/route';
import Sparkles from '../../../icons/sparkles';
import Users from '../../../icons/users';
import Send from '../../../icons/send';
import EditorFrame, { StepPanel, CardPreview } from '../EditorFrame';
import LivePreview from '../LivePreview';
import Placements from '../events/Placements';
import GuestlistOptions from '../events/GuestlistOptions';
import { afterSave } from '../events/publish';
import ThemedSelect from '../ThemedSelect';
import { Panel, Button, Badge } from '../ui';
import { Choice, Field, Toggle, fieldCls, areaCls } from '../uploads/UploadKit';
import { ImageSlot } from '../events/EditorParts';
import LineupEditor from '../events/LineupEditor';
import { keepArtists } from '../../../lib/savedArtists';
import MediaEditor from '../events/MediaEditor';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { callTicketApi } from '../../../lib/ticketApi';
import { computeAvailability, TICKET_DELIVERY, SALE_KINDS, TRIP_BRAND } from '../../../lib/ticketing';
import { tierColor } from '../../../lib/venueMap';
import { APP_ORIGIN } from '../../../app/host';
import VenueMapBuilder from './VenueMapBuilder';
import { AmbientColorField, useConfirm, useUnsavedWarning } from '../forms/kit';
import { guestlistProblem, saleOptions, saleOptionsPayload } from './saleOptions';
import {
    AGE_LIMITS, SEATING, TIER_BADGES, VENUE_TYPES, EMPTY_SALE, MAX_CAROUSEL, MAX_ITINERARY_DAYS, blankTier, fromEvent, newRowId, saleProblems, toPayload, tripDefaults,
} from './saleModel';
import { sizedImage } from '../../../lib/image';
import FormatFillSheet, { FormatFillBar } from '../forms/FormatFillSheet';
import { applySaleFormat, parseSaleFormat, SALE_FORMAT, SALE_FORMAT_EXAMPLE, SALE_FORMAT_PROMPT } from './saleFormat';

/*
 * Create or edit a ticket sale: everything the app's event page and checkout
 * show, the way BookMyShow and District lay out a show. The show, date and
 * time, the venue, the line-up, "good to know", ticket types (with sale
 * windows, per-order limits, couple passes, early-bird prices), the venue
 * map, how buyers pay, FAQs and terms, and where it's listed.
 *
 * A sale is either an event or a Ghumi Ghumi India trip (form.kind). A trip
 * swaps the banner-led page for a swipeable photo carousel, ticket types for
 * packages (duration, what's included, what isn't) and the single date for
 * start and end days; the line-up and venue map don't apply and are hidden.
 *
 * It edits any ticketed event, along with what used to be set in Events: a
 * draft, a pin, a poster and venue picture, a guestlist on the same event, and
 * telling people about it (saleOptions.js). Saving writes only the fields in
 * those two models. Drawn in the shared editor layout (EditorFrame).
 */

const STEPS = [
    { id: 'show', label: 'The show', icon: Sparkles, desc: "The name, banner and what it's about" },
    { id: 'when', label: 'When and where', icon: CalendarClock, desc: 'Date, times (India time) and the venue' },
    { id: 'lineup', label: 'Line-up and videos', icon: Mic2, desc: 'Who is playing, teasers and credits' },
    { id: 'know', label: 'Good to know', icon: Info, desc: "Quick facts, FAQs and terms. Anything left blank isn't shown." },
    { id: 'tickets', label: 'Tickets', icon: Ticket, desc: 'Ticket types, sale dates and payments' },
    { id: 'map', label: 'Venue map', icon: MapIcon, desc: 'Optional: buyers tap a zone to pick it, like BookMyShow and District' },
    { id: 'guestlist', label: 'Guestlist', icon: Users, desc: 'Optional: free sign-ups for the same event, next to the tickets' },
    { id: 'listing', label: 'Where it shows', icon: Send, desc: 'Who can find it, and who gets told' },
];

// The same steps for a trip, in a traveller's words; no line-up, venue map or guestlist.
const TRIP_STEPS = [
    { id: 'show', label: 'The trip', icon: Sparkles, desc: "The name, cover picture and what it's about" },
    { id: 'photos', label: 'Photos', icon: Images, desc: `Travellers swipe through them at the top of the trip page. Portrait 4:5 (1080 × 1350) fits best. Up to ${MAX_CAROUSEL}.` },
    { id: 'when', label: 'When and where', icon: CalendarClock, desc: 'Dates (India time), the destination and the pickup point' },
    { id: 'plan', label: 'The plan', icon: Route, desc: 'Day by day. Day 1 is the start date.' },
    { id: 'know', label: 'Good to know', icon: Info, desc: "Quick facts, FAQs and terms. Anything left blank isn't shown." },
    { id: 'tickets', label: 'Packages', icon: Ticket, desc: 'Packages, booking dates and payments' },
    { id: 'listing', label: 'Who can find it', icon: Send, desc: 'Public, or only with the link' },
];

// Problems and links name a part of the sale; some parts share a step.
const STEP_OF = { where: 'when', media: 'lineup', faqs: 'know', payments: 'tickets' };
const stepOf = (id) => STEP_OF[id] || id;

const Card = ({ title, hint, action, children }) => (
    <Panel title={title} hint={hint} action={action}>
        <div className="space-y-4">{children}</div>
    </Panel>
);

const IconButton = ({ label, onClick, disabled, children, danger }) => (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
        className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-400 transition-colors disabled:opacity-25',
            danger ? 'hover:bg-red-500/10 hover:text-red-500' : 'hover:bg-black/5 hover:text-gray-700 dark:hover:bg-white/5 dark:hover:text-zinc-200')}>
        {children}
    </button>
);

const Select = ({ value, onChange, options }) => (
    <ThemedSelect className={fieldCls} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(o => (typeof o === 'string'
            ? <option key={o} value={o}>{o || 'Not set'}</option>
            : <option key={o.value} value={o.value}>{o.label}</option>))}
    </ThemedSelect>
);

/* One ticket type: the basics up front, the rest behind "More options". */
const TierCard = ({ tier, index, count, sold, onChange, onMove, onRemove, trip, onUpload, uploading }) => {
    const [more, setMore] = useState(Boolean(tier.maxPerOrder || tier.minPerOrder || (tier.admits && tier.admits !== '1') || tier.salesStart || tier.salesEnd || tier.hidden || tier.color));
    const set = (patch) => onChange({ ...tier, ...patch });
    const color = tierColor(tier, index);
    return (
        <div className={cn('rounded-2xl border p-3 sm:p-4', tier.hidden ? 'border-dashed border-black/15 opacity-75 dark:border-white/15' : 'border-black/[0.08] dark:border-white/[0.1]')}>
            <div className="mb-3 flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
                <p className="min-w-0 flex-1 truncate text-[14px] font-bold">{tier.name || `${trip ? 'Package' : 'Ticket type'} ${index + 1}`}</p>
                {tier.hidden && <Badge tone="gray"><EyeOff size={10} /> Hidden</Badge>}
                {sold > 0 && <Badge tone="green">{sold} sold</Badge>}
                <IconButton label="Move up" onClick={() => onMove(-1)} disabled={index === 0}><ArrowUp size={15} /></IconButton>
                <IconButton label="Move down" onClick={() => onMove(1)} disabled={index === count - 1}><ArrowDown size={15} /></IconButton>
                <IconButton label={sold ? 'Has sales, hide it instead' : trip ? 'Remove package' : 'Remove ticket type'} onClick={onRemove} disabled={count === 1 || sold > 0} danger><Trash2 size={15} /></IconButton>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <Field label="Name">
                    <input className={fieldCls} value={tier.name} onChange={(e) => set({ name: e.target.value })} placeholder={trip ? 'Triple sharing · Couple · Solo room' : 'Early bird · GA · VIP · Fan pit'} />
                </Field>
                <Field label={trip ? 'Price per person (₹)' : 'Price (₹)'} hint={trip ? undefined : '0 for free'}>
                    <input className={fieldCls} type="number" inputMode="decimal" min="0" value={tier.price} onChange={(e) => set({ price: e.target.value })} placeholder="0" />
                </Field>
                <Field label={trip ? 'Spots' : 'How many'} hint={sold ? `${sold} ${trip ? 'booked' : 'sold'} so far` : 'Blank: no limit'}>
                    <input className={fieldCls} type="number" inputMode="numeric" min={sold || 0} value={tier.capacity} onChange={(e) => set({ capacity: e.target.value })} placeholder="No limit" />
                </Field>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <Field label={trip ? 'One line about it' : "What's included"} optional>
                    <input className={fieldCls} value={tier.description} maxLength={300} onChange={(e) => set({ description: e.target.value })} placeholder={trip ? 'Three to a room, AC traveller from Bengaluru' : 'Entry + 1 drink · Access to the front pit'} />
                </Field>
                <Field label="Was (₹)" optional hint="Shown struck through">
                    <input className={fieldCls} type="number" inputMode="decimal" min="0" value={tier.originalPrice} onChange={(e) => set({ originalPrice: e.target.value })} placeholder="—" />
                </Field>
                <Field label="Tag" optional>
                    <Select value={tier.badge} onChange={(v) => set({ badge: v })} options={TIER_BADGES.map(b => ({ value: b, label: b || 'None' }))} />
                </Field>
            </div>
            {trip && (
                <div className="mt-3 grid gap-3 sm:grid-cols-[112px_minmax(0,1fr)]">
                    <div>
                        <span className="mb-1.5 block text-[12px] font-bold text-gray-500">Photo <span className="font-normal">(optional)</span></span>
                        <label className="relative flex aspect-[4/5] w-28 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-black/10 bg-gray-50 text-gray-500 dark:border-white/10 dark:bg-white/[0.04]" aria-label="Package photo">
                            {tier.image ? <img src={sizedImage(tier.image, 240)} alt="" className="h-full w-full object-cover" /> : <Upload size={18} />}
                            {uploading && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[11px] font-bold text-white">Uploading…</span>}
                            <input type="file" accept="image/*" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onUpload(f); }} />
                        </label>
                        {tier.image && <button type="button" onClick={() => set({ image: '' })} className="h-9 text-[12px] font-semibold text-red-600 dark:text-red-400">Remove</button>}
                    </div>
                    <div className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="How long" optional hint="Shown next to the price">
                                <input className={fieldCls} value={tier.duration} maxLength={40} onChange={(e) => set({ duration: e.target.value })} placeholder="3 nights · 4 days" />
                            </Field>
                            <Field label="Pay now to book (₹)" optional hint="Per person. The rest is due by the balance date. Blank: the full price up front">
                                <input className={fieldCls} type="number" inputMode="decimal" min="0" value={tier.bookingAmount} onChange={(e) => set({ bookingAmount: e.target.value })} placeholder="2000" />
                            </Field>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="What's included" optional hint="One per line, shown with a tick">
                                <textarea className={cn(areaCls, 'min-h-[120px]')} value={tier.includes} onChange={(e) => set({ includes: e.target.value })} placeholder={'Travel from Bengaluru and back\n2 nights in a homestay\nBreakfast and dinner\nTrek guide and permits'} />
                            </Field>
                            <Field label="Not included" optional hint="One per line">
                                <textarea className={cn(areaCls, 'min-h-[120px]')} value={tier.excludes} onChange={(e) => set({ excludes: e.target.value })} placeholder={'Lunch on travel days\nPersonal expenses'} />
                            </Field>
                        </div>
                    </div>
                </div>
            )}
            <button type="button" onClick={() => setMore(v => !v)} className="mt-3 flex h-10 items-center gap-1 text-[13px] font-bold text-gray-600 dark:text-zinc-300">
                More options <ChevronDown size={15} className={cn('transition-transform', more && 'rotate-180')} />
            </button>
            {more && (
                <div className="mt-2 space-y-3 rounded-xl bg-black/[0.02] p-3 dark:bg-white/[0.02]">
                    <div className="grid grid-cols-3 gap-3">
                        <Field label="Max per order" hint="Blank: up to 10">
                            <input className={fieldCls} type="number" inputMode="numeric" min="1" max="20" value={tier.maxPerOrder} onChange={(e) => set({ maxPerOrder: e.target.value })} placeholder="10" />
                        </Field>
                        <Field label="Min per order" hint={trip ? 'Group bookings' : 'Group passes'}>
                            <input className={fieldCls} type="number" inputMode="numeric" min="1" value={tier.minPerOrder} onChange={(e) => set({ minPerOrder: e.target.value })} placeholder="1" />
                        </Field>
                        <Field label={trip ? 'People per booking' : 'People per ticket'} hint={trip ? '2 if the price is for a couple' : '2 for a couple pass'}>
                            <input className={fieldCls} type="number" inputMode="numeric" min="1" max="20" value={tier.admits} onChange={(e) => set({ admits: e.target.value })} placeholder="1" />
                        </Field>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Sale starts" optional hint="India time">
                            <ThemedDate className={fieldCls} type="datetime-local" value={tier.salesStart} onChange={(e) => set({ salesStart: e.target.value })} />
                        </Field>
                        <Field label="Sale ends" optional hint="e.g. when early bird closes">
                            <ThemedDate className={fieldCls} type="datetime-local" value={tier.salesEnd} onChange={(e) => set({ salesEnd: e.target.value })} />
                        </Field>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                        {!trip && <label className="flex items-center gap-2 text-[13px] font-semibold">
                            <input type="color" value={/^#[0-9a-f]{6}$/i.test(tier.color) ? tier.color : color} onChange={(e) => set({ color: e.target.value })} className="h-10 w-12 cursor-pointer rounded-lg border border-black/10 bg-transparent dark:border-white/10" />
                            Colour on the map
                        </label>}
                        <div className="min-w-[220px] flex-1">
                            <Toggle label={trip ? 'Hide this package' : 'Hide this ticket type'} hint={trip ? 'Not shown or sold; bookings already made stay valid' : 'Not shown or sold; sold tickets stay valid'} checked={tier.hidden} onChange={(v) => set({ hidden: v })} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

/* Any picture (PNG, SVG, WebP, JPEG) → a PNG blob at most maxW wide, keeping transparency. */
const toTransparentPng = (file, maxW) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
        const w0 = image.naturalWidth || 800;
        const h0 = image.naturalHeight || 400;
        const scale = Math.min(1, maxW / w0);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w0 * scale));
        canvas.height = Math.max(1, Math.round(h0 * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        // Trim the empty (transparent) border, so the logo sits right under "Presented by".
        const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        let top = height; let left = width; let right = -1; let bottom = -1;
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                if (data[(y * width + x) * 4 + 3] > 8) {
                    if (x < left) left = x;
                    if (x > right) right = x;
                    if (y < top) top = y;
                    if (y > bottom) bottom = y;
                }
            }
        }
        let out = canvas;
        if (right >= left && bottom >= top && (left > 0 || top > 0 || right < width - 1 || bottom < height - 1)) {
            out = document.createElement('canvas');
            out.width = right - left + 1;
            out.height = bottom - top + 1;
            out.getContext('2d').drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
        }
        out.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the logo'))), 'image/png');
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the logo')); };
    image.src = url;
});

// A presenter: their logo (uploaded) and name, in the order the event page lists them.
const PresenterRow = ({ presenter, index, count, onChange, onMove, onRemove, onUpload, uploading }) => (
    <div className="flex items-center gap-3 rounded-2xl border border-black/[0.06] p-3 dark:border-white/[0.08]">
        <label className="relative flex h-16 w-28 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#14171f] p-2 text-zinc-400" aria-label="Logo" title="As it looks on the ticket">
            {presenter.logo ? <img src={sizedImage(presenter.logo, 240)} alt="" className="h-full w-full object-contain" /> : <span className="flex flex-col items-center text-[11px] font-semibold"><Upload size={15} />Logo</span>}
            {uploading && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[11px] font-bold text-white">…</span>}
            <input type="file" accept="image/*" className="absolute inset-0 opacity-0" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onUpload(f); }} />
        </label>
        <input className={cn(fieldCls, 'min-w-0 flex-1')} value={presenter.name} maxLength={60} onChange={(e) => onChange({ ...presenter, name: e.target.value })} placeholder="Astrohm" aria-label="Presenter name" />
        <div className="flex shrink-0">
            <IconButton label="Move up" onClick={() => onMove(-1)} disabled={index === 0}><ArrowUp size={15} /></IconButton>
            <IconButton label="Move down" onClick={() => onMove(1)} disabled={index === count - 1}><ArrowDown size={15} /></IconButton>
            {presenter.logo && <IconButton label="Remove logo" onClick={() => onChange({ ...presenter, logo: '' })}><EyeOff size={15} /></IconButton>}
            <IconButton label="Remove" onClick={onRemove} danger><Trash2 size={15} /></IconButton>
        </div>
    </div>
);

// "Sat 2 Jan" for day i of a trip starting on `start` ('YYYY-MM-DD'), or '' without a start date.
const planDate = (start, i) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(start || ''))) return '';
    const d = new Date(`${start}T12:00:00`);
    d.setDate(d.getDate() + i);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

// One day of a trip's plan: a photo, a title and a line or two. The arrows reorder the days.
const PlanRow = ({ day, index, count, date, onChange, onMove, onRemove, onUpload, uploading }) => (
    <div className="flex items-start gap-3 rounded-2xl border border-black/[0.06] p-3 dark:border-white/[0.08]">
        <label className="relative flex h-20 w-28 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-black/5 text-gray-500 dark:bg-white/5" aria-label={`Photo for day ${index + 1}`}>
            {day.image ? <img src={sizedImage(day.image, 320)} alt="" className="h-full w-full object-cover" /> : <span className="flex flex-col items-center text-[11px] font-semibold"><Upload size={15} />Photo</span>}
            {uploading && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[11px] font-bold text-white">…</span>}
            <input type="file" accept="image/*" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onUpload(f); }} />
        </label>
        <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[12px] font-black uppercase tracking-widest text-gray-500">Day {index + 1}{date ? <span className="font-semibold normal-case tracking-normal"> · {date}</span> : null}</p>
            <input className={fieldCls} value={day.title} maxLength={80} onChange={(e) => onChange({ ...day, title: e.target.value })} placeholder={index === 0 ? 'Delhi → the hills' : 'Hello, Manali'} aria-label={`Day ${index + 1} title`} />
            <textarea className={areaCls} rows={2} value={day.text} maxLength={400} onChange={(e) => onChange({ ...day, text: e.target.value })} placeholder="Evening departure from Delhi. Overnight ride up into the mountains." aria-label={`Day ${index + 1} details`} />
        </div>
        <div className="flex shrink-0 flex-col">
            <IconButton label="Move up" onClick={() => onMove(-1)} disabled={index === 0}><ArrowUp size={15} /></IconButton>
            <IconButton label="Move down" onClick={() => onMove(1)} disabled={index === count - 1}><ArrowDown size={15} /></IconButton>
            {day.image && <IconButton label="Remove photo" onClick={() => onChange({ ...day, image: '' })}><EyeOff size={15} /></IconButton>}
            <IconButton label={`Remove day ${index + 1}`} onClick={onRemove} danger><Trash2 size={15} /></IconButton>
        </div>
    </div>
);

const TicketSaleEditor = ({ open, onClose, event, onSaved, initialSection, kind = 'event', lockKind = false, saveWith = null, prefill = null, issued = null }) => {
    const addToast = useStore(s => s.addToast);
    const ticketOrders = useStore(s => s.ticketOrders);
    // The raw event document (the Ticketing list hands over a merged view).
    const raw = useStore(s => (event?.id ? s.upcomingEvents.find(e => e.id === event.id) : null)) || event;
    const [form, setForm] = useState(EMPTY_SALE);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState('');
    const [showProblems, setShowProblems] = useState(false);
    const [gatewayReady, setGatewayReady] = useState(null);
    const [active, setActive] = useState('show');
    const [options, setOptions] = useState(() => saleOptions(null));
    const [notify, setNotify] = useState(false);
    const [announce, setAnnounce] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [start, setStart] = useState('');
    const [confirm, confirmEl] = useConfirm();
    const [formatOpen, setFormatOpen] = useState(false);
    const bodyRef = useRef(null);
    const savingRef = useRef(false);
    const editing = Boolean(event?.id);

    useEffect(() => {
        if (!open) return;
        const first = raw ? fromEvent(raw) : { ...EMPTY_SALE(kind), ...Object.fromEntries(Object.entries(prefill || {}).filter(([, v]) => v)) };
        const firstOptions = saleOptions(raw);
        setForm(first);
        setOptions(firstOptions);
        setStart(JSON.stringify([first, firstOptions]));
        setNotify(false);
        setAnnounce(false);
        setPreviewOpen(false);
        setShowProblems(false);
        setFormatOpen(false);
        setActive(stepOf(initialSection) || 'show');
        callTicketApi('ticket-config', {}).then(res => setGatewayReady(res.ok ? Boolean(res.data.gatewayReady) : null));
    }, [open, event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const soldByTier = useMemo(() => {
        if (!editing) return {};
        const orders = (ticketOrders || []).filter(o => o.eventId === event.id);
        const av = computeAvailability(raw, orders, new Date(), issued || []);
        return Object.fromEntries(Object.entries(av.tiers).map(([id, t]) => [id, t.held || 0]));
    }, [editing, ticketOrders, raw, event?.id, issued]);

    const set = (patch) => setForm(f => ({ ...f, ...patch }));
    const setInfo = (patch) => setForm(f => ({ ...f, info: { ...f.info, ...patch } }));
    const setList = (key, fn) => setForm(f => ({ ...f, [key]: fn(f[key]) }));

    const trip = form.kind === 'trip';
    // Trips keep to the sale itself; everything else can be a draft, have a guestlist, and so on.
    const extras = !trip && !saveWith;
    const setOption = (patch) => setOptions(o => ({ ...o, ...patch }));
    const wasDraft = extras && saleOptions(raw).draft;
    const offerDraft = extras && (!editing || wasDraft);
    const dirty = open && Boolean(start) && JSON.stringify([form, options]) !== start;
    useUnsavedWarning(dirty && !saving);
    // Switching what's sold on a new sale: a trip starts with Ghumi Ghumi's defaults; back to an event undoes only those.
    const setKind = (next) => {
        if (next === form.kind) return;
        if (editing) { set({ kind: next }); return; }
        setForm(f => (next === 'trip'
            ? { ...f, ...tripDefaults(), tiers: f.tiers.some(t => t.price || t.capacity) ? f.tiers : tripDefaults().tiers }
            : {
                ...f, kind: 'event', delivery: 'qr',
                category: f.category === 'Group trip' ? '' : f.category,
                presenters: f.presenters.filter(p => !(p.name === TRIP_BRAND && !p.logo)),
                tiers: f.tiers.some(t => t.name || t.price) ? f.tiers : [blankTier('General admission')],
            }));
    };

    const problems = saleProblems(form, { soldByTier });
    if (!form.payments.free && gatewayReady === false && form.tiers.some(t => Number(t.price) > 0)) {
        problems.push({ section: 'payments', message: 'Razorpay isn’t set up yet, so buyers can’t pay. Add the Razorpay keys in Vercel first.' });
    }
    if (extras && guestlistProblem(options)) problems.push({ section: 'guestlist', message: guestlistProblem(options) });
    const problemsBy = problems.reduce((m, p) => ({ ...m, [stepOf(p.section)]: true }), {});

    const jump = (id) => {
        setActive(stepOf(id));
        bodyRef.current?.scrollTo({ top: 0 });
    };
    const steps = (trip ? TRIP_STEPS : STEPS).filter(x => x.id !== 'guestlist' || extras).map(x => ({
        ...x,
        count: x.id === 'tickets' ? form.tiers.length : x.id === 'lineup' ? form.lineup.length : undefined,
        alert: showProblems && Boolean(problemsBy[x.id]),
    }));

    const upload = async (file, key, apply) => {
        if (!file?.type?.startsWith('image/')) { addToast('Pick an image file, like a JPG or PNG.', 'warning'); return; }
        setUploading(key);
        try {
            const url = await useStore.getState().uploadFile(file);
            if (!url) throw new Error('No URL');
            apply(url);
        } catch (err) {
            console.error(err);
            addToast('Check your connection and try again.', 'error', { title: 'Image not uploaded' });
        } finally {
            setUploading('');
        }
    };
    // Presenter logos are kept as one transparent PNG (at most 800 wide), so the ticket picture can draw them as they
    // are: the usual WebP copies can't be read there, and the JPEG copy has a white background.
    const uploadLogo = async (file, key, apply) => {
        if (!file?.type?.startsWith('image/')) { addToast('Pick an image file, like a PNG or SVG.', 'warning'); return; }
        setUploading(key);
        try {
            const png = await toTransparentPng(file, 800);
            const url = await useStore.getState().uploadFile(new File([png], 'logo.png', { type: 'image/png' }), { resize: false });
            if (!url) throw new Error('No URL');
            apply(url);
        } catch (err) {
            console.error(err);
            addToast('Check your connection and try again.', 'error', { title: 'Logo not uploaded' });
        } finally {
            setUploading('');
        }
    };
    // Several photos at once for the carousel, added in the order they were picked, up to the limit.
    const addPhotos = async (files) => {
        const images = Array.from(files || []).filter(f => f?.type?.startsWith('image/'));
        if (!images.length) { addToast('Pick image files, like JPG or PNG.', 'warning'); return; }
        const room = MAX_CAROUSEL - form.carousel.length;
        if (room <= 0) { addToast(`A trip can have up to ${MAX_CAROUSEL} photos. Remove one first.`, 'warning'); return; }
        if (images.length > room) addToast(`Only the first ${room} ${room === 1 ? 'photo was' : 'photos were'} added: a trip can have up to ${MAX_CAROUSEL}.`, 'warning');
        let failed = 0;
        for (const [i, file] of images.slice(0, room).entries()) {
            setUploading(`photo ${i + 1} of ${Math.min(images.length, room)}`);
            try {
                const url = await useStore.getState().uploadFile(file);
                if (!url) throw new Error('No URL');
                setForm(f => ({ ...f, carousel: [...f.carousel, url].slice(0, MAX_CAROUSEL) }));
            } catch (err) {
                console.error(err);
                failed += 1;
            }
        }
        setUploading('');
        if (failed) addToast('Check your connection and add them again.', 'error', { title: failed === 1 ? '1 photo not uploaded' : `${failed} photos not uploaded` });
    };
    const pastePhotos = (e) => {
        const files = Array.from(e.clipboardData?.items || []).filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile());
        if (!files.length) return;
        e.preventDefault();
        addPhotos(files);
    };
    const pasteInto = (key, apply) => (e) => {
        const item = Array.from(e.clipboardData?.items || []).find(i => i.kind === 'file' && i.type.startsWith('image/'));
        if (!item) return;
        e.preventDefault();
        upload(item.getAsFile(), key, apply);
    };

    const save = async (asDraft = false) => {
        if (savingRef.current || uploading) return;
        // A draft only needs a name.
        const blocking = asDraft ? problems.filter(p => p.section === 'show') : problems;
        if (blocking.length) { setShowProblems(true); jump(blocking[0].section); addToast(blocking[0].message, 'warning'); return; }
        if (extras && editing && raw?.isGuestlistEnabled && !options.isGuestlistEnabled && !(await confirm({
            title: 'Turn off the guestlist?',
            body: 'People can’t sign up any more. Everyone already on the list keeps their spot, and you still see them in Guestlists.',
            confirmLabel: 'Turn off',
        }))) return;
        const data = { ...toPayload(form), ...(extras ? saleOptionsPayload(options, raw, { asDraft }) : {}) };
        const publishing = extras && !asDraft && (!editing || wasDraft);
        savingRef.current = true;
        setSaving(true);
        try {
            let id = event?.id;
            if (saveWith) {
                // The Ghumi Ghumi section saves through its own API (it has no direct access to the database).
                id = await saveWith(data, id || null);
            } else if (editing) {
                await useStore.getState().updateUpcomingEvent(id, data);
            } else {
                id = await useStore.getState().addUpcomingEvent({
                    ...data,
                    createdIn: 'ticketing',
                    isGuestlistEnabled: Boolean(data.isGuestlistEnabled),
                    buttonText: trip ? 'Book this trip' : 'Get tickets',
                    createdAt: new Date().toISOString(),
                }, publishing && announce && data.listed);
            }
            if (!trip) keepArtists(data.lineup);
            if (extras) await afterSave({ id, payload: data, event: editing ? raw : null, asDraft, wasDraft, publishing, notify: notify && data.listed, announce: announce && data.listed });
            if (asDraft) addToast('Draft saved. It stays hidden until you publish.', 'success');
            else addToast(editing && !wasDraft ? (trip ? 'Trip saved.' : 'Ticket sale saved.') : (data.listed ? 'It’s live in the app’s Explore.' : 'It’s live. Only people with the link can buy.'), 'success', editing && !wasDraft ? undefined : { title: trip ? 'Trip created' : 'Ticket sale published' });
            onSaved?.(id, { created: !editing, draft: asDraft });
            onClose();
        } catch (err) {
            console.error(err);
            addToast("Check your connection and try again.", 'error', { title: trip ? "Couldn't save the trip" : "Couldn't save the ticket sale" });
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    // Swap a row with its neighbour (d = -1 up, 1 down) in a list, like the ticket types.
    const moveIn = (key, i, d) => setList(key, list => {
        const next = [...list];
        const j = i + d;
        if (j < 0 || j >= next.length) return list;
        [next[i], next[j]] = [next[j], next[i]];
        return next;
    });
    const moveTier = (i, d) => moveIn('tiers', i, d);

    const paidTiers = form.tiers.some(t => Number(t.price) > 0);
    const previewUrl = editing ? `${APP_ORIGIN}/tickets/${encodeURIComponent(event.id)}` : null;
    const [copied, setCopied] = useState(false);
    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(previewUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch {
            askConfirm({ title: 'Copy this link', body: previewUrl, confirmLabel: 'Done', cancelLabel: null });
        }
    };

    const leave = async () => {
        if (saving) return;
        if (dirty && !(await confirm({ title: 'Leave without saving?', body: `Your changes to this ${trip ? 'trip' : 'sale'} will be lost.`, confirmLabel: 'Leave', cancelLabel: 'Keep editing' }))) return;
        onClose();
    };

    // What the main button does, said on every step: the switches for it are on the last one.
    const tells = extras && offerDraft && form.listed && notify;
    const outcome = editing && !wasDraft
        ? (form.salesPaused ? 'Updates the page. Sales are paused.' : 'Updates the live page')
        : `${form.listed ? 'Goes live in Explore' : 'Goes live, link only'}${tells ? ' and notifies everyone' : ''}`;

    // Ticket types without a price are free, so after filling they're called out next to what can't be saved yet.
    const stillNeeded = [
        ...problems.map(p => p.message),
        ...form.tiers.filter(t => t.name.trim() && String(t.price).trim() === '').map(t => `${t.name.trim()} has no price, so it would be free.`),
    ];

    if (!open) return null;

    return (
        <>
        <EditorFrame
            overlay
            title={form.title || (editing ? (trip ? 'Edit trip' : 'Edit ticket sale') : trip ? 'New Ghumi Ghumi trip' : 'New ticket sale')}
            badge={options.draft && extras ? <Badge tone="gray">Draft</Badge> : null}
            status={dirty ? <span className="text-amber-700 dark:text-amber-300">Unsaved changes</span> : editing ? 'All changes saved' : 'Nothing saved yet'}
            onBack={leave}
            backLabel="Close the editor"
            actions={previewUrl && !wasDraft ? <Button as="a" href={previewUrl} target="_blank" rel="noopener noreferrer" variant="secondary" className="hidden sm:inline-flex"><ExternalLink size={14} /> View page</Button> : null}
            primary={{
                label: saving ? 'Saving…' : uploading ? 'Uploading…' : editing && !wasDraft ? 'Save changes' : trip ? 'Create trip' : 'Publish sale',
                shortLabel: saving ? 'Saving…' : uploading ? 'Uploading…' : editing && !wasDraft ? 'Save' : trip ? 'Create' : 'Publish',
                onClick: () => save(false), disabled: saving || Boolean(uploading), busy: saving,
            }}
            footerActions={offerDraft ? <Button variant="ghost" onClick={() => save(true)} disabled={saving || Boolean(uploading)}><span className="sm:hidden">Draft</span><span className="hidden sm:inline">Save as draft</span></Button> : null}
            steps={steps}
            step={active}
            onStep={jump}
            contentRef={bodyRef}
            summary={{ label: editing && !wasDraft ? 'When you save' : 'When you publish', value: outcome, text: true }}
            banner={showProblems && problems.length > 0 ? (
                <button type="button" onClick={() => jump(problems[0].section)} className="mb-5 flex w-full items-start gap-2 rounded-xl bg-red-500/[0.07] px-3 py-2.5 text-left text-[13px] font-semibold text-red-700 dark:text-red-300">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    <span>{problems[0].message}{problems.length > 1 ? ` (+${problems.length - 1} more)` : ''}</span>
                </button>
            ) : null}
            preview={(
                <CardPreview caption="Live preview · the card in the app">
                    <LivePreview type="event" data={{ ...toPayload(form), ...(extras && options.poster ? { image: options.poster } : {}), id: event?.id || 'preview' }} />
                    {extras && <Placements draft={offerDraft} form={{ ...form, isTicketed: true, isGuestlistEnabled: options.isGuestlistEnabled }} />}
                </CardPreview>
            )}
            previewOpen={previewOpen}
            onPreviewOpen={setPreviewOpen}
        >
                <form id="ticket-sale-editor" onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate>
                    <StepPanel id="show" step={active}>
                    {/* Trips have their own format, in the Ghumi Ghumi builder. */}
                    {!trip && <FormatFillBar text="Have the show’s details in a message, a PDF or notes? Paste them once and fill the whole sale." onClick={() => setFormatOpen(true)} />}
                    <Card>
                        {!lockKind && (
                            <div className="space-y-2">
                                <p className="text-[13px] font-bold">What are you selling?</p>
                                <Choice value={form.kind} onChange={setKind} options={SALE_KINDS} />
                            </div>
                        )}
                        <Field label="Name">
                            <input className={cn(fieldCls, 'text-[17px] font-bold')} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder={trip ? 'Coorg weekend · Monsoon trek' : 'Halloween House Party · Bengaluru'} />
                        </Field>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label={trip ? 'Kind of trip' : 'Kind of event'} optional>
                                <SuggestInput className={fieldCls} value={form.category} onChange={(e) => set({ category: e.target.value })} placeholder={trip ? 'Group trip · Trek · Road trip' : 'House party · Concert · Comedy'} options={trip ? ['Group trip', 'Weekend getaway', 'Trek', 'Road trip', 'Backpacking', 'Camping', 'Day trip'] : ['Concert', 'House party', 'Club night', 'Comedy', 'Festival', 'Workshop', 'Open mic', 'Meetup']} />
                            </Field>
                            <Field label={trip ? 'Tags' : 'Genres or tags'} optional hint="Comma separated">
                                <input className={fieldCls} value={form.genres} onChange={(e) => set({ genres: e.target.value })} placeholder={trip ? 'Mountains, Trek, Bonfire' : 'Techno, House, Bollywood'} />
                            </Field>
                        </div>
                        <div className="max-w-md">
                            <ImageSlot
                                label={uploading === 'image' ? 'Banner · uploading…' : trip ? 'Cover for lists (optional)' : 'Banner'}
                                hint={trip ? '16:9 · blank uses the first photo' : '16:9 · paste works'}
                                aspect="aspect-video"
                                previewUrl={form.image} url={form.image}
                                onFile={(f) => upload(f, 'image', (url) => set({ image: url }))}
                                onUrl={(v) => set({ image: v })} onClear={() => set({ image: '' })}
                                onPaste={pasteInto('image', (url) => set({ image: url }))}
                            />
                        </div>
                        {extras && (
                            <div className="max-w-md">
                                <ImageSlot
                                    label={uploading === 'poster' ? 'Poster · uploading…' : 'Different picture for cards (optional)'}
                                    hint="Blank uses the banner everywhere"
                                    aspect="aspect-video"
                                    previewUrl={options.poster} url={options.poster}
                                    onFile={(f) => upload(f, 'poster', (url) => setOption({ poster: url }))}
                                    onUrl={(v) => setOption({ poster: v })} onClear={() => setOption({ poster: '' })}
                                    onPaste={pasteInto('poster', (url) => setOption({ poster: url }))}
                                />
                            </div>
                        )}
                        <AmbientColorField image={form.image} value={form.ambientColor} onChange={(v) => set({ ambientColor: v })} />
                        <Field label={trip ? 'About the trip' : 'About the event'} optional>
                            <textarea className={cn(areaCls, 'min-h-[140px]')} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder={trip ? 'Where you go, what each day looks like, who it’s for…' : "What's the night about, the vibe, the music…"} />
                        </Field>
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] font-bold">Presented by <span className="font-normal text-gray-500">(optional)</span></span>
                                {form.presenters.length < 4 && (
                                    <Button variant="secondary" size="sm" className="h-10" onClick={() => setList('presenters', l => [...l, { id: newRowId('presenter'), name: '', logo: '' }])}><Plus size={14} /> Add presenter</Button>
                                )}
                            </div>
                            <p className="text-[12px] text-gray-500">With a logo, the event page and every QR ticket show just the logo; without one, the name. Upload a logo with a transparent background (PNG or SVG); it shows as it is, on the dark ticket.</p>
                            {form.presenters.length === 0 && <p className="text-[13px] text-gray-500">None added. The {trip ? 'trip' : 'event'} page says “Presented by Newbi Entertainment”.</p>}
                            {form.presenters.map((p, i) => (
                                <PresenterRow key={p.id} presenter={p} index={i} count={form.presenters.length}
                                    uploading={uploading === `presenter-${p.id}`}
                                    onChange={(next) => setList('presenters', l => l.map((x, j) => (j === i ? next : x)))}
                                    onMove={(d) => moveIn('presenters', i, d)}
                                    onRemove={() => setList('presenters', l => l.filter((_, j) => j !== i))}
                                    onUpload={(f) => uploadLogo(f, `presenter-${p.id}`, (url) => setList('presenters', l => l.map(x => (x.id === p.id ? { ...x, logo: url } : x))))} />
                            ))}
                        </div>
                    </Card>
                    </StepPanel>

                    <StepPanel id="photos" step={active}>
                    {trip && (
                        <Card title="Trip photos"
                            action={form.carousel.length > 0 && <Badge tone="gray">{form.carousel.length} / {MAX_CAROUSEL}</Badge>}>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5" onPaste={pastePhotos}>
                                {form.carousel.map((url, i) => (
                                    <div key={url} className="overflow-hidden rounded-xl border border-black/10 dark:border-white/10">
                                        <div className="relative aspect-[4/5] bg-gray-50 dark:bg-white/[0.04]">
                                            <img src={sizedImage(url, 480)} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                                            <span className="absolute left-1.5 top-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{i === 0 ? '1 · First' : i + 1}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <IconButton label="Move earlier" onClick={() => moveIn('carousel', i, -1)} disabled={i === 0}><ArrowLeft size={15} /></IconButton>
                                            <IconButton label="Move later" onClick={() => moveIn('carousel', i, 1)} disabled={i === form.carousel.length - 1}><ArrowRight size={15} /></IconButton>
                                            <IconButton label={`Remove photo ${i + 1}`} onClick={() => setList('carousel', l => l.filter((_, j) => j !== i))} danger><Trash2 size={15} /></IconButton>
                                        </div>
                                    </div>
                                ))}
                                {form.carousel.length < MAX_CAROUSEL && (
                                    <label className="relative flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-black/20 px-3 text-center text-gray-500 transition-colors hover:border-black/40 dark:border-white/20 dark:hover:border-white/40">
                                        <Images size={22} />
                                        <span className="text-[13px] font-semibold">{uploading.startsWith('photo') ? `Uploading ${uploading}…` : form.carousel.length ? 'Add more' : 'Add photos'}</span>
                                        {!uploading && <span className="text-[11px]">Pick several at once, or paste</span>}
                                        <input type="file" accept="image/*" multiple disabled={Boolean(uploading)} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const files = Array.from(e.target.files || []); e.target.value = ''; addPhotos(files); }} />
                                    </label>
                                )}
                            </div>
                            {form.carousel.length === 0 && <p className="text-[12px] text-gray-500">No photos yet. Without them the trip page opens with the cover picture.</p>}
                        </Card>
                    )}
                    </StepPanel>

                    <StepPanel id="when" step={active}>
                    <Card title={trip ? 'Dates' : 'Date and time'} hint="India time">
                        {trip ? (
                            <div className="grid grid-cols-2 gap-3">
                                <Field label="Starts on">
                                    <ThemedDate className={fieldCls} type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
                                </Field>
                                <Field label="Back on" optional>
                                    <ThemedDate className={fieldCls} type="date" min={form.date || undefined} value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
                                </Field>
                                <Field label="Reporting time" optional>
                                    <ThemedDate className={fieldCls} type="time" value={form.doorsOpen} onChange={(e) => set({ doorsOpen: e.target.value })} />
                                </Field>
                                <Field label="Leaves at" optional>
                                    <ThemedDate className={fieldCls} type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} />
                                </Field>
                            </div>
                        ) : (
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Date">
                                <ThemedDate className={fieldCls} type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
                            </Field>
                            <Field label="Gates open" optional>
                                <ThemedDate className={fieldCls} type="time" value={form.doorsOpen} onChange={(e) => set({ doorsOpen: e.target.value })} />
                            </Field>
                            <Field label="Starts" optional>
                                <ThemedDate className={fieldCls} type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} />
                            </Field>
                            <Field label="Ends" optional>
                                <ThemedDate className={fieldCls} type="time" value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} />
                            </Field>
                        </div>
                        )}
                    </Card>
                    <Card title={trip ? 'Where' : 'Venue'}>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label={trip ? 'Destination' : 'Venue name'}>
                                <input className={fieldCls} value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder={trip ? 'Coorg · Gokarna · Spiti Valley' : 'Phoenix Arena (or TBA)'} />
                            </Field>
                            <Field label={trip ? 'Leaves from (city)' : 'City'} optional>
                                <input className={fieldCls} value={form.city} onChange={(e) => set({ city: e.target.value })} placeholder="Bengaluru" />
                            </Field>
                        </div>
                        <Field label={trip ? 'Pickup point' : 'Address'} optional>
                            <input className={fieldCls} value={form.venueAddress} onChange={(e) => set({ venueAddress: e.target.value })} placeholder={trip ? 'Majestic metro station, gate 2' : '12, 100 Feet Rd, Indiranagar'} />
                        </Field>
                        <Field label="Google Maps link" optional hint={trip ? 'For the pickup point: travellers get a Directions button' : 'Buyers get a Directions button'}>
                            <input className={fieldCls} type="url" inputMode="url" autoCapitalize="off" value={form.locationUrl} onChange={(e) => set({ locationUrl: e.target.value })} placeholder="https://maps.app.goo.gl/…" />
                        </Field>
                    </Card>
                    </StepPanel>

                    <StepPanel id="plan" step={active}>
                    {trip && (
                        <Card title="The plan" hint="Travellers see it on the trip page."
                            action={form.itinerary.length < MAX_ITINERARY_DAYS && (
                                <Button variant="secondary" size="sm" className="h-10" onClick={() => setList('itinerary', l => [...l, { id: newRowId('day'), title: '', text: '', image: '' }])}><Plus size={14} /> Add day</Button>
                            )}>
                            {form.itinerary.length === 0 ? (
                                <p className="text-[13px] text-gray-500">No days added. The plan section is hidden until you add one.</p>
                            ) : form.itinerary.map((d, i) => (
                                <PlanRow key={d.id} day={d} index={i} count={form.itinerary.length} date={planDate(form.date, i)}
                                    uploading={uploading === `day-${d.id}`}
                                    onChange={(next) => setList('itinerary', l => l.map((x, j) => (j === i ? next : x)))}
                                    onMove={(dir) => moveIn('itinerary', i, dir)}
                                    onRemove={() => setList('itinerary', l => l.filter((_, j) => j !== i))}
                                    onUpload={(f) => upload(f, `day-${d.id}`, (url) => setList('itinerary', l => l.map(x => (x.id === d.id ? { ...x, image: url } : x))))} />
                            ))}
                            {form.date && form.endDate && form.itinerary.length > 0 && (() => {
                                const days = Math.round((new Date(`${form.endDate}T12:00:00`) - new Date(`${form.date}T12:00:00`)) / 86400000) + 1;
                                return days > 0 && days !== form.itinerary.length
                                    ? <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-400">The trip runs {days} {days === 1 ? 'day' : 'days'} but the plan has {form.itinerary.length}.</p>
                                    : null;
                            })()}
                        </Card>
                    )}
                    </StepPanel>

                    <StepPanel id="lineup" step={active}>
                    {!trip && (
                        <Card title="Line-up" hint="Artists, DJs and hosts, with a photo, a short bio and their Spotify. The event page lists them in this order; use the arrows to move them.">
                            <LineupEditor rows={form.lineup} onChange={(fn) => setList('lineup', fn)} onBusyChange={(busy) => setUploading(busy ? 'artist' : '')} />
                        </Card>
                    )}
                    {!trip && (
                        <Card title="Videos, master image and credits" hint="Teasers and artwork on the event page, and who made them.">
                            <MediaEditor value={form.media} onChange={(fn) => setForm(f => ({ ...f, media: fn(f.media) }))} onBusyChange={(busy) => setUploading(busy ? 'media' : '')} />
                        </Card>
                    )}
                    </StepPanel>

                    <StepPanel id="know" step={active}>
                    <Card title="Good to know" hint="Shown as quick facts on the page. Anything left blank isn't shown.">
                        <Toggle label="Show quick facts on the page" hint={trip ? 'Age, how long, reporting time, language and the rest. Off: the page skips them.' : 'Age, duration, gates open, seating, language and the rest. Off: the page skips them.'} checked={form.info.showFacts} onChange={(v) => setInfo({ showFacts: v })} />
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Field label="Age limit"><Select value={form.info.ageLimit} onChange={(v) => setInfo({ ageLimit: v })} options={AGE_LIMITS} /></Field>
                            {!trip && <Field label="Seating"><Select value={form.info.seating} onChange={(v) => setInfo({ seating: v })} options={SEATING} /></Field>}
                            {!trip && <Field label="Venue type"><Select value={form.info.venueType} onChange={(v) => setInfo({ venueType: v })} options={VENUE_TYPES} /></Field>}
                            <Field label="Language" optional>
                                <input className={fieldCls} value={form.info.languages} onChange={(e) => setInfo({ languages: e.target.value })} placeholder="Hindi, English" />
                            </Field>
                        </div>
                        {!trip && <Field label="Dress code" optional>
                            <input className={fieldCls} value={form.info.dressCode} onChange={(e) => setInfo({ dressCode: e.target.value })} placeholder="Costumes encouraged" />
                        </Field>}
                        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                            <Toggle label="Kid friendly" checked={form.info.kidFriendly} onChange={(v) => setInfo({ kidFriendly: v })} />
                            <Toggle label="Pet friendly" checked={form.info.petFriendly} onChange={(v) => setInfo({ petFriendly: v })} />
                            <Toggle label="Wheelchair accessible" checked={form.info.accessible} onChange={(v) => setInfo({ accessible: v })} />
                            <Toggle label={trip ? 'Parking at the pickup point' : 'Parking available'} checked={form.info.parking} onChange={(v) => setInfo({ parking: v })} />
                        </div>
                        <Field label="Things to know" optional hint="One per line, e.g. “Carry a valid ID”, “No re-entry”">
                            <textarea className={cn(areaCls, 'min-h-[110px]')} value={form.thingsToKnow} onChange={(e) => set({ thingsToKnow: e.target.value })} placeholder={trip ? 'Carry a valid photo ID\nPack a rain jacket and trekking shoes\nOne backpack per person' : 'Carry a valid photo ID\nNo outside food or drinks\nNo re-entry'} />
                        </Field>
                    </Card>
                    <Card title="FAQs and terms"
                        action={<Button variant="secondary" size="sm" className="h-10" onClick={() => setList('faqs', l => [...l, { id: newRowId('faq'), q: '', a: '' }])}><Plus size={14} /> Add question</Button>}>
                        {form.faqs.map((f, i) => (
                            <div key={f.id} className="flex items-start gap-2 rounded-2xl border border-black/[0.06] p-3 dark:border-white/[0.08]">
                                <div className="min-w-0 flex-1 space-y-2">
                                    <input className={fieldCls} value={f.q} onChange={(e) => setList('faqs', l => l.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} placeholder="Is there an age limit?" aria-label="Question" />
                                    <textarea className={areaCls} rows={2} value={f.a} onChange={(e) => setList('faqs', l => l.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} placeholder="Yes, 18+. Carry a valid ID." aria-label="Answer" />
                                </div>
                                <IconButton label="Remove question" onClick={() => setList('faqs', l => l.filter((_, j) => j !== i))} danger><Trash2 size={15} /></IconButton>
                            </div>
                        ))}
                        <Field label="Terms and conditions" optional hint="Buyers agree to these before paying">
                            <textarea className={cn(areaCls, 'min-h-[120px]')} value={form.ticketingRules} onChange={(e) => set({ ticketingRules: e.target.value })} placeholder={trip ? 'Cancel 7 days before for a full refund\nThe plan can change with the weather\nCarry a government photo ID' : 'Tickets are non-refundable\nEntry is at the organiser’s discretion\nRight of admission reserved'} />
                        </Field>
                    </Card>
                    </StepPanel>

                    <StepPanel id="tickets" step={active}>
                    <Card title={trip ? 'Packages' : 'Tickets'} hint={trip ? 'One card per package, with what it includes. Travellers see them in this order.' : 'One card per ticket type. Buyers see them in this order.'}
                        action={<Button variant="secondary" size="sm" className="h-10" onClick={() => setList('tiers', l => [...l, blankTier()])}><Plus size={14} /> {trip ? 'Add package' : 'Add type'}</Button>}>
                        <div className="space-y-3">
                            {form.tiers.map((t, i) => (
                                <TierCard key={t.id} tier={t} index={i} count={form.tiers.length} sold={soldByTier[t.id] || 0} trip={trip}
                                    uploading={uploading === `tier-${t.id}`}
                                    onUpload={(f) => upload(f, `tier-${t.id}`, (url) => setList('tiers', l => l.map(x => (x.id === t.id ? { ...x, image: url } : x))))}
                                    onChange={(next) => setList('tiers', l => l.map((x, j) => (j === i ? next : x)))}
                                    onMove={(d) => moveTier(i, d)}
                                    onRemove={() => setList('tiers', l => l.filter((_, j) => j !== i))} />
                            ))}
                        </div>
                        {trip && (
                            <div className="space-y-2 rounded-2xl border border-black/[0.08] p-3 dark:border-white/[0.1]">
                                <p className="text-[13px] font-bold">Pay part now, the rest later</p>
                                <p className="text-[12px] text-gray-500">Give a package a “Pay now to book” amount and travellers can hold a spot with it. By the date below they pay the balance and add every traveller’s ID and an emergency contact. After that date the booking shows as Overdue in Ghumi Ghumi → Bookings, where you can cancel it or give more time.</p>
                                <Field label="Balance and traveller details due by" hint={form.tiers.some(t => Number(t.bookingAmount) > 0) ? 'End of this day, India time' : 'Travellers who pay in full still add their details by this date'}>
                                    <ThemedDate className={cn(fieldCls, 'sm:max-w-[240px]')} type="date" max={form.date || undefined} value={form.balanceDueDate} onChange={(e) => set({ balanceDueDate: e.target.value })} />
                                </Field>
                            </div>
                        )}
                        <div className="grid gap-3 rounded-2xl bg-black/[0.02] p-3 dark:bg-white/[0.02] sm:grid-cols-2">
                            <Field label={trip ? 'Total spots' : 'Total capacity'} optional hint={trip ? 'Across every package' : 'Across every ticket type'}>
                                <input className={fieldCls} type="number" inputMode="numeric" min="0" value={form.ticketCapacity} onChange={(e) => set({ ticketCapacity: e.target.value })} placeholder="No limit" />
                            </Field>
                            <Field label={trip ? 'People per booking' : 'Tickets per order'} optional hint="Up to 20; blank is 10">
                                <input className={fieldCls} type="number" inputMode="numeric" min="1" max="20" value={form.maxPerOrder} onChange={(e) => set({ maxPerOrder: e.target.value })} placeholder="10" />
                            </Field>
                            <Field label="Sales open" optional hint="Blank: open now">
                                <ThemedDate className={fieldCls} type="datetime-local" value={form.salesStart} onChange={(e) => set({ salesStart: e.target.value })} />
                            </Field>
                            <Field label="Sales close" optional hint={trip ? 'Blank: end of the day the trip starts' : 'Blank: end of the event day'}>
                                <ThemedDate className={fieldCls} type="datetime-local" value={form.salesEnd} onChange={(e) => set({ salesEnd: e.target.value })} />
                            </Field>
                            <div className="sm:col-span-2">
                                <Toggle label="Pause sales" hint="Nobody can buy until you switch this off. The page stays up." checked={form.salesPaused} onChange={(v) => set({ salesPaused: v })} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <p className="text-[13px] font-bold">{trip ? 'What travellers get' : 'What buyers get'}</p>
                            <Choice value={form.delivery} onChange={(v) => set({ delivery: v })} options={TICKET_DELIVERY} />
                            <p className="text-[12px] text-gray-500">{form.delivery === 'guestlist'
                                ? 'Their name (as “Name + guests” for more than one) goes on the guestlist. They’re told by email, on WhatsApp and in the app. Nothing to scan: the door checks the name on the check-in list.'
                                : form.delivery === 'confirmation'
                                    ? 'They get a confirmation with their booking reference, without a QR code. The door checks the name or reference on the check-in list.'
                                    : 'They get a ticket with a QR code by email, on WhatsApp and in the app. The gate scans it.'}</p>
                        </div>
                        <Field label={trip ? 'Note above the packages' : 'Note above the tickets'} optional>
                            <input className={fieldCls} value={form.ticketingDescription} onChange={(e) => set({ ticketingDescription: e.target.value })} placeholder={trip ? 'Prices are per person. Book by 20 Dec to hold your seat.' : 'Prices go up on 1 Nov. Kids under 5 enter free.'} />
                        </Field>
                    </Card>
                    <Card title="Payments" hint={trip ? 'Razorpay takes every payment: UPI, cards and netbanking. A booking is confirmed the moment its payment goes through.' : 'Razorpay takes every payment: UPI, cards and netbanking. Tickets are issued the moment a payment goes through.'}>
                        <Toggle label="Take bookings without payment" hint="Every ticket becomes free: buyers skip payment and get their pass straight away. Your ticket prices are kept, so turning this off brings them back."
                            checked={form.payments.free} onChange={(v) => set({ payments: { ...form.payments, free: v } })} />
                        {!form.payments.free && (
                            <p className="flex flex-wrap items-center gap-2 text-[13px] text-gray-600 dark:text-zinc-400">
                                <span className="font-semibold text-gray-900 dark:text-white">Razorpay</span>
                                {gatewayReady === false ? <Badge tone="amber">Not set up</Badge> : gatewayReady ? <Badge tone="green">Ready</Badge> : null}
                                <span>{gatewayReady === false ? 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel. Razorpay charges its fee on each payment.' : 'Razorpay charges its fee on each payment.'}</span>
                            </p>
                        )}
                        {form.payments.free
                            ? <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-400">Payments are off: every ticket is free for buyers.</p>
                            : !paidTiers && <p className="text-[12px] text-gray-500">Every ticket type is free right now, so nobody pays.</p>}
                    </Card>
                    </StepPanel>

                    <StepPanel id="map" step={active}>
                    {!trip && <Card>
                        <Toggle label="Show a venue map" hint="Off: the event page and checkout skip the map and list the ticket types. Your map is kept for later."
                            checked={form.showVenueMap} onChange={(v) => set({ showVenueMap: v })} />
                        {form.showVenueMap && <VenueMapBuilder value={form.venueMap} onChange={(m) => set({ venueMap: m })} tiers={form.tiers} />}
                        {extras && (
                            <div className="max-w-md">
                                <ImageSlot label={uploading === 'layout' ? 'Venue picture · uploading…' : 'Venue picture (optional)'} hint="A floor plan image, shown when there’s no drawn map" aspect="aspect-[16/10]" contain
                                    previewUrl={options.venueLayout} url={options.venueLayout}
                                    onFile={(f) => upload(f, 'layout', (url) => setOption({ venueLayout: url }))}
                                    onUrl={(v) => setOption({ venueLayout: v })} onClear={() => setOption({ venueLayout: '' })}
                                    onPaste={pasteInto('layout', (url) => setOption({ venueLayout: url }))} />
                            </div>
                        )}
                    </Card>}
                    </StepPanel>

                    <StepPanel id="guestlist" step={active}>
                    {extras && (
                        <Card><div><GuestlistOptions form={options} set={setOption} error={showProblems ? guestlistProblem(options) : ''} /></div></Card>
                    )}
                    </StepPanel>

                    <StepPanel id="listing" step={active}>
                    <Card>
                        <Choice
                            value={form.listed ? 'public' : 'link'}
                            // Back to public: both Upcoming switches on again (link only saved them off).
                            onChange={(v) => set(v === 'public' ? { listed: true, showOnSite: true, showInApp: true } : { listed: false })}
                            options={[
                                { value: 'public', label: 'Public', hint: 'Listed in the app’s Explore. Anyone can find it and buy.' },
                                { value: 'link', label: 'Link only', hint: 'Not listed anywhere. Only people you send the link to can buy.' },
                            ]}
                        />
                        {form.listed ? (
                            <>
                                <Toggle label="newbi.live home · Upcoming" hint="In the Upcoming section on the website's home page" checked={form.showOnSite} onChange={(v) => set({ showOnSite: v })} />
                                <Toggle label="App home · Upcoming" hint="In the Upcoming rail on the app's Home" checked={form.showInApp} onChange={(v) => set({ showInApp: v })} />
                                {extras && <Toggle label="Pin to the top" hint="Shown first in lists" checked={options.isPinned} onChange={(v) => setOption({ isPinned: v })} />}
                            </>
                        ) : (
                            <p className="text-[12px] text-gray-500">Off Explore, the app’s Home and the website. The link works as usual: share it on WhatsApp, Instagram or by email.</p>
                        )}
                        {previewUrl ? (
                            <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] p-1.5 pl-3 dark:border-white/[0.1]">
                                <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-[13px] font-bold text-gray-950 underline decoration-black/25 underline-offset-4 hover:decoration-current dark:text-white dark:decoration-white/30">
                                    {previewUrl.replace(/^https?:\/\//, '')}
                                </a>
                                <Button type="button" variant="secondary" className="h-10 shrink-0" onClick={copyLink}>
                                    {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy link'}
                                </Button>
                            </div>
                        ) : (
                            <p className="text-[12px] text-gray-500">The link to share appears here once the sale is saved.</p>
                        )}
                    </Card>
                    {offerDraft && (
                        <Card title="When you publish" hint={form.listed ? 'Both are off until you turn them on' : undefined}>
                            {form.listed ? (
                                <>
                                    <Toggle label="Notify everyone" hint="An in-app and push notification to every app user" checked={notify} onChange={setNotify} />
                                    <Toggle label="Post to Announcements" hint="Adds it to the announcements feed" checked={announce} onChange={setAnnounce} />
                                </>
                            ) : <p className="text-[13px] text-gray-500">A link-only sale isn’t announced to anyone.</p>}
                        </Card>
                    )}
                    </StepPanel>
                </form>
        </EditorFrame>
        <FormatFillSheet
            open={formatOpen}
            onClose={() => setFormatOpen(false)}
            thing="ticket sale"
            format={SALE_FORMAT} example={SALE_FORMAT_EXAMPLE} prompt={SALE_FORMAT_PROMPT} fileName="newbi-ticket-sale-format.txt"
            attach="the poster, the artist’s details, or your rough notes"
            neverMadeUp="prices, dates, artists or links"
            leftOut="The banner, logos, artist photos, venue map and payments aren’t part of the format: add them in the editor."
            keeps={editing ? 'Ticket types and artists with the same name are updated; the others stay.' : 'Its ticket types and line-up replace the ones here.'}
            parse={parseSaleFormat}
            onFill={(patch) => setForm(f => applySaleFormat(f, patch, { editing }))}
            needs={stillNeeded}
            onDone={() => jump('show')}
        />
        {confirmEl}
        </>
    );
};

export default TicketSaleEditor;
