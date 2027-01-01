import React, { useEffect, useId, useRef, useState } from 'react';
import ArrowUpRight from '../../icons/arrow-up-right';
import ChevronRight from '../../icons/chevron-right';
import ClipboardList from '../../icons/clipboard-list';
import Plus from '../../icons/plus';
import { Button, Sheet } from '../../components/app';
import { ASKED, FOLLOWERS, NEEDS, STUDY_YEARS, cutDown, prefixFor, profileLink, readProfile } from '../../lib/campusProfile';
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
    whatsapp: { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '98765 43210' },
    course: { placeholder: 'B.Com' },
    year: { options: STUDY_YEARS.map((y, i) => ({ id: y, label: y, short: i < 5 ? y.split(' ')[0] : 'PG' })) },
    instagram: { placeholder: 'yourname', plain: true },
    followers: { options: FOLLOWERS.map(f => ({ id: f.id, label: f.label, short: f.from ? `${f.from.replace(',000+', 'K')}+` : '<5K' })) },
    linkedin: { placeholder: 'yourname', plain: true },
    youtube: { placeholder: 'yourname', plain: true },
    collegeAddress: { placeholder: 'Area, city, PIN' },
    collegeInstagram: { placeholder: 'yourcollege', plain: true },
    clubs: { placeholder: 'Music society, fest team…', lines: 2, max: 300 },
    experience: { placeholder: 'Ambassador work, events, marketing…', lines: 3, max: 800 },
};
/* One bright block each, as everywhere on Campus. */
const BLOCKS = [
    { title: 'You', box: 'bg-[#ffd83d]', ids: ['whatsapp', 'course', 'year'] },
    { title: 'Your pages', box: 'bg-[#ff8fbd]', ids: ['instagram', 'followers', 'linkedin', 'youtube'] },
    { title: 'Your college', box: 'bg-[#6fdcff]', ids: ['collegeAddress', 'collegeInstagram'] },
    { title: 'What you’ve done', box: 'bg-[#b9a6ff]', ids: ['clubs', 'experience'] },
];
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

/* White on the bright block, edged in black; it lifts off the page while you type. */
export const FIELD = 'w-full rounded-2xl border-[3px] border-black bg-white text-[16px] font-semibold text-black outline-none transition-shadow duration-150 placeholder:font-medium placeholder:text-black/40';
const LABEL = 'block font-heading text-[15px] font-extrabold leading-tight tracking-[-0.01em] text-black';
export const Wrong = ({ id, children }) => (children ? <p id={id} role="alert" className="mt-2 w-fit rounded-xl bg-black px-3 py-1.5 text-[13px] font-semibold leading-snug text-white">{children}</p> : null);

/* One question: a box to type in, with the part that never changes already in it, or a line of choices. */
const Question = ({ id, label, value = '', error, onChange }) => {
    const t = useT();
    const { options, lines, max, plain, ...rest } = LOOK[id];
    const uid = useId();
    const says = { 'aria-invalid': Boolean(error) || undefined, 'aria-describedby': error ? `${uid}-e` : undefined };
    if (options) {
        return (
            <div>
                <span id={uid} className={LABEL}>{label}</span>
                <div role="radiogroup" aria-labelledby={uid} {...says} className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
                    {options.map(o => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} aria-label={o.label} title={o.label} onClick={() => onChange(o.id)} className={cn('h-12 rounded-xl border-[2.5px] border-black font-heading text-[15px] font-extrabold tabular-nums transition-transform duration-150 active:scale-[0.94]', value === o.id ? '-rotate-2 bg-black text-neon-green' : 'bg-white text-black')}>{o.short}</button>)}
                </div>
                <Wrong id={`${uid}-e`}>{error}</Wrong>
            </div>
        );
    }
    const shows = cutDown(id, value);
    const front = prefixFor(id, shows);
    const link = profileLink(id, value);
    const typing = { value: shows, ...says, ...rest, ...(plain ? { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } : {}), onChange: e => onChange(cutDown(id, e.target.value)) };
    return (
        <div>
            <label htmlFor={uid} className={LABEL}>{label}</label>
            {lines ? <textarea id={uid} rows={lines} maxLength={max} {...typing} className={cn(FIELD, 'mt-2 block resize-none px-4 py-3 leading-snug focus:shadow-[4px_4px_0_#000]')} /> : (
                <div className={cn(FIELD, 'mt-2 flex h-[54px] items-stretch overflow-hidden focus-within:shadow-[4px_4px_0_#000]')}>
                    {front && <label htmlFor={uid} className="flex shrink-0 items-center border-r-[3px] border-black bg-black/[0.07] px-3 text-[15px] font-bold">{front}</label>}
                    <input id={uid} {...typing} className="min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:font-medium placeholder:text-black/40" />
                    {link && <a href={link} target="_blank" rel="noopener noreferrer" aria-label={t('Open {name} to check it', { name: label })} className="flex w-12 shrink-0 items-center justify-center"><ArrowUpRight size={20} /></a>}
                </div>
            )}
            <Wrong id={`${uid}-e`}>{error}</Wrong>
        </div>
    );
};

/* A bright block of questions. The admin's preview draws it too. */
export const DetailRows = ({ ids, v = {}, errors = {}, set = () => {}, box = 'bg-[#ffd83d]', title, children }) => {
    const t = useT();
    return (
        <section className={cn('space-y-5 rounded-[1.75rem] p-4 text-black sm:p-6', box)}>
            {title && <h2 className="font-heading text-[28px] font-extrabold leading-[1.05] tracking-[-0.035em]">{title}</h2>}
            {children}
            {ASKED.filter(f => ids.includes(f.id)).map(({ id, label }) => <Question key={id} id={id} label={t(label)} value={v[id] || ''} error={errors[id] && t(errors[id])} onChange={x => set(id, x)} />)}
        </section>
    );
};

const shown = (id, v) => (id === 'followers' ? FOLLOWERS.find(f => f.id === v)?.label : id === 'linkedin' ? 'LinkedIn' : id === 'collegeInstagram' ? '' : id === 'instagram' ? `@${cutDown(id, v)}` : v);

const DetailsForm = ({ form }) => {
    const t = useT();
    const { v, set, errors, ids, known, last, needs } = form;
    const box = useRef(null);
    const [more, setMore] = useState(false);
    // Up to the first thing to fix.
    useEffect(() => { if (Object.values(errors).some(Boolean)) box.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [errors]);
    const rows = { v, errors, set };
    const wrong = form.error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{t(form.error)}</p>;
    // The whole list, from the Campus page: a block for each part.
    if (!needs.length) return <div ref={box} className="space-y-4">{BLOCKS.map(b => <DetailRows key={b.title} title={t(b.title)} box={b.box} ids={b.ids} {...rows} />)}{wrong}</div>;

    const have = known.map(id => shown(id, v[id])).filter(Boolean);
    const extras = last ? EXTRAS.filter(id => !ids.includes(id)) : [];
    const filled = extras.some(id => v[id]);
    const college = ids.every(id => id.startsWith('college'));
    return (
        <div ref={box} className="space-y-4">
            <DetailRows ids={ids} title={college ? t('Your college') : t('A bit about you')} box={college ? 'bg-[#6fdcff]' : 'bg-[#ffd83d]'} {...rows}>
                {have.length > 0 && form.at === 0 && (
                    <p className="!mt-1.5 flex items-center justify-between gap-3 text-[14px] font-medium">
                        <span className="min-w-0 truncate">{t('Using')} <span className="font-bold">{have.join(' · ')}</span></span>
                        <button type="button" onClick={form.editKnown} className="-my-2 h-11 shrink-0 font-bold underline underline-offset-4">{t('Change')}</button>
                    </p>
                )}
            </DetailRows>
            {extras.length > 0 && (more
                ? <DetailRows ids={extras} title={t('What you’ve done')} box="bg-[#b9a6ff]" {...rows} />
                : !filled && <button type="button" onClick={() => setMore(true)} className="flex h-11 items-center gap-2 px-1 text-[14px] font-semibold text-gray-700 dark:text-zinc-300"><Plus size={17} /> {t('Add clubs or past work (optional)')}</button>)}
            {wrong}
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
