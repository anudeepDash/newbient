import React, { useEffect, useRef, useState } from 'react';
import ArrowLeft from '../../icons/arrow-left';
import { Button, Sheet } from '../../components/app';
import { missingFrom } from '../../lib/campusProfile';
import { kindOf, programWords } from '../../lib/campusRoles';
import { campusApi } from '../../lib/showsApi';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { useConfirm } from './ConfirmSheet';
import DetailsForm, { FIELD, useDetails } from './DetailsForm';
import { BrandLogo } from './parts';
import ProgramBody, { programFacts } from './ProgramBody';
import ShareFooter from './ShareFooter';
import SheetHero, { Standing } from './SheetHero';
import { shareProgram } from './share';
import { reloadHome, setProgram, useCampus } from './useCampus';

const WHY_MIN = 20;

const Words = ({ label, hint, value, onChange, autoFocus }) => (
    <label className="block text-black">
        <span className="block font-heading text-[22px] font-extrabold leading-[1.1] tracking-[-0.03em]">{label}</span>
        <textarea autoFocus={autoFocus} rows={4} maxLength={600} value={value} onChange={e => onChange(e.target.value)} className={cn(FIELD, 'mt-3 block resize-y px-4 py-3 leading-snug focus:shadow-[4px_4px_0_#000]')} />
        {hint && <span className="mt-2 block text-[14px] font-medium">{hint}</span>}
    </label>
);

/* Back, and how far along: one bar per screen. */
const Progress = ({ at, of, onBack }) => {
    const t = useT();
    return (
        <div className="flex h-11 items-center gap-3 pr-14">
            <button type="button" onClick={onBack} aria-label={t('Back')} className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center"><ArrowLeft size={20} /></button>
            {of > 1 && <span role="img" aria-label={t('Step {n} of {total}', { n: at, total: of })} className="flex flex-1 gap-1.5">{Array.from({ length: of }, (_, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors', i < at ? 'bg-emerald-500 dark:bg-neon-green' : 'bg-black/10 dark:bg-white/[0.14]')} />)}</span>}
        </div>
    );
};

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
    const needs = p?.needs || [];
    const details = useDetails(student, needs, step === 'details' ? program?.id || '' : '');
    useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [step, details.at]);
    if (!p) return null;

    const status = p.mine?.status;
    const canApply = !status && p.open;
    const words = programWords(p);
    const ambassador = kindOf(p) === 'ambassador';
    const complete = !missingFrom({ ...student?.profile, course: student?.course }, needs).length;
    const applying = Boolean(step) && canApply;
    const steps = details.count + 1;
    const back = () => { if (step === 'why' && needs.length) setStep('details'); else if (step === 'details' && details.at > 0) details.back(); else setStep(''); };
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
            footer={!canApply ? (p.open ? <ShareFooter onShare={() => shareProgram(p)} /> : undefined) : step === 'why'
                ? <Button size="lg" className="w-full" loading={busy} disabled={!ready} onClick={() => run('ambassador-apply', { why, answer })}>{t('Send my application')}</Button>
                : step === 'details' ? <Button size="lg" className="w-full" loading={details.busy} onClick={async () => { if (await details.next()) setStep('why'); }}>{t('Next')}</Button>
                    : <ShareFooter onShare={() => shareProgram(p)}><Button size="lg" className="w-full" onClick={() => setStep(complete ? 'why' : 'details')}>{t('I want this')}</Button></ShareFooter>}
        >
            <div ref={top} />
            {!applying && (
                <SheetHero
                    box="bg-[#6fdcff]"
                    eyebrow={status === 'picked' ? t('You’re in') : t(words.seeking)}
                    title={words.title}
                    {...programFacts(t, p, canApply)}
                    art={<BrandLogo src={p.logo} name={p.brand} className="h-24 w-24 rotate-6 rounded-[1.6rem] border-[4px] border-black shadow-[4px_4px_0_#000]" />}
                />
            )}
            {applying ? (
                <div className="px-4 pb-6 pt-4 sm:px-8">
                    <Progress at={step === 'why' ? steps : details.at + 1} of={steps} onBack={back} />
                    <div className="mt-4 flex items-center gap-3 pr-12">
                        <BrandLogo src={p.logo} name={p.brand} className="h-11 w-11 rounded-xl" />
                        <p className="min-w-0 truncate text-[14px] font-semibold text-gray-600 dark:text-zinc-400">{words.title}</p>
                    </div>
                    {step === 'details' ? (
                        <>
                            <div className="mt-4"><DetailsForm form={details} /></div>
                            {details.at === 0 && <p className="mt-4 text-[13px] text-gray-600 dark:text-zinc-400">{t('Saved for next time, so you only do this once.')}</p>}
                        </>
                    ) : (
                        <div className="mt-4 space-y-5">
                            <section className="space-y-6 rounded-[1.75rem] bg-[#ff8fbd] p-4 sm:p-6">
                            <Words autoFocus label={t('Why you?')} hint={why.trim() && short ? t('A little more: {n} letters to go.', { n: short }) : t('Two or three lines is plenty.')} value={why} onChange={setWhy} />
                            {p.ask && <Words label={p.ask} value={answer} onChange={setAnswer} />}
                            </section>
                            <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('Our team reads this with your student profile and contact details to choose.')}</p>
                            {error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
                        </div>
                    )}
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
