import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Hourglass from '../../icons/hourglass';
import SearchX from '../../icons/search-x';
import Share2 from '../../icons/share-2';
import { Button } from '../../components/app';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { programWords } from '../../lib/campusRoles';
import { copyToClipboard } from '../../lib/clipboard';
import { campusApi } from '../../lib/showsApi';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { useAuthGate } from '../auth/AuthGate';
import { appPath } from '../host';
import AppNotFound from '../pages/AppNotFound';
import { BackButton } from '../pages/ExpandedCard';
import { PageBody } from '../pages/PageHeader';
import { EmptyState, GLASS } from '../pages/parts';
import { useCampusOn } from './launch';
import { clearNext, saveNext } from './nextProgram';
import { BrandLogo } from './parts';
import ProgramBody, { programFacts } from './ProgramBody';
import ProgramSheet from './ProgramSheet';
import SheetHero, { Standing } from './SheetHero';
import { useCampus } from './useCampus';

/*
 * /campus/apply/<programme>: one ambassador role, internship or crew call, for anyone with the
 * link. Apply takes them as far as they still have to go: sign in, verify their college, then
 * the questions, and back here after each. ?apply=1 carries that on after signing in or verifying.
 */
const ApplyPage = () => {
    const t = useT();
    const { id } = useParams();
    const on = useCampusOn();
    const navigate = useNavigate();
    const location = useLocation();
    const [params, setParams] = useSearchParams();
    const authReady = useAppStore(s => s.authReady);
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const { requestSignIn } = useAuthGate();
    const { student, error: studentError, reload: reloadStudent } = useCampus();
    const [p, setP] = useState(null);
    const [error, setError] = useState(null);
    const [applying, setApplying] = useState(false);
    const words = p ? programWords(p) : null;
    useDynamicMeta({ page: 'campus-program', title: words?.title, description: p ? [p.gets, p.city].filter(Boolean).join(' · ') : undefined });

    const load = useCallback(async () => {
        setError(null);
        const r = await campusApi('program', null, { method: 'GET', query: { id } });
        if (r.ok) setP(r.data.program); else setError(r);
    }, [id]);
    // Again once they're signed in: it then says whether they've applied.
    useEffect(() => { if (on && authReady) load(); }, [on, authReady, uid, load]);
    useEffect(() => { if (p && (p.mine || !p.open)) clearNext(); }, [p]);

    const status = student?.status;
    const canApply = Boolean(p && p.open && !p.mine);
    const go = useCallback(() => {
        if (!canApply) return;
        const here = `${location.pathname}?apply=1`;
        if (!uid) { requestSignIn({ type: 'sign-in', returnTo: here }); return; }
        if (status === 'verified') { clearNext(); setApplying(true); return; }
        saveNext({ id, title: programWords(p).title, closes: p.closes });
        if (status && status !== 'pending') navigate(appPath('/campus/verify'));
    }, [canApply, uid, status, id, p, location.pathname, navigate, requestSignIn]);
    // Back from signing in or verifying: carry on by itself, once.
    const asked = params.get('apply') === '1';
    const carried = useRef(false);
    useEffect(() => {
        if (!asked || carried.current || !uid || !status || !p) return;
        carried.current = true;
        setParams({}, { replace: true });
        go();
    }, [asked, uid, status, p, go, setParams]);

    if (!on) return authReady ? <AppNotFound /> : null;
    const share = async () => {
        const url = `${window.location.origin}${location.pathname}`;
        if (navigator.share) { navigator.share({ title: words.title, url }).catch(() => {}); return; }
        const ok = await copyToClipboard(url);
        useLegacyStore.getState().addToast?.(ok ? t('Link copied.') : t('Copy the link from the address bar.'), ok ? 'success' : 'error');
    };
    const mine = p?.mine?.status;
    const next = !uid ? t('Sign in, verify your college, then answer a question or two.') : ['none', 'again', 'ended'].includes(status) ? t('First verify your college, with your college email or student ID.') : '';
    const cta = (hint) => (canApply && status !== 'pending' ? (
        <div>
            <Button size="lg" className="w-full sm:w-auto sm:px-12" loading={Boolean(uid) && !status && !studentError} onClick={studentError ? reloadStudent : go}>{studentError ? t('Try again') : t('Apply')}</Button>
            {hint && (studentError || next) && <p className="mt-2.5 text-[14px] text-gray-600 dark:text-zinc-400">{studentError || next}</p>}
        </div>
    ) : null);

    return (
        <PageBody>
            <div>
                <BackButton to={appPath('/campus')}>{t('Campus')}</BackButton>
                {error ? (
                    <EmptyState icon={SearchX} title={error.code === 'NOT_FOUND' ? t('This one isn’t here any more') : t('We couldn’t load this')} message={error.code === 'NOT_FOUND' ? t('New ones open in Campus.') : error.error} action={error.code === 'NOT_FOUND' ? <Button to={appPath('/campus')}>{t('See Campus')}</Button> : <Button variant="secondary" onClick={load}>{t('Try again')}</Button>} />
                ) : !p ? <div className="h-[28rem] max-w-3xl animate-pulse rounded-[2rem] bg-black/[0.05] dark:bg-white/[0.05]" /> : (
                    <article className={cn('max-w-3xl rounded-[2rem]', GLASS)}>
                        <SheetHero
                            as="h1" className="rounded-t-[2rem]" box="bg-[#6fdcff]" eyebrow={mine === 'picked' ? t('You’re in') : t(words.seeking)} title={words.title} {...programFacts(t, p, canApply)}
                            art={<BrandLogo src={p.logo} name={p.brand} className="h-24 w-24 rotate-6 rounded-[1.6rem] border-[4px] border-black shadow-[4px_4px_0_#000]" />}
                        />
                        <div className="space-y-7 px-5 pb-7 pt-12 sm:px-8">
                            {mine === 'sent' && <Standing tone="good">{t('We have your application. We’ll tell you in the app either way.')}</Standing>}
                            {mine === 'picked' && <Standing tone="good">{t('You’re in. Your tasks are in Campus.')}</Standing>}
                            {mine === 'no' && <Standing>{t('Not this time. New ones open in Campus.')}</Standing>}
                            {!mine && !p.open && <Standing>{t('Applications are closed. New ones open in Campus.')}</Standing>}
                            {canApply && status === 'pending' && <p className="flex items-center gap-3 rounded-2xl bg-black/[0.04] p-4 text-[15px] font-semibold leading-snug dark:bg-white/[0.06]"><Hourglass size={30} variant="sticker" className="shrink-0" />{t('We’re checking your student ID. We’ll tell you when it’s done, and this will be waiting in Campus.')}</p>}
                            {cta(true)}
                            <ProgramBody p={p} status={mine} student={student} />
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                                {cta(false)}
                                <Button size="lg" variant="secondary" icon={Share2} onClick={share}>{t('Share')}</Button>
                                {!canApply && <Button size="lg" variant="secondary" to={appPath('/campus')}>{t('Go to Campus')}</Button>}
                            </div>
                        </div>
                    </article>
                )}
            </div>
            {status === 'verified' && <ProgramSheet program={applying ? p : null} start onChange={setP} onClose={() => setApplying(false)} />}
        </PageBody>
    );
};

export default ApplyPage;
