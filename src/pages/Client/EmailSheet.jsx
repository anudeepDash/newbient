import React, { useEffect, useState } from 'react';
import Eye from '../../icons/eye';
import EyeOff from '../../icons/eye-off';
import { cn } from '../../lib/utils';
import { useStore } from '../../lib/store';
import Sheet from '../../components/app/Sheet';
import { TextInput } from '../../components/app/controls';
import { Spinner } from '../../components/admin/campaigns/parts';
import { BUTTON, Mark, SOLID } from './signInParts';

/*
 * "Use your email" on the client's sign-in page: sign in, make an account (most clients
 * are here for the first time, from an invite) or reset the password. Once it works the
 * whole sign-in page goes, so there is nothing to close. Other pages keep AuthOverlay.
 */
const MODES = {
    signIn: { title: 'Sign in with email', button: 'Sign in' },
    signUp: { title: 'Create your account', button: 'Create account', hint: 'Use the email address our invite was sent to.' },
    forgot: { title: 'Reset your password', button: 'Send the link', hint: 'We’ll email you a link to set a new one.' },
};

const errorText = (err, mode) => {
    const code = String(err?.code || err?.message || '');
    if (/invalid-credential|wrong-password|user-not-found/.test(code)) return 'That email and password don’t match. First time here? Create an account.';
    if (code.includes('email-already-in-use')) return 'There’s already an account with this email. Sign in instead, or use Google if that’s how you joined.';
    if (code.includes('weak-password')) return 'Use at least 6 characters for your password.';
    if (/invalid-email/i.test(code)) return 'That email address doesn’t look right.';
    if (/too-many-requests|too many requests/i.test(code)) return 'Too many tries. Wait a while, then try again.';
    if (/network-request-failed|failed to fetch/i.test(code)) return 'Check your connection and try again.';
    if (mode === 'forgot') return 'We couldn’t send a link to that email. First time here? Create an account instead.';
    return 'That didn’t work. Please try again.';
};

const LINK = 'inline-flex min-h-11 items-center text-left font-bold text-gray-900 underline decoration-black/25 underline-offset-4 hover:decoration-current dark:text-white dark:decoration-white/30';

const EmailSheet = ({ open, onClose, client, color }) => {
    const [mode, setMode] = useState('signIn');
    const [form, setForm] = useState({ name: '', email: '', password: '' });
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sentTo, setSentTo] = useState('');
    // Opened again: back to the start, with the email they typed still there.
    useEffect(() => {
        if (!open) return;
        setMode('signIn'); setError(''); setSentTo(''); setShow(false);
        setForm(f => ({ ...f, password: '' }));
    }, [open]);
    const go = (next) => { setMode(next); setError(''); setSentTo(''); };
    const field = (key) => ({ value: form[key], onChange: (e) => { const { value } = e.target; setError(''); setForm(f => ({ ...f, [key]: value })); } });
    const email = form.email.trim();

    const submit = async (e) => {
        e.preventDefault();
        if (busy) return;
        if (mode === 'signUp' && !form.name.trim()) { setError('Enter your name.'); return; }
        if (!email) { setError('Enter your email address.'); return; }
        if (mode !== 'forgot' && !form.password) { setError('Enter your password.'); return; }
        setBusy(true);
        setError('');
        try {
            const store = useStore.getState();
            if (mode === 'forgot') {
                await store.resetPassword(email);
                setSentTo(email);
            } else if (mode === 'signUp') await store.signUpWithEmail(email, form.password, form.name.trim());
            else await store.signInWithEmail(email, form.password);
        } catch (err) {
            console.warn('[client sign-in]', err?.code || err?.message || err);
            setError(errorText(err, mode));
        } finally {
            setBusy(false);
        }
    };

    const { title, button, hint } = MODES[mode];
    const tint = color ? `hsl(${color.h} ${color.s}% 50% / 0.2)` : 'rgba(57,255,20,0.14)';
    return (
        <Sheet
            open={open}
            onClose={onClose}
            width="sm"
            title={title}
            backdrop={<div className="h-full w-full" style={{ background: `radial-gradient(90% 60% at 100% 0%, ${tint}, transparent 70%)` }} />}
            header={(
                <div className="flex min-h-10 items-center gap-3.5 font-heading">
                    {client && <Mark client={client} className="h-12 w-12 rounded-[14px] text-[22px]" />}
                    <div className="min-w-0">
                        <h2 className="text-[22px] font-extrabold leading-tight tracking-tight">{title}</h2>
                        {client && <p className="truncate text-[14px] text-gray-500 dark:text-zinc-400">{client.name}</p>}
                    </div>
                </div>
            )}
        >
            {sentTo ? (
                <div className="pt-2 font-heading">
                    <p role="status" className="break-words text-[16px] leading-relaxed">If there’s an account for <b>{sentTo}</b>, a link is on its way. Set a new password with it, then sign in here.</p>
                    <button type="button" onClick={() => go('signIn')} className={cn(BUTTON, SOLID, 'mt-6')}>Back to sign in</button>
                </div>
            ) : (
                <form onSubmit={submit} noValidate className="space-y-4 pt-2 font-heading">
                    {hint && <p className="text-[15px] leading-relaxed text-gray-600 dark:text-zinc-400">{hint}</p>}
                    {mode === 'signUp' && <TextInput id="client-name" label="Your name" autoComplete="name" {...field('name')} />}
                    <TextInput id="client-email" label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} {...field('email')} />
                    {mode !== 'forgot' && (
                        <div className="relative">
                            <TextInput id="client-password" label="Password" type={show ? 'text' : 'password'} autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'} inputClassName="pr-14" {...field('password')} />
                            <button type="button" onClick={() => setShow(v => !v)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute bottom-1 right-1 flex h-11 w-11 items-center justify-center rounded-xl text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white">{show ? <EyeOff size={19} /> : <Eye size={19} />}</button>
                        </div>
                    )}
                    {error && <p role="alert" className="text-[14px] font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
                    <button type="submit" disabled={busy} className={cn(BUTTON, SOLID)}>{busy && <Spinner className="h-5 w-5" />}{button}</button>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 text-[14px]">
                        {mode === 'signIn' ? (
                            <>
                                <button type="button" onClick={() => go('signUp')} className={LINK}>First time? Create account</button>
                                <button type="button" onClick={() => go('forgot')} className={LINK}>Forgot password?</button>
                            </>
                        ) : <button type="button" onClick={() => go('signIn')} className={LINK}>I have an account</button>}
                    </div>
                </form>
            )}
        </Sheet>
    );
};

export default EmailSheet;
