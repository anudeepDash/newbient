import React, { useEffect, useRef, useState } from 'react';
import Sheet from '../Sheet';
import ThemedDate from '../ThemedDate';
import CityInput from '../CityInput';
import { Button } from '../ui';
import { Choice, Field, areaCls, fieldCls } from '../uploads/UploadKit';
import GlassSelect from '../../ui/GlassSelect';
import { MAX_TASK_POINTS, PROOFS, TASK_KINDS, missingFromTask, programOver, readTask } from '../../../lib/campus';
import { kindOf, programWords } from '../../../lib/campusRoles';
import { campusApi } from '../../../lib/showsApi';
import { Group, Problem, toast } from './kit';
import { keepTyping } from './keepTyping';

const EMPTY = { title: '', kind: 'newbi', by: '', about: '', steps: '', link: '', points: '', extra: '', city: '', ends: '', places: '', proof: 'photo', program: '' };
const formOf = (task) => (task ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, task[k] ?? ''])), kind: task.kind || 'newbi', proof: task.proof || 'photo', steps: Array.isArray(task.steps) ? task.steps.join('\n') : '', points: task.points || '' } : EMPTY);
const options = (map, label = (v) => v) => Object.entries(map).map(([value, v]) => ({ value, label: label(v) }));

const Part = ({ title, children }) => <section className="space-y-4 border-t border-black/[0.06] pt-6 first:border-0 first:pt-0 dark:border-white/[0.08]"><h3 className="text-[16px] font-bold">{title}</h3>{children}</section>;

/* task: null for a new one, a saved one, or a start for a new one (no id). */
const TaskEditor = ({ open, task, campus, onClose }) => {
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const start = useRef(EMPTY);
    useEffect(() => {
        if (!open) return;
        start.current = formOf(task);
        setForm(start.current); setError('');
    }, [open, task]);
    const today = campus.today || '';
    const set = (key) => (e) => setForm(f => ({ ...f, [key]: e?.target ? e.target.value : e }));
    const missing = missingFromTask(readTask(form), today);
    const live = task?.status === 'live';
    // Only a running programme has anyone to see its tasks; a task already on one keeps it.
    const programs = (campus.data?.programs || []).filter(p => p.id === form.program || (p.status === 'live' && !programOver(p, today)));
    const setProgram = (e) => { const p = programs.find(x => x.id === e.target.value); setForm(f => ({ ...f, program: p?.id || '', by: p?.brand || f.by })); };
    const leave = async () => { if (await keepTyping(start.current, form)) onClose(); };
    const send = async (name, action, body, said) => {
        setBusy(name); setError('');
        const r = await campusApi(action, body);
        setBusy('');
        if (!r.ok) { setError(r.error); return; }
        toast(said);
        campus.apply();
        onClose();
    };
    const save = (go) => send(go ? 'live' : 'draft', 'admin-task-save', { id: task?.id, task: form, live: go }, !go ? 'Draft saved.' : live ? 'Saved.' : form.program ? 'It’s live for the people in that programme.' : 'It’s live for verified students.');
    return (
        <Sheet
            open={open}
            onClose={leave}
            size="lg"
            title={task?.id ? 'Edit task' : 'New task'}
            footer={(
                <div className="space-y-2.5">
                    <Problem>{error}</Problem>
                    {!error && form.title && missing.length > 0 && <p className="text-[13px] text-gray-500 dark:text-zinc-400">To publish, add {missing.join(', ')}.</p>}
                    <div className="flex gap-2 [&>button]:flex-1">
                        {live ? <Button disabled={Boolean(busy)} onClick={() => send('close', 'admin-task-close', { id: task.id }, 'Closed. You can still check what’s been sent.')}>{busy === 'close' ? 'Closing…' : 'Close task'}</Button>
                            : <Button disabled={!form.title.trim() || Boolean(busy)} onClick={() => save(false)}>{busy === 'draft' ? 'Saving…' : 'Save draft'}</Button>}
                        <Button variant="primary" disabled={missing.length > 0 || Boolean(busy)} onClick={() => save(true)}>{busy === 'live' ? 'Saving…' : live ? 'Save' : 'Publish'}</Button>
                    </div>
                </div>
            )}
        >
            <div className="space-y-6">
                <Part title="The task">
                    <Field label="Title"><input className={fieldCls} value={form.title} onChange={set('title')} maxLength={90} placeholder="Share Nightshift in your class group" /></Field>
                    <Field label="What to do" hint="One step per line"><textarea rows={4} className={areaCls} value={form.steps} onChange={set('steps')} placeholder={'Share the show page in one group you’re in.\nSend a screenshot here.'} /></Field>
                    <Group label="What they send back"><Choice value={form.proof} onChange={set('proof')} options={options(PROOFS, p => p.label)} /></Group>
                    <Field label="Link to open" optional><input type="url" className={fieldCls} value={form.link} onChange={set('link')} placeholder="https://" /></Field>
                    <Field label="More about it" optional><textarea rows={2} className={areaCls} value={form.about} onChange={set('about')} /></Field>
                </Part>
                <Part title="Who it’s for">
                    <Group label="Who set it"><Choice value={form.kind} onChange={kind => setForm(f => ({ ...f, kind, program: kind === 'brand' ? f.program : '' }))} options={options(TASK_KINDS)} /></Group>
                    {form.kind !== 'newbi' && <Field label={{ show: 'Show', brand: 'Brand', fest: 'Fest' }[form.kind]} hint={form.kind === 'brand' ? 'Students are asked to mark any post as an ad' : undefined}><input className={fieldCls} value={form.by} onChange={set('by')} disabled={Boolean(form.program)} /></Field>}
                    <div className="grid gap-4 sm:grid-cols-2">
                        {form.kind === 'brand' && programs.length > 0 && (
                            <Field label="Who sees it">
                                <GlassSelect className={fieldCls} aria-label="Who sees it" value={form.program} onChange={setProgram}>
                                    <option value="">Every verified student</option>
                                    {programs.map(p => <option key={p.id} value={p.id}>Only {kindOf(p) === 'ambassador' ? `${p.brand}’s ambassadors` : programWords(p).is}</option>)}
                                </GlassSelect>
                            </Field>
                        )}
                        <Field label="City" hint="Empty for every city" optional><CityInput value={form.city} onChange={set('city')} className={fieldCls} /></Field>
                    </div>
                </Part>
                <Part title="Reward and limit">
                    <div className="grid grid-cols-2 gap-4">
                        <Field label="NB points" hint={`Up to ${MAX_TASK_POINTS}, added when you approve`}><input inputMode="numeric" className={fieldCls} value={form.points} onChange={set('points')} /></Field>
                        <Field label="Also get" hint="You hand this over yourself" optional><input className={fieldCls} value={form.extra} onChange={set('extra')} maxLength={80} placeholder="One guestlist spot" /></Field>
                        <Field label="Last day"><ThemedDate type="date" min={today} className={fieldCls} value={form.ends} onChange={set('ends')} /></Field>
                        <Field label="Places" hint="Empty for no limit" optional><input inputMode="numeric" className={fieldCls} value={form.places} onChange={set('places')} /></Field>
                    </div>
                </Part>
            </div>
        </Sheet>
    );
};

export default TaskEditor;
