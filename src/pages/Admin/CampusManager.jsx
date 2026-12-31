import React, { useCallback, useEffect, useMemo, useState } from 'react';
import GraduationCap from '../../icons/graduation-cap';
import IdCard from '../../icons/id-card';
import HeartHandshake from '../../icons/heart-handshake';
import ClipboardCheck from '../../icons/clipboard-check';
import Plus from '../../icons/plus';
import Mail from '../../icons/mail';
import Trash2 from '../../icons/trash-2';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import Sheet from '../../components/admin/Sheet';
import ThemedDate from '../../components/admin/ThemedDate';
import CityInput from '../../components/admin/CityInput';
import GlassSelect from '../../components/ui/GlassSelect';
import { PROGRAM_KINDS, kindOf, programWords } from '../../lib/campusRoles';
import { ProgramEditor, ProgramSheet, PersonSheet, StudentDetails, programState } from '../../components/admin/campus/Ambassadors';
import { Badge, Button, EmptyState, Panel, SearchInput, SegmentedTabs, StatTile } from '../../components/admin/ui';
import { Choice, Field, areaCls, fieldCls } from '../../components/admin/uploads/UploadKit';
import { MAX_TASK_POINTS, PROOFS, TASK_KINDS, missingFromTask, programOver, readTask } from '../../lib/campus';
import { campusApi } from '../../lib/showsApi';
import { useStore } from '../../lib/store';

/*
 * Newbi Campus for the team (api/_lib/campus.js): student IDs and finished tasks to
 * check, the tasks themselves, programmes (ambassadors, internships, crew), who's verified, and which email endings are a college's.
 * Student prices are set on each show, in Listed shows.
 */

const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);
const niceDate = (d) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const Problem = ({ children }) => (children ? <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{children}</p> : null);
const Line = ({ label, children }) => (children ? <div className="flex justify-between gap-4 py-2 text-[14px]"><dt className="shrink-0 text-gray-500">{label}</dt><dd className="min-w-0 break-words text-right font-semibold">{children}</dd></div> : null);

/* One student: their ID beside what they typed. Either answer deletes the photo. */
const StudentSheet = ({ student, onClose, onDone }) => {
    const [photo, setPhoto] = useState({ src: '', error: '' });
    const [college, setCollege] = useState('');
    const [reason, setReason] = useState('');
    const [saying, setSaying] = useState(false);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const waiting = student?.status === 'pending';
    const [more, setMore] = useState(null);
    useEffect(() => {
        setMore(null);
        if (student?.status !== 'verified') return undefined;
        let alive = true;
        campusApi('admin-contact', { uid: student.uid }).then(r => { if (alive && r.ok) setMore(r.data); });
        return () => { alive = false; };
    }, [student]);
    useEffect(() => {
        setPhoto({ src: '', error: '' }); setCollege(student?.college || ''); setReason(''); setSaying(false); setError('');
        if (!student?.hasId) return undefined;
        let alive = true;
        campusApi('admin-id', { uid: student.uid }).then(r => { if (alive) setPhoto(r.ok ? { src: r.data.photo, error: '' } : { src: '', error: r.error }); });
        return () => { alive = false; };
    }, [student]);
    const decide = async (ok) => {
        setBusy(ok ? 'yes' : 'no'); setError('');
        const r = await campusApi('admin-decide', { uid: student.uid, ok, college, reason });
        setBusy('');
        if (!r.ok) { setError(r.error); return; }
        toast(ok ? 'Verified. The photo is deleted.' : waiting ? 'Sent back. The photo is deleted.' : 'Taken off Campus.');
        onDone();
        onClose();
    };
    return (
        <Sheet
            open={Boolean(student)}
            onClose={onClose}
            title={student?.name || 'Student'}
            subtitle={waiting ? 'Check the photo against what they typed' : 'Verified student'}
            footer={student && (
                <div className="w-full space-y-2.5">
                    <Problem>{error}</Problem>
                    {saying && <input autoFocus className={fieldCls} value={reason} onChange={e => setReason(e.target.value)} placeholder={waiting ? 'What to fix. They’ll read this' : 'Why. They’ll read this'} aria-label="Reason" />}
                    <div className="flex gap-2">
                        {saying ? (
                            <>
                                <Button className="h-11 flex-1" onClick={() => setSaying(false)}>Back</Button>
                                <Button variant="danger" className="h-11 flex-1" disabled={!reason.trim() || Boolean(busy)} onClick={() => decide(false)}>{busy === 'no' ? 'Saving…' : waiting ? 'Send back' : 'Take them off'}</Button>
                            </>
                        ) : (
                            <>
                                <Button className="h-11 flex-1" onClick={() => setSaying(true)}>{waiting ? 'Something’s wrong' : 'Take off Campus'}</Button>
                                {waiting && <Button variant="accent" className="h-11 flex-1" disabled={!college.trim() || Boolean(busy)} onClick={() => decide(true)}>{busy === 'yes' ? 'Saving…' : 'Verify'}</Button>}
                            </>
                        )}
                    </div>
                </div>
            )}
        >
            {student && (
                <div className="space-y-5">
                    {student.hasId && (photo.src ? <img src={photo.src} alt={`Student ID sent by ${student.name}`} className="w-full rounded-xl bg-black/[0.04]" /> : <p className="rounded-xl bg-black/[0.04] p-8 text-center text-[13px] text-gray-500 dark:bg-white/[0.04]">{photo.error || 'Opening the photo…'}</p>)}
                    {waiting && <Field label="College" hint="Fix the spelling if needed, so one college isn’t listed twice"><input className={fieldCls} value={college} onChange={e => setCollege(e.target.value)} /></Field>}
                    <dl className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                        {!waiting && <Line label="College">{student.college}</Line>}
                        <Line label="Course">{student.course}</Line>
                        <Line label="Finishes">{student.gradYear}</Line>
                        <Line label="City">{student.city}</Line>
                        <Line label={waiting ? 'Sent' : 'Verified'}>{niceDate(waiting ? student.askedAt : student.verifiedAt)}</Line>
                        {!waiting && <Line label="How">{student.method === 'email' ? 'College email' : 'Student ID'}</Line>}
                        {!waiting && <Line label="Until">{niceDate(student.until)}</Line>}
                    </dl>
                    {more && <StudentDetails profile={more.profile} />}
                    {waiting && <p className="text-[13px] text-gray-500">Check the name, the college and that the card is still valid. Don’t save or share the photo.</p>}
                </div>
            )}
        </Sheet>
    );
};

const EntrySheet = ({ entry, onClose, onDone }) => {
    const [note, setNote] = useState('');
    const [saying, setSaying] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => { setNote(''); setSaying(false); setError(''); }, [entry]);
    const decide = async (ok) => {
        setBusy(true); setError('');
        const r = await campusApi('admin-entry', { id: entry.id, ok, note });
        setBusy(false);
        if (!r.ok) { setError(r.error); return; }
        toast(ok ? (entry.points ? `Approved. ${entry.points} NB points added.` : 'Approved.') : 'Sent back.');
        onDone();
        onClose();
    };
    const proof = entry?.proof || {};
    return (
        <Sheet
            open={Boolean(entry)}
            onClose={onClose}
            title={entry?.title || 'Task'}
            subtitle={entry ? `${entry.name}, ${entry.college}` : undefined}
            footer={entry && (
                <div className="w-full space-y-2.5">
                    <Problem>{error}</Problem>
                    {saying && <input autoFocus className={fieldCls} value={note} onChange={e => setNote(e.target.value)} placeholder="What to fix. They’ll read this" aria-label="What to fix" />}
                    <div className="flex gap-2">
                        <Button className="h-11 flex-1" onClick={() => setSaying(!saying)}>{saying ? 'Back' : 'Send back'}</Button>
                        {saying ? <Button variant="danger" className="h-11 flex-1" disabled={!note.trim() || busy} onClick={() => decide(false)}>Send back</Button>
                            : <Button variant="accent" className="h-11 flex-1" disabled={busy} onClick={() => decide(true)}>{entry.points ? `Approve, +${entry.points} NB` : 'Approve'}</Button>}
                    </div>
                </div>
            )}
        >
            <div className="space-y-4 text-[15px]">
                {proof.photo && <a href={proof.photo} target="_blank" rel="noopener noreferrer"><img src={proof.photo} alt="What they sent" className="w-full rounded-xl" /></a>}
                {proof.link && <a href={proof.link} target="_blank" rel="noopener noreferrer" className="block break-all font-semibold underline underline-offset-4">{proof.link}</a>}
                {proof.text && <p className="whitespace-pre-line">{proof.text}</p>}
            </div>
        </Sheet>
    );
};

const EMPTY = { title: '', kind: 'newbi', by: '', about: '', steps: '', link: '', points: '', extra: '', city: '', ends: '', places: '', proof: 'photo', program: '' };
const options = (map, label = (v) => v) => Object.entries(map).map(([value, v]) => ({ value, label: label(v) }));

const TaskEditor = ({ open, task, programs, today, onClose, onDone }) => {
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        if (!open) return;
        setError('');
        setForm(task ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, task[k] ?? ''])), steps: (task.steps || []).join('\n'), points: task.points || '' } : EMPTY);
    }, [open, task]);
    const set = (key) => (e) => setForm(f => ({ ...f, [key]: e?.target ? e.target.value : e }));
    const missing = missingFromTask(readTask(form), today);
    const live = task?.status === 'live';
    // Only a running programme has anyone to see its tasks; a task already on one keeps it.
    const running = programs.filter(p => p.id === form.program || (p.status === 'live' && !programOver(p, today)));
    const setProgram = (e) => { const p = programs.find(x => x.id === e.target.value); setForm(f => ({ ...f, program: p?.id || '', by: p?.brand || f.by })); };
    const save = async (go) => {
        setBusy(go ? 'live' : 'draft'); setError('');
        const r = await campusApi('admin-task-save', { id: task?.id, task: form, live: go });
        setBusy('');
        if (!r.ok) { setError(r.error); return; }
        toast(go ? (form.program ? 'It’s live for the people in that programme.' : 'It’s live for verified students.') : 'Saved.');
        onDone();
        onClose();
    };
    const close = async () => {
        setBusy('close'); setError('');
        const r = await campusApi('admin-task-close', { id: task.id });
        setBusy('');
        if (!r.ok) { setError(r.error); return; }
        toast('Closed. You can still check what’s been sent.');
        onDone();
        onClose();
    };
    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={task?.id ? 'Edit task' : 'New task'}
            footer={(
                <div className="w-full space-y-2.5">
                    <Problem>{error}</Problem>
                    {!error && form.title && missing.length > 0 && <p className="text-[12px] text-gray-500">To publish, add {missing.join(', ')}.</p>}
                    <div className="flex gap-2">
                        {live ? <Button className="h-11 flex-1" disabled={Boolean(busy)} onClick={close}>Close it</Button> : <Button className="h-11 flex-1" disabled={!form.title.trim() || Boolean(busy)} onClick={() => save(false)}>Save draft</Button>}
                        <Button variant="accent" className="h-11 flex-1" disabled={missing.length > 0 || Boolean(busy)} onClick={() => save(true)}>{busy === 'live' ? 'Saving…' : live ? 'Save' : 'Publish'}</Button>
                    </div>
                </div>
            )}
        >
            <div className="space-y-5">
                <Field label="Title"><input className={fieldCls} value={form.title} onChange={set('title')} maxLength={90} placeholder="Share Nightshift in your class group" /></Field>
                <Field label="Who it’s for"><Choice value={form.kind} onChange={kind => setForm(f => ({ ...f, kind, program: kind === 'brand' ? f.program : '' }))} options={options(TASK_KINDS)} /></Field>
                {form.kind !== 'newbi' && <Field label={{ show: 'Show', brand: 'Brand', fest: 'Fest' }[form.kind]} hint={form.kind === 'brand' ? 'Students are asked to mark any post as an ad' : undefined}><input className={fieldCls} value={form.by} onChange={set('by')} disabled={Boolean(form.program)} /></Field>}
                {form.kind === 'brand' && running.length > 0 && (
                    <Field label="Who sees it">
                        <GlassSelect className={fieldCls} aria-label="Who sees it" value={form.program} onChange={setProgram}>
                            <option value="">Every verified student</option>
                            {running.map(p => <option key={p.id} value={p.id}>Only {kindOf(p) === 'ambassador' ? `${p.brand}’s ambassadors` : programWords(p).is}</option>)}
                        </GlassSelect>
                    </Field>
                )}
                <Field label="What to do" hint="One step per line"><textarea rows={4} className={areaCls} value={form.steps} onChange={set('steps')} placeholder={'Share the show page in one group you’re in.\nSend a screenshot here.'} /></Field>
                <Field label="More about it" optional><textarea rows={3} className={areaCls} value={form.about} onChange={set('about')} /></Field>
                <Field label="Link to open" optional><input type="url" className={fieldCls} value={form.link} onChange={set('link')} placeholder="https://" /></Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="NB points" hint={`Up to ${MAX_TASK_POINTS}, added when you approve`}><input inputMode="numeric" className={fieldCls} value={form.points} onChange={set('points')} /></Field>
                    <Field label="Also get" hint="You hand this over yourself" optional><input className={fieldCls} value={form.extra} onChange={set('extra')} placeholder="One guestlist spot" /></Field>
                    <Field label="Last day"><ThemedDate type="date" min={today} className={fieldCls} value={form.ends} onChange={set('ends')} /></Field>
                    <Field label="Places" hint="Empty for no limit" optional><input inputMode="numeric" className={fieldCls} value={form.places} onChange={set('places')} /></Field>
                </div>
                <Field label="City" hint="Empty for every city" optional><CityInput value={form.city} onChange={set('city')} className={fieldCls} /></Field>
                <Field label="What they send"><Choice value={form.proof} onChange={set('proof')} options={options(PROOFS, p => p.label)} /></Field>
            </div>
        </Sheet>
    );
};

const DomainsSheet = ({ open, domains, onClose, onDone }) => {
    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => { if (open) { setError(''); setRows([...Object.entries(domains || {}).map(([d, c]) => [d, c]), ['', '']]); } }, [open, domains]);
    const set = (i, k, v) => setRows(list => list.map((r, n) => (n === i ? (k ? [r[0], v] : [v, r[1]]) : r)));
    const save = async () => {
        setBusy(true); setError('');
        const r = await campusApi('admin-domains', { domains: Object.fromEntries(rows.map(([d, c]) => [d.trim(), c.trim()]).filter(([d, c]) => d || c)) });
        setBusy(false);
        if (!r.ok) { setError(r.error); return; }
        toast('Saved.');
        onDone();
        onClose();
    };
    return (
        <Sheet open={open} onClose={onClose} title="College emails" subtitle="Anyone with one of these addresses can verify by themselves" footer={<div className="w-full space-y-2.5"><Problem>{error}</Problem><Button variant="accent" className="h-11 w-full" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button></div>}>
            <div className="space-y-4">
                <p className="text-[14px] text-gray-600 dark:text-zinc-400">Addresses ending in .ac.in, .edu.in and .edu already work. Add a college here when its students’ emails end in something else.</p>
                {rows.map(([d, c], i) => (
                    <div key={i} className="flex items-center gap-2">
                        <input className={fieldCls} value={d} onChange={e => set(i, 0, e.target.value)} placeholder="christuniversity.in" aria-label="Email ending" autoCapitalize="none" />
                        <input className={fieldCls} value={c} onChange={e => set(i, 1, e.target.value)} placeholder="Christ University" aria-label="College" />
                        <Button variant="ghost" className="h-11 w-11 px-0" aria-label={`Remove ${d || 'row'}`} onClick={() => setRows(list => list.filter((_, n) => n !== i))}><Trash2 size={16} /></Button>
                    </div>
                ))}
                <Button className="h-11" onClick={() => setRows(list => [...list, ['', '']])}><Plus size={15} /> Add a college</Button>
            </div>
        </Sheet>
    );
};

const Item = ({ title, detail, badge, tone, onClick }) => (
    <li>
        <button type="button" onClick={onClick} className="flex w-full items-center gap-3 p-4 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
            <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{title}</span><span className="block truncate text-[13px] text-gray-500">{detail}</span></span>
            {badge && <Badge tone={tone}>{badge}</Badge>}
        </button>
    </li>
);
const List = ({ children }) => <Panel className="overflow-hidden"><ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">{children}</ul></Panel>;

const CampusManager = () => {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [tab, setTab] = useState('check');
    const [search, setSearch] = useState('');
    const [student, setStudent] = useState(null);
    const [entry, setEntry] = useState(null);
    const [task, setTask] = useState(null); // null | 'new' | a task
    const [domains, setDomains] = useState(false);
    const [programId, setProgramId] = useState(null);
    const [editing, setEditing] = useState(null); // null | 'new' | a programme
    const [person, setPerson] = useState(null);
    const load = useCallback(async () => {
        const r = await campusApi('admin-list', {});
        if (r.ok) { setData(r.data); setError(''); } else setError(r.error);
    }, []);
    useEffect(() => { load(); }, [load]);

    const today = data?.today || '';
    const students = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (data?.students || []).filter(s => !q || [s.name, s.college, s.city, s.course].some(v => String(v || '').toLowerCase().includes(q)));
    }, [data, search]);
    const stateOf = (t) => (t.status === 'live' && t.ends < today ? ['Over', 'gray'] : { live: ['Live', 'green'], draft: ['Draft', 'amber'], closed: ['Closed', 'gray'] }[t.status]);
    const programs = data?.programs || [];
    const people = data?.ambassadors || [];
    const programOf = (id) => programs.find(p => p.id === id) || null;
    const applied = people.filter(a => { const p = programOf(a.program); return a.status === 'sent' && p && !programOver(p, today); });
    const waiting = data ? data.pending.length + data.entries.length + applied.length : 0;
    const liveTasks = (data?.tasks || []).filter(t => stateOf(t)[0] === 'Live').length;

    return (
        <AdminCommunityHubLayout
            studioHeader={{ title: 'Campus', icon: GraduationCap, description: 'Verified students, their tasks, ambassadors and internships' }}
            action={(
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    <Button className="h-11 flex-1 sm:flex-none" disabled={!data} onClick={() => setDomains(true)}><Mail size={15} /> College emails</Button>
                    {tab === 'ambassadors' ? <Button variant="accent" className="h-11 flex-1 sm:flex-none" disabled={!data} onClick={() => setEditing('new')}><Plus size={15} /> New programme</Button>
                        : <Button variant="accent" className="h-11 flex-1 sm:flex-none" disabled={!data} onClick={() => setTask('new')}><Plus size={15} /> New task</Button>}
                </div>
            )}
        >
            {error ? <Panel className="flex items-center justify-between gap-3 p-4 text-[13px] font-semibold text-red-700 dark:text-red-300"><span>{error}</span><Button className="h-10" onClick={load}>Try again</Button></Panel>
                : !data ? <Panel className="p-8 text-center text-[13px] text-gray-500">Loading Campus…</Panel> : (
                    <div className="space-y-5">
                        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                            <StatTile icon={IdCard} tone="amber" label="To check" value={waiting} onClick={() => setTab('check')} active={tab === 'check'} />
                            <StatTile icon={GraduationCap} tone="green" label="Verified students" value={data.students.length} onClick={() => setTab('students')} active={tab === 'students'} />
                            <StatTile icon={ClipboardCheck} tone="blue" label="Live tasks" value={liveTasks} onClick={() => setTab('tasks')} active={tab === 'tasks'} />
                            <StatTile icon={HeartHandshake} tone="violet" label="In a programme" value={people.filter(a => a.status === 'picked' && programOf(a.program) && !programOver(programOf(a.program), today)).length} onClick={() => setTab('ambassadors')} active={tab === 'ambassadors'} />
                        </div>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                            <SegmentedTabs value={tab} onChange={setTab} className="carousel-scrollbar max-w-full self-start overflow-x-auto [&>*]:shrink-0" items={[{ value: 'check', label: 'To check', count: waiting }, { value: 'tasks', label: 'Tasks', count: data.tasks.length }, { value: 'ambassadors', label: 'Programmes', count: programs.length }, { value: 'students', label: 'Students', count: data.students.length }]} />
                            {tab === 'students' && <SearchInput value={search} onChange={setSearch} placeholder="Search name or college" className="sm:w-80" />}
                        </div>
                        {tab === 'check' && (waiting ? (
                            <List>
                                {data.pending.map(s => <Item key={s.uid} title={s.name} detail={[s.college, `sent ${niceDate(s.askedAt)}`].join(' · ')} badge="Student ID" tone="amber" onClick={() => setStudent(s)} />)}
                                {data.entries.map(e => <Item key={e.id} title={e.title} detail={[e.name, e.college, `sent ${niceDate(e.at)}`].join(' · ')} badge="Task" tone="blue" onClick={() => setEntry(e)} />)}
                                {applied.map(a => <Item key={a.id} title={a.name} detail={[a.college, `for ${a.brand}`, `sent ${niceDate(a.at)}`].join(' · ')} badge={PROGRAM_KINDS[kindOf(programOf(a.program))].label} tone="violet" onClick={() => setPerson(a)} />)}
                            </List>
                        ) : <Panel><EmptyState icon={ClipboardCheck} title="All checked" description="Student IDs, finished tasks and applications land here." /></Panel>)}
                        {tab === 'tasks' && (data.tasks.length ? (
                            <List>{data.tasks.map(t => { const [label, tone] = stateOf(t); return <Item key={t.id} title={t.title} detail={[t.by || TASK_KINDS[t.kind], t.program && 'its programme only', t.city || 'Every city', t.ends && `ends ${niceDate(t.ends)}`, `${t.done || 0} done${t.places ? ` of ${t.places}` : ''}`].filter(Boolean).join(' · ')} badge={label} tone={tone} onClick={() => setTask(t)} />; })}</List>
                        ) : <Panel><EmptyState icon={ClipboardCheck} title="No tasks yet" description="Write one, and verified students see it in their Campus tab." action={<Button variant="accent" className="h-11" onClick={() => setTask('new')}><Plus size={14} /> New task</Button>} /></Panel>)}
                        {tab === 'ambassadors' && (programs.length ? (
                            <List>{programs.map(p => { const [label, tone] = programState(p, today); const n = applied.filter(a => a.program === p.id).length; return <Item key={p.id} title={kindOf(p) === 'ambassador' ? p.brand : programWords(p).is} detail={[PROGRAM_KINDS[kindOf(p)].label, p.places ? `${p.picked} of ${p.places} picked` : '', n && `${n} waiting`, p.ends && `${p.status === 'ended' ? 'ended' : 'ends'} ${niceDate(p.ends)}`].filter(Boolean).join(' · ')} badge={label} tone={tone} onClick={() => setProgramId(p.id)} />; })}</List>
                        ) : <Panel><EmptyState icon={HeartHandshake} title="No programmes yet" description="Ambassadors for a brand, an internship, or crew for a show. Students apply in Campus and you pick." action={<Button variant="accent" className="h-11" onClick={() => setEditing('new')}><Plus size={14} /> New programme</Button>} /></Panel>)}
                        {tab === 'students' && (students.length ? (
                            <List>{students.map(s => <Item key={s.uid} title={s.name} detail={[s.college, s.course, s.city].filter(Boolean).join(' · ')} badge={s.status === 'ended' ? 'Ended' : `Until ${niceDate(s.until)}`} tone={s.status === 'ended' ? 'gray' : 'green'} onClick={() => setStudent(s)} />)}</List>
                        ) : <Panel><EmptyState icon={GraduationCap} title={search ? 'Nobody by that name' : 'No verified students yet'} /></Panel>)}
                    </div>
                )}
            <StudentSheet student={student} onClose={() => setStudent(null)} onDone={load} />
            <EntrySheet entry={entry} onClose={() => setEntry(null)} onDone={load} />
            <TaskEditor open={Boolean(task)} task={task === 'new' ? null : task} programs={programs} today={today} onClose={() => setTask(null)} onDone={load} />
            {/* One sheet at a time: opening a person, the form or a task closes the programme. */}
            <ProgramSheet program={programOf(programId)} people={people} today={today} onClose={() => setProgramId(null)} onDone={load} onEdit={p => { setProgramId(null); setEditing(p); }} onPerson={a => { setProgramId(null); setPerson(a); }} onTask={p => { setProgramId(null); setTask({ kind: 'brand', by: p.brand, program: p.id }); }} />
            <ProgramEditor open={Boolean(editing)} program={editing === 'new' ? null : editing} today={today} onClose={() => setEditing(null)} onDone={load} />
            <PersonSheet person={person} program={person ? programOf(person.program) : null} people={people} today={today} onClose={() => setPerson(null)} onDone={load} />
            <DomainsSheet open={domains} domains={data?.domains} onClose={() => setDomains(false)} onDone={load} />
        </AdminCommunityHubLayout>
    );
};

export default CampusManager;
