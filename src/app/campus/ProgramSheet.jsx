import React, { useEffect, useRef, useState } from 'react';
import ArrowLeft from '../../icons/arrow-left';
import { Button, INPUT, Sheet } from '../../components/app';
import { missingFrom } from '../../lib/campusProfile';
import { kindOf, programWords } from '../../lib/campusRoles';
import { campusApi } from '../../lib/showsApi';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { useConfirm } from './ConfirmSheet';
import DetailsForm, { useDetails } from './DetailsForm';
import { BrandLogo } from './parts';
import ProgramBody, { programFacts } from './ProgramBody';
import SheetHero, { Standing } from './SheetHero';
import { reloadHome, setProgram, useCampus } from './useCampus';

const WHY_MIN = 20;

const Words = ({ label, hint, value, onChange, autoFocus }) => (
    <label className="block space-y-1.5">
        <span className="block font-heading text-[18px] font-extrabold leading-snug tracking-[-0.02em]">{label}</span>
        <textarea autoFocus={autoFocus} rows={4} maxLength={600} value={value} onChange={e => onChange(e.target.value)} className={cn(INPUT, 'block resize-y px-4 py-3 leading-relaxed')} />
        {hint && <span className="block px-1 text-[13px] text-gray-600 dark:text-zinc-400">{hint}</span>}
    </label>
);

/*
 * One programme (ambassador, internship or event crew), a step at a time: what it is and
 * what you get; the details it needs that aren't on your record yet; then why you. The
 * details are saved to your student record, so the next application skips them. The team picks.
 * `start` opens it on the questions, from the programme's public page; `onChange` hears how it now stands.
 */
const ProgramSheet = ({ program, onClose, start = false, onChange }) => {
    const t = useT();
    const { student } = useCampus();
    const [step, setStep] = useState(''); // '' · details · why
    const [why, setWhy] = useState('');
    const [answer, setAnswer] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [ask, confirmSheet] = useConfirm();
    const top = useRef(null);
    // The sheet slides away with what it had, so the last one stays drawn.
    const last = useRef(program);
    if (program) last.current = program;
    const p = program || last.current;
    useEffect(() => {
        const missing = missingFrom({ ...student?.profile, course: student?.course }, program?.needs || []).length;
        setStep(start && program?.open && !program.mine ? (missing ? 'details' : 'why') : '');
        setWhy(''); setAnswer(''); setError('');
    }, [program?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [step]);
    const needs = p?.needs || [];
    const details = useDetails(student, needs, `${program?.id || ''}:${step === 'details'}`);
    if (!p) return null;

    const status = p.mine?.status;
    const canApply = !status && p.open;
    const words = programWords(p);
    const ambassador = kindOf(p) === 'ambassador';
    const complete = !missingFrom({ ...student?.profile, course: student?.course }, needs).length;
    const applying = Boolean(step) && canApply;
    const run = async (action, body) => {
        setBusy(true); setError('');
        const r = await campusApi(action, { id: p.id, ...body });
        setBusy(false);
        if (!r.ok) { setError(r.error); return false; }
        setProgram(r.data.program, r.data.brands);
        onChange?.(r.data.program);
        setStep('');
        return true;
    };
    const leave = async () => {
        const inIt = status === 'picked';
        const yes = await ask(inIt
            ? { title: ambassador ? t('Step down as {brand}’s ambassador?', { brand: p.brand }) : t('Leave {role}?', { role: words.is }), body: t('Their logo leaves your Newbi ID, their tasks close, and you won’t get a certificate.'), yes: ambassador ? t('Step down') : t('Leave'), no: t('Stay') }
            : { title: t('Take back your application?'), body: t('We delete what you wrote. You can apply again while places are open.'), yes: t('Take it back'), no: t('Keep it') });
        if (yes && await run('ambassador-leave') && inIt) { reloadHome(); onClose(); }
    };
    const short = Math.max(0, WHY_MIN - why.trim().length);
    const ready = !short && (!p.ask || answer.trim());

    return (
        <>
        <Sheet
            open={Boolean(program)}
            onClose={onClose}
            title={p.brand}
            bleed
            bodyClassName="p-0"
            footer={!canApply ? undefined : step === 'why'
                ? <Button size="lg" className="w-full" loading={busy} disabled={!ready} onClick={() => run('ambassador-apply', { why, answer })}>{t('Send my application')}</Button>
                : step === 'details' ? <Button size="lg" className="w-full" loading={details.busy} onClick={async () => { if (await details.save()) setStep('why'); }}>{t('Save and go on')}</Button>
                    : <Button size="lg" className="w-full" onClick={() => setStep(complete ? 'why' : 'details')}>{t('I want this')}</Button>}
        >
            <div ref={top} />
            <SheetHero
                box="bg-[#6fdcff]"
                eyebrow={status === 'picked' ? t('You’re in') : t(words.seeking)}
                title={words.title}
                {...programFacts(t, p, canApply)}
                art={<BrandLogo src={p.logo} name={p.brand} className="h-24 w-24 rotate-6 rounded-[1.6rem] border-[4px] border-black shadow-[4px_4px_0_#000]" />}
            />
            {applying && step === 'details' ? (
                <div className="space-y-6 px-5 pb-6 pt-5 sm:px-8">
                    <button type="button" onClick={() => setStep('')} className="-ml-1 flex h-10 items-center gap-1.5 text-[14px] font-semibold text-gray-700 dark:text-zinc-300"><ArrowLeft size={16} /> {t('Back')}</button>
                    <p className="text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{t('First, a few details. We save them to your student profile, so you won’t type them again.')}</p>
                    <DetailsForm form={details} />
                    {details.error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{t(details.error)}</p>}
                </div>
            ) : applying ? (
                <div className="space-y-6 px-5 pb-6 pt-5 sm:px-8">
                    <button type="button" onClick={() => setStep(needs.length ? 'details' : '')} className="-ml-1 flex h-10 items-center gap-1.5 text-[14px] font-semibold text-gray-700 dark:text-zinc-300"><ArrowLeft size={16} /> {t('Back')}</button>
                    <Words autoFocus label={t('Why you?')} hint={why.trim() && short ? t('A little more: {n} letters to go.', { n: short }) : t('What you run, who you know, what you’ve done. Two or three lines is plenty.')} value={why} onChange={setWhy} />
                    {p.ask && <Words label={p.ask} value={answer} onChange={setAnswer} />}
                    <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('Our team reads this with your student profile and contact details to choose.')}</p>
                    {error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
                </div>
            ) : (
                <div className="space-y-7 px-5 pb-7 pt-12 sm:px-8">
                    {status === 'sent' && <Standing>{t('We have your application. We’ll tell you in the app either way.')}</Standing>}
                    {status === 'picked' && <Standing tone="good">{t('Tasks from {brand} go to the top of Campus, and your certificate is ready when it ends.', { brand: p.brand })}</Standing>}
                    {status === 'no' && <Standing>{t('Not this time. New ones open here.')}</Standing>}
                    {!status && !p.open && <Standing>{t('Applications are closed.')}</Standing>}
                    <ProgramBody p={p} status={status} student={student} />
                    {error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
                    {(status === 'sent' || status === 'picked') && <button type="button" onClick={leave} disabled={busy} className="h-11 text-[14px] font-semibold text-gray-600 underline underline-offset-4 disabled:opacity-50 dark:text-zinc-400">{status !== 'picked' ? t('Take back my application') : ambassador ? t('Step down') : t('Leave')}</button>}
                </div>
            )}
        </Sheet>
        {confirmSheet}
        </>
    );
};

export default ProgramSheet;
