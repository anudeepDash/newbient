import React, { useEffect, useRef, useState } from 'react';
import ArrowLeft from '../../icons/arrow-left';
import Award from '../../icons/award';
import Gift from '../../icons/gift';
import { Button, INPUT, Sheet, TextInput } from '../../components/app';
import { campusApi } from '../../lib/showsApi';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { daysTo, todayIST } from './campusRows';
import { useConfirm } from './ConfirmSheet';
import { BrandLogo, BrandPatch, niceDay } from './parts';
import SheetHero, { Part, Standing, Steps } from './SheetHero';
import { reloadHome, setProgram } from './useCampus';

const WHY_MIN = 20;

const Words = ({ label, hint, value, onChange, autoFocus }) => (
    <label className="block space-y-1.5">
        <span className="block font-heading text-[18px] font-extrabold leading-snug tracking-[-0.02em]">{label}</span>
        <textarea autoFocus={autoFocus} rows={4} maxLength={600} value={value} onChange={e => onChange(e.target.value)} className={cn(INPUT, 'block resize-y px-4 py-3 leading-relaxed')} />
        {hint && <span className="block px-1 text-[13px] text-gray-600 dark:text-zinc-400">{hint}</span>}
    </label>
);

/* One thing you get: a picture and a line. */
const Get = ({ art, children }) => (
    <li className="flex items-center gap-4 rounded-2xl bg-black/[0.04] p-3.5 dark:bg-white/[0.06]">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center">{art}</span>
        <span className="min-w-0 break-words text-[16px] font-semibold leading-snug">{children}</span>
    </li>
);

/* Applied, picked, on the job: how far along, by date. */
const Dates = ({ p, status }) => {
    const t = useT();
    const steps = [
        [status ? t('You applied') : t('Apply by'), status ? '' : niceDay(p.closes), Boolean(status)],
        [status === 'picked' ? t('You’re in') : t('We pick'), '', status === 'picked'],
        [t('Starts'), niceDay(p.starts), false],
        [t('Ends'), niceDay(p.ends), false],
    ];
    return (
        <ol className="grid grid-cols-4 gap-2">
            {steps.map(([label, date, done]) => (
                <li key={label} className="min-w-0">
                    <span className={cn('block h-1.5 rounded-full', done ? 'bg-emerald-500 dark:bg-neon-green' : 'bg-black/10 dark:bg-white/[0.14]')} />
                    <span className="mt-2 block text-[12px] leading-tight text-gray-600 dark:text-zinc-400">{label}</span>
                    {date && <span className="block text-[14px] font-bold leading-tight">{date}</span>}
                </li>
            ))}
        </ol>
    );
};

/*
 * One brand looking for ambassadors, in two steps: what it is and what you get, then,
 * once you want it, the questions on their own. The team picks.
 */
const ProgramSheet = ({ program, onClose }) => {
    const t = useT();
    const [applying, setApplying] = useState(false);
    const [why, setWhy] = useState('');
    const [answer, setAnswer] = useState('');
    const [instagram, setInstagram] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [ask, confirmSheet] = useConfirm();
    const top = useRef(null);
    // The sheet slides away with what it had, so the last one stays drawn.
    const last = useRef(program);
    if (program) last.current = program;
    const p = program || last.current;
    useEffect(() => { setApplying(false); setWhy(''); setAnswer(''); setInstagram(''); setError(''); }, [program?.id]);
    useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [applying]);
    if (!p) return null;

    const status = p.mine?.status;
    const canApply = !status && p.open;
    const left = daysTo(p.closes, todayIST());
    const run = async (action, body) => {
        setBusy(true); setError('');
        const r = await campusApi(action, { id: p.id, ...body });
        setBusy(false);
        if (!r.ok) { setError(r.error); return false; }
        setProgram(r.data.program, r.data.brands);
        setApplying(false);
        return true;
    };
    const leave = async () => {
        const inIt = status === 'picked';
        const yes = await ask(inIt
            ? { title: t('Step down as {brand}’s ambassador?', { brand: p.brand }), body: t('Their logo leaves your Newbi ID, their tasks close, and you won’t get a certificate.'), yes: t('Step down'), no: t('Stay') }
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
            footer={!canApply ? undefined : applying
                ? <Button size="lg" className="w-full" loading={busy} disabled={!ready} onClick={() => run('ambassador-apply', { why, answer, instagram })}>{t('Send my application')}</Button>
                : <Button size="lg" className="w-full" onClick={() => setApplying(true)}>{t('I want this')}</Button>}
        >
            <div ref={top} />
            <SheetHero
                box="bg-[#6fdcff]"
                eyebrow={status === 'picked' ? t('You’re an ambassador') : t('Looking for ambassadors')}
                title={t('Be {brand}’s ambassador', { brand: p.brand })}
                facts={canApply ? [
                    { text: left <= 0 ? t('Closes tonight') : left === 1 ? t('Closes tomorrow') : t('Apply by {date}', { date: niceDay(p.closes) }), strong: left <= 1 },
                    { text: p.left === 1 ? t('1 place') : t('{n} places', { n: p.left }) },
                    { text: p.city || t('Any college') },
                ] : [{ text: p.city || t('Any college') }]}
                art={<BrandLogo src={p.logo} name={p.brand} className="h-24 w-24 rotate-6 rounded-[1.6rem] border-[4px] border-black shadow-[4px_4px_0_#000]" />}
            />
            {applying && canApply ? (
                <div className="space-y-6 px-5 pb-6 pt-5 sm:px-8">
                    <button type="button" onClick={() => setApplying(false)} className="-ml-1 flex h-10 items-center gap-1.5 text-[14px] font-semibold text-gray-700 dark:text-zinc-300"><ArrowLeft size={16} /> {t('Back')}</button>
                    <Words autoFocus label={t('Why you?')} hint={why.trim() && short ? t('A little more: {n} letters to go.', { n: short }) : t('What you run, who you know, what you’ve done. Two or three lines is plenty.')} value={why} onChange={setWhy} />
                    {p.ask && <Words label={p.ask} value={answer} onChange={setAnswer} />}
                    <TextInput label={t('Instagram (optional)')} value={instagram} onChange={e => setInstagram(e.target.value)} autoCapitalize="none" autoCorrect="off" placeholder="@" />
                    <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('Our team reads this with your name, college and contact details to choose.')}</p>
                    {error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
                </div>
            ) : (
                <div className="space-y-7 px-5 pb-7 pt-12 sm:px-8">
                    {status === 'sent' && <Standing>{t('We have your application. We’ll tell you in the app either way.')}</Standing>}
                    {status === 'picked' && <Standing tone="good">{t('Their tasks go to the top of Campus, and your certificate is ready when it ends.')}</Standing>}
                    {status === 'no' && <Standing>{t('Not this time. Other brands look for ambassadors here too.')}</Standing>}
                    {!status && !p.open && <Standing>{t('Applications are closed.')}</Standing>}
                    <Part title={t('What you get')}>
                        <ul className="space-y-2.5">
                            <Get art={<Gift size={44} variant="sticker" className="-rotate-6" />}>{p.gets}</Get>
                            <Get art={<BrandPatch src={p.logo} label="" className="h-12 w-12 rotate-6" />}>{t('Their badge beside your name and on your Newbi ID')}</Get>
                            <Get art={<Award size={44} variant="sticker" className="rotate-3" />}>{t('A certificate, if you stay to the end')}</Get>
                        </ul>
                    </Part>
                    <Part title={t('What you’ll do')}><Steps items={p.work} /></Part>
                    {status !== 'no' && <Part title={t('When')}><Dates p={p} status={status} /></Part>}
                    {p.about && <Part title={t('About {brand}', { brand: p.brand })}><p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{p.about}</p></Part>}
                    <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('When you post about the brand, mark the post as an ad.')}</p>
                    {error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
                    {(status === 'sent' || status === 'picked') && <button type="button" onClick={leave} disabled={busy} className="h-11 text-[14px] font-semibold text-gray-600 underline underline-offset-4 disabled:opacity-50 dark:text-zinc-400">{status === 'picked' ? t('Step down') : t('Take back my application')}</button>}
                </div>
            )}
        </Sheet>
        {confirmSheet}
        </>
    );
};

export default ProgramSheet;
