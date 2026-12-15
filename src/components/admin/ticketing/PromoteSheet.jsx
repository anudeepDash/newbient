import React, { useEffect, useMemo, useState } from 'react';
import Send from 'lucide-react/dist/esm/icons/send';
import AlertTriangle from 'lucide-react/dist/esm/icons/alert-triangle';
import Sheet from '../Sheet';
import { Button, Badge, SearchInput } from '../ui';
import { Choice, Field, Toggle, fieldCls, areaCls } from '../uploads/UploadKit';
import { Spinner } from '../campaigns/parts';
import ThemedSelect from '../ThemedSelect';
import { callOutreach } from '../campaigns/outreach/outreachApi';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { useConfirm } from './kit';

/*
 * Ticketing → an event → Promote: a WhatsApp message about this show to people in its city (app
 * accounts, creators, earlier buyers there) and any other numbers the team adds. Two messages:
 * "New show" (event_new_listing) and "Ticket offer" (event_ticket_offer, with the team's own line).
 * Both have the event's picture, a Get tickets button and Stop updates. The server
 * (api/_lib/eventPromo.js) sends once per person per event per message and keeps to the rate limit.
 */

const MESSAGES = [
    { value: 'listing', label: 'New show', hint: 'It’s on sale: when, where, price' },
    { value: 'offer', label: 'Ticket offer', hint: 'Your own line: an offer, a code, news' },
];
const SOURCES = [
    { key: 'user', label: 'App users' },
    { key: 'creator', label: 'Creators' },
    { key: 'buyer', label: 'Earlier buyers' },
];
const SOURCE_LABEL = { user: 'App', creator: 'Creator', buyer: 'Bought before' };

/* "98765 43210, Riya" or "+91 98765 43210 Riya" per line → [{ phone, name }]. */
export const parseNumbers = (text) => String(text || '').split('\n').map((line) => {
    const m = line.trim().match(/^([+\d][\d\s()-]{7,}\d)[\s,;:-]*(.*)$/);
    if (!m) return null;
    const phone = m[1].replace(/[^\d+]/g, '');
    return phone.replace(/\D/g, '').length >= 10 ? { phone, name: m[2].trim().slice(0, 80) } : null;
}).filter(Boolean);

/* A toggle chip for a city or state. onClick gets the new on/off. */
const Chip = ({ on, onClick, disabled, children }) => (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={() => onClick(!on)}
        className={cn('min-h-[36px] rounded-full border px-3 text-[13px] font-semibold transition-colors disabled:opacity-50',
            on ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-800 dark:border-neon-green/50 dark:bg-neon-green/[0.08] dark:text-neon-green' : 'border-black/10 text-gray-700 dark:border-white/10 dark:text-zinc-300')}>
        {children}
    </button>
);

const first = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';

const TRIP_MESSAGES = [
    { value: 'listing', label: 'New trip', hint: 'Booking is open: dates, where, price' },
    { value: 'offer', label: 'Trip offer', hint: 'Your own line: an offer, a code, news' },
];
const tripPreview = (kind, facts, note) => (kind === 'offer'
    ? `🌄 Hi Riya, news about ${facts.title}\n\n${note.trim() || 'Your line goes here.'}\n\nDates: ${facts.when}\nWhere: ${facts.where}\n\nTap See the trip to book your spot with Ghumi Ghumi India on Newbi.`
    : `🧳 Hi Riya, a new group trip is leaving from ${facts.city}\n\nTrip: ${facts.title}\nDates: ${facts.when}\nWhere: ${facts.where}\nPackages: ${facts.price}\n\nGhumi Ghumi India is taking bookings now on Newbi. Tap See the trip for the photos, the packages and what each one includes.`);

const preview = (kind, facts, note) => (facts?.trip ? tripPreview(kind, facts, note) : kind === 'offer'
    ? `🔥 Hi Riya, don't miss ${facts.title}\n\n${note.trim() || 'Your line goes here.'}\n\nWhen: ${facts.when}\nWhere: ${facts.where}\n\nTap Get tickets to book on Newbi before they're gone.`
    : `🎟️ Hi Riya, a new show is coming to ${facts.city}\n\nEvent: ${facts.title}\nWhen: ${facts.when}\nWhere: ${facts.where}\nTickets: ${facts.price}\n\nTickets are on sale now on Newbi. Tap Get tickets to see the line-up and book your spot.`);

const PromoteSheet = ({ open, onClose, event }) => {
    const addToast = useStore(s => s.addToast);
    const [ask, confirmSheet] = useConfirm();
    const [data, setData] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [kind, setKind] = useState('listing');
    const [note, setNote] = useState('');
    const [sources, setSources] = useState(() => new Set(SOURCES.map(s => s.key)));
    const [skipTold, setSkipTold] = useState(true);
    const [picked, setPicked] = useState(() => new Set());
    const [search, setSearch] = useState('');
    const [showAll, setShowAll] = useState(false);
    const [extraText, setExtraText] = useState('');
    const [sending, setSending] = useState(false);
    // Where: the event's city, its whole state, nearby states, and any other cities.
    const [area, setArea] = useState({ cities: [], states: [] });
    const [cityText, setCityText] = useState('');
    const [loading, setLoading] = useState(false);

    const load = async (nextArea = area) => {
        setLoadError('');
        setLoading(true);
        const r = await callOutreach('event-promo-audience', { eventId: event.id, area: nextArea });
        setLoading(false);
        if (r.ok) setData(r.data); else setLoadError(r.error);
    };
    const changeArea = (next) => { setArea(next); load(next); };

    useEffect(() => {
        if (!open || !event?.id) return;
        setData(null); setKind('listing'); setNote(''); setExtraText(''); setSearch(''); setShowAll(false); setSkipTold(true);
        setSources(new Set(SOURCES.map(s => s.key)));
        const start = { cities: event.city ? [event.city] : [], states: [] };
        setArea(start); setCityText('');
        load(start);
    }, [open, event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const people = useMemo(() => data?.people || [], [data]);
    // Who the filters let in: the sources ticked, minus anyone who already got this message (unless the team wants it again).
    const eligible = useMemo(() => people.filter(p => p.sources.some(s => sources.has(s)) && !(skipTold && ['sent', 'queued'].includes(p.told?.[kind]))), [people, sources, skipTold, kind]);
    // Changing the filters ticks everyone they let in.
    useEffect(() => { setPicked(new Set(eligible.map(p => p.key))); }, [eligible]);

    const q = search.trim().toLowerCase();
    const listed = q ? eligible.filter(p => p.name.toLowerCase().includes(q) || p.phone.includes(q.replace(/\s/g, ''))) : eligible;
    const shown = showAll ? listed : listed.slice(0, 40);
    const extra = useMemo(() => parseNumbers(extraText), [extraText]);
    const total = picked.size + extra.length;
    const live = data?.live?.[kind];
    // A Ghumi Ghumi India trip sends its own two messages.
    const trip = Boolean(data?.event?.facts?.trip);
    const toldCount = people.filter(p => ['sent', 'queued'].includes(p.told?.[kind])).length;
    const tooShort = kind === 'offer' && note.trim().length < 8;

    const toggle = (key) => setPicked((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
    const setSource = (key, on) => setSources((s) => { const n = new Set(s); if (on) n.add(key); else n.delete(key); return n; });

    const doSend = async () => {
        setSending(true);
        const r = await callOutreach('event-promo-send', {
            eventId: event.id, area, kind, note, keys: [...picked], extra, again: !skipTold,
        });
        setSending(false);
        if (!r.ok) { addToast(r.error, 'error', { title: 'Not sent' }); return; }
        const sk = r.data.skipped || {};
        const skipped = [sk.already && `${sk.already} already had it`, sk.optedOut && `${sk.optedOut} asked to stop`, sk.noNumber && `${sk.noNumber} not a valid number`, sk.notListed && `${sk.notListed} no longer in the list`].filter(Boolean);
        addToast(`${r.data.queued} queued to send on WhatsApp.${skipped.length ? ` Skipped: ${skipped.join(', ')}.` : ''}`, 'success', { title: 'Sending' });
        load();
        setExtraText('');
    };

    const send = () => ask({
        title: `Send to ${total} ${total === 1 ? 'person' : 'people'}?`,
        body: `They get the “${(trip ? TRIP_MESSAGES : MESSAGES).find(m => m.value === kind).label}” message on WhatsApp, with a ${trip ? 'See the trip' : 'Get tickets'} button and Stop updates. This can’t be unsent.`,
        confirmLabel: 'Send',
        action: doSend,
    });

    const rate = data?.rate;
    const footer = (
        <div className="flex w-full flex-wrap items-center gap-2">
            <p className="mr-auto text-[12px] text-gray-500">
                {rate ? `Goes out at ${rate.perMinute} a minute, up to ${rate.dailyCap} a day (${rate.sentToday} sent today). The rest wait for the next day.` : ''}
            </p>
            <Button variant="accent" className="h-11" onClick={send} disabled={!data || !live || !total || tooShort || sending || loading || (!area.cities.length && !area.states.length)}>
                {sending ? <Spinner /> : <Send size={14} />} {total ? `Send to ${total}` : 'Send'}
            </Button>
        </div>
    );

    return (
        <Sheet open={open} onClose={onClose} title="Promote on WhatsApp" subtitle={event ? `${event.title}${event.city ? ` · ${event.city}` : ''}` : ''} footer={footer} size="lg">
            {!data && !loadError && <div className="flex justify-center py-16"><Spinner /></div>}
            {loadError && <p className="rounded-2xl bg-red-500/[0.06] p-4 text-[14px] text-red-700 dark:text-red-300">{loadError}</p>}
            {data && (
                <div className="space-y-5">
                    <div className="space-y-2">
                        <p className="text-[13px] font-bold">Message</p>
                        <Choice value={kind} onChange={setKind} options={trip ? TRIP_MESSAGES : MESSAGES} />
                        {kind === 'offer' && (
                            <Field label="Your line" hint={`${note.trim().length}/300 · one or two sentences, e.g. the offer and its code`}>
                                <textarea className={cn(areaCls, 'min-h-[84px]')} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Early bird tickets end on Friday. Use code NEWBI10 for 10% off." />
                            </Field>
                        )}
                        <pre className="whitespace-pre-wrap rounded-2xl bg-emerald-500/[0.06] p-4 font-sans text-[13px] leading-relaxed text-gray-800 dark:bg-neon-green/[0.05] dark:text-zinc-200">{preview(kind, data.event.facts, note)}</pre>
                        {!live && (
                            <p className="flex gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-3 text-[13px]">
                                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-300" />
                                <span>Meta hasn’t approved <b>{data?.templates?.[kind] || (kind === 'offer' ? 'event_ticket_offer' : 'event_new_listing')}</b> yet. Submit it from WhatsApp → Templates; it switches on here by itself once Meta approves it (it can take up to 10 minutes to show).</span>
                            </p>
                        )}
                        {data.event.sale === 'closed' && <p className="text-[13px] font-semibold text-red-600 dark:text-red-400">Sales for this event have ended, so it can’t be promoted.</p>}
                    </div>

                    <div className="space-y-3">
                        <p className="text-[13px] font-bold">Where</p>
                        {(() => {
                            const home = data.region?.state;
                            const inHome = Boolean(home && area.states.includes(home));
                            const setStates = (states) => changeArea({ ...area, states });
                            const toggleState = (st, on) => setStates(on ? [...new Set([...area.states, st])] : area.states.filter(x => x !== st));
                            const others = area.cities.filter(c => c.toLowerCase() !== String(event.city || '').toLowerCase());
                            const addCities = () => {
                                const add = cityText.split(',').map(c => c.trim()).filter(Boolean);
                                if (!add.length) return;
                                setCityText('');
                                changeArea({ ...area, cities: [...new Set([...area.cities, ...add])] });
                            };
                            return (
                                <div className="space-y-3 rounded-2xl border border-black/[0.06] p-3 dark:border-white/[0.08]">
                                    <div className="flex flex-wrap gap-2">
                                        {event.city && (
                                            <Chip on={area.cities.some(c => c.toLowerCase() === event.city.toLowerCase())} disabled={loading}
                                                onClick={(on) => changeArea({ ...area, cities: on ? [...new Set([event.city, ...area.cities])] : area.cities.filter(c => c.toLowerCase() !== event.city.toLowerCase()) })}>
                                                {event.city}
                                            </Chip>
                                        )}
                                        {home && <Chip on={inHome} disabled={loading} onClick={(on) => toggleState(home, on)}>All of {home}</Chip>}
                                    </div>
                                    {home && data.region.nearby.length > 0 && (
                                        <div>
                                            <p className="mb-1.5 text-[12px] font-semibold text-gray-500">Nearby states</p>
                                            <div className="flex flex-wrap gap-2">
                                                {data.region.nearby.map(st => <Chip key={st} on={area.states.includes(st)} disabled={loading} onClick={(on) => toggleState(st, on)}>{st}</Chip>)}
                                            </div>
                                        </div>
                                    )}
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        <Field label="Another state" optional>
                                            <ThemedSelect className={fieldCls} value="" disabled={loading} onChange={(e) => e.target.value && toggleState(e.target.value, true)}>
                                                <option value="">Add a state…</option>
                                                {(data.region?.states || []).filter(st => !area.states.includes(st)).map(st => <option key={st} value={st}>{st}</option>)}
                                            </ThemedSelect>
                                        </Field>
                                        <Field label="More cities" optional hint="Comma between cities, then Enter">
                                            <input className={fieldCls} value={cityText} disabled={loading} onChange={(e) => setCityText(e.target.value)}
                                                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCities(); } }} onBlur={addCities} placeholder="Kanpur, Varanasi" />
                                        </Field>
                                    </div>
                                    {(others.length > 0 || area.states.some(st => st !== home && !data.region?.nearby?.includes(st))) && (
                                        <div className="flex flex-wrap gap-2">
                                            {others.map(c => <Chip key={c} on disabled={loading} onClick={() => changeArea({ ...area, cities: area.cities.filter(x => x !== c) })}>{c} ✕</Chip>)}
                                            {area.states.filter(st => st !== home && !data.region?.nearby?.includes(st)).map(st => <Chip key={st} on disabled={loading} onClick={() => toggleState(st, false)}>{st} ✕</Chip>)}
                                        </div>
                                    )}
                                    {!area.cities.length && !area.states.length && <p className="text-[12px] text-amber-700 dark:text-amber-300">Pick at least one city or state.</p>}
                                </div>
                            );
                        })()}
                        <div className="flex flex-wrap items-baseline gap-2">
                            <p className="text-[13px] font-bold">People there</p>
                            {loading && <Spinner />}
                            <span className="text-[12px] text-gray-500">{people.length} with a verified WhatsApp number{toldCount ? ` · ${toldCount} already got this message` : ''}</span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                            {SOURCES.map(s => (
                                <label key={s.key} className="flex min-h-[40px] cursor-pointer items-center gap-2 text-[13px] font-semibold">
                                    <input type="checkbox" className="h-4 w-4 accent-emerald-500" checked={sources.has(s.key)} onChange={(e) => setSource(s.key, e.target.checked)} />
                                    {s.label} <span className="font-normal text-gray-500">({people.filter(p => p.sources.includes(s.key)).length})</span>
                                </label>
                            ))}
                        </div>
                        <Toggle label="Skip people who already got this message" hint="Off: they get it again" checked={skipTold} onChange={setSkipTold} />
                        {(data.skipped?.optedOut || data.skipped?.whatsappOff) ? (
                            <p className="text-[12px] text-gray-500">Not listed: {[data.skipped.optedOut && `${data.skipped.optedOut} asked to stop`, data.skipped.whatsappOff && `${data.skipped.whatsappOff} turned WhatsApp off`].filter(Boolean).join(', ')}.</p>
                        ) : null}
                        {eligible.length > 0 ? (
                            <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
                                <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] p-2 dark:border-white/[0.08]">
                                    <SearchInput value={search} onChange={setSearch} placeholder="Search name or number" className="min-w-[180px] flex-1" />
                                    <Button variant="ghost" size="sm" className="h-10" onClick={() => setPicked(picked.size === eligible.length ? new Set() : new Set(eligible.map(p => p.key)))}>
                                        {picked.size === eligible.length ? 'Untick all' : 'Tick all'}
                                    </Button>
                                </div>
                                <ul className="max-h-[320px] divide-y divide-black/[0.05] overflow-y-auto dark:divide-white/[0.06]">
                                    {shown.map(p => (
                                        <li key={p.key}>
                                            <label className="flex min-h-[48px] cursor-pointer items-center gap-3 px-3 py-2">
                                                <input type="checkbox" className="h-4 w-4 shrink-0 accent-emerald-500" checked={picked.has(p.key)} onChange={() => toggle(p.key)} />
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-[14px] font-semibold">{p.name || first(p.name)}</span>
                                                    <span className="block truncate text-[12px] text-gray-500">{p.phone}{p.city ? ` · ${p.city}` : ''}{p.state && p.state !== data.region?.state ? `, ${p.state}` : ''}</span>
                                                </span>
                                                <span className="flex shrink-0 flex-wrap justify-end gap-1">
                                                    {p.sources.map(s => <Badge key={s} tone="gray">{SOURCE_LABEL[s]}</Badge>)}
                                                    {p.told?.[kind] && <Badge tone={p.told[kind] === 'failed' ? 'red' : 'green'}>{p.told[kind] === 'failed' ? 'Failed before' : 'Got it'}</Badge>}
                                                </span>
                                            </label>
                                        </li>
                                    ))}
                                </ul>
                                {listed.length > shown.length && (
                                    <button type="button" onClick={() => setShowAll(true)} className="min-h-[44px] w-full border-t border-black/[0.06] text-[13px] font-bold text-emerald-700 dark:border-white/[0.08] dark:text-neon-green">Show all {listed.length}</button>
                                )}
                            </div>
                        ) : (
                            <p className="rounded-2xl bg-black/[0.03] px-4 py-3 text-[13px] text-gray-500 dark:bg-white/[0.04]">
                                {people.length ? 'Nobody left with these filters.' : 'Nobody there has a verified WhatsApp number yet. Widen the area or add numbers below.'}
                            </p>
                        )}
                    </div>

                    <Field label="Other people" optional hint={`One per line: number, then a name if you have it. ${extra.length ? `${extra.length} number${extra.length === 1 ? '' : 's'} read.` : 'Only add people who’ve agreed to hear from Newbi.'}`}>
                        <textarea className={cn(fieldCls, 'min-h-[96px] py-2 font-mono text-[13px]')} value={extraText} onChange={(e) => setExtraText(e.target.value)} placeholder={'98765 43210, Riya\n+91 91234 56789 Arjun'} />
                    </Field>
                </div>
            )}
            {confirmSheet}
        </Sheet>
    );
};

export default PromoteSheet;
