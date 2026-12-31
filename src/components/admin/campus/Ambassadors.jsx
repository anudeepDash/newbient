import React, { useEffect, useState } from 'react';
import Plus from '../../../icons/plus';
import Pencil from '../../../icons/pencil';
import Sheet from '../Sheet';
import ThemedDate from '../ThemedDate';
import CityInput from '../CityInput';
import { Badge, Button } from '../ui';
import { ImagePicker } from '../content/ContentKit';
import { Field, areaCls, fieldCls } from '../uploads/UploadKit';
import { askConfirm } from '../../ui/askConfirm';
import { missingFromProgram, programOver, readProgram } from '../../../lib/campus';
import { campusApi } from '../../../lib/showsApi';
import { useStore } from '../../../lib/store';

/*
 * Brand ambassadors, for Admin → Campus: a brand's programme, who applied, and
 * picking them (api/_lib/campus.js).
 */

const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);
const niceDate = (d) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const Problem = ({ children }) => (children ? <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{children}</p> : null);

export const programState = (p, today) => (p.status === 'draft' ? ['Draft', 'amber'] : programOver(p, today) ? ['Ended', 'gray'] : p.closes >= today && p.picked < p.places ? ['Taking applications', 'green'] : ['Running', 'blue']);
export const PERSON = { sent: ['Waiting', 'amber'], picked: ['Ambassador', 'green'], no: ['Not picked', 'gray'] };

const EMPTY = { brand: '', logo: '', about: '', work: '', gets: '', ask: '', city: '', places: '', closes: '', starts: '', ends: '' };

export const ProgramEditor = ({ open, program, today, onClose, onDone }) => {
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        if (!open) return;
        setError('');
        setForm(program ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, program[k] || ''])), work: (program.work || []).join('\n') } : EMPTY);
    }, [open, program]);
    const set = (key) => (e) => setForm(f => ({ ...f, [key]: e?.target ? e.target.value : e }));
    const missing = missingFromProgram(readProgram(form), today);
    const live = program?.status === 'live';
    const save = async (go) => {
        setBusy(go ? 'live' : 'draft'); setError('');
        const r = await campusApi('admin-program-save', { id: program?.id, program: form, live: go });
        setBusy('');
        if (!r.ok) { setError(r.error); return; }
        toast(go ? (live ? 'Saved.' : 'It’s live. Verified students can apply.') : 'Saved.');
        onDone();
        onClose();
    };
    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={program ? 'Edit programme' : 'New ambassador programme'}
            footer={(
                <div className="w-full space-y-2.5">
                    <Problem>{error}</Problem>
                    {!error && form.brand && missing.length > 0 && <p className="text-[12px] text-gray-500">To publish, add {missing.join(', ')}.</p>}
                    <div className="flex gap-2">
                        {!live && <Button className="h-11 flex-1" disabled={!form.brand.trim() || Boolean(busy)} onClick={() => save(false)}>Save draft</Button>}
                        <Button variant="accent" className="h-11 flex-1" disabled={missing.length > 0 || Boolean(busy)} onClick={() => save(true)}>{busy === 'live' ? 'Saving…' : live ? 'Save' : 'Publish'}</Button>
                    </div>
                </div>
            )}
        >
            <div className="space-y-5">
                <Field label="Brand"><input className={fieldCls} value={form.brand} onChange={set('brand')} maxLength={60} /></Field>
                <div className="max-w-[180px]"><ImagePicker label="Logo" hint="The badge beside each ambassador’s name, and on their certificate" value={form.logo} onChange={set('logo')} aspect="aspect-square" contain /></div>
                <Field label="What they’ll do" hint="One thing per line"><textarea rows={4} className={areaCls} value={form.work} onChange={set('work')} placeholder={'Run one tasting a month on your campus.\nPost once a week about it.'} /></Field>
                <Field label="What they get" hint="Students read this before they apply. You pay or hand it over yourself"><input className={fieldCls} value={form.gets} onChange={set('gets')} maxLength={160} placeholder="₹2,000 a month and free products" /></Field>
                <Field label="About the brand" optional><textarea rows={3} className={areaCls} value={form.about} onChange={set('about')} /></Field>
                <Field label="A question for them" optional><input className={fieldCls} value={form.ask} onChange={set('ask')} maxLength={160} placeholder="Which clubs or groups are you part of?" /></Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="How many you need"><input inputMode="numeric" className={fieldCls} value={form.places} onChange={set('places')} /></Field>
                    <Field label="Apply by"><ThemedDate type="date" min={live ? undefined : today} className={fieldCls} value={form.closes} onChange={set('closes')} /></Field>
                    <Field label="First day"><ThemedDate type="date" className={fieldCls} value={form.starts} onChange={set('starts')} /></Field>
                    <Field label="Last day" hint="Certificates go out the next day"><ThemedDate type="date" min={today} className={fieldCls} value={form.ends} onChange={set('ends')} /></Field>
                </div>
                <Field label="City" hint="Empty for every city" optional><CityInput value={form.city} onChange={set('city')} className={fieldCls} /></Field>
            </div>
        </Sheet>
    );
};

/* One programme: who's in, who's waiting, and what to do next. */
export const ProgramSheet = ({ program, people, today, onClose, onDone, onEdit, onPerson, onTask }) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => { setError(''); }, [program?.id]);
    const state = program ? programState(program, today) : [];
    const running = program?.status === 'live' && !programOver(program, today);
    const mine = program ? people.filter(a => a.program === program.id) : [];
    const end = async () => {
        const yes = await askConfirm({ title: `End ${program.brand}’s programme today?`, body: `Its tasks close and ${program.picked === 1 ? 'the 1 ambassador gets their certificate' : `all ${program.picked} ambassadors get their certificates`} now. It can’t be started again.`, confirmLabel: 'End it', cancelLabel: 'Keep it running', danger: true });
        if (!yes) return;
        setBusy(true); setError('');
        const r = await campusApi('admin-program-end', { id: program.id });
        setBusy(false);
        if (!r.ok) { setError(r.error); return; }
        toast('Ended. Certificates are ready.');
        onDone();
        onClose();
    };
    return (
        <Sheet
            open={Boolean(program)}
            onClose={onClose}
            title={program?.brand || 'Programme'}
            subtitle={program ? [state[0], program.places && `${program.picked} of ${program.places} picked`].filter(Boolean).join(' · ') : undefined}
            footer={program && program.status !== 'ended' && (running || program.status === 'draft') && (
                <div className="w-full space-y-2.5">
                    <Problem>{error}</Problem>
                    <div className="flex gap-2">
                        <Button className="h-11 flex-1" onClick={() => onEdit(program)}><Pencil size={15} /> Edit</Button>
                        {running && <Button variant="accent" className="h-11 flex-1" onClick={() => onTask(program)}><Plus size={15} /> Give them a task</Button>}
                    </div>
                </div>
            )}
        >
            {program && (
                <div className="space-y-6">
                    {program.starts && <p className="text-[14px] text-gray-600 dark:text-zinc-400">{[`${niceDate(program.starts)} to ${niceDate(program.ends)}`, program.city || 'Every city', running && `apply by ${niceDate(program.closes)}`].filter(Boolean).join(' · ')}</p>}
                    {['sent', 'picked', 'no'].map(k => {
                        const list = mine.filter(a => a.status === k);
                        if (!list.length) return null;
                        return (
                            <section key={k}>
                                <h3 className="text-[13px] font-bold">{{ sent: 'Waiting for an answer', picked: 'Ambassadors', no: 'Not picked' }[k]} ({list.length})</h3>
                                <ul className="mt-2 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                                    {list.map(a => (
                                        <li key={a.id}>
                                            <button type="button" onClick={() => onPerson(a)} className="flex min-h-[56px] w-full items-center justify-between gap-3 py-2 text-left">
                                                <span className="min-w-0"><span className="block truncate text-[15px] font-bold">{a.name}</span><span className="block truncate text-[13px] text-gray-500">{a.college}</span></span>
                                                {k === 'picked' && <span className="shrink-0 text-[13px] text-gray-500">{a.done === 1 ? '1 task done' : `${a.done || 0} tasks done`}</span>}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        );
                    })}
                    {!mine.length && <p className="rounded-xl bg-black/[0.04] p-6 text-center text-[13px] text-gray-500 dark:bg-white/[0.04]">{program.status === 'draft' ? 'Publish it and verified students can apply.' : 'Nobody has applied yet.'}</p>}
                    {running && <button type="button" disabled={busy} onClick={end} className="h-11 text-[13px] font-semibold text-red-700 underline underline-offset-4 disabled:opacity-50 dark:text-red-300">End it early</button>}
                </div>
            )}
        </Sheet>
    );
};

/* One applicant: what they wrote, how to reach them, and yes or no. */
export const PersonSheet = ({ person, program, people, today, onClose, onDone }) => {
    const [contact, setContact] = useState(null);
    const [saying, setSaying] = useState(false);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        setContact(null); setSaying(false); setNote(''); setError('');
        if (!person) return undefined;
        let alive = true;
        campusApi('admin-contact', { uid: person.uid }).then(r => { if (alive) setContact(r.ok ? r.data : {}); });
        return () => { alive = false; };
    }, [person]);
    const open = program?.status === 'live' && !programOver(program, today);
    const picked = person?.status === 'picked';
    const others = person ? people.filter(a => a.uid === person.uid && a.id !== person.id && a.status === 'picked').map(a => a.brand) : [];
    const decide = async (ok) => {
        setBusy(true); setError('');
        const r = await campusApi('admin-ambassador', { id: person.id, ok, note });
        setBusy(false);
        if (!r.ok) { setError(r.error); return; }
        toast(ok ? `${person.name} is now an ambassador.` : picked ? 'Taken off.' : 'Saved. They’ve been told.');
        onDone();
        onClose();
    };
    return (
        <Sheet
            open={Boolean(person)}
            onClose={onClose}
            title={person?.name || 'Applicant'}
            subtitle={person ? `For ${person.brand}` : undefined}
            footer={person && open && (
                <div className="w-full space-y-2.5">
                    <Problem>{error}</Problem>
                    {saying && <input autoFocus className={fieldCls} value={note} onChange={e => setNote(e.target.value)} placeholder={picked ? 'Why. They’ll read this' : 'A line for them (optional)'} aria-label="A line for them" />}
                    <div className="flex gap-2">
                        {saying ? (
                            <>
                                <Button className="h-11 flex-1" onClick={() => setSaying(false)}>Back</Button>
                                <Button variant="danger" className="h-11 flex-1" disabled={busy || (picked && !note.trim())} onClick={() => decide(false)}>{picked ? 'Take them off' : 'Say no'}</Button>
                            </>
                        ) : (
                            <>
                                {person.status !== 'no' && <Button className="h-11 flex-1" onClick={() => setSaying(true)}>{picked ? 'Take them off' : 'Not this time'}</Button>}
                                {!picked && <Button variant="accent" className="h-11 flex-1" disabled={busy} onClick={() => decide(true)}>{busy ? 'Saving…' : 'Pick them'}</Button>}
                            </>
                        )}
                    </div>
                </div>
            )}
        >
            {person && (
                <div className="space-y-5 text-[15px]">
                    <div className="flex flex-wrap items-center gap-2"><Badge tone={PERSON[person.status][1]}>{PERSON[person.status][0]}</Badge>{picked && <span className="text-[13px] text-gray-500">{person.done === 1 ? '1 task done' : `${person.done || 0} tasks done`}</span>}</div>
                    <p className="text-gray-600 dark:text-zinc-400">{[person.college, person.course, person.city, `finishes ${person.gradYear}`].filter(Boolean).join(' · ')}</p>
                    {others.length > 0 && <p className="rounded-xl bg-amber-500/10 p-3 text-[14px] font-semibold text-amber-800 dark:text-amber-300">Already an ambassador for {others.join(', ')}. Check the brands don’t compete.</p>}
                    <div><h3 className="text-[13px] font-bold text-gray-500">Why them</h3><p className="mt-1 whitespace-pre-line break-words">{person.why}</p></div>
                    {person.answer && <div><h3 className="text-[13px] font-bold text-gray-500">{program?.ask || 'Their answer'}</h3><p className="mt-1 whitespace-pre-line break-words">{person.answer}</p></div>}
                    <div className="flex flex-wrap gap-2">
                        {person.instagram && <a className="inline-flex h-11 items-center font-semibold underline underline-offset-4" href={`https://www.instagram.com/${encodeURIComponent(person.instagram)}/`} target="_blank" rel="noopener noreferrer">@{person.instagram} on Instagram</a>}
                    </div>
                    <div>
                        <h3 className="text-[13px] font-bold text-gray-500">Contact</h3>
                        {!contact ? <p className="mt-1 text-gray-500">Loading…</p> : contact.email || contact.phone ? <p className="mt-1 break-words">{[contact.phone, contact.email].filter(Boolean).join(' · ')}</p> : <p className="mt-1 text-gray-500">Nothing saved on their account.</p>}
                    </div>
                </div>
            )}
        </Sheet>
    );
};
