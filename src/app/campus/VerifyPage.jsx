import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Camera from '../../icons/camera';
import IdCard from '../../icons/id-card';
import Mail from '../../icons/mail';
import { Button, TextInput } from '../../components/app';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { collegeEmail, emailDomain, gradYears, readStudent } from '../../lib/campus';
import { ALL_CITIES } from '../../lib/cityGeo';
import { campusApi } from '../../lib/showsApi';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import AuthGate from '../auth/AuthGate';
import { appPath } from '../host';
import AppNotFound from '../pages/AppNotFound';
import { BackButton } from '../pages/ExpandedCard';
import PageHeader, { PageBody } from '../pages/PageHeader';
import { istToday } from '../rewards/useNbPoints';
import { useCampusOn } from './launch';
import { readNext } from './nextProgram';
import { SuggestField, shrinkPhoto } from './parts';
import { setStudent, useCampus } from './useCampus';

/*
 * /campus/verify: your college, then one of two ways to show it. A code to a
 * college email verifies straight away; a photo of the student ID is checked by a
 * person and deleted after.
 */

const Way = ({ on, icon: Icon, title, body, onClick }) => (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={cn('flex items-start gap-3 rounded-2xl p-4 text-left ring-1 ring-inset transition-colors', on ? 'bg-emerald-500/10 ring-2 ring-emerald-500 dark:bg-neon-green/[0.08] dark:ring-neon-green' : 'bg-white/60 ring-black/[0.08] dark:bg-white/[0.05] dark:ring-white/[0.1]')}>
        <Icon size={20} className="mt-0.5 shrink-0" />
        <span><span className="block text-[15px] font-bold">{title}</span><span className="block text-[13px] text-gray-600 dark:text-zinc-400">{body}</span></span>
    </button>
);

const Code = ({ email, onBack, onDone, onResend }) => {
    const t = useT();
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const check = async (e) => {
        e?.preventDefault();
        setBusy('check'); setError('');
        const r = await campusApi('email-check', { code });
        setBusy('');
        if (r.ok) onDone(r.data.student); else setError(r.error);
    };
    const resend = async () => {
        setBusy('resend'); setError('');
        const r = await onResend();
        setBusy('');
        if (r.ok) { setCode(''); useLegacyStore.getState().addToast?.(t('Sent again.'), 'success'); } else setError(r.error);
    };
    return (
        <form onSubmit={check} className="max-w-md space-y-5">
            <p className="text-[15px] text-gray-700 dark:text-zinc-300">{t('We sent a 6-digit code to {email}. It can take a minute, and may land in spam.', { email })}</p>
            <TextInput label={t('Code')} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus error={error} inputClassName="text-[22px] font-bold tracking-[0.3em]" />
            <Button type="submit" size="lg" className="w-full" loading={busy === 'check'} disabled={code.length !== 6 || Boolean(busy)}>{t('Verify')}</Button>
            <div className="flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" onClick={resend} loading={busy === 'resend'} disabled={Boolean(busy)}>{t('Send it again')}</Button>
                <Button variant="ghost" size="sm" onClick={onBack}>{t('Change my details')}</Button>
            </div>
        </form>
    );
};

const Form = ({ student, colleges }) => {
    const t = useT();
    const navigate = useNavigate();
    const profile = useAppStore(s => s.profile);
    const years = useMemo(() => gradYears(istToday()), []);
    const had = student.status === 'none' ? null : student;
    const [v, setV] = useState(() => ({
        name: had?.name || profile?.name || '', college: had?.college || profile?.college || '', course: had?.course || '', city: had?.city || profile?.city || '',
        gradYear: years.includes(had?.gradYear) ? had.gradYear : 0,
    }));
    const [way, setWay] = useState('email');
    const [email, setEmail] = useState('');
    const [photo, setPhoto] = useState('');
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [coding, setCoding] = useState(false);
    const picker = useRef(null);
    const set = (key) => (e) => { setV(x => ({ ...x, [key]: e.target.value })); setErrors(x => ({ ...x, [key]: '' })); };

    const done = (next) => {
        setStudent(next);
        // Here for one programme: back to it, with the questions open (or, while we check an ID, where it stands).
        const wanted = readNext(istToday());
        navigate(appPath(wanted ? `/campus/apply/${wanted.id}?apply=1` : '/campus'), { replace: true });
        window.scrollTo(0, 0);
    };
    const sendCode = () => campusApi('email-send', { ...v, email });
    const choose = async (file) => {
        if (!file) return;
        try { setPhoto(await shrinkPhoto(file)); setErrors(x => ({ ...x, photo: '' })); } catch { setErrors(x => ({ ...x, photo: t('We couldn’t open that photo. Try another one.') })); }
    };
    const submit = async (e) => {
        e.preventDefault();
        const found = readStudent(v, istToday()).errors;
        if (way === 'email' && !emailDomain(email)) found.email = t('Enter your college email.');
        if (way === 'id' && !photo) found.photo = t('Add a photo of your student ID.');
        setErrors(found);
        if (Object.keys(found).length) return;
        setBusy(true);
        const r = way === 'email' ? await sendCode() : await campusApi('id-send', { ...v, photo }, { timeoutMs: 60000 });
        setBusy(false);
        if (!r.ok) { setErrors(r.errors || { [way === 'email' ? 'email' : 'photo']: r.error }); return; }
        if (way === 'email') setCoding(true); else done(r.data.student);
    };

    if (coding) return <Code email={email} onBack={() => setCoding(false)} onDone={done} onResend={sendCode} />;
    // A hint while typing, for addresses we don't recognise as a college's. The server has the last word (it knows more colleges).
    const unsure = emailDomain(email) && /@(gmail|yahoo|outlook|hotmail|icloud|rediffmail)\./i.test(email) && !collegeEmail(email).ok;
    return (
        <form onSubmit={submit} noValidate className="max-w-xl space-y-6">
            <div className="space-y-4">
                <TextInput label={t('Your name')} value={v.name} onChange={set('name')} autoComplete="name" error={errors.name} hint={t('As it is on your student ID.')} />
                <SuggestField id="campus-college" label={t('College')} value={v.college} onChange={set('college')} options={colleges} placeholder={t('Its full name')} error={errors.college} autoComplete="organization" />
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextInput label={t('Course (optional)')} value={v.course} onChange={set('course')} placeholder="B.Com" />
                    <SuggestField id="campus-city" label={t('City')} value={v.city} onChange={set('city')} options={ALL_CITIES} error={errors.city} />
                </div>
                <fieldset className="space-y-2">
                    <legend className="mb-1.5 px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{t('The year you finish')}</legend>
                    <div className="flex flex-wrap gap-2" role="radiogroup">
                        {years.map(y => (
                            <button key={y} type="button" role="radio" aria-checked={v.gradYear === y} onClick={() => { setV(x => ({ ...x, gradYear: y })); setErrors(x => ({ ...x, gradYear: '' })); }} className={cn('h-11 rounded-full px-4 text-[15px] font-bold tabular-nums', v.gradYear === y ? 'bg-neon-green text-black' : 'bg-black/[0.05] dark:bg-white/[0.08]')}>{y}</button>
                        ))}
                    </div>
                    {errors.gradYear && <p role="alert" className="px-1 text-[13px] font-medium text-red-600 dark:text-red-400">{errors.gradYear}</p>}
                </fieldset>
            </div>

            <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('How to verify')}>
                    <Way on={way === 'email'} icon={Mail} title={t('College email')} body={t('We send a code. Done in a minute.')} onClick={() => setWay('email')} />
                    <Way on={way === 'id'} icon={IdCard} title={t('Student ID photo')} body={t('A person on our team checks it.')} onClick={() => setWay('id')} />
                </div>
                {way === 'email' ? (
                    <TextInput label={t('Your college email')} type="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => { setEmail(e.target.value.trim()); setErrors(x => ({ ...x, email: '' })); }} placeholder="you@college.ac.in" error={errors.email} hint={unsure ? t('That’s a personal address. Use the one your college gave you, or your student ID.') : t('Only used for the code. We don’t keep the address.')} />
                ) : (
                    <div className="space-y-3">
                        <input ref={picker} type="file" accept="image/*" className="hidden" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
                        {photo && <img src={photo} alt={t('Your student ID')} className="max-h-64 rounded-2xl" />}
                        <Button variant="secondary" icon={Camera} onClick={() => picker.current?.click()}>{photo ? t('Change the photo') : t('Add the photo')}</Button>
                        {errors.photo && <p role="alert" className="px-1 text-[13px] font-medium text-red-600 dark:text-red-400">{errors.photo}</p>}
                        <p className="px-1 text-[13px] text-gray-600 dark:text-zinc-400">{t('Your name, college and photo should be readable. Cover your ID or phone number if you like. Only our team sees it, and we delete it once we’ve checked.')}</p>
                    </div>
                )}
            </div>
            <Button type="submit" size="lg" className="w-full sm:w-auto" loading={busy}>{way === 'email' ? t('Send me a code') : t('Send for checking')}</Button>
        </form>
    );
};

const Verify = () => {
    const t = useT();
    const { student, colleges, error, reload } = useCampus();
    // The form fills in from the profile, so it waits for it.
    const profileLoaded = useAppStore(s => s.profileLoaded);
    // Decided once: finishing the form moves on by itself.
    const [first, setFirst] = useState(null);
    useEffect(() => { if (student && !first) setFirst(student.status); }, [student, first]);
    if (error && !student) return <div className="space-y-3"><p className="text-[15px]">{error}</p><Button variant="secondary" onClick={reload}>{t('Try again')}</Button></div>;
    if (!student || !profileLoaded || !first) return <div className="h-72 max-w-xl animate-pulse rounded-3xl bg-black/[0.04] dark:bg-white/[0.04]" />;
    if (['verified', 'pending'].includes(first)) return <Navigate to={appPath('/campus')} replace />;
    return <Form student={student} colleges={colleges} />;
};

const VerifyPage = () => {
    const t = useT();
    useDynamicMeta({ page: 'campus' });
    const on = useCampusOn();
    const authReady = useAppStore(s => s.authReady);
    if (!on) return authReady ? <AppNotFound /> : null;
    return (
        <PageBody>
            <div>
                <BackButton to={appPath('/campus')}>{t('Campus')}</BackButton>
                <PageHeader title={t('Verify your')} highlight={t('college.')} subtitle={t('Once, and you’re in for the year.')} />
            </div>
            <AuthGate title="Sign in first" message="Your student status goes on your Newbi account."><Verify /></AuthGate>
        </PageBody>
    );
};

export default VerifyPage;
