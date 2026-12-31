import React, { useEffect, useRef, useState } from 'react';
import ChevronRight from '../../icons/chevron-right';
import ClipboardList from '../../icons/clipboard-list';
import { Button, INPUT, Sheet, TextInput } from '../../components/app';
import { FOLLOWERS, PROFILE_FIELDS, STUDY_YEARS, readProfile } from '../../lib/campusProfile';
import { campusApi } from '../../lib/showsApi';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { GLASS } from '../pages/parts';
import { setStudent } from './useCampus';

/*
 * The details a student keeps for applications (src/lib/campusProfile.js): typed once,
 * used by every programme they apply to. The same form is a step of applying
 * (ProgramSheet.jsx) and a sheet of its own on the Campus page.
 */

const LOOK = {
    whatsapp: { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '98765 43210' },
    course: { placeholder: 'B.Com' },
    instagram: { placeholder: '@yourname', autoCapitalize: 'none', autoCorrect: 'off' },
    linkedin: { placeholder: 'linkedin.com/in/yourname', autoCapitalize: 'none', autoCorrect: 'off', inputMode: 'url' },
    youtube: { placeholder: 'youtube.com/@yourname', autoCapitalize: 'none', autoCorrect: 'off', inputMode: 'url' },
    collegeMap: { placeholder: 'maps.app.goo.gl/…', autoCapitalize: 'none', autoCorrect: 'off', inputMode: 'url' },
    collegeInstagram: { placeholder: '@yourcollege', autoCapitalize: 'none', autoCorrect: 'off' },
};
const HINT = {
    whatsapp: 'So the team can reach you about your application.',
    collegeMap: 'Open your college in Google Maps, tap Share, copy the link.',
    clubs: 'Which ones, and what you do there.',
    experience: 'Ambassador work, events, marketing. A few lines.',
};
const GROUPS = [['you', 'You'], ['pages', 'Your pages'], ['college', 'Your college'], ['done', 'What you’re part of']];

const Pick = ({ label, options, value, onChange, error }) => (
    <fieldset>
        <legend className="mb-2 px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{label}</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
            {options.map(o => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={cn('h-11 rounded-full px-4 text-[14px] font-bold', value === o.id ? 'bg-neon-green text-black' : 'bg-black/[0.05] dark:bg-white/[0.08]')}>{o.label}</button>)}
        </div>
        {error && <p role="alert" className="mt-1.5 px-1 text-[13px] font-medium text-red-600 dark:text-red-400">{error}</p>}
    </fieldset>
);

/* What's typed, what's wrong, and saving it. `needs`: what can't be left empty here. */
export const useDetails = (student, needs = [], openKey = '') => {
    const phone = useAppStore(s => s.profile?.phone || s.profile?.phoneNumber || '');
    const [v, setV] = useState({});
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        const had = student?.profile || {};
        setV({ ...had, course: student?.course || '', whatsapp: had.whatsapp || phone });
        setErrors({}); setError('');
    }, [openKey]); // eslint-disable-line react-hooks/exhaustive-deps
    const set = (id, value) => { setV(x => ({ ...x, [id]: value })); setErrors(x => ({ ...x, [id]: '' })); };
    const save = async () => {
        const found = readProfile(v, needs);
        setErrors(found.errors); setError('');
        if (!found.ok) { setError('Check the ones marked in red.'); return false; }
        setBusy(true);
        const r = await campusApi('profile', { profile: v, needs });
        setBusy(false);
        if (!r.ok) { setErrors(r.errors || {}); setError(r.error); return false; }
        setStudent(r.data.student);
        return true;
    };
    return { v, set, errors, error, busy, save, needs };
};

const DetailsForm = ({ form }) => {
    const t = useT();
    const { v, set, errors, needs } = form;
    const box = useRef(null);
    // Up to the first thing to fix, which can be well above the button.
    useEffect(() => { if (Object.values(errors).some(Boolean) && form.error) box.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [form.error, errors]);
    const field = ({ id, label }) => {
        // With nothing required (the page's own sheet) saying "optional" on every line would only be noise.
        const name = needs.length && !needs.includes(id) ? t('{field} (optional)', { field: t(label) }) : t(label);
        const error = errors[id] && t(errors[id]);
        if (id === 'year') return <Pick key={id} label={name} options={STUDY_YEARS.map(y => ({ id: y, label: t(y) }))} value={v.year} onChange={x => set(id, x)} error={error} />;
        if (id === 'followers') return <Pick key={id} label={name} options={FOLLOWERS.map(f => ({ id: f.id, label: t(f.label) }))} value={v.followers} onChange={x => set(id, x)} error={error} />;
        if (['clubs', 'experience', 'collegeAddress'].includes(id)) {
            return (
                <label key={id} className="block space-y-1.5">
                    <span className="block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{name}</span>
                    <textarea rows={id === 'experience' ? 4 : 2} maxLength={{ clubs: 300, experience: 800, collegeAddress: 300 }[id]} value={v[id] || ''} onChange={e => set(id, e.target.value)} className={cn(INPUT, 'block resize-y px-4 py-3 leading-relaxed')} />
                    {error ? <span role="alert" className="block px-1 text-[13px] font-medium text-red-600 dark:text-red-400">{error}</span> : HINT[id] && <span className="block px-1 text-[12px] text-gray-600 dark:text-zinc-400">{t(HINT[id])}</span>}
                </label>
            );
        }
        return <TextInput key={id} id={`campus-${id}`} label={name} value={v[id] || ''} onChange={e => set(id, e.target.value)} error={error} hint={HINT[id] && t(HINT[id])} {...LOOK[id]} />;
    };
    return (
        <div ref={box} className="space-y-8">
            {GROUPS.map(([group, title]) => (
                <section key={group}>
                    <h3 className="font-heading text-[19px] font-extrabold tracking-[-0.02em]">{t(title)}</h3>
                    <div className="mt-3 space-y-4">{PROFILE_FIELDS.filter(f => f.group === group).map(field)}</div>
                </section>
            ))}
        </div>
    );
};

/* The form on its own, from the Campus page. */
export const DetailsSheet = ({ open, student, onClose }) => {
    const t = useT();
    const form = useDetails(student, [], open ? 'open' : '');
    return (
        <Sheet open={open} onClose={onClose} title={t('Your details')} footer={<Button size="lg" className="w-full" loading={form.busy} onClick={async () => { if (await form.save()) onClose(); }}>{t('Save')}</Button>}>
            <p className="mb-6 text-[15px] text-gray-600 dark:text-zinc-400">{t('Fill these in once and your applications fill themselves in. Only our team sees them, when you apply.')}</p>
            <DetailsForm form={form} />
            {form.error && <p role="alert" className="mt-5 text-[14px] font-semibold text-red-600 dark:text-red-400">{t(form.error)}</p>}
        </Sheet>
    );
};

/* On the Campus page: how much is filled in, and the way to the rest. */
export const DetailsRow = ({ student, onOpen }) => {
    const t = useT();
    const have = PROFILE_FIELDS.filter(f => (f.id === 'course' ? student.course : student.profile?.[f.id])).length;
    return (
        <button type="button" onClick={onOpen} className={cn('flex w-full items-center gap-4 rounded-[1.75rem] p-4 text-left', GLASS)}>
            <ClipboardList size={36} variant="sticker" className="shrink-0 -rotate-6" />
            <span className="min-w-0 flex-1">
                <span className="block font-heading text-[17px] font-extrabold tracking-[-0.02em]">{t('Your details')}</span>
                <span className="block text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{have === PROFILE_FIELDS.length ? t('All filled in. Applications use these.') : t('{n} of {total} filled in. Applications use these.', { n: have, total: PROFILE_FIELDS.length })}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-gray-400" />
        </button>
    );
};

export default DetailsForm;
