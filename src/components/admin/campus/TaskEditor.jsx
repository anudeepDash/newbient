import React, { useState } from 'react';
import Camera from '../../../icons/camera';
import Link2 from '../../../icons/link-2';
import MessageCircle from '../../../icons/message-circle';
import CityInput from '../CityInput';
import { fieldCls } from '../uploads/UploadKit';
import SuggestInput from '../../ui/SuggestInput';
import { askConfirm } from '../../ui/askConfirm';
import { Button as AppButton } from '../../app';
import TaskAsk, { TaskHero } from '../../../app/campus/TaskBody';
import { Part } from '../../../app/campus/SheetHero';
import { MAX_TASK_POINTS, PROOFS, TASK_KINDS, missingFromTask, readTask } from '../../../lib/campus';
import { PROGRAM_KINDS, kindOf } from '../../../lib/campusRoles';
import { campusApi } from '../../../lib/showsApi';
import { cn } from '../../../lib/utils';
import Builder, { Block, Start } from './builder/Builder';
import Phone from './builder/Phone';
import { Amount, Ask, Chips, Day, Extra, Grow, Lines, addDays, addMonths } from './builder/controls';
import { TASK_STARTS } from './builder/starters';
import { Logo, plural, toast } from './kit';
import { keepTyping } from './keepTyping';

const EMPTY = { title: '', kind: 'newbi', by: '', about: '', steps: [], link: '', points: '', extra: '', city: '', ends: '', places: '', proof: 'photo', program: '' };
const formOf = (t) => ({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, t?.[k] ?? EMPTY[k]])), points: t?.points || '', places: t?.places || '' });

const BLOCK_OF = [[/title|who it’s for/, 'name'], [/what to do/, 'steps'], [/what they get/, 'reward'], [/last day/, 'when']];
const BY = { show: 'Which show?', brand: 'Which brand?', fest: 'Which fest?' };
const PROOF_ICONS = { photo: Camera, link: Link2, text: MessageCircle };

const TaskPhone = ({ form, part, onPart }) => {
    const t = readTask(form);
    const x = { ...t, title: t.title || 'Your task’s name', steps: t.steps.length ? t.steps : ['What they do first'], by: t.by || (t.kind === 'newbi' ? '' : TASK_KINDS[t.kind]), ambassadors: Boolean(t.program), left: t.places, mine: null };
    const parts = (root) => {
        const hero = root.firstElementChild;
        const [steps, proof] = root.querySelectorAll('section');
        const chips = hero?.querySelector('ul');
        // A tap takes the last one that holds it, so the title is 'name' and its chips 'reward'.
        return [{ id: 'when', el: hero }, { id: 'reward', el: hero }, { id: 'name', el: hero }, { id: 'reward', el: chips }, { id: 'steps', el: steps }, { id: 'proof', el: proof }];
    };
    return (
        <Phone part={part} onPart={onPart} parts={parts} footer={<AppButton size="lg" className="w-full">{PROOFS[x.proof].ask}</AppButton>}>
            <TaskHero x={x} />
            <div className="space-y-7 px-5 pb-6 pt-11">
                <TaskAsk x={x} />
                <Part title={PROOFS[x.proof].ask}><div className="rounded-2xl border-2 border-dashed border-black/15 p-5 text-center text-[14px] text-gray-600 dark:border-white/20 dark:text-zinc-400">{{ photo: 'Their photo goes here', link: 'https://', text: 'Their words go here' }[x.proof]}</div></Part>
            </div>
        </Phone>
    );
};

/* Mounted while open. task: null for a new one, a saved one, or { program } to start one for a programme. */
const TaskEditor = ({ task, campus, onClose }) => {
    const [base, setBase] = useState(() => (task?.id ? formOf(task) : null));
    const [form, setForm] = useState(base);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const { today, data } = campus;
    // Only a running programme has anyone to see its tasks; a task already on one keeps it.
    const programs = data.programs.filter(p => p.id === form?.program || campus.running(p));
    const own = task?.program && !task.id ? campus.programOf(task.program) : null;
    const begin = (f) => { const next = { ...formOf(f), ...(own ? { kind: 'brand', program: own.id, by: own.brand } : {}) }; setBase(next); setForm(next); };

    if (!form) {
        const past = data.tasks.filter(t => t.title && (!own || !t.program || t.program === own.id));
        return (
            <Start
                title="New task" question={own ? `What should ${own.brand}’s ${PROGRAM_KINDS[kindOf(own)].people.toLowerCase()} do?` : 'What should students do?'}
                options={TASK_STARTS} onPick={o => begin(o.form)} onBack={onClose} pastTitle="Or copy one you’ve made"
                past={past.map(t => ({ id: t.id, record: t, name: t.title, detail: [t.by || TASK_KINDS[t.kind], `${t.done || 0} done`].join(', ') }))}
                onCopy={t => begin({ ...t, ends: '', program: campus.running(campus.programOf(t.program)) ? t.program : '' })}
            />
        );
    }

    const set = (key) => (v) => setForm(f => ({ ...f, [key]: v?.target ? v.target.value : v }));
    const live = task?.status === 'live';
    const missing = missingFromTask(readTask(form), today).map(text => ({ text: text.replace('who it’s for', 'who it’s from'), block: BLOCK_OF.find(([re]) => re.test(text))?.[1] || 'name' }));
    const program = programs.find(p => p.id === form.program);
    const setProgram = (id) => { const p = programs.find(x => x.id === id); setForm(f => (p ? { ...f, program: id, kind: 'brand', by: p.brand } : { ...f, program: '' })); };
    const badLink = form.link && !readTask(form).link;
    const names = [...new Set([...data.tasks.filter(t => t.kind === form.kind).map(t => t.by), ...(form.kind === 'brand' ? data.programs.map(p => p.brand) : [])])].filter(Boolean);
    const send = async (name, action, body, said) => {
        setBusy(name); setError('');
        const r = await campusApi(action, body);
        setBusy('');
        if (!r.ok) { setError(r.error); return; }
        toast(said);
        campus.apply();
        onClose();
    };
    const save = (go) => {
        // A link that can't be used would be dropped without a word.
        if (badLink) { setError('The link has to start with https:// and be a full address.'); return; }
        send(go ? 'live' : 'draft', 'admin-task-save', { id: task?.id, task: form, live: go }, !go ? 'Draft saved.' : live ? 'Saved.' : form.program ? 'It’s live for the people in that programme.' : 'It’s live for verified students.');
    };
    const close = async () => {
        const waiting = data.entries.filter(e => e.task === task.id).length;
        if (await askConfirm({ title: 'Close this task?', body: `Students stop seeing it.${waiting ? ` ${plural(waiting, 'answer')} you haven’t checked ${waiting === 1 ? 'stays' : 'stay'} in To check.` : ''}`, confirmLabel: 'Close it', cancelLabel: 'Keep it open', danger: true })) send('close', 'admin-task-close', { id: task.id }, 'Closed. You can still check what’s been sent.');
    };

    return (
        <Builder
            title={form.title || (task?.id ? 'Edit task' : 'New task')} live={live} missing={missing} busy={busy} error={error}
            onBack={async () => { if (await keepTyping(base, form)) onClose(); }}
            secondary={live ? { label: 'Close task', onClick: close } : { label: busy === 'draft' ? 'Saving…' : 'Save draft', disabled: !form.title.trim(), onClick: () => save(false) }}
            onPublish={() => save(true)}
            preview={(part, onPart) => <TaskPhone form={form} part={part} onPart={onPart} />}
        >
            <Block id="name" title="The task">
                <Grow aria-label="Task name" placeholder="Name it, like “Share Nightshift in your class group”" value={form.title} maxLength={90} onChange={e => set('title')(e.target.value.replace(/\n/g, ' '))} className="text-[19px] font-bold" />
                {programs.length > 0 && (
                    <Ask label="Who sees it">
                        <Chips label="Who sees it" value={form.program} onChange={setProgram} options={[{ value: '', label: 'Every student' }, ...programs.map(p => ({ value: p.id, label: `${p.brand} ${PROGRAM_KINDS[kindOf(p)].people.toLowerCase()}`, art: <Logo src={p.logo} name={p.brand} size={24} /> }))]} />
                    </Ask>
                )}
                {!program && (
                    <Ask label="Who it’s from">
                        <Chips label="Who it’s from" value={form.kind} onChange={kind => setForm(f => ({ ...f, kind, by: kind === f.kind ? f.by : '' }))} options={Object.entries(TASK_KINDS).map(([value, label]) => ({ value, label: value === 'newbi' ? label : `A ${label.toLowerCase()}` }))} />
                        {form.kind !== 'newbi' && <SuggestInput aria-label={BY[form.kind]} placeholder={BY[form.kind]} options={names} className={cn(fieldCls, 'mt-3')} value={form.by} maxLength={60} onChange={set('by')} />}
                    </Ask>
                )}
                <Extra label="Only one city" open={Boolean(form.city)}><Ask label="City" optional hint="Leave it empty for every city"><CityInput value={form.city} onChange={set('city')} className={fieldCls} /></Ask></Extra>
            </Block>
            <Block id="steps" title="What to do" hint="Press Enter for the next step, or paste a list">
                <Lines value={form.steps} onChange={set('steps')} placeholders={['What they do first', 'Then what?']} add="Add a step" />
                <div className="space-y-5">
                    <Extra label="Add a link" open={Boolean(form.link)}><Ask label="Link to open" optional><input type="url" aria-label="Link to open" className={fieldCls} value={form.link} onChange={set('link')} placeholder="https://" />{badLink && <p className="mt-2 text-[13px] font-semibold text-amber-800 dark:text-amber-300">Use the full address, starting with https://</p>}</Ask></Extra>
                    <Extra label="Add more details" open={Boolean(form.about)}><Ask label="More about it" optional><textarea rows={3} aria-label="More about it" maxLength={800} className={cn(fieldCls, 'h-auto py-3 font-medium')} value={form.about} onChange={set('about')} /></Ask></Extra>
                </div>
            </Block>
            <Block id="proof" title="What they send back" hint="You check it before they get anything">
                <Chips label="What they send back" value={form.proof} onChange={set('proof')} options={Object.entries(PROOFS).map(([value, p]) => ({ value, label: p.label, icon: PROOF_ICONS[value] }))} />
            </Block>
            <Block id="reward" title="What they get">
                <Ask label="NB points" hint={`Up to ${MAX_TASK_POINTS}. Added when you approve what they send`}><Amount label="NB points" value={form.points} onChange={set('points')} choices={[25, 50, 100, 200]} /></Ask>
                <Extra label="Add something else" open={Boolean(form.extra)}><Ask label="They also get" hint="You hand this over yourself" optional><input aria-label="They also get" className={fieldCls} value={form.extra} onChange={set('extra')} maxLength={80} placeholder="One guestlist spot" /></Ask></Extra>
            </Block>
            <Block id="when" title="When it ends">
                <Ask label="Last day"><Day label="Last day" value={form.ends} onChange={set('ends')} min={today} choices={[['In a week', addDays(today, 7)], ['In 2 weeks', addDays(today, 14)], ['In a month', addMonths(today, 1)]]} /></Ask>
                <Ask label="How many can do it"><Amount label="How many can do it" none="No limit" value={form.places} onChange={set('places')} choices={[10, 25, 50, 100]} /></Ask>
            </Block>
        </Builder>
    );
};

export default TaskEditor;
