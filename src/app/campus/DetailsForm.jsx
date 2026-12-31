import React, { useEffect, useId, useRef, useState } from 'react';
import BookOpen from '../../icons/book-open';
import Building2 from '../../icons/building-2';
import CalendarDays from '../../icons/calendar-days';
import ChevronRight from '../../icons/chevron-right';
import ClipboardList from '../../icons/clipboard-list';
import Instagram from '../../icons/instagram';
import Linkedin from '../../icons/linkedin';
import MapPin from '../../icons/map-pin';
import Phone from '../../icons/phone';
import Plus from '../../icons/plus';
import Star from '../../icons/star';
import Users from '../../icons/users';
import Youtube from '../../icons/youtube';
import { Button, Sheet } from '../../components/app';
import { ASKED, FOLLOWERS, NEEDS, STUDY_YEARS, readProfile } from '../../lib/campusProfile';
import { campusApi } from '../../lib/showsApi';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { GLASS } from '../pages/parts';
import { setStudent } from './useCampus';

/*
 * The details a student keeps for applications (src/lib/campusProfile.js): typed once, used
 * by every programme they apply to.
 *
 * Applying (ProgramSheet.jsx) asks only for what that programme needs and we don't have yet,
 * a few rows at a time, with what we do have on one line above. On the Campus page the whole
 * list is one sheet, to look over and change.
 */

const LOOK = {
    whatsapp: { icon: Phone, type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '98765 43210' },
    course: { icon: BookOpen, placeholder: 'B.Com' },
    year: { icon: CalendarDays, options: STUDY_YEARS.map((y, i) => ({ id: y, label: y, short: i < 5 ? y.split(' ')[0] : 'PG' })) },
    instagram: { icon: Instagram, placeholder: '@yourname', plain: true },
    followers: { icon: Users, options: FOLLOWERS.map(f => ({ id: f.id, label: f.label, short: f.from ? `${f.from.replace(',000+', 'K')}+` : '<5K' })) },
    linkedin: { icon: Linkedin, placeholder: 'linkedin.com/in/yourname', inputMode: 'url', plain: true },
    youtube: { icon: Youtube, placeholder: 'youtube.com/@yourname', inputMode: 'url', plain: true },
    collegeAddress: { icon: MapPin, placeholder: 'Area, city, PIN' },
    collegeInstagram: { icon: Building2, placeholder: '@yourcollege', plain: true },
    clubs: { icon: Star, placeholder: 'Music society, fest team…', lines: 1, max: 300 },
    experience: { icon: ClipboardList, placeholder: 'Ambassador work, events, marketing…', lines: 2, max: 800 },
};
const SCREENS = [['whatsapp', 'course', 'year', 'instagram', 'followers', 'linkedin'], ['collegeAddress', 'collegeInstagram']];
const EXTRAS = ASKED.filter(f => !f.need).map(f => f.id);
const has = (v, id) => Boolean(readProfile({ [id]: v[id] }).profile[id]);

/*
 * What's typed, what's wrong, which few to ask now, and saving. `needs`: what this programme
 * can't do without; none means the whole list on one screen. Starts over when openKey changes.
 */
export const useDetails = (student, needs = [], openKey = '') => {
    const phone = useAppStore(s => s.profile?.phone || s.profile?.phoneNumber || '');
    const [v, setV] = useState({});
    const [plan, setPlan] = useState({ screens: [], known: [] });
    const [at, setAt] = useState(0);
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!openKey) return;
        const had = student?.profile || {};
        const first = { ...had, course: student?.course || '', whatsapp: had.whatsapp || phone };
        const wanted = needs.filter(id => NEEDS.includes(id));
        const known = wanted.filter(id => has(first, id));
        const screens = SCREENS.map(ids => ids.filter(id => wanted.includes(id) && !known.includes(id))).filter(ids => ids.length);
        setV(first);
        setPlan(!wanted.length ? { screens: [ASKED.map(f => f.id)], known: [] } : screens.length ? { screens, known } : { screens: [known], known: [] });
        setAt(0); setErrors({}); setError('');
    }, [openKey]); // eslint-disable-line react-hooks/exhaustive-deps
    const set = (id, value) => { setV(x => ({ ...x, [id]: value })); setErrors(x => ({ ...x, [id]: '' })); setError(''); };
    const ids = plan.screens[at] || [];
    const last = at >= plan.screens.length - 1;
    /* On to the next few, or, after the last, saved. True once it's all saved. */
    const next = async () => {
        const found = readProfile(v, needs).errors;
        const wrong = Object.fromEntries(Object.entries(found).filter(([id]) => last || ids.includes(id)));
        setErrors(wrong); setError('');
        if (Object.keys(wrong).length) return false;
        if (!last) { setAt(at + 1); return false; }
        setBusy(true);
        const r = await campusApi('profile', { profile: v, needs });
        setBusy(false);
        if (!r.ok) { setErrors(r.errors || {}); setError(r.error); return false; }
        setStudent(r.data.student);
        return true;
    };
    /* The ones we already had, to change them: they join the first screen. */
    const editKnown = () => { setPlan(p => ({ screens: [[...p.known, ...p.screens[0]].sort((a, b) => SCREENS[0].concat(SCREENS[1]).indexOf(a) - SCREENS[0].concat(SCREENS[1]).indexOf(b)), ...p.screens.slice(1)], known: [] })); setAt(0); };
    return { v, set, errors, error, busy, needs, ids, known: plan.known, count: plan.screens.length, at, last, next, back: () => { setErrors({}); setAt(at - 1); }, editKnown };
};

const Wrong = ({ id, children }) => (children ? <p id={id} role="alert" className="pb-3 pl-[3.25rem] pr-4 text-[13px] font-semibold text-red-600 dark:text-red-400">{children}</p> : null);
const NAME = 'block text-[12.5px] font-semibold leading-tight text-gray-600 dark:text-zinc-400';

/* One row: an icon, its name, and what's typed; or a line of choices to tap. */
const Row = ({ id, label, value = '', error, onChange }) => {
    const { icon: Icon, options, lines, max, plain, ...rest } = LOOK[id];
    const uid = useId();
    const says = { 'aria-invalid': Boolean(error) || undefined, 'aria-describedby': error ? `${uid}-e` : undefined };
    const box = 'mt-0.5 block w-full bg-transparent text-[16px] font-semibold leading-snug text-gray-950 outline-none placeholder:font-normal placeholder:text-gray-500 dark:text-white dark:placeholder:text-zinc-500';
    if (options) {
        return (
            <div>
                <div className="flex gap-3.5 px-4 pb-3 pt-3">
                    <Icon size={20} className="mt-0.5 shrink-0 text-gray-500 dark:text-zinc-400" />
                    <div className="min-w-0 flex-1">
                        <span id={uid} className={NAME}>{label}</span>
                        <div role="radiogroup" aria-labelledby={uid} {...says} className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
                            {options.map(o => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} aria-label={o.label} title={o.label} onClick={() => onChange(o.id)} className={cn('h-11 rounded-xl text-[14px] font-bold tabular-nums transition-transform active:scale-[0.95]', value === o.id ? 'bg-neon-green text-black' : 'bg-black/[0.06] dark:bg-white/[0.09]')}>{o.short}</button>)}
                        </div>
                    </div>
                </div>
                <Wrong id={`${uid}-e`}>{error}</Wrong>
            </div>
        );
    }
    const typing = { value, ...says, ...rest, ...(plain ? { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } : {}), onChange: e => onChange(e.target.value), className: box };
    return (
        <div className="transition-colors focus-within:bg-emerald-500/[0.07] dark:focus-within:bg-neon-green/[0.06]">
            <label className="flex min-h-[60px] cursor-text gap-3.5 px-4 py-3">
                <Icon size={20} className="mt-0.5 shrink-0 text-gray-500 dark:text-zinc-400" />
                <span className="min-w-0 flex-1"><span className={NAME}>{label}</span>{lines ? <textarea rows={lines} maxLength={max} {...typing} className={cn(box, 'resize-none')} /> : <input {...typing} />}</span>
            </label>
            <Wrong id={`${uid}-e`}>{error}</Wrong>
        </div>
    );
};

/* The rows by themselves, for the admin's preview too. */
export const DetailRows = ({ ids, v = {}, errors = {}, set = () => {} }) => {
    const t = useT();
    return (
        <div className="divide-y divide-black/[0.07] overflow-hidden rounded-[1.4rem] bg-black/[0.035] ring-1 ring-inset ring-black/[0.05] dark:divide-white/[0.08] dark:bg-[#171a21] dark:ring-white/[0.08]">
            {ASKED.filter(f => ids.includes(f.id)).map(({ id, label }) => <Row key={id} id={id} label={t(label)} value={v[id] || ''} error={errors[id] && t(errors[id])} onChange={x => set(id, x)} />)}
        </div>
    );
};

const shown = (id, v) => (id === 'instagram' ? `@${String(v).replace(/^@/, '')}` : id === 'followers' ? FOLLOWERS.find(f => f.id === v)?.label : id === 'linkedin' ? 'LinkedIn' : id === 'collegeInstagram' ? '' : v);

const DetailsForm = ({ form }) => {
    const t = useT();
    const { v, set, errors, ids, known, last, needs } = form;
    const box = useRef(null);
    const [more, setMore] = useState(false);
    // Up to the first thing to fix.
    useEffect(() => { if (Object.values(errors).some(Boolean)) box.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [errors]);
    const have = known.map(id => shown(id, v[id])).filter(Boolean);
    const extras = needs.length && last ? EXTRAS.filter(id => !ids.includes(id)) : [];
    const filled = extras.some(id => v[id]);
    return (
        <div ref={box} className="space-y-4">
            {have.length > 0 && form.at === 0 && (
                <p className="flex items-center justify-between gap-3 text-[14px] text-gray-600 dark:text-zinc-400">
                    <span className="min-w-0 truncate">{t('Using')} <span className="font-semibold text-gray-950 dark:text-white">{have.join(' · ')}</span></span>
                    <button type="button" onClick={form.editKnown} className="-my-2 h-11 shrink-0 font-semibold underline underline-offset-4">{t('Change')}</button>
                </p>
            )}
            <DetailRows ids={ids} v={v} errors={errors} set={set} />
            {extras.length > 0 && (more
                ? <DetailRows ids={extras} v={v} errors={errors} set={set} />
                : !filled && <button type="button" onClick={() => setMore(true)} className="flex h-11 items-center gap-2 text-[14px] font-semibold text-gray-700 dark:text-zinc-300"><Plus size={17} /> {t('Add clubs or past work (optional)')}</button>)}
            {form.error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{t(form.error)}</p>}
        </div>
    );
};

/* The whole list on its own, from the Campus page. */
export const DetailsSheet = ({ open, student, onClose }) => {
    const t = useT();
    const form = useDetails(student, [], open ? 'open' : '');
    return (
        <Sheet open={open} onClose={onClose} title={t('Your details')} footer={<Button size="lg" className="w-full" loading={form.busy} onClick={async () => { if (await form.next()) onClose(); }}>{t('Save')}</Button>}>
            <p className="mb-4 text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{t('Fill in what you like. Applications use it, so you won’t type it again. Only our team sees it.')}</p>
            <DetailsForm form={form} />
        </Sheet>
    );
};

/* On the Campus page: how much is filled in, and the way to the rest. */
export const DetailsRow = ({ student, onOpen }) => {
    const t = useT();
    const have = ASKED.filter(f => (f.id === 'course' ? student.course : student.profile?.[f.id])).length;
    return (
        <button type="button" onClick={onOpen} className={cn('flex w-full items-center gap-4 rounded-[1.75rem] p-4 text-left', GLASS)}>
            <ClipboardList size={36} variant="sticker" className="shrink-0 -rotate-6" />
            <span className="min-w-0 flex-1">
                <span className="block font-heading text-[17px] font-extrabold tracking-[-0.02em]">{t('Your details')}</span>
                <span className="block text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{have === ASKED.length ? t('All filled in. Applications use these.') : t('{n} of {total} filled in. Applications use these.', { n: have, total: ASKED.length })}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-gray-400" />
        </button>
    );
};

export default DetailsForm;
