import React, { useEffect, useRef, useState } from 'react';
import { Button, INPUT, Sheet, Stat, StatRow, TextInput } from '../../components/app';
import { askConfirm } from '../../components/ui/askConfirm';
import { campusApi } from '../../lib/showsApi';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { BrandLogo, niceDay } from './parts';
import { reloadHome, setProgram } from './useCampus';

const Words = ({ label, value, onChange }) => (
    <label className="block space-y-1.5">
        <span className="block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{label}</span>
        <textarea rows={3} maxLength={600} value={value} onChange={e => onChange(e.target.value)} className={cn(INPUT, 'block resize-y px-4 py-3 leading-relaxed')} />
    </label>
);

/* One brand looking for ambassadors: what they'd do, what they get, and applying. The team picks. */
const ProgramSheet = ({ program, onClose }) => {
    const t = useT();
    const [why, setWhy] = useState('');
    const [answer, setAnswer] = useState('');
    const [instagram, setInstagram] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    // The sheet slides away with what it had, so the last one stays drawn.
    const last = useRef(program);
    if (program) last.current = program;
    const p = program || last.current;
    useEffect(() => { setWhy(''); setAnswer(''); setInstagram(''); setError(''); }, [program?.id]);
    if (!p) return null;

    const status = p.mine?.status;
    const canApply = !status && p.open;
    const run = async (action, body) => {
        setBusy(true); setError('');
        const r = await campusApi(action, { id: p.id, ...body });
        setBusy(false);
        if (!r.ok) { setError(r.error); return false; }
        setProgram(r.data.program, r.data.brands);
        return true;
    };
    const leave = async () => {
        const inIt = status === 'picked';
        const yes = await askConfirm(inIt
            ? { title: t('Step down as {brand}’s ambassador?', { brand: p.brand }), body: t('Their logo leaves your Campus ID, their tasks close, and you won’t get a certificate.'), confirmLabel: t('Step down'), cancelLabel: t('Stay'), danger: true }
            : { title: t('Take back your application?'), body: t('We delete what you wrote. You can apply again while places are open.'), confirmLabel: t('Take it back'), cancelLabel: t('Keep it'), danger: true });
        if (yes && await run('ambassador-leave') && inIt) { reloadHome(); onClose(); }
    };

    return (
        <Sheet
            open={Boolean(program)}
            onClose={onClose}
            title={p.brand}
            footer={canApply ? <Button size="lg" className="w-full" loading={busy} disabled={why.trim().length < 20 || (Boolean(p.ask) && !answer.trim())} onClick={() => run('ambassador-apply', { why, answer, instagram })}>{t('Apply')}</Button> : undefined}
        >
            <div className="space-y-5 pb-2">
                <div className="flex items-center gap-4">
                    <BrandLogo src={p.logo} className="h-20 w-20" />
                    <p className="min-w-0 text-[15px] text-gray-600 dark:text-zinc-400">{p.city ? t('Looking for ambassadors at colleges in {city}.', { city: p.city }) : t('Looking for ambassadors at colleges.')}</p>
                </div>
                {status === 'sent' && <p className="rounded-2xl bg-black/[0.04] p-4 text-[15px] font-semibold dark:bg-white/[0.06]">{t('You’ve applied. We’ll tell you in the app either way.')}</p>}
                {status === 'picked' && <p className="rounded-2xl bg-emerald-500/10 p-4 text-[15px] font-semibold text-emerald-800 dark:text-neon-green">{t('You’re an ambassador. Their tasks show up under Tasks, and your certificate is ready when it ends.')}</p>}
                {status === 'no' && <p className="rounded-2xl bg-black/[0.04] p-4 text-[15px] font-semibold dark:bg-white/[0.06]">{t('Not this time. Other brands look for ambassadors here too.')}</p>}
                {!status && !p.open && <p className="rounded-2xl bg-black/[0.04] p-4 text-[15px] font-semibold dark:bg-white/[0.06]">{t('Applications are closed.')}</p>}
                <StatRow>
                    <Stat label={t('Runs')} value={t('{from} to {to}', { from: niceDay(p.starts), to: niceDay(p.ends) })} />
                    {canApply && <Stat label={t('Apply by')} value={niceDay(p.closes)} />}
                </StatRow>
                <div>
                    <h3 className="text-[16px] font-bold">{t('What you get')}</h3>
                    <p className="mt-1 text-[15px] text-gray-700 dark:text-zinc-300">{p.gets}</p>
                    <p className="mt-1 text-[15px] text-gray-700 dark:text-zinc-300">{t('Their logo beside your name, and a certificate if you stay to the end.')}</p>
                </div>
                <div>
                    <h3 className="text-[16px] font-bold">{t('What you’ll do')}</h3>
                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] text-gray-700 marker:text-emerald-600 dark:text-zinc-300 dark:marker:text-neon-green">{p.work.map(w => <li key={w}>{w}</li>)}</ul>
                </div>
                {p.about && <p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{p.about}</p>}
                <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('When you post about the brand, mark the post as an ad.')}</p>
                {canApply && (
                    <div className="space-y-4 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
                        <Words label={t('Why you?')} value={why} onChange={setWhy} />
                        {p.ask && <Words label={p.ask} value={answer} onChange={setAnswer} />}
                        <TextInput label={t('Instagram (optional)')} value={instagram} onChange={e => setInstagram(e.target.value)} autoCapitalize="none" autoCorrect="off" placeholder="@" />
                        <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('Our team reads this with your name, college and contact details to choose.')}</p>
                    </div>
                )}
                {error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
                {(status === 'sent' || status === 'picked') && <button type="button" onClick={leave} disabled={busy} className="h-11 text-[14px] font-semibold text-gray-600 underline underline-offset-4 disabled:opacity-50 dark:text-zinc-400">{status === 'picked' ? t('Step down') : t('Take back my application')}</button>}
            </div>
        </Sheet>
    );
};

export default ProgramSheet;
