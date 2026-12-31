import React, { useRef, useState } from 'react';
import CalendarDays from '../../../icons/calendar-days';
import FileText from '../../../icons/file-text';
import HeartHandshake from '../../../icons/heart-handshake';
import UserCheck from '../../../icons/user-check';
import EditorFrame from '../EditorFrame';
import ThemedDate from '../ThemedDate';
import CityInput from '../CityInput';
import { Button } from '../ui';
import { ImagePicker } from '../content/ContentKit';
import { Choice, Field, areaCls, fieldCls } from '../uploads/UploadKit';
import GlassSelect from '../../ui/GlassSelect';
import { missingFromProgram, readProgram } from '../../../lib/campus';
import { FOLLOWERS, NEEDS, labelOf } from '../../../lib/campusProfile';
import { PROGRAM_KINDS, WORK_PLACES, kindOf } from '../../../lib/campusRoles';
import { campusApi } from '../../../lib/showsApi';
import { cn } from '../../../lib/utils';
import { Group, Problem, toast } from './kit';
import { keepTyping } from './keepTyping';

const EMPTY = { kind: 'ambassador', role: '', place: '', hours: '', followers: '', brand: '', logo: '', about: '', work: '', gets: '', ask: '', city: '', places: '', closes: '', starts: '', ends: '' };
const formOf = (p) => (p ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, p[k] || ''])), kind: kindOf(p), work: (p.work || []).join('\n'), needs: p.needs || NEEDS } : { ...EMPTY, needs: NEEDS });

const STEPS = [
    { id: 'role', label: 'The role', desc: 'What it is and who it’s with', icon: HeartHandshake },
    { id: 'offer', label: 'Work and pay', desc: 'What students read before they apply', icon: FileText },
    { id: 'dates', label: 'Places and dates', desc: 'How many you need, and when', icon: CalendarDays },
    { id: 'apply', label: 'Applying', desc: 'What you ask each student for', icon: UserCheck },
];
// Which section holds each thing missingFromProgram can name; the rest are dates.
const PLACE_OF = { 'the brand': 'role', 'the role': 'role', 'where they’ll work': 'role', 'its logo': 'role', 'what they’ll do': 'offer', 'what they get': 'offer' };

/* Mounted while open, so each opening starts fresh. program: null for a new one. */
const ProgramEditor = ({ program, campus, onClose }) => {
    const start = useRef(formOf(program));
    const [form, setForm] = useState(start.current);
    const [step, setStep] = useState('role');
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const { today } = campus;
    const set = (key) => (e) => setForm(f => ({ ...f, [key]: e?.target ? e.target.value : e }));
    const flip = (id) => setForm(f => ({ ...f, needs: f.needs.includes(id) ? f.needs.filter(x => x !== id) : [...f.needs, id] }));
    const ambassador = form.kind === 'ambassador';
    const live = program?.status === 'live';
    const missing = missingFromProgram(readProgram(form), today);
    const stepOf = (m) => PLACE_OF[m] || 'dates';
    const leave = async () => { if (await keepTyping(start.current, form)) onClose(); };
    const save = async (go) => {
        if (go && missing.length) { setTried(true); setError(''); setStep(stepOf(missing[0])); return; }
        setBusy(go ? 'live' : 'draft'); setError('');
        const r = await campusApi('admin-program-save', { id: program?.id, program: form, live: go });
        setBusy('');
        if (!r.ok) { setError(r.error); return; }
        toast(!go ? 'Draft saved.' : live ? 'Saved.' : 'It’s live. Verified students can apply.');
        campus.apply();
        onClose();
    };
    const here = missing.filter(m => stepOf(m) === step);
    return (
        <EditorFrame
            overlay
            title={program ? 'Edit programme' : 'New programme'}
            subtitle={form.brand || undefined}
            status={missing.length ? `${missing.length} ${missing.length === 1 ? 'thing' : 'things'} to add before ${live ? 'you can save' : 'it can go live'}` : live ? 'Live now' : 'Ready to publish'}
            onBack={leave}
            backLabel="Close"
            actions={!live && <Button disabled={!form.brand.trim() || Boolean(busy)} onClick={() => save(false)}>{busy === 'draft' ? 'Saving…' : <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save draft</span></>}</Button>}
            primary={{ label: live ? 'Save' : 'Publish', onClick: () => save(true), disabled: Boolean(busy), busy: busy === 'live' }}
            steps={STEPS.map(s => ({ ...s, alert: tried && missing.some(m => stepOf(m) === s.id) }))}
            step={step}
            onStep={setStep}
            banner={(error || (tried && here.length > 0)) && <div className="mb-5 rounded-xl bg-red-500/10 p-3.5"><Problem>{error || `Still to add: ${here.join(', ')}.`}</Problem></div>}
        >
            {step === 'role' && (
                <div className="space-y-5">
                    <Group label="What it is"><Choice value={form.kind} onChange={set('kind')} options={Object.entries(PROGRAM_KINDS).map(([value, k]) => ({ value, label: k.label, hint: k.hint }))} /></Group>
                    <Field label={ambassador ? 'Brand' : 'Who it’s with'} hint={ambassador ? undefined : 'The brand, the show, or Newbi'}><input className={fieldCls} value={form.brand} onChange={set('brand')} maxLength={60} /></Field>
                    {!ambassador && (
                        <>
                            <Field label="Role"><input className={fieldCls} value={form.role} onChange={set('role')} maxLength={60} placeholder={form.kind === 'crew' ? 'Gate crew' : 'Social media intern'} /></Field>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="Where"><GlassSelect className={fieldCls} aria-label="Where" value={form.place} onChange={set('place')}><option value="">Pick one</option>{Object.entries(WORK_PLACES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</GlassSelect></Field>
                                <Field label="Hours" optional><input className={fieldCls} value={form.hours} onChange={set('hours')} maxLength={60} placeholder="10 hours a week" /></Field>
                            </div>
                        </>
                    )}
                    <div className="max-w-[220px]"><ImagePicker label="Logo" hint="Shown on each person’s Newbi ID and certificate" value={form.logo} onChange={set('logo')} aspect="aspect-square" contain /></div>
                </div>
            )}
            {step === 'offer' && (
                <div className="space-y-5">
                    <Field label="What they’ll do" hint="One thing per line"><textarea rows={5} className={areaCls} value={form.work} onChange={set('work')} placeholder={'Run one tasting a month on your campus.\nPost once a week about it.'} /></Field>
                    <Field label={ambassador ? 'What they get' : 'Pay'} hint={ambassador ? 'You pay or hand it over yourself' : 'The amount and how often. If it’s unpaid, say so here'}><input className={fieldCls} value={form.gets} onChange={set('gets')} maxLength={160} placeholder={ambassador ? '₹2,000 a month and free products' : '₹8,000 a month'} /></Field>
                    <Field label="About the brand" optional><textarea rows={4} className={areaCls} value={form.about} onChange={set('about')} /></Field>
                </div>
            )}
            {step === 'dates' && (
                <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="How many you need"><input inputMode="numeric" className={fieldCls} value={form.places} onChange={set('places')} /></Field>
                    <Field label="City" hint="Empty for every city" optional><CityInput value={form.city} onChange={set('city')} className={fieldCls} /></Field>
                    <Field label="Apply by"><ThemedDate type="date" min={live ? undefined : today} className={fieldCls} value={form.closes} onChange={set('closes')} /></Field>
                    <span className="hidden sm:block" />
                    <Field label="First day"><ThemedDate type="date" className={fieldCls} value={form.starts} onChange={set('starts')} /></Field>
                    <Field label="Last day" hint="Certificates go out the next day"><ThemedDate type="date" min={today} className={fieldCls} value={form.ends} onChange={set('ends')} /></Field>
                </div>
            )}
            {step === 'apply' && (
                <div className="space-y-6">
                    <Group label="Details they must give" hint="Saved on their student profile, so they fill each one in once. Clubs, past work and YouTube are always asked, never required.">
                        <div className="flex flex-wrap gap-2">
                            {NEEDS.map(id => <button key={id} type="button" aria-pressed={form.needs.includes(id)} onClick={() => flip(id)} className={cn('h-10 rounded-full border px-3.5 text-[13px] font-semibold', form.needs.includes(id) ? 'border-emerald-500/60 bg-neon-green/[0.12] dark:border-neon-green/50' : 'border-black/10 text-gray-500 dark:border-white/10 dark:text-zinc-400')}>{labelOf(id)}</button>)}
                        </div>
                    </Group>
                    <Field label="Instagram followers you hope for" hint="Shown to students. Anyone can still apply; you see their number and decide" optional>
                        <GlassSelect className={fieldCls} aria-label="Instagram followers you hope for" value={form.followers} onChange={set('followers')}><option value="">Any number</option>{FOLLOWERS.filter(f => f.from).map(f => <option key={f.id} value={f.id}>{f.from}</option>)}</GlassSelect>
                    </Field>
                    <Field label="A question for them" optional><input className={fieldCls} value={form.ask} onChange={set('ask')} maxLength={160} placeholder="What would you do first?" /></Field>
                </div>
            )}
        </EditorFrame>
    );
};

export default ProgramEditor;
