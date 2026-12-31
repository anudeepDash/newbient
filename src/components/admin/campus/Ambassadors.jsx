import React, { useEffect, useState } from 'react';
import Plus from '../../../icons/plus';
import Copy from '../../../icons/copy';
import Download from '../../../icons/download';
import Pencil from '../../../icons/pencil';
import Sheet from '../Sheet';
import ThemedDate from '../ThemedDate';
import CityInput from '../CityInput';
import { Badge, Button } from '../ui';
import { ImagePicker } from '../content/ContentKit';
import { Choice, Field, areaCls, fieldCls } from '../uploads/UploadKit';
import GlassSelect from '../../ui/GlassSelect';
import { askConfirm } from '../../ui/askConfirm';
import { missingFromProgram, programOver, readProgram } from '../../../lib/campus';
import { FOLLOWERS, NEEDS, PROFILE_FIELDS, enoughFollowers, followersFrom, followersLabel, labelOf } from '../../../lib/campusProfile';
import { PROGRAM_KINDS, WORK_PLACES, kindOf, programWords } from '../../../lib/campusRoles';
import { campusApi } from '../../../lib/showsApi';
import { useStore } from '../../../lib/store';
import { copyToClipboard } from '../../../lib/clipboard';
import { cn } from '../../../lib/utils';
import { APP_ORIGIN } from '../../../app/seo';
import { downloadCsv, fileDate } from '../../../lib/xlsx';

/*
 * Programmes, for Admin → Campus: ambassadors, internships and event crew, who applied, and
 * picking them (api/_lib/campus.js).
 */

const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);
const niceDate = (d) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const Problem = ({ children }) => (children ? <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{children}</p> : null);

export const programState = (p, today) => (p.status === 'draft' ? ['Draft', 'amber'] : programOver(p, today) ? ['Ended', 'gray'] : p.closes >= today && p.picked < p.places ? ['Taking applications', 'green'] : ['Running', 'blue']);
export const PERSON = { sent: ['Waiting', 'amber'], picked: ['Picked', 'green'], no: ['Not picked', 'gray'] };

const EMPTY = { kind: 'ambassador', role: '', place: '', hours: '', followers: '', brand: '', logo: '', about: '', work: '', gets: '', ask: '', city: '', places: '', closes: '', starts: '', ends: '' };

export const ProgramEditor = ({ open, program, today, onClose, onDone }) => {
    const [form, setForm] = useState({ ...EMPTY, needs: NEEDS });
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        if (!open) return;
        setError('');
        setForm(program ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, program[k] || ''])), kind: kindOf(program), work: (program.work || []).join('\n'), needs: program.needs || NEEDS } : { ...EMPTY, needs: NEEDS });
    }, [open, program]);
    const set = (key) => (e) => setForm(f => ({ ...f, [key]: e?.target ? e.target.value : e }));
    const missing = missingFromProgram(readProgram(form), today);
    const ambassador = form.kind === 'ambassador';
    const flip = (id) => setForm(f => ({ ...f, needs: f.needs.includes(id) ? f.needs.filter(x => x !== id) : [...f.needs, id] }));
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
            title={program ? 'Edit programme' : 'New programme'}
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
                <Field label="What it is"><Choice value={form.kind} onChange={set('kind')} options={Object.entries(PROGRAM_KINDS).map(([value, k]) => ({ value, label: k.label, hint: k.hint }))} /></Field>
                <Field label={ambassador ? 'Brand' : 'Who it’s with'} hint={ambassador ? undefined : 'The brand, the show, or Newbi'}><input className={fieldCls} value={form.brand} onChange={set('brand')} maxLength={60} /></Field>
                {!ambassador && (
                    <>
                        <Field label="Role"><input className={fieldCls} value={form.role} onChange={set('role')} maxLength={60} placeholder={form.kind === 'crew' ? 'Gate crew' : 'Social media intern'} /></Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Where"><GlassSelect className={fieldCls} aria-label="Where" value={form.place} onChange={set('place')}><option value="">Pick one</option>{Object.entries(WORK_PLACES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</GlassSelect></Field>
                            <Field label="Hours" optional><input className={fieldCls} value={form.hours} onChange={set('hours')} maxLength={60} placeholder="10 hours a week" /></Field>
                        </div>
                    </>
                )}
                <div className="max-w-[180px]"><ImagePicker label="Logo" hint="The badge on each person’s Newbi ID, and on their certificate" value={form.logo} onChange={set('logo')} aspect="aspect-square" contain /></div>
                <Field label="What they’ll do" hint="One thing per line"><textarea rows={4} className={areaCls} value={form.work} onChange={set('work')} placeholder={'Run one tasting a month on your campus.\nPost once a week about it.'} /></Field>
                <Field label={ambassador ? 'What they get' : 'Pay'} hint={ambassador ? 'Students read this before they apply. You pay or hand it over yourself' : 'The amount and how often. If it’s unpaid, say so here'}><input className={fieldCls} value={form.gets} onChange={set('gets')} maxLength={160} placeholder={ambassador ? '₹2,000 a month and free products' : '₹8,000 a month'} /></Field>
                <Field label="About the brand" optional><textarea rows={3} className={areaCls} value={form.about} onChange={set('about')} /></Field>
                <Field label="Details they must give" hint="Saved on their student profile, so they fill each one in once. Clubs, past work and YouTube are always asked, never required">
                    <div className="flex flex-wrap gap-2">
                        {NEEDS.map(id => <button key={id} type="button" aria-pressed={form.needs.includes(id)} onClick={() => flip(id)} className={cn('h-10 rounded-full border px-3.5 text-[13px] font-semibold', form.needs.includes(id) ? 'border-emerald-500/60 bg-neon-green/[0.12] dark:border-neon-green/50' : 'border-black/10 text-gray-500 dark:border-white/10')}>{labelOf(id)}</button>)}
                    </div>
                </Field>
                <Field label="Instagram followers you hope for" hint="Shown to students. It doesn’t stop anyone applying; you see their number and decide" optional>
                    <GlassSelect className={fieldCls} aria-label="Instagram followers you hope for" value={form.followers} onChange={set('followers')}><option value="">Any number</option>{FOLLOWERS.filter(f => f.from).map(f => <option key={f.id} value={f.id}>{f.from}</option>)}</GlassSelect>
                </Field>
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

const publicLink = (p) => `${APP_ORIGIN}/campus/apply/${p.id}`;

/* One programme: who's in, who's waiting, and what to do next. */
export const ProgramSheet = ({ program, people, today, onClose, onDone, onEdit, onPerson, onTask }) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => { setError(''); }, [program?.id]);
    const state = program ? programState(program, today) : [];
    const running = program?.status === 'live' && !programOver(program, today);
    const mine = program ? people.filter(a => a.program === program.id) : [];
    const download = async () => {
        setBusy(true); setError('');
        const r = await campusApi('admin-program-people', { id: program.id });
        setBusy(false);
        if (!r.ok) { setError(r.error); return; }
        const text = (key) => a => a.profile?.[key] || '';
        downloadCsv({
            filename: `${program.brand} applicants ${fileDate()}`, rows: r.data.people,
            columns: [
                { header: 'Name', key: 'name' }, { header: 'Answer', value: a => PERSON[a.status]?.[0] || a.status }, { header: 'Email', key: 'email' }, { header: 'WhatsApp', key: 'phone' },
                { header: 'City', key: 'city' }, { header: 'College', key: 'college' }, { header: 'Finishes', key: 'gradYear' },
                ...PROFILE_FIELDS.filter(f => f.id !== 'whatsapp').map(f => ({ header: f.label, value: f.id === 'course' ? a => a.course || '' : f.id === 'followers' ? a => followersLabel(a.profile?.followers) : f.id === 'instagram' ? a => a.instagram || a.profile?.instagram || '' : text(f.id) })),
                { header: 'Why them', key: 'why' }, { header: program.ask || 'Their answer', key: 'answer' }, { header: 'Tasks done', value: a => a.done || 0 }, { header: 'Applied', key: 'at', type: 'datetime' },
            ],
        });
    };
    const end = async () => {
        const yes = await askConfirm({ title: `End ${program.brand}’s programme today?`, body: `Its tasks close and ${program.picked === 1 ? 'the 1 person picked gets their certificate' : `all ${program.picked} people picked get their certificates`} now. It can’t be started again.`, confirmLabel: 'End it', cancelLabel: 'Keep it running', danger: true });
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
            title={!program ? 'Programme' : kindOf(program) === 'ambassador' ? program.brand : programWords(program).is}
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
                    {running && (
                        <div className="rounded-xl bg-black/[0.04] p-3.5 dark:bg-white/[0.04]">
                            <p className="text-[13px] font-bold">Its public page</p>
                            <p className="mt-0.5 text-[13px] text-gray-500">Anyone can open this and apply. They verify their college on the way.</p>
                            <p className="mt-2 break-all text-[13px] font-semibold">{publicLink(program).replace('https://', '')}</p>
                            <div className="mt-2.5 flex gap-2">
                                <Button className="h-10" onClick={async () => (await copyToClipboard(publicLink(program)) ? toast('Link copied.') : toast('Copy it by hand: your browser blocked it.', 'error'))}><Copy size={14} /> Copy link</Button>
                                <a className="inline-flex h-10 items-center px-2 text-[13px] font-semibold underline underline-offset-4" href={publicLink(program)} target="_blank" rel="noopener noreferrer">Open it</a>
                            </div>
                        </div>
                    )}
                    {['sent', 'picked', 'no'].map(k => {
                        const list = mine.filter(a => a.status === k);
                        if (!list.length) return null;
                        return (
                            <section key={k}>
                                <h3 className="text-[13px] font-bold">{{ sent: 'Waiting for an answer', picked: PROGRAM_KINDS[kindOf(program)].people, no: 'Not picked' }[k]} ({list.length})</h3>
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
                    {mine.length > 0 && <Button className="h-11" disabled={busy} onClick={download}><Download size={15} /> Download everyone as a sheet</Button>}
                    {program.status === 'ended' && <Problem>{error}</Problem>}
                    {running && <button type="button" disabled={busy} onClick={end} className="h-11 text-[13px] font-semibold text-red-700 underline underline-offset-4 disabled:opacity-50 dark:text-red-300">End it early</button>}
                </div>
            )}
        </Sheet>
    );
};

const Out = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="break-all font-semibold underline underline-offset-4">{children}</a>;
/* What they keep on their student profile, as it is now. */
export const StudentDetails = ({ profile = {}, course = '', wants = '' }) => {
    const show = {
        course: course && String(course), year: profile.year,
        instagram: profile.instagram && <Out href={`https://www.instagram.com/${encodeURIComponent(profile.instagram)}/`}>@{profile.instagram}</Out>,
        followers: profile.followers && <>{followersLabel(profile.followers)}{!enoughFollowers(profile.followers, wants) && <span className="block text-[13px] font-semibold text-amber-800 dark:text-amber-300">Fewer than the {followersFrom(wants)} you asked for</span>}</>,
        linkedin: profile.linkedin && <Out href={profile.linkedin}>Open profile</Out>, youtube: profile.youtube && <Out href={profile.youtube}>Open channel</Out>,
        collegeAddress: profile.collegeAddress, collegeMap: profile.collegeMap && <Out href={profile.collegeMap}>Open the map</Out>,
        collegeInstagram: profile.collegeInstagram && <Out href={`https://www.instagram.com/${encodeURIComponent(profile.collegeInstagram)}/`}>@{profile.collegeInstagram}</Out>,
        clubs: profile.clubs, experience: profile.experience,
    };
    const rows = PROFILE_FIELDS.filter(f => show[f.id]);
    if (!rows.length) return null;
    return (
        <dl className="divide-y divide-black/[0.06] border-y border-black/[0.06] dark:divide-white/[0.08] dark:border-white/[0.08]">
            {rows.map(f => <div key={f.id} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-2.5 text-[14px]"><dt className="text-gray-500">{f.label}</dt><dd className="whitespace-pre-line break-words">{show[f.id]}</dd></div>)}
        </dl>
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
        toast(ok ? `${person.name} is in.` : picked ? 'Taken off.' : 'Saved. They’ve been told.');
        onDone();
        onClose();
    };
    return (
        <Sheet
            open={Boolean(person)}
            onClose={onClose}
            title={person?.name || 'Applicant'}
            subtitle={person ? `For ${program ? programWords(program).is : person.brand}` : undefined}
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
                    {others.length > 0 && <p className="rounded-xl bg-amber-500/10 p-3 text-[14px] font-semibold text-amber-800 dark:text-amber-300">Already picked by {others.join(', ')}. Check the brands don’t compete.</p>}
                    <div><h3 className="text-[13px] font-bold text-gray-500">Why them</h3><p className="mt-1 whitespace-pre-line break-words">{person.why}</p></div>
                    {person.answer && <div><h3 className="text-[13px] font-bold text-gray-500">{program?.ask || 'Their answer'}</h3><p className="mt-1 whitespace-pre-line break-words">{person.answer}</p></div>}
                    {contact && <StudentDetails course={contact.course} profile={{ ...contact.profile, instagram: person.instagram || contact.profile?.instagram }} wants={program?.followers} />}
                    <div>
                        <h3 className="text-[13px] font-bold text-gray-500">Contact</h3>
                        {!contact ? <p className="mt-1 text-gray-500">Loading…</p> : contact.email || contact.phone ? <p className="mt-1 break-words">{[contact.phone, contact.email].filter(Boolean).join(' · ')}</p> : <p className="mt-1 text-gray-500">Nothing saved on their account.</p>}
                    </div>
                </div>
            )}
        </Sheet>
    );
};
