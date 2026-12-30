import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import X from 'lucide-react/dist/esm/icons/x';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import Users from 'lucide-react/dist/esm/icons/users';
import Globe from 'lucide-react/dist/esm/icons/globe';
import Smartphone from 'lucide-react/dist/esm/icons/smartphone';
import Calendar from 'lucide-react/dist/esm/icons/calendar';
import ImageIcon from 'lucide-react/dist/esm/icons/image';
import Send from 'lucide-react/dist/esm/icons/send';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import EditorFrame, { StepPanel, CardPreview } from '../EditorFrame';
import LivePreview from '../LivePreview';
import { Badge, Button } from '../ui';
import ThemedSelect from '../ThemedSelect';
import CityInput from '../CityInput';
import { Field, Toggle, fieldCls, areaCls } from '../uploads/UploadKit';
import { AmbientColorField, useConfirm, useImageField, useUnsavedWarning } from '../forms/kit';
import { BuilderCard, ImageSlot } from './EditorParts';
import GuestlistOptions from './GuestlistOptions';
import Placements from './Placements';
import { afterSave } from './publish';
import { eventProblems, fromEvent, homeCardSource, isDraft, isSameForm, toPayload, todayKey } from './eventModel';

/*
 * The editor for an event without tickets: one that's only listed, one with a
 * guestlist, or the home page card of a gig, form or giveaway. Opened from
 * Ticket sales and Guestlists. An event that sells tickets is edited in
 * ticketing/TicketSaleEditor.jsx; both save the same upcoming_events document.
 * Images upload as soon as they're picked. Drafts are hidden until published.
 */

const STEPS = [
    { id: 'ev-basics', label: 'Basics', icon: Calendar, desc: 'What, when and where' },
    { id: 'ev-guestlist', label: 'Guestlist', icon: Users, desc: 'Optional: let people sign up for a spot' },
    { id: 'ev-images', label: 'Images', icon: ImageIcon, desc: 'Upload, paste (Ctrl/Cmd+V) or use a link' },
    { id: 'ev-shows', label: 'Where it shows', icon: Send, desc: 'Its own page always works from a link' },
];

// Which step a field problem belongs to (opened on save).
const STEP_OF = { guestlist: 'ev-guestlist' };

const errCls = (on) => (on ? 'border-red-500/60 dark:border-red-500/60' : '');
const ErrorText = ({ children }) => (children ? <p role="alert" className="mt-1 text-[12px] font-semibold text-red-600 dark:text-red-400">{children}</p> : null);

/** Names as chips: type and press Enter or a comma. */
const ArtistInput = ({ value, onChange }) => {
    const [text, setText] = useState('');
    const add = (raw = text) => {
        const names = String(raw).split(',').map(s => s.trim()).filter(Boolean).filter(n => !value.some(v => v.toLowerCase() === n.toLowerCase()));
        if (names.length) onChange([...value, ...names]);
        setText('');
    };
    return (
        <div>
            {value.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2">
                    {value.map((name, i) => (
                        <span key={`${name}-${i}`} className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-500/10 pl-3 pr-1 text-[13px] font-semibold text-emerald-800 dark:bg-neon-green/10 dark:text-neon-green">
                            {name}
                            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove ${name}`} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"><X size={13} /></button>
                        </span>
                    ))}
                </div>
            )}
            <input
                className={fieldCls}
                value={text}
                onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); add(); }
                    if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
                }}
                onBlur={() => text.trim() && add()}
                placeholder={value.length ? 'Add another' : 'Type a name and press Enter'}
            />
        </div>
    );
};

const EventEditor = ({ event, categories = [], guestlist = false, prefill = null, onDone, onSellTickets }) => {
    const addToast = useStore(s => s.addToast);
    const editing = Boolean(event?.id);
    const wasDraft = isDraft(event);
    const initial = useMemo(() => ({ ...fromEvent(event), ...(event ? {} : { isGuestlistEnabled: guestlist, ...prefill }) }), []); // eslint-disable-line react-hooks/exhaustive-deps
    const [form, setForm] = useState(initial);
    const [tried, setTried] = useState(false);
    const [saving, setSaving] = useState(false);
    const [step, setStep] = useState('ev-basics');
    const [previewOpen, setPreviewOpen] = useState(false);
    const scrollRef = useRef(null);
    const [notify, setNotify] = useState(true);
    const [announce, setAnnounce] = useState(false);
    const [confirm, confirmEl] = useConfirm();
    const savingRef = useRef(false);

    const dirty = !isSameForm(form, initial);
    useUnsavedWarning(dirty && !saving);

    const set = (patch) => setForm(prev => ({ ...prev, ...patch }));
    const poster = useImageField(form.image, (url) => set({ image: url }));
    const banner = useImageField(form.hubImage, (url) => set({ hubImage: url }));
    const layout = useImageField(form.venueLayout, (url) => set({ venueLayout: url }));
    const uploading = poster.uploading || banner.uploading || layout.uploading;

    const problems = useMemo(() => eventProblems(form), [form]);
    const err = (key) => (tried ? problems[key] : null);
    const source = homeCardSource(event);

    const previewData = useMemo(() => ({ ...toPayload(form, event), id: event?.id || 'preview' }), [form, event]);
    const goStep = (id) => { setStep(id); scrollRef.current?.scrollTo({ top: 0 }); };

    const save = async (asDraft) => {
        // A published event can be hidden again with the "Hide it" switch.
        if (savingRef.current || uploading) return;
        const next = { ...form, draft: asDraft };
        const found = eventProblems(next);
        setTried(true);
        const firstKey = Object.keys(found)[0];
        if (firstKey) {
            setForm(next);
            addToast(found[firstKey], 'warning');
            goStep(STEP_OF[firstKey] || 'ev-basics');
            return;
        }
        if (!asDraft && next.date && next.date < todayKey() && !(await confirm({
            title: 'This date has passed',
            body: 'Past events don’t show in Upcoming and move to Work automatically. Save anyway?',
            confirmLabel: 'Save anyway',
            tone: 'accent',
        }))) return;
        if (editing && event.isGuestlistEnabled && !next.isGuestlistEnabled && !(await confirm({
            title: 'Turn off the guestlist?',
            body: 'People can’t sign up any more. Everyone already on the list keeps their spot, and you still see them in Guestlists.',
            confirmLabel: 'Turn off',
        }))) return;

        const publishing = !asDraft && (!editing || wasDraft);
        const payload = toPayload(next, event);
        savingRef.current = true;
        setSaving(true);
        const store = useStore.getState();
        try {
            let id = event?.id;
            if (editing) {
                await store.updateUpcomingEvent(id, payload);
            } else {
                id = await store.addUpcomingEvent({ ...payload, createdAt: new Date().toISOString() }, publishing && announce);
            }

            await afterSave({ id, payload, event: editing ? event : null, asDraft, wasDraft, publishing, notify, announce });

            const doneMsg = asDraft ? 'Draft saved. It stays hidden until you publish.' : publishing ? 'Event published.' : 'Event saved.';
            addToast(doneMsg, 'success');
            savingRef.current = false;
            onDone(true, id, { draft: asDraft });
        } catch (e) {
            console.error(e);
            addToast('Check your connection and try again.', 'error', {
                title: 'Event not saved',
                action: { label: 'Try again', onClick: () => save(asDraft) },
            });
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    const leave = async () => {
        if (dirty && !(await confirm({ title: 'Leave without saving?', body: 'Your changes to this event will be lost.', confirmLabel: 'Leave', cancelLabel: 'Keep editing' }))) return;
        onDone(false);
    };

    const sellTickets = async () => {
        if (dirty && !(await confirm({ title: 'Leave without saving?', body: 'Your changes to this event will be lost.', confirmLabel: 'Leave', cancelLabel: 'Keep editing' }))) return;
        onSellTickets();
    };

    const offerDraft = !editing || wasDraft;
    const primaryLabel = saving ? 'Saving…' : uploading ? 'Uploading…' : offerDraft ? 'Publish' : 'Save changes';
    const title = form.title || (editing ? 'Edit event' : 'New event');

    const steps = STEPS.map(x => ({ ...x, alert: tried && Object.keys(problems).some(k => (STEP_OF[k] || 'ev-basics') === x.id) }));
    const outcome = !offerDraft
        ? (form.draft ? 'Comes off the website and the app' : 'Updates the live event')
        : `Goes live${notify ? ' and notifies everyone' : ' without a notification'}`;

    return (
        <>
            <EditorFrame
                overlay
                title={title}
                badge={editing ? <Badge tone={wasDraft ? 'gray' : 'green'}>{wasDraft ? 'Draft' : 'Published'}</Badge> : null}
                status={dirty ? <span className="text-amber-600 dark:text-amber-300">Unsaved changes</span> : editing ? 'All changes saved' : 'Nothing saved yet'}
                onBack={leave}
                backLabel="Close the editor"
                primary={{ label: primaryLabel, shortLabel: saving ? 'Saving…' : uploading ? 'Uploading…' : offerDraft ? 'Publish' : 'Save', onClick: () => save(offerDraft ? false : form.draft), disabled: saving || uploading, busy: saving }}
                footerActions={offerDraft ? <Button variant="ghost" onClick={() => save(true)} disabled={saving || uploading}><span className="sm:hidden">Draft</span><span className="hidden sm:inline">Save as draft</span></Button> : null}
                steps={steps}
                step={step}
                onStep={goStep}
                contentRef={scrollRef}
                summary={{ label: offerDraft ? 'When you publish' : 'When you save', value: outcome, text: true }}
                banner={source ? (
                    <div className="mb-5 flex flex-col gap-2 rounded-2xl border border-sky-500/25 bg-sky-500/[0.06] p-4 sm:flex-row sm:items-center">
                        <p className="min-w-0 flex-1 text-[13px] font-semibold text-sky-900 dark:text-sky-200">This is the home page card for a {source.label.toLowerCase()}. Sign-ups and details are managed there; changes here only change the card.</p>
                        <Button as={Link} to={source.to} variant="secondary" className="h-10 shrink-0">Open the {source.label.toLowerCase()}</Button>
                    </div>
                ) : null}
                preview={(
                    <CardPreview caption="Live preview">
                        <LivePreview type="event" data={previewData} />
                        <Placements form={form} draft={form.draft} />
                    </CardPreview>
                )}
                previewOpen={previewOpen}
                onPreviewOpen={setPreviewOpen}
            >
                <form id="event-editor" onSubmit={(e) => { e.preventDefault(); save(offerDraft ? false : form.draft); }} noValidate>
                    <StepPanel id="ev-basics" step={step}>
                    <BuilderCard>
                        <div className="space-y-3">
                            <Field label="Event name">
                                <input className={cn(fieldCls, errCls(err('title')))} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Sunburn Arena ft. Alan Walker" />
                                <ErrorText>{err('title')}</ErrorText>
                            </Field>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                <Field label="Date" className="col-span-2 sm:col-span-1">
                                    <input className={cn(fieldCls, errCls(err('date')))} type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
                                </Field>
                                <Field label="Starts at" optional>
                                    <input className={fieldCls} type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} />
                                </Field>
                                <Field label="Doors open" optional>
                                    <input className={fieldCls} value={form.doorsOpen} onChange={(e) => set({ doorsOpen: e.target.value })} placeholder="6:30 pm" maxLength={40} />
                                </Field>
                            </div>
                            <ErrorText>{err('date')}</ErrorText>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Venue">
                                    <input className={cn(fieldCls, errCls(err('location')))} value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder="e.g. Jayamahal Palace" />
                                    <ErrorText>{err('location')}</ErrorText>
                                </Field>
                                <Field label="City" optional hint="On the card; Community filters by it">
                                    <CityInput className={fieldCls} value={form.city} onChange={(v) => set({ city: v })} />
                                </Field>
                            </div>
                            <Field label="Google Maps link" optional hint="“Directions” on the guestlist page and passes">
                                <input className={cn(fieldCls, errCls(err('locationUrl')))} inputMode="url" autoCapitalize="off" value={form.locationUrl} onChange={(e) => set({ locationUrl: e.target.value })} placeholder="https://maps.app.goo.gl/…" />
                                <ErrorText>{err('locationUrl')}</ErrorText>
                            </Field>
                            <Field label="Category" optional hint="The small label on the card; also where it goes in Work afterwards">
                                <ThemedSelect className={cn(fieldCls, 'cursor-pointer')} value={form.category} onChange={(e) => set({ category: e.target.value })}>
                                    <option value="">No category</option>
                                    {categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                                    {form.category && !categories.some(c => c.id === form.category) && <option value={form.category}>{form.category}</option>}
                                </ThemedSelect>
                            </Field>
                            {/* Not a <label>: a tap on it would press the first chip's remove button. */}
                            <div>
                                <p className="mb-1 text-[12px] font-bold text-gray-500">Line-up <span className="font-medium">(optional)</span></p>
                                <ArtistInput value={form.artists} onChange={(v) => set({ artists: v })} />
                                <p className="mt-1 text-[11px] text-gray-500">{Array.isArray(event?.lineup) && event.lineup.length ? 'These names are used for link previews; the full line-up is kept for ticket sales.' : 'Shown on the guestlist page and link previews'}</p>
                            </div>
                            <Field label="About" optional>
                                <textarea className={areaCls} rows={5} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="What’s happening, who’s playing, dress code, age limit, entry rules…" />
                            </Field>
                        </div>
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="ev-guestlist" step={step}>
                    <BuilderCard>
                        {source
                            ? <p className="text-[13px] text-gray-600 dark:text-zinc-300">Sign-ups for this card happen on the {source.label.toLowerCase()} itself. <Link to={source.to} className="font-semibold underline underline-offset-2">Open the {source.label.toLowerCase()}</Link> to change them.</p>
                            : <GuestlistOptions form={form} set={set} error={err('guestlist')} />}
                    </BuilderCard>
                    {!source && onSellTickets && editing && (
                        <BuilderCard title="Selling tickets for it?" hint="Opens the ticket sale editor with this event’s details filled in" action={<Button variant="secondary" onClick={sellTickets}><Ticket size={14} /> Sell tickets</Button>} />
                    )}
                    </StepPanel>

                    <StepPanel id="ev-images" step={step}>
                    <BuilderCard>
                        <div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                            <ImageSlot label={poster.uploading ? 'Poster · uploading…' : 'Poster (16:9)'} hint="Event cards and the Tickets tab" {...poster.slotProps} />
                            <div className="space-y-5">
                                <ImageSlot label={banner.uploading ? 'Banner · uploading…' : 'Banner (16:9)'} hint="Community cards and the guestlist page. Optional: the poster is used if empty" aspect="aspect-video" {...banner.slotProps} />
                                <ImageSlot label={layout.uploading ? 'Venue map · uploading…' : 'Venue map'} hint="Optional. Used at checkout if you sell tickets later" aspect="aspect-[16/10]" contain {...layout.slotProps} />
                            </div>
                        </div>
                        <AmbientColorField className="mt-5" image={form.hubImage || form.image} value={form.ambientColor} onChange={(v) => set({ ambientColor: v })} />
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="ev-shows" step={step}>
                    <BuilderCard>
                        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                            <div className="pb-3">
                                <Toggle label={<span className="inline-flex items-center gap-2"><Globe size={15} className="text-gray-400" /> newbi.live home · Upcoming</span>} hint="The Upcoming section on the website’s home page" checked={form.showOnSite} onChange={(v) => set({ showOnSite: v })} />
                            </div>
                            <div className="py-3">
                                <Toggle label={<span className="inline-flex items-center gap-2"><Smartphone size={15} className="text-gray-400" /> App home · Upcoming</span>} hint="The Upcoming rail on the app’s Home" checked={form.showInApp} onChange={(v) => set({ showInApp: v })} />
                            </div>
                            <div className="py-3">
                                <Toggle label="Pin to the top" hint="Shown first in lists" checked={form.isPinned} onChange={(v) => set({ isPinned: v })} />
                            </div>
                            {editing && !wasDraft && (
                                <div className="pt-3">
                                    <Toggle label="Hide it (back to draft)" hint="Takes it off the website and the app until you publish again" checked={form.draft} onChange={(v) => set({ draft: v })} />
                                </div>
                            )}
                        </div>
                        <p className="mt-3 text-[12px] text-gray-500">A guestlist is also listed in the app’s Community tab.</p>
                    </BuilderCard>

                    {offerDraft && (
                        <BuilderCard title="When you publish">
                            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                                <div className="pb-3"><Toggle label="Notify everyone" hint="An in-app and push notification about the new event" checked={notify} onChange={setNotify} /></div>
                                <div className="pt-3"><Toggle label="Post to Announcements" hint="Adds it to the announcements feed" checked={announce} onChange={setAnnounce} /></div>
                            </div>
                        </BuilderCard>
                    )}
                    </StepPanel>
                </form>
            </EditorFrame>
            {confirmEl}
        </>
    );
};

export default EventEditor;
