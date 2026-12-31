import React, { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Megaphone from '../../icons/megaphone';
import PartyPopper from '../../icons/party-popper';
import Ticket from '../../icons/ticket';
import CircleCheck from '../../icons/circle-check';
import { Button, INPUT, ERROR_RING, TextInput } from '../../components/app';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { appPath } from '../host';
import AppNotFound from '../pages/AppNotFound';
import { BackButton } from '../pages/ExpandedCard';
import PageHeader, { PageBody } from '../pages/PageHeader';
import { EmptyState, GLASS } from '../pages/parts';
import { useCampusOn } from './launch';

/*
 * /campus/reach: for brands, organisers and fests. Pick who you are, say what you
 * need; it goes to the team's Inbox like the website's enquiry form (api/_lib/enquiry.js).
 */
const WHO = [
    { id: 'organiser', audience: 'other', icon: Ticket, title: 'I run shows', body: 'Fill your show with students. Creators and students share it, and you can offer a student price.', ask: 'Which show, where and when?' },
    { id: 'brand', audience: 'brand', icon: Megaphone, title: 'I’m a brand', body: 'Get students as your ambassadors, or put your product in their hands on campus or at a show.', ask: 'What are you launching, when, and at which colleges?' },
    { id: 'fest', audience: 'college', icon: PartyPopper, title: 'I run a college fest', body: 'An artist, sponsors, registrations or help on the day.', ask: 'Which fest, when, and what do you need?' },
];

const ReachPage = () => {
    const t = useT();
    useDynamicMeta({ page: 'campus' });
    const on = useCampusOn();
    const authReady = useAppStore(s => s.authReady);
    const profile = useAppStore(s => s.profile);
    // ?who=fest opens it on that one.
    const [params] = useSearchParams();
    const [who, setWho] = useState(() => WHO.find(w => w.id === params.get('who')) || WHO[0]);
    const [typed, setTyped] = useState({});
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const startedAt = useRef(Date.now());
    if (!on) return authReady ? <AppNotFound /> : null;

    const v = { name: profile?.name || '', email: profile?.email || '', phone: '', company: '', message: '', ...typed };
    const field = (key) => ({ value: v[key], error: errors[key], onChange: (e) => { setTyped(x => ({ ...x, [key]: e.target.value })); setErrors(x => ({ ...x, [key]: '' })); } });
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true); setErrors({});
        const message = v.message.trim();
        const res = await fetch('/api/forms?type=enquiry', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            // "I run shows" has no audience of its own in the Inbox, so the message says it.
            body: JSON.stringify({ ...v, audience: who.audience, message: who.id === 'organiser' && message ? `Runs shows. ${message}` : message, page: 'campus', startedAt: startedAt.current }),
        }).then(r => r.json()).catch(() => null);
        setBusy(false);
        if (res?.success) { setSent(true); window.scrollTo(0, 0); } else setErrors(res?.errors || { form: res?.error || t('Check your connection and try again.') });
    };

    return (
        <PageBody>
            <div>
                <BackButton to={appPath('/campus')}>{t('Campus')}</BackButton>
                <PageHeader title={t('Reach')} highlight={t('students.')} subtitle={t('Tell us what you need. Our team replies by email.')} />
            </div>
            {sent ? <EmptyState icon={CircleCheck} title={t('Sent')} message={t('We’ll write to {email}.', { email: v.email })} action={<Button variant="secondary" to={appPath('/')}>{t('Go to Home')}</Button>} /> : (
                <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-2 lg:gap-10">
                    <div className="grid content-start gap-3" role="radiogroup" aria-label={t('Who you are')}>
                        {WHO.map(w => (
                            <button key={w.id} type="button" role="radio" aria-checked={who.id === w.id} onClick={() => setWho(w)} className={cn('flex items-start gap-4 rounded-[1.75rem] p-4 text-left', GLASS, who.id === w.id && 'ring-2 ring-emerald-500 dark:ring-neon-green')}>
                                <w.icon size={34} variant="sticker" className="shrink-0" />
                                <span><span className="block font-heading text-[17px] font-extrabold tracking-[-0.02em]">{t(w.title)}</span><span className="block text-[14px] text-gray-600 dark:text-zinc-400">{t(w.body)}</span></span>
                            </button>
                        ))}
                    </div>
                    <div className="space-y-4">
                        <label className="block space-y-1.5">
                            <span className="block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{t(who.ask)}</span>
                            <textarea rows={5} maxLength={1900} value={v.message} onChange={field('message').onChange} className={cn(INPUT, 'block resize-y px-4 py-3 leading-relaxed', errors.message && ERROR_RING)} />
                            {errors.message && <span role="alert" className="block px-1 text-[13px] font-medium text-red-600 dark:text-red-400">{errors.message}</span>}
                        </label>
                        <TextInput label={t('Your name')} autoComplete="name" {...field('name')} />
                        <TextInput label={who.id === 'fest' ? t('College') : t('Company')} autoComplete="organization" {...field('company')} />
                        <TextInput label={t('Email')} type="email" inputMode="email" autoComplete="email" {...field('email')} />
                        <TextInput label={t('Phone (optional)')} type="tel" inputMode="tel" autoComplete="tel" {...field('phone')} />
                        {errors.form && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{errors.form}</p>}
                        <Button type="submit" size="lg" className="w-full" loading={busy}>{t('Send')}</Button>
                    </div>
                </form>
            )}
        </PageBody>
    );
};

export default ReachPage;
