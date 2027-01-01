import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Ticket from '../../icons/ticket';
import Plus from '../../icons/plus';
import Send from '../../icons/send';
import Sparkles from '../../icons/sparkles';
import Copy from '../../icons/copy';
import Pencil from '../../icons/pencil';
import EyeOff from '../../icons/eye-off';
import Eye from '../../icons/eye';
import ExternalLink from '../../icons/external-link';
import MoreHorizontal from '../../icons/ellipsis';
import AlertTriangle from '../../icons/triangle-alert';
import Clock from '../../icons/clock';
import MousePointerClick from '../../icons/mouse-pointer-click';
import CheckCircle from '../../icons/circle-check';
import TrendingUp from '../../icons/trending-up';
import RefreshCw from '../../icons/refresh-cw';
import Music from '../../icons/music';
import Zap from '../../icons/zap';
import Star from '../../icons/star';
import Trash2 from '../../icons/trash-2';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import Sheet from '../../components/admin/Sheet';
import ThemedDate from '../../components/admin/ThemedDate';
import CityInput from '../../components/admin/CityInput';
import { Button, Badge, SearchInput, SegmentedTabs, EmptyState, StatTile, Menu, MenuItem } from '../../components/admin/ui';
import { Panel } from '../../components/admin/ticketing/kit';
import { Field, areaCls, fieldCls } from '../../components/admin/uploads/UploadKit';
import { ImagePicker } from '../../components/admin/content/ContentKit';
import ImportShowsSheet from '../../components/admin/ImportShowsSheet';
import WeekendNoteSheet from '../../components/admin/WeekendNoteSheet';
import LineupEditor from '../../components/admin/events/LineupEditor';
import SongsCheckSheet, { unsureArtists } from '../../components/admin/shows/SongsCheckSheet';
import { BulkBar, SelectBox } from '../../components/admin/forms/kit';
import AutoShowsSheet from '../../components/admin/shows/AutoShowsSheet';
import SavedArtistsSheet from '../../components/admin/shows/SavedArtistsSheet';
import { artistsOf, fillArtists } from '../../components/admin/shows/fillArtists';
import { askConfirm } from '../../components/ui/askConfirm';
import { artistRow, lineupProblem } from '../../lib/artists';
import { loadSavedArtists } from '../../lib/savedArtists';
import { canSeeOutreach } from '../../components/admin/campaigns/outreach/outreachApi';
import StudioSelect from '../../components/ui/StudioSelect';
import { brandThumb } from '../../lib/brandThumbs';
import { sizedImage } from '../../lib/image';
import { copyToClipboard } from '../../lib/clipboard';
import { REFUSES_US, SHOW_TYPES, goPath, lastDay, missingToPublish, platformOf } from '../../lib/showListings';
import { showsApi } from '../../lib/showsApi';
import { useStore } from '../../lib/store';
import { useJobFinished } from '../../lib/backgroundJobs';
import { APP_ORIGIN } from '../../app/host';

/*
 * Shows sold on other apps, listed on Explore (api/_lib/showListings.js).
 * Paste a ticket link: the server reads what the page says and fills the form,
 * a person checks it and publishes. Many at once: "Add with Claude"
 * (components/admin/ImportShowsSheet). Shows we sell ourselves are in Ticket sales.
 * "To check" holds drafts and anything the daily check or a visitor flagged.
 * Drafts whose ticket page couldn't be read can be looked at again, all together.
 * "Automatic" lets sure matches go live by themselves and the weekly list send
 * itself (components/admin/shows/AutoShowsSheet, api/_lib/showAuto.js).
 * Each show's page also gets its artists, their songs and what to know before
 * going, read from the ticket page (components/admin/shows).
 */

const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);
const EMPTY = { title: '', type: '', description: '', image: '', artists: [], date: '', endDate: '', time: '', gates: '', venue: '', city: '', national: false, mapUrl: '', priceFrom: '', priceTo: '', free: false, age: '', ticketUrl: '', platform: '', code: '', codeNote: '', pinned: false, promoted: false, campus: false, soldOut: false, info: {}, know: '', address: '', endTime: '', ticketTypes: [], detailsAt: null, student: {} };
const toForm = (s = {}) => ({ ...EMPTY, ...Object.fromEntries(Object.entries(s).filter(([k, v]) => k in EMPTY && v !== null && v !== undefined)), info: s.info || {}, know: (s.know || []).join('\n'), artists: artistsOf(s).map(artistRow) });
const shareLinkOf = (s, from) => `${APP_ORIGIN}${goPath(s.go, from)}`;
const niceDate = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'No date');
const SEATING = [['', 'Not set'], ['standing', 'Standing'], ['seated', 'Seated'], ['mixed', 'Standing and seated']].map(([value, label]) => ({ value, label }));
const VENUE_TYPES = [['', 'Not set'], ['indoor', 'Indoor'], ['outdoor', 'Outdoor'], ['both', 'Indoor and outdoor']].map(([value, label]) => ({ value, label }));
const SOURCE = { explore: 'Explore', show: 'Show page', home: 'Home', whatsapp: 'WhatsApp', instagram: 'Instagram', creator: 'Creators', email: 'Email', link: 'Other links' };

const copy = async (text, done) => { const ok = await copyToClipboard(text); toast(ok ? done : 'Select it and copy it by hand.', ok ? 'success' : 'error'); };

const Tick = ({ checked, onChange, label, hint }) => (
    <label className="flex cursor-pointer items-start gap-3 py-1.5 text-[14px]">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600" />
        <span><span className="font-bold">{label}</span>{hint && <span className="block text-[12px] text-gray-500">{hint}</span>}</span>
    </label>
);

const ShowSheet = ({ open, show, onClose, onSaved }) => {
    const [link, setLink] = useState('');
    const [form, setForm] = useState(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [duplicate, setDuplicate] = useState(false);
    useEffect(() => {
        if (!open) return;
        setLink(''); setNote(''); setBusy(''); setError(''); setDuplicate(false);
        setForm(show ? toForm(show) : null);
    }, [open, show]);
    const set = (patch) => setForm(f => ({ ...f, ...patch }));
    const setInfo = (patch) => setForm(f => ({ ...f, info: { ...f.info, ...patch } }));
    const setStudent = (key) => (e) => setForm(f => ({ ...f, student: { ...f.student, [key]: e.target.value } }));
    const text = (key) => ({ value: form[key], onChange: e => set({ [key]: e.target.value }), className: fieldCls });

    const read = async (e) => {
        e.preventDefault();
        setBusy('read'); setError('');
        const res = await showsApi('admin-read', { url: link.trim() }, { timeoutMs: 45000 });
        setBusy('');
        if (!res.ok) { setError(res.error); return; }
        setNote(res.data.note || '');
        setForm(toForm(res.data.show));
    };
    const save = async (publish) => {
        const problem = lineupProblem(form.artists);
        if (problem) { setError(problem); return; }
        const st = form.student;
        if (Object.values(st).some(x => String(x ?? '').trim()) && !(Number(st.price) > 0 && String(st.code || '').trim())) { setError('The student price needs both a price and a code.'); return; }
        setBusy(publish ? 'publish' : 'save'); setError('');
        const res = await showsApi('admin-save', { id: show?.id, show: form, publish, allowDuplicate: duplicate }, { timeoutMs: 45000 });
        setBusy('');
        if (!res.ok) { setDuplicate(res.code === 'DUPLICATE'); setError(res.code === 'DUPLICATE' ? `${res.error} Save again to keep both.` : res.error); return; }
        toast(publish ? 'It’s live. Explore shows it within a few minutes.' : 'Saved.');
        onSaved(res.data.show);
        onClose();
    };
    const missing = form ? missingToPublish({ ...form, priceFrom: Number(form.priceFrom), platform: form.platform || platformOf(form.ticketUrl) }) : [];
    const live = show?.status === 'live';
    const guessed = unsureArtists(show ? [show] : []).map(a => a.name);

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={show ? 'Edit show' : 'Add a show'}
            subtitle={form ? undefined : 'For shows sold on District, BookMyShow and other apps'}
            footer={form && (
                <div className="w-full space-y-2.5">
                    {error && <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{error}</p>}
                    {!error && missing.length > 0 && <p className="text-[12px] text-gray-500">To publish, add {missing.join(', ')}.</p>}
                    <div className="flex gap-2">
                        {!live && <Button variant="secondary" className="h-11 flex-1" onClick={() => save(false)} disabled={Boolean(busy) || !form.title}>{busy === 'save' ? 'Saving…' : 'Save draft'}</Button>}
                        <Button variant="accent" className="h-11 flex-1" onClick={() => save(true)} disabled={Boolean(busy) || missing.length > 0}>{busy === 'publish' ? 'Saving…' : live ? 'Save' : 'Publish'}</Button>
                    </div>
                </div>
            )}
        >
            {!form ? (
                <form onSubmit={read} className="space-y-4">
                    <Field label="Ticket page link">
                        <input type="url" inputMode="url" autoFocus value={link} onChange={e => setLink(e.target.value)} placeholder="https://www.district.in/events/…" className={fieldCls} />
                    </Field>
                    {error && <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{error}</p>}
                    <Button type="submit" variant="accent" className="h-11 w-full" disabled={!link.trim() || busy === 'read'}>{busy === 'read' ? 'Reading the page…' : 'Read the page'}</Button>
                    <button type="button" onClick={() => setForm(toForm({ ticketUrl: link.trim() }))} className="h-10 w-full text-[13px] font-bold text-gray-500">Fill it in by hand</button>
                </form>
            ) : (
                <div className="space-y-5">
                    {note && <p className="rounded-xl bg-amber-500/10 p-3 text-[13px] font-semibold text-amber-800 dark:text-amber-300">{note}</p>}
                    {show?.flags?.length > 0 && <ul className="space-y-1 rounded-xl bg-amber-500/10 p-3 text-[13px] font-semibold text-amber-800 dark:text-amber-300">{show.flags.map(f => <li key={f}>{f}</li>)}</ul>}
                    <ImagePicker label="Banner" hint="Taken from the ticket page. Change it if there’s a better one" value={form.image} onChange={image => set({ image })} optional />
                    <Field label="Show"><input {...text('title')} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Type"><StudioSelect name="type" value={form.type} onChange={e => set({ type: e?.target ? e.target.value : e })} options={SHOW_TYPES.map(v => ({ value: v, label: v }))} placeholder="Pick one" /></Field>
                        <Field label="Age limit" optional><input {...text('age')} placeholder="18+" /></Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Date"><ThemedDate type="date" className={fieldCls} value={form.date} onChange={e => set({ date: e.target.value })} /></Field>
                        <Field label="Last day" optional><ThemedDate type="date" min={form.date || undefined} className={fieldCls} value={form.endDate} onChange={e => set({ endDate: e.target.value })} /></Field>
                        <Field label="Starts" optional><ThemedDate type="time" className={fieldCls} value={form.time} onChange={e => set({ time: e.target.value })} /></Field>
                        <Field label="Gates open" optional><ThemedDate type="time" className={fieldCls} value={form.gates} onChange={e => set({ gates: e.target.value })} /></Field>
                    </div>
                    <Field label="Venue"><input {...text('venue')} /></Field>
                    <Field label="City"><CityInput value={form.city} onChange={city => set({ city })} className={fieldCls} /></Field>
                    <Tick checked={form.national} onChange={national => set({ national })} label="Show in every city" hint="For festivals people travel to" />
                    <Field label="Map link" optional><input type="url" {...text('mapUrl')} /></Field>
                    <Tick checked={form.free} onChange={free => set({ free })} label="Free entry" />
                    {!form.free && (
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Price from (₹)"><input inputMode="numeric" {...text('priceFrom')} /></Field>
                            <Field label="Up to (₹)" optional><input inputMode="numeric" {...text('priceTo')} /></Field>
                        </div>
                    )}
                    <section className="space-y-3">
                        <h3 className="text-[15px] font-bold">Line-up</h3>
                        {guessed.length > 0 && <p className="rounded-xl bg-amber-500/10 p-3 text-[13px] font-semibold text-amber-800 dark:text-amber-300">Songs for {guessed.join(', ')} were found by name. Play one to check it’s them. Saving puts them on the page.</p>}
                        <LineupEditor rows={form.artists} onChange={fn => setForm(f => ({ ...f, artists: fn(f.artists) }))} onBusyChange={b => setBusy(b ? 'artist' : '')} />
                    </section>
                    <Field label="About" optional><textarea rows={4} value={form.description} onChange={e => set({ description: e.target.value })} className={areaCls} placeholder="In our own words" /></Field>
                    <section className="space-y-3">
                        <h3 className="text-[15px] font-bold">Good to know</h3>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Ends" optional><ThemedDate type="time" className={fieldCls} value={form.endTime} onChange={e => set({ endTime: e.target.value })} /></Field>
                            <Field label="Language" optional><input className={fieldCls} value={form.info.languages || ''} onChange={e => setInfo({ languages: e.target.value })} placeholder="Hindi, English" /></Field>
                            <Field label="Seating" optional><StudioSelect name="seating" value={form.info.seating || ''} onChange={e => setInfo({ seating: e?.target ? e.target.value : e })} options={SEATING} placeholder="Not set" /></Field>
                            <Field label="Venue type" optional><StudioSelect name="venueType" value={form.info.venueType || ''} onChange={e => setInfo({ venueType: e?.target ? e.target.value : e })} options={VENUE_TYPES} placeholder="Not set" /></Field>
                        </div>
                        <Field label="Full address" optional><input {...text('address')} /></Field>
                        <Field label="Dress code" optional><input className={fieldCls} value={form.info.dressCode || ''} onChange={e => setInfo({ dressCode: e.target.value })} /></Field>
                        <div>
                            <Tick checked={Boolean(form.info.parking)} onChange={parking => setInfo({ parking })} label="Parking available" />
                            <Tick checked={Boolean(form.info.accessible)} onChange={accessible => setInfo({ accessible })} label="Wheelchair accessible" />
                        </div>
                        <Field label="Things to know" hint="One per line" optional><textarea rows={4} value={form.know} onChange={e => set({ know: e.target.value })} className={areaCls} placeholder={'Bring a government photo ID\nNo re-entry once you leave'} /></Field>
                    </section>
                    <Field label="Ticket link"><input type="url" {...text('ticketUrl')} /></Field>
                    <Field label="Sold on"><input {...text('platform')} placeholder={platformOf(form.ticketUrl) || 'District'} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Newbi code" optional><input {...text('code')} /></Field>
                        <Field label="What it gives" optional><input {...text('codeNote')} placeholder="10% off on District" /></Field>
                    </div>
                    <section className="space-y-3">
                        <div>
                            <h3 className="text-[15px] font-bold">Student price</h3>
                            <p className="text-[13px] text-gray-500">Only one the organiser has agreed. Verified students see the price and code; everyone else sees that there is one.</p>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Price (₹)" optional><input inputMode="numeric" className={fieldCls} value={form.student.price || ''} onChange={setStudent('price')} /></Field>
                            <Field label="Code" optional><input className={fieldCls} value={form.student.code || ''} onChange={setStudent('code')} /></Field>
                            <Field label="How many" hint="Empty for no limit" optional><input inputMode="numeric" className={fieldCls} value={form.student.places || ''} onChange={setStudent('places')} /></Field>
                            <Field label="Until" optional><ThemedDate type="date" max={form.endDate || form.date || undefined} className={fieldCls} value={form.student.until || ''} onChange={setStudent('until')} /></Field>
                        </div>
                        <Field label="What to tell them" optional><input className={fieldCls} value={form.student.note || ''} onChange={setStudent('note')} placeholder="Type it on District. Bring your college ID." /></Field>
                    </section>
                    <div>
                        <Tick checked={form.pinned} onChange={pinned => set({ pinned })} label="Feature it" hint="Up front in the cards on Explore" />
                        <Tick checked={form.promoted} onChange={promoted => set({ promoted })} label="Paid placement" hint="First on Explore, always marked “Promoted”" />
                        <Tick checked={form.campus} onChange={campus => set({ campus })} label="Show on Campus" hint="For shows students would go to. One with a student price is there anyway" />
                        <Tick checked={form.soldOut} onChange={soldOut => set({ soldOut })} label="Sold out" />
                    </div>
                </div>
            )}
        </Sheet>
    );
};

const TapsSheet = ({ show, onClose }) => {
    const [data, setData] = useState(null);
    useEffect(() => { setData(null); if (show) showsApi('admin-taps', { id: show.id }).then(r => setData(r.ok ? r.data : { error: r.error })); }, [show]);
    const total = Object.values(data?.by || {}).reduce((a, b) => a + b, 0);
    return (
        <Sheet open={Boolean(show)} onClose={onClose} title="Ticket taps" subtitle={show?.title}>
            {!data ? <p className="text-[14px] text-gray-500">Loading…</p> : data.error ? <p className="text-[14px] font-semibold text-red-700 dark:text-red-400">{data.error}</p> : !total ? <p className="text-[14px] text-gray-500">No taps yet.</p> : (
                <div className="space-y-6 text-[14px]">
                    <ul className="space-y-3">
                        {Object.entries(data.by).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                            <li key={k}>
                                <span className="flex justify-between font-bold"><span>{SOURCE[k] || k}</span><span className="tabular-nums">{n}</span></span>
                                <span className="mt-1 block h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08]"><span className="block h-full rounded-full bg-orange-500" style={{ width: `${(n / total) * 100}%` }} /></span>
                            </li>
                        ))}
                    </ul>
                    {data.creators?.length > 0 && (
                        <div>
                            <p className="font-bold">From creators’ links</p>
                            <ul className="mt-1 divide-y divide-black/[0.06] dark:divide-white/[0.08]">{data.creators.map((c, i) => <li key={i} className="flex justify-between py-2"><span>{c.name}</span><span className="font-bold tabular-nums">{c.taps}</span></li>)}</ul>
                        </div>
                    )}
                    <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">{data.days.map(d => <li key={d.day} className="flex justify-between py-2"><span>{niceDate(d.day)}</span><span className="font-bold tabular-nums">{d.total}</span></li>)}</ul>
                    <p className="text-[12px] text-gray-500">Taps show interest, not tickets sold.</p>
                </div>
            )}
        </Sheet>
    );
};

const Row = ({ s, today, onEdit, onStatus, onTaps, onCheck, onDelete, selected, onSelect }) => {
    const over = s.date && lastDay(s) < today;
    const flagged = s.status === 'live' && s.flags?.length > 0;
    const missing = s.status === 'draft' ? missingToPublish(s) : [];
    // What our own look at the ticket page found, for a show that came from Claude's list.
    const checked = s.status === 'draft' && { match: 'Matches its ticket page', unread: REFUSES_US.includes(s.platform) ? `${s.platform} doesn’t let our server check. Open it and compare.` : `We couldn’t read its page${s.platform ? ` on ${s.platform}` : ''}. Open it and compare.` }[s.check];
    return (
        <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-1">
            <SelectBox checked={selected} onChange={onSelect} label={`Select ${s.title}`} className="-ml-2.5" />
            <button type="button" onClick={() => onEdit(s)} className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
                <img src={sizedImage(s.image || brandThumb(s.title), 160)} alt="" className="aspect-video w-24 shrink-0 rounded-lg bg-[#0b0d12] object-cover" />
                <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold">{s.title}</span>
                    <span className="block truncate text-[13px] text-gray-500">{[niceDate(s.date), s.venue, s.city].filter(Boolean).join(' · ')}</span>
                    {(flagged || (s.status === 'draft' && s.flags?.length > 0)) && <span className="mt-0.5 block text-[12px] font-semibold text-amber-700 dark:text-amber-300">{s.flags.join('. ')}</span>}
                    {checked && <span className={`mt-0.5 block text-[12px] font-semibold ${s.check === 'match' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>{checked}</span>}
                    {s.status === 'live' && s.autoAt && !flagged && <span className="mt-0.5 block text-[12px] text-gray-500">Went live by itself</span>}
                    {missing.length > 0 && <span className="mt-0.5 block text-[12px] text-gray-500">Still needs {missing.join(', ')}</span>}
                    {s.status === 'draft' && !s.image && <span className="mt-0.5 block text-[12px] text-gray-500">No banner, so it shows a Newbi one</span>}
                </span>
            </button>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                <span className="mr-auto flex items-center gap-2 sm:mr-1">
                    <Badge tone={over ? 'gray' : s.status === 'live' ? (flagged ? 'amber' : 'green') : s.status === 'hidden' ? 'gray' : 'amber'}>{over ? 'Over' : s.status === 'live' ? (flagged ? 'Check' : 'Live') : s.status === 'hidden' ? 'Hidden' : 'Draft'}</Badge>
                    {s.soldOut && <Badge tone="gray">Sold out</Badge>}
                    {s.status === 'live' && <span className="whitespace-nowrap text-[13px] tabular-nums text-gray-500">{s.taps || 0} taps · {s.going || 0} going</span>}
                </span>
                {s.status === 'draft' && !over && !missing.length && !s.flags?.length && <Button variant="secondary" className="h-10" onClick={() => onStatus(s, 'live')}>Publish</Button>}
                {s.status === 'draft' && s.ticketUrl && <Button as="a" href={s.ticketUrl} target="_blank" rel="noopener noreferrer" variant="ghost" className="h-10 w-10 px-0" aria-label={`Open the ticket page for ${s.title}`}><ExternalLink size={16} /></Button>}
                {flagged && <Button variant="secondary" className="h-10" onClick={() => onStatus(s, 'live')}><CheckCircle size={14} /> It’s right</Button>}
                <Menu title="Show actions" trigger={({ toggle }) => <Button variant="ghost" onClick={toggle} aria-label={`More for ${s.title}`} className="h-10 w-10 px-0"><MoreHorizontal size={17} /></Button>}>
                    <MenuItem icon={Pencil} onClick={() => onEdit(s)}>Edit</MenuItem>
                    {s.status === 'live' && <MenuItem icon={TrendingUp} onClick={() => onTaps(s)}>See ticket taps</MenuItem>}
                    {s.status === 'live' && <MenuItem icon={Copy} onClick={() => copy(`${APP_ORIGIN}/shows/${s.id}`, 'Show page link copied.')}>Copy show page link</MenuItem>}
                    {s.status === 'live' && <MenuItem icon={Copy} hint="Counted as Instagram" onClick={() => copy(shareLinkOf(s, 'instagram'), 'Ticket link copied.')}>Copy ticket link for Instagram</MenuItem>}
                    {s.status === 'live' && <MenuItem icon={Copy} hint="Counted as WhatsApp" onClick={() => copy(shareLinkOf(s, 'whatsapp'), 'Ticket link copied.')}>Copy ticket link for WhatsApp</MenuItem>}
                    {s.status === 'draft' && s.ticketUrl && <MenuItem icon={RefreshCw} hint="Takes the price from its ticket page" onClick={() => onCheck([s])}>Check it again</MenuItem>}
                    {s.ticketUrl && <MenuItem icon={ExternalLink} as="a" href={s.ticketUrl} target="_blank" rel="noopener noreferrer">Open ticket page</MenuItem>}
                    {s.status === 'live' ? <MenuItem icon={EyeOff} onClick={() => onStatus(s, 'hidden')}>Hide from Explore</MenuItem> : !over && <MenuItem icon={Eye} onClick={() => onStatus(s, 'live')}>Publish</MenuItem>}
                    {s.status === 'draft' && <MenuItem icon={EyeOff} hint="Keeps it out of the next list too" onClick={() => onStatus(s, 'hidden')}>Don’t list this one</MenuItem>}
                    <MenuItem icon={Trash2} danger onClick={() => onDelete([s])}>Delete</MenuItem>
                </Menu>
            </div>
        </li>
    );
};

const ShowListings = () => {
    const [rows, setRows] = useState(null);
    const [today, setToday] = useState('');
    const [loadError, setLoadError] = useState('');
    const [filter, setFilter] = useState('live');
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState(null); // null | 'new' | a show
    const [taps, setTaps] = useState(null);
    const [note, setNote] = useState(false);
    const [importing, setImporting] = useState(false);
    const [checking, setChecking] = useState(null); // { done, of }
    const [filling, setFilling] = useState(null); // { done, of }
    const [auto, setAuto] = useState(null); // { on, connected, connectedAt, last }
    const [autoOpen, setAutoOpen] = useState(false);
    const [publishing, setPublishing] = useState(null); // { done, of }
    const [songs, setSongs] = useState(false);
    const [artists, setArtists] = useState(false);
    const [selected, setSelected] = useState(() => new Set());
    const [deleting, setDeleting] = useState(null); // { done, of }
    const role = useStore(s => s.user?.role);

    const load = useCallback(async () => {
        const res = await showsApi('admin-list', {});
        if (!res.ok) { setLoadError(res.error); return; }
        setLoadError(''); setRows(res.data.shows); setToday(res.data.today); setAuto(res.data.auto || null);
        if (res.data.shows.some(s => s.status === 'draft' || s.flags?.length)) setFilter('check');
    }, []);
    useEffect(() => { load(); }, [load]);
    // A list still being added when you left and came back: this page hasn't got its shows yet.
    const tookImport = useRef(false);
    useJobFinished('import-shows', () => { if (!tookImport.current) load(); tookImport.current = false; });
    const replace = (next) => setRows(list => ((list || []).some(r => r.id === next.id) ? list.map(r => (r.id === next.id ? next : r)) : [next, ...(list || [])]));
    const status = async (s, to) => {
        const res = await showsApi('admin-status', { id: s.id, status: to });
        if (!res.ok) { toast(res.error, 'error'); return; }
        replace(res.data.show);
        toast(to === 'live' ? 'It’s live.' : 'Hidden from Explore.');
    };
    // Several drafts in one press. Ones we couldn't check are asked about first.
    const publishAll = async (list) => {
        if (publishing || !list.length) return;
        const blind = list.filter(s => s.check !== 'match').length;
        if (blind && !(await askConfirm({ title: list.length === 1 ? `Publish ${list[0].title}?` : `Publish ${list.length} shows?`, body: `${blind === list.length ? (blind === 1 ? 'It hasn’t' : 'They haven’t') : `${blind} of them ${blind === 1 ? 'hasn’t' : 'haven’t'}`} been checked against the ticket page. If a date, venue or price is wrong, people will see it.`, confirmLabel: 'Publish anyway', cancelLabel: 'Not yet' }))) return;
        let done = 0;
        for (const s of list) {
            setPublishing({ done, of: list.length });
            const res = await showsApi('admin-status', { id: s.id, status: 'live' });
            if (!res.ok) { toast(done ? `${done} are live, then it stopped: ${res.error}` : res.error, 'error'); break; }
            replace(res.data.show);
            done += 1;
        }
        setPublishing(null);
        setSelected(new Set());
        if (done === list.length) toast(done === 1 ? 'It’s live.' : `${done} shows are live.`);
    };
    // A few at a time: each one opens a page on someone else's site.
    const checkAgain = async (list) => {
        if (checking) return;
        let read = 0;
        let error = '';
        for (let i = 0; i < list.length && !error; i += 6) {
            setChecking({ done: i, of: list.length });
            const res = await showsApi('admin-check', { ids: list.slice(i, i + 6).map(s => s.id) }, { timeoutMs: 60000 });
            if (!res.ok) { error = res.error; break; }
            res.data.shows.forEach(replace);
            read += res.data.shows.filter(s => s.check !== 'unread').length;
        }
        setChecking(null);
        if (error) toast(error, 'error');
        else if (list.length === 1) toast(read ? 'Checked against its ticket page.' : 'We still couldn’t read its page. Open it and compare.', read ? 'success' : 'error');
        else toast(read === list.length ? `All ${read} checked.` : `${read} of ${list.length} checked.`);
    };
    // Songs, artists and what to know: the ticket page first (six at a time), then songs show by show. Leaving the
    // page stops it; what's done is saved, and the rest is offered again.
    const alive = useRef(true);
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    const fillPages = async (list) => {
        if (filling || !list.length) return;
        setFilling({ done: 0, of: list.length });
        const ready = list.filter(s => s.detailsAt);
        const thin = list.filter(s => !s.detailsAt);
        let error = '';
        let missed = 0;
        for (let i = 0; i < thin.length && !error && alive.current; i += 6) {
            const res = await showsApi('admin-details', { ids: thin.slice(i, i + 6).map(s => s.id) }, { timeoutMs: 60000 });
            if (!res.ok) { error = res.error; break; }
            res.data.shows.forEach(replace);
            ready.push(...res.data.shows);
        }
        for (const [i, s] of ready.entries()) {
            if (error || !alive.current) break;
            setFilling({ done: i, of: list.length });
            const res = await fillArtists(s).catch(() => ({ ok: false, error: 'Apple is asking us to slow down. Try the rest in a few minutes.' }));
            if (res.ok) { replace(res.show); if (res.missed) missed += 1; } else error = res.error;
        }
        if (!alive.current) return;
        setFilling(null);
        if (error) toast(error, 'error');
        else if (missed) toast(`Artists on ${missed} ${missed === 1 ? 'show' : 'shows'} couldn’t be looked up. Press “Fill them in” again in a few minutes.`, 'warning');
        else toast(list.length === 1 ? 'Songs and details added.' : `${list.length} shows filled in.`);
    };
    const remove = async (list) => {
        if (deleting || !list.length) return;
        const one = list.length === 1 ? list[0] : null;
        const live = list.filter(s => s.status === 'live').length;
        const going = list.reduce((n, s) => n + (s.going || 0), 0);
        const body = [
            !one && live > 0 && `${live} ${live === 1 ? 'is' : 'are'} live on Explore now.`,
            going > 0 && `${going} ${going === 1 ? 'person has' : 'people have'} said they’re going.`,
            `This removes ${one ? 'it' : 'them'} for good, with ${one ? 'its' : 'their'} tap counts, and can’t be undone.`,
            list.some(s => s.status !== 'hidden' && lastDay(s) >= today) && `${one ? 'It' : 'They'} could come back in the next list from Claude. Hide ${one ? 'it' : 'them'} instead to keep ${one ? 'it' : 'them'} out.`,
        ].filter(Boolean).join(' ');
        if (!(await askConfirm({ title: one ? `Delete ${one.title}?` : `Delete ${list.length} shows?`, body, confirmLabel: one ? 'Delete' : `Delete ${list.length}`, cancelLabel: one ? 'Keep it' : 'Keep them', danger: true }))) return;
        let done = 0;
        for (let i = 0; i < list.length; i += 10) {
            setDeleting({ done, of: list.length });
            const res = await showsApi('admin-delete', { ids: list.slice(i, i + 10).map(s => s.id) }, { timeoutMs: 60000 });
            if (!res.ok) { toast(done ? `${done} deleted, then it stopped: ${res.error}` : res.error, 'error'); break; }
            const gone = new Set(res.data.deleted);
            setRows(all => (all || []).filter(r => !gone.has(r.id)));
            setSelected(now => new Set([...now].filter(id => !gone.has(id))));
            done += gone.size;
        }
        setDeleting(null);
        if (done === list.length) toast(one ? 'Deleted.' : `${done} shows deleted.`);
    };

    // Kept but off Explore, and not added again by the next list from Claude.
    const hide = async (list) => {
        let done = 0;
        for (const s of list) {
            setDeleting({ done, of: list.length });
            const res = await showsApi('admin-status', { id: s.id, status: 'hidden' });
            if (!res.ok) { toast(res.error, 'error'); break; }
            replace(res.data.show);
            done += 1;
        }
        setDeleting(null);
        setSelected(new Set());
        if (done === list.length) toast(done === 1 ? 'Hidden.' : `${done} shows hidden.`);
    };

    const parts = useMemo(() => {
        const list = rows || [];
        const over = (s) => s.date && lastDay(s) < today;
        const current = list.filter(s => !over(s));
        const soonest = (a, b) => String(a.date || '9').localeCompare(String(b.date || '9'));
        return {
            check: current.filter(s => s.status === 'draft' || (s.status === 'live' && s.flags?.length)).sort(soonest),
            live: current.filter(s => s.status === 'live').sort(soonest),
            hidden: current.filter(s => s.status === 'hidden').sort(soonest),
            over: list.filter(over),
        };
    }, [rows, today]);
    const current = [...parts.live, ...parts.check.filter(s => s.status === 'draft')];
    const ready = parts.check.filter(s => s.status === 'draft' && s.check === 'match' && !s.flags?.length && !s.soldOut && !missingToPublish(s).length);
    const canPublish = (s) => s.status === 'draft' && !s.flags?.length && !missingToPublish(s).length;
    const blind = parts.check.filter(s => canPublish(s) && s.check === 'unread' && !s.soldOut);
    const unread = parts.check.filter(s => s.status === 'draft' && s.check === 'unread' && s.ticketUrl && !REFUSES_US.includes(s.platform));
    // Sites that turn our server away: their details come in with a list made on the team's computer.
    const closed = current.filter(s => REFUSES_US.includes(s.platform) && !s.address && !s.know?.length && !s.ticketTypes?.length);
    const thin = current.filter(s => !s.detailsAt || !s.artistsAt);
    const guessed = unsureArtists(current).length;
    const q = search.trim().toLowerCase();
    const shown = (parts[filter] || []).filter(s => !q || [s.title, s.venue, s.city, s.platform, s.type].some(v => String(v || '').toLowerCase().includes(q)));
    // Only what's on screen counts as picked, so a search never deletes something out of sight.
    const picked = shown.filter(s => selected.has(s.id));
    const toggle = (id, on) => setSelected((now) => { const next = new Set(now); if (on) next.add(id); else next.delete(id); return next; });
    const show = (value) => { setFilter(value); setSelected(new Set()); };
    const sum = (key) => parts.live.reduce((n, s) => n + (s[key] || 0), 0);

    return (
        <AdminCommunityHubLayout
            studioHeader={{ title: 'Listed shows', icon: Ticket, description: 'Shows on Explore whose tickets are sold on other apps' }}
            action={(
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    {canSeeOutreach(role) && <Button variant="secondary" className="h-11 flex-1 sm:flex-none" onClick={() => setNote(true)}><Send size={15} /> Weekend note</Button>}
                    <Button variant="secondary" className="h-11 flex-1 sm:flex-none" onClick={() => setImporting(true)}><Sparkles size={15} /> Add with Claude</Button>
                    <Button variant="accent" className="h-11 flex-1 sm:flex-none" onClick={() => setEditing('new')}><Plus size={15} /> Add a show</Button>
                </div>
            )}
        >
            <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                    <StatTile icon={AlertTriangle} tone="amber" label="To check" value={parts.check.length} hint="Drafts and flagged shows" onClick={() => show('check')} active={filter === 'check'} />
                    <StatTile icon={Clock} tone="green" label="Live" value={parts.live.length} hint={`${sum('going')} going in all`} onClick={() => show('live')} active={filter === 'live'} />
                    <StatTile icon={MousePointerClick} tone="blue" label="Ticket taps" value={sum('taps')} hint="On the live shows" className="col-span-2 lg:col-span-1" />
                </div>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <SearchInput value={search} onChange={setSearch} placeholder="Search show, venue or city" className="lg:w-80" />
                    <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                        <SegmentedTabs value={filter} onChange={show} items={[['check', 'To check'], ['live', 'Live'], ['hidden', 'Hidden'], ['over', 'Over']].map(([value, label]) => ({ value, label, count: parts[value].length }))} />
                    </div>
                    <div className="flex gap-2 lg:ml-auto">
                        <Button variant="secondary" className="h-11 flex-1 lg:flex-none" disabled={!auto} onClick={() => setAutoOpen(true)}><Zap size={15} /> Automatic{auto ? `: ${auto.on ? 'on' : 'off'}` : ''}</Button>
                        <Button variant="secondary" className="h-11 flex-1 lg:flex-none" onClick={() => setArtists(true)}><Star size={15} /> Saved artists</Button>
                    </div>
                </div>
                {filter === 'check' && (ready.length > 0 || publishing) && (
                    <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-[14px] font-semibold">{publishing ? `Publishing ${publishing.done + 1} of ${publishing.of}…` : ready.length === 1 ? '1 show matches its ticket page and is ready.' : `${ready.length} shows match their ticket pages and are ready.`}</p>
                        <Button variant="accent" className="h-10 shrink-0" disabled={Boolean(publishing)} onClick={() => publishAll(ready)}><CheckCircle size={14} /> {publishing ? 'Publishing…' : ready.length === 1 ? 'Publish it' : `Publish all ${ready.length}`}</Button>
                    </Panel>
                )}
                {filter === 'check' && blind.length > 0 && !publishing && (
                    <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p className="text-[14px] font-semibold">{blind.length === 1 ? '1 show has everything it needs, but we couldn’t check it.' : `${blind.length} shows have everything they need, but we couldn’t check them.`}</p>
                            <p className="mt-0.5 text-[13px] text-gray-500">Their ticket pages don’t let us read them.</p>
                        </div>
                        <Button variant="secondary" className="h-10 shrink-0" onClick={() => publishAll(blind)}>{blind.length === 1 ? 'Publish anyway' : `Publish all ${blind.length} anyway`}</Button>
                    </Panel>
                )}
                {filter === 'check' && (unread.length > 0 || checking) && (
                    <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-[14px] font-semibold">{checking ? `Checking ${Math.min(checking.done + 6, checking.of)} of ${checking.of}…` : unread.length === 1 ? 'We couldn’t check 1 show against its ticket page.' : `We couldn’t check ${unread.length} shows against their ticket pages.`}</p>
                        <Button variant="secondary" className="h-10 shrink-0" disabled={Boolean(checking)} onClick={() => checkAgain(unread)}><RefreshCw size={14} /> {checking ? 'Checking…' : 'Check again'}</Button>
                    </Panel>
                )}
                {(filter === 'check' || filter === 'live') && (thin.length > 0 || filling) && (
                    <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p className="text-[14px] font-semibold">{filling ? `Finding songs and details: ${filling.done} of ${filling.of}…` : `Add songs, artists and details to ${thin.length === 1 ? '1 show' : `${thin.length} shows`}`}</p>
                            <p className="mt-0.5 text-[13px] text-gray-500">{filling ? 'Keep this page open. What’s done is already saved.' : 'Read from each ticket page. Nothing you’ve written changes.'}</p>
                        </div>
                        <Button variant="secondary" className="h-10 shrink-0" disabled={Boolean(filling)} onClick={() => fillPages(thin)}><Sparkles size={14} /> {filling ? 'Working…' : 'Fill them in'}</Button>
                    </Panel>
                )}
                {(filter === 'check' || filter === 'live') && closed.length > 0 && !filling && (
                    <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p className="text-[14px] font-semibold">{closed.length === 1 ? '1 show still needs' : `${closed.length} shows still need`} ticket page details</p>
                            <p className="mt-0.5 text-[13px] text-gray-500">{[...new Set(closed.map(s => s.platform))].join(' and ')} won’t let our server read their pages. The weekly list, made on your computer, brings them in.</p>
                        </div>
                        <Button variant="secondary" className="h-10 shrink-0" onClick={() => setImporting(true)}><Sparkles size={14} /> Add the list</Button>
                    </Panel>
                )}
                {(filter === 'check' || filter === 'live') && guessed > 0 && (
                    <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p className="text-[14px] font-semibold">Check the songs for {guessed === 1 ? '1 artist' : `${guessed} artists`}</p>
                            <p className="mt-0.5 text-[13px] text-gray-500">Found by name, so they stay off the page until you’ve listened.</p>
                        </div>
                        <Button variant="secondary" className="h-10 shrink-0" onClick={() => setSongs(true)}><Music size={14} /> Listen and check</Button>
                    </Panel>
                )}
                {loadError ? (
                    <Panel className="flex items-center justify-between gap-3 p-4 text-[13px] font-semibold text-red-700 dark:text-red-300"><span>{loadError}</span><Button variant="secondary" className="h-10" onClick={load}>Try again</Button></Panel>
                ) : rows === null ? (
                    <Panel className="p-8 text-center text-[13px] text-gray-500">Loading shows…</Panel>
                ) : !shown.length ? (
                    <Panel><EmptyState icon={Ticket} title={rows.length ? 'Nothing here' : 'No shows listed yet'} description={rows.length ? 'Try another tab or search.' : 'Paste a ticket link, or let Claude find a whole list. You check each one and publish.'} action={!rows.length && <Button variant="accent" className="h-11" onClick={() => setEditing('new')}><Plus size={14} /> Add a show</Button>} /></Panel>
                ) : (
                    <>
                        <Panel className="overflow-hidden">
                            <div className="flex items-center gap-1 border-b border-black/[0.05] px-4 py-1 text-[13px] font-semibold text-gray-600 dark:border-white/[0.05] dark:text-zinc-400">
                                <SelectBox checked={picked.length === shown.length} onChange={on => setSelected(on ? new Set(shown.map(s => s.id)) : new Set())} label="Select all" className="-ml-2.5" />
                                <span>{picked.length === shown.length ? `All ${shown.length} selected` : `Select all ${shown.length}`}</span>
                            </div>
                            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">{shown.map(s => <Row key={s.id} s={s} today={today} onEdit={setEditing} onStatus={status} onTaps={setTaps} onCheck={checkAgain} onDelete={remove} selected={selected.has(s.id)} onSelect={on => toggle(s.id, on)} />)}</ul>
                        </Panel>
                        {picked.length > 0 && (
                            <BulkBar count={picked.length} onClear={() => setSelected(new Set())}>
                                {filter === 'check' && picked.some(canPublish) && <Button size="sm" variant="accent" className="h-10" disabled={Boolean(deleting || publishing)} onClick={() => publishAll(picked.filter(canPublish))}><CheckCircle size={14} /> Publish {picked.filter(canPublish).length}</Button>}
                                {filter !== 'hidden' && filter !== 'over' && <Button size="sm" variant="secondary" className="h-10" disabled={Boolean(deleting)} onClick={() => hide(picked)}><EyeOff size={14} /> Hide</Button>}
                                <Button size="sm" variant="danger" className="h-10" disabled={Boolean(deleting)} onClick={() => remove(picked)}><Trash2 size={14} /> {deleting ? `${deleting.done} of ${deleting.of}…` : 'Delete'}</Button>
                            </BulkBar>
                        )}
                    </>
                )}
            </div>
            <ShowSheet open={Boolean(editing)} show={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(s) => { replace(s); loadSavedArtists(); if (!s.artistsAt) fillPages([s]); }} />
            <ImportShowsSheet open={importing} onClose={() => setImporting(false)} today={today} autoOn={auto?.on === true} have={parts.live.concat(parts.check).map(s => s.title)} listed={(rows || []).map(s => s.ticketUrl)} onAdded={(list, isNew) => { tookImport.current = true; list.forEach(replace); if (isNew) setFilter(list.some(s => s.status === 'draft') ? 'check' : 'live'); fillPages(list); }} />
            <SongsCheckSheet open={songs} onClose={() => { setSongs(false); loadSavedArtists(); }} shows={current} onSaved={replace} />
            <AutoShowsSheet open={autoOpen} auto={auto} onClose={() => setAutoOpen(false)} onChange={setAuto} />
            <SavedArtistsSheet open={artists} onClose={() => setArtists(false)} onShows={list => list.forEach(replace)} />
            <WeekendNoteSheet open={note} onClose={() => setNote(false)} />
            <TapsSheet show={taps} onClose={() => setTaps(null)} />
        </AdminCommunityHubLayout>
    );
};

export default ShowListings;
