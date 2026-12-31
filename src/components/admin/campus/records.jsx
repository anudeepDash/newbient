import React, { useEffect, useState } from 'react';
import { Badge, Button } from '../ui';
import { Field, fieldCls } from '../uploads/UploadKit';
import { campusApi } from '../../../lib/showsApi';
import { ID_KEEP_DAYS } from '../../../lib/campus';
import { cn } from '../../../lib/utils';
import { Facts, Problem, ProfileFacts, Reach, RecordFrame, Steps, Words, daysSince, niceDate, plural, roleName } from './kit';
import { answered, useAnswer, without } from './useCampusAdmin';

/* The three things the team answers in Campus, and one student. Each keeps its own buttons. */

export const PERSON = { sent: ['Waiting', 'amber'], picked: ['Picked', 'green'], no: ['Not picked', 'gray'] };

/*
 * Yes or no. No asks for a line first, which the student reads; `reasons` fill it in.
 * yes / no: { label, busy, disabled, onClick(note) }
 */
const Answer = ({ yes, no, noteLabel, reasons = [], noteOptional, busy, error }) => {
    const [saying, setSaying] = useState(false);
    const [note, setNote] = useState('');
    return (
        <div className="space-y-3">
            <Problem>{error}</Problem>
            {saying && (
                <div className="space-y-2">
                    <Field label={noteLabel} optional={noteOptional}><input autoFocus className={fieldCls} value={note} maxLength={200} onChange={e => setNote(e.target.value)} /></Field>
                    {reasons.length > 0 && <div className="flex flex-wrap gap-1.5">{reasons.map(r => <button key={r} type="button" aria-pressed={note === r} onClick={() => setNote(r)} className={cn('min-h-9 rounded-full border px-3 text-left text-[12px] font-semibold', note === r ? 'border-emerald-500/60 bg-neon-green/[0.1]' : 'border-black/10 text-gray-600 hover:border-black/20 dark:border-white/10 dark:text-zinc-300 dark:hover:border-white/20')}>{r}</button>)}</div>}
                </div>
            )}
            <div className="flex justify-end gap-2 [&>button]:flex-1 sm:[&>button]:min-w-[140px] sm:[&>button]:flex-none">
                {saying ? (
                    <>
                        <Button disabled={Boolean(busy)} onClick={() => setSaying(false)}>Back</Button>
                        <Button variant="danger" disabled={(!noteOptional && !note.trim()) || Boolean(busy)} onClick={() => no.onClick(note)}>{busy === 'no' ? 'Saving…' : no.confirm}</Button>
                    </>
                ) : (
                    <>
                        {no && <Button disabled={Boolean(busy)} onClick={() => setSaying(true)}>{no.label}</Button>}
                        {yes && <Button variant="primary" disabled={yes.disabled || Boolean(busy)} onClick={yes.onClick}>{busy === 'yes' ? 'Saving…' : yes.label}</Button>}
                    </>
                )}
            </div>
        </div>
    );
};

const useContact = (uid) => {
    const [contact, setContact] = useState(null);
    useEffect(() => {
        if (!uid) return undefined;
        let alive = true;
        campusApi('admin-contact', { uid }).then(r => { if (alive) setContact(r.ok ? r.data : {}); });
        return () => { alive = false; };
    }, [uid]);
    return contact;
};

const IdPhoto = ({ student }) => {
    const [photo, setPhoto] = useState({ src: '', error: '' });
    const [large, setLarge] = useState(false);
    useEffect(() => {
        let alive = true;
        campusApi('admin-id', { uid: student.uid }).then(r => { if (alive) setPhoto(r.ok ? { src: r.data.photo, error: '' } : { src: '', error: r.error }); });
        return () => { alive = false; };
    }, [student.uid]);
    if (!photo.src) return <p className="flex h-56 items-center justify-center rounded-xl bg-black/[0.04] px-6 text-center text-[13px] text-gray-500 dark:bg-white/[0.04] dark:text-zinc-400">{photo.error || 'Opening the photo…'}</p>;
    return (
        <button type="button" onClick={() => setLarge(v => !v)} aria-label={large ? 'Make the photo smaller' : 'Make the photo larger'} className={cn('block w-full overflow-hidden rounded-xl bg-black/[0.04] dark:bg-white/[0.04]', large ? 'cursor-zoom-out' : 'cursor-zoom-in')}>
            <img src={photo.src} alt={`Student ID sent by ${student.name}`} className={cn('mx-auto w-full', !large && 'max-h-[42dvh] object-contain')} />
        </button>
    );
};

const ID_REASONS = ['The photo is blurred. Send a sharper one.', 'We can’t see your college’s name on the card.', 'The name on the card isn’t the name you typed.', 'This card has expired.'];

/* A student ID beside what they typed. Either answer deletes the photo. */
export const IdRecord = ({ student, campus, open, onClose, onDone }) => {
    const [college, setCollege] = useState(student.college || '');
    const { busy, error, send } = useAnswer({ apply: campus.apply, onDone });
    const decide = (ok, reason = '') => send(ok ? 'yes' : 'no', 'admin-decide', { uid: student.uid, ok, college, reason }, { said: ok ? `${student.name} is verified. The photo is deleted.` : 'Sent back. The photo is deleted.', change: without('pending', student.uid, 'uid') });
    const left = Math.max(0, ID_KEEP_DAYS - daysSince(student.askedAt));
    return (
        <RecordFrame open={open} onClose={onClose} title={student.name} subtitle="Does the card match what they typed, and is it still valid?" footer={(
            <Answer busy={busy} error={error} noteLabel="What should they fix? They’ll read this" reasons={ID_REASONS}
                yes={{ label: 'Verify', disabled: !college.trim(), onClick: () => decide(true) }} no={{ label: 'Send back', confirm: 'Send back', onClick: (note) => decide(false, note) }} />
        )}>
            {student.hasId && <IdPhoto student={student} />}
            <Field label="College" hint="Fix the spelling if needed, so one college isn’t listed twice"><input className={fieldCls} value={college} maxLength={120} onChange={e => setCollege(e.target.value)} /></Field>
            <Facts rows={[['Course', student.course], ['Finishes', student.gradYear], ['City', student.city], ['Sent', niceDate(student.askedAt)]]} />
            <p className={cn('text-[13px]', left <= 4 ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-gray-500 dark:text-zinc-400')}>{left <= 4 ? `This photo deletes itself in ${plural(left, 'day')}, and they’d have to send it again.` : 'Don’t save or share the photo. It’s deleted once you answer.'}</p>
        </RecordFrame>
    );
};

/* What a student sent for a task, beside what the task asked for. */
export const EntryRecord = ({ entry, campus, open, onClose, onDone }) => {
    const { busy, error, send } = useAnswer({ apply: campus.apply, onDone });
    const task = campus.data.tasks.find(t => t.id === entry.task);
    const proof = entry.proof || {};
    const decide = (ok, note = '') => send(ok ? 'yes' : 'no', 'admin-entry', { id: entry.id, ok, note }, { said: ok ? (entry.points ? `Approved. ${entry.points} NB points added.` : 'Approved.') : 'Sent back.', change: without('entries', entry.id) });
    return (
        <RecordFrame open={open} onClose={onClose} title={entry.title} subtitle={[entry.name, entry.college].filter(Boolean).join(', ')} footer={(
            <Answer busy={busy} error={error} noteLabel="What should they fix? They’ll read this"
                yes={{ label: entry.points ? `Approve, +${entry.points} NB` : 'Approve', onClick: () => decide(true) }} no={{ label: 'Send back', confirm: 'Send back', onClick: (note) => decide(false, note) }} />
        )}>
            {proof.photo && <a href={proof.photo} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl bg-black/[0.04] dark:bg-white/[0.04]"><img src={proof.photo} alt="What they sent" className="mx-auto max-h-[46dvh] w-full object-contain" /></a>}
            {proof.link && <a href={proof.link} target="_blank" rel="noopener noreferrer" className="block break-all text-[15px] font-semibold underline underline-offset-4">{proof.link}</a>}
            <Words title="What they wrote">{proof.text}</Words>
            {task?.steps?.length > 0 && <div className="rounded-xl bg-black/[0.03] p-4 dark:bg-white/[0.04]"><Words title="What the task asked for"><Steps items={task.steps} /></Words></div>}
            {task?.extra && <p className="text-[13px] text-gray-500 dark:text-zinc-400">They also get: {task.extra}. You hand this over yourself.</p>}
        </RecordFrame>
    );
};

/* Someone who applied to a programme: what they wrote, how to reach them, yes or no. */
export const PersonRecord = ({ person, campus, open, onClose, onDone }) => {
    const { busy, error, send } = useAnswer({ apply: campus.apply, onDone });
    const contact = useContact(person.uid);
    const program = campus.programOf(person.program);
    const running = campus.running(program);
    const picked = person.status === 'picked';
    const full = program && (program.picked || 0) >= program.places;
    const others = campus.data.ambassadors.filter(a => a.uid === person.uid && a.id !== person.id && a.status === 'picked').map(a => a.brand);
    const decide = (ok, note = '') => send(ok ? 'yes' : 'no', 'admin-ambassador', { id: person.id, ok, note }, { said: ok ? `${person.name} is in.` : picked ? 'Taken off.' : 'Saved. They’ve been told.', change: answered(person, ok) });
    return (
        <RecordFrame open={open} onClose={onClose} title={person.name} subtitle={roleName(program || person)} footer={running && (
            <div className="space-y-3">
                {!picked && full && <p className="text-[13px] font-semibold text-amber-800 dark:text-amber-300">All {program.places} places are filled. To pick someone else, raise the number in Edit.</p>}
                <Answer busy={busy} error={error} noteLabel={picked ? 'Why? They’ll read this' : 'A line for them'} noteOptional={!picked}
                    yes={!picked && { label: 'Pick them', disabled: full, onClick: () => decide(true) }}
                    no={person.status !== 'no' && (picked ? { label: 'Take them off', confirm: 'Take them off', onClick: (n) => decide(false, n) } : { label: 'Not this time', confirm: 'Say no', onClick: (n) => decide(false, n) })} />
            </div>
        )}>
            <div className="flex flex-wrap items-center gap-2">
                <Badge tone={PERSON[person.status][1]}>{PERSON[person.status][0]}</Badge>
                <span className="text-[13px] text-gray-500 dark:text-zinc-400">{picked ? `${plural(person.done || 0, 'task')} done` : `Applied ${niceDate(person.at)}`}</span>
            </div>
            {others.length > 0 && <p className="rounded-xl bg-amber-500/10 p-3 text-[14px] font-semibold text-amber-800 dark:text-amber-300">Already picked by {others.join(', ')}. Check the brands don’t compete.</p>}
            <Words title="Why them">{person.why}</Words>
            <Words title={program?.ask || 'Their answer'}>{person.answer}</Words>
            <Facts rows={[['College', person.college], ['City', person.city], ['Finishes', person.gradYear]]} />
            {contact && <ProfileFacts college={person.college} course={contact.course || person.course} profile={{ ...contact.profile, instagram: person.instagram || contact.profile?.instagram }} wants={program?.followers} />}
            <Reach contact={contact} />
        </RecordFrame>
    );
};

/* A verified student. */
export const StudentRecord = ({ student, campus, open, onClose }) => {
    const { busy, error, send } = useAnswer({ apply: campus.apply, onDone: onClose });
    const contact = useContact(student.uid);
    const roles = campus.data.ambassadors.filter(a => a.uid === student.uid);
    return (
        <RecordFrame open={open} onClose={onClose} title={student.name} subtitle={student.college} footer={(
            <Answer busy={busy} error={error} noteLabel="Why? They’ll read this"
                no={{ label: 'Take off Campus', confirm: 'Take them off', onClick: (reason) => send('no', 'admin-decide', { uid: student.uid, ok: false, college: student.college, reason }, { said: 'Taken off Campus.', change: without('students', student.uid, 'uid') }) }} />
        )}>
            <Reach contact={contact} />
            <Facts rows={[['City', student.city], ['Finishes', student.gradYear], ['Verified', niceDate(student.verifiedAt)], ['Verified by', student.method === 'email' ? 'College email' : 'Student ID'], [student.status === 'ended' ? 'Ended' : 'Until', niceDate(student.until)]]} />
            {roles.length > 0 && (
                <section>
                    <h3 className="text-[12px] text-gray-500 dark:text-zinc-400">Programmes</h3>
                    <ul className="mt-1.5 space-y-2">{roles.map(a => <li key={a.id} className="flex items-center justify-between gap-3 text-[14px] font-semibold"><span className="min-w-0 truncate">{a.brand}</span><Badge tone={PERSON[a.status][1]}>{PERSON[a.status][0]}</Badge></li>)}</ul>
                </section>
            )}
            {contact && <ProfileFacts college={student.college} course={contact.course || student.course} profile={contact.profile} />}
        </RecordFrame>
    );
};
