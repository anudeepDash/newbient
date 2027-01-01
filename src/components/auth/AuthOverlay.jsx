import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../../lib/store';
import ChevronLeft from '../../icons/chevron-left';
import Phone from '../../icons/smartphone';
import Sheet from '../app/Sheet';
import { Button, TextInput, INPUT } from '../app/controls';
import { RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import GlassSelect from '../ui/GlassSelect';

/*
 * The website's and the admin's sign-in pop-up, drawn with the app's sheet, fields and
 * green button (src/app/auth/SignInSheet.jsx is the app's own). Google and phone on top,
 * email under them; creating an account, a forgotten password and the phone code are steps
 * of the same sheet, with a back arrow.
 */
const TITLES = {
    signIn: ['Sign in', 'Good to see you again.'],
    signUp: ['Create your account', 'One account for passes, giveaways and campaigns.'],
    forgot: ['Reset your password', 'We’ll email you a link to set a new one.'],
    phone: ['Sign in with phone', 'We’ll text you a 6-digit code.'],
    verify: ['Enter the code', ''],
    sent: ['Check your email', ''],
    complete_profile: ['What’s your name?', 'So we know what to call you.'],
};
const METHOD = 'flex h-[52px] items-center justify-center gap-2.5 rounded-2xl border border-black/[0.09] bg-white text-[15px] font-bold text-gray-900 transition-colors hover:bg-gray-50 active:scale-[0.98] disabled:opacity-60 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.1]';
const LINK = 'min-h-11 text-[15px] font-bold underline decoration-black/25 underline-offset-4 hover:decoration-current disabled:opacity-50 dark:decoration-white/30';
const QUIET = 'text-[14px] text-gray-600 dark:text-zinc-400';

const GoogleMark = () => (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
);

const AuthOverlay = () => {
    const { loginWithGoogle, signUpWithEmail, signInWithEmail, resetPassword, isAuthOpen, setAuthModal } = useStore();
    const [mode, setMode] = useState('signIn'); // 'signIn', 'signUp', 'forgot', 'phone', 'complete_profile'
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [resetSent, setResetSent] = useState(false);
    const [phone, setPhone] = useState('');
    const [countryCode, setCountryCode] = useState('+91');
    const [otpValues, setOtpValues] = useState(['', '', '', '', '', '']);
    const otpRefs = useRef([]);
    const [confirmationResult, setConfirmationResult] = useState(null);
    const [step, setStep] = useState('input'); // 'input', 'verify' for phone mode
    const [cooldown, setCooldown] = useState(0);
    const recaptchaVerifier = useRef(null);
    const recaptchaId = useRef(`recaptcha-auth-${Math.random().toString(36).slice(2, 11)}`).current;

    const cleanupRecaptcha = () => {
        if (recaptchaVerifier.current) {
            try {
                recaptchaVerifier.current.clear();
            } catch (e) {
                console.error("Error clearing recaptcha:", e);
            }
            recaptchaVerifier.current = null;
        }
        const container = document.getElementById(recaptchaId);
        if (container) {
            container.remove();
        }
    };

    useEffect(() => {
        return () => {
            cleanupRecaptcha();
        };
    }, []);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setTimeout(() => {
            setCooldown(c => c - 1);
        }, 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        name: ''
    });

    useEffect(() => {
        if (!isAuthOpen) {
            setMode('signIn');
            setResetSent(false);
            setConfirmationResult(null);
            setStep('input');
            setPhone('');
            setOtpValues(['', '', '', '', '', '']);
            setError('');
            cleanupRecaptcha();
        }
    }, [isAuthOpen]);

    useEffect(() => {
        if (mode === 'phone' && isAuthOpen && !recaptchaVerifier.current) {
            const timer = setTimeout(() => {
                // Ensure any existing container is removed
                const existing = document.getElementById(recaptchaId);
                if (existing) existing.remove();

                // Create an invisible off-screen container element dynamically
                const container = document.createElement('div');
                container.id = recaptchaId;
                container.style.position = 'fixed';
                container.style.bottom = '-9999px';
                container.style.right = '-9999px';
                container.style.opacity = '0';
                container.style.pointerEvents = 'none';
                document.body.appendChild(container);

                try {
                    recaptchaVerifier.current = new RecaptchaVerifier(auth, container, {
                        size: 'invisible',
                        callback: () => {},
                        'expired-callback': () => {
                            setError("reCAPTCHA expired. Please try again.");
                            cleanupRecaptcha();
                        }
                    });
                    recaptchaVerifier.current.render().catch(err => {
                        console.error("Error pre-rendering auth recaptcha:", err);
                    });
                } catch (e) {
                    console.error("Error creating auth RecaptchaVerifier:", e);
                }
            }, 200);
            return () => clearTimeout(timer);
        }
    }, [mode, isAuthOpen]);

    if (!isAuthOpen) return null;

    const onClose = () => setAuthModal(false);

    const getFriendlyErrorMessage = (error) => {
        const code = error?.code || error?.message || '';
        
        if (code.includes('auth/invalid-credential')) {
            return 'Invalid email or password. Please check your credentials and try again.';
        }
        if (code.includes('auth/user-not-found')) {
            return 'No account found with this email.';
        }
        if (code.includes('auth/wrong-password')) {
            return 'Incorrect password. Please try again.';
        }
        if (code.includes('auth/email-already-in-use')) {
            return 'An account already exists with this email.';
        }
        if (code.includes('auth/weak-password')) {
            return 'Password should be at least 6 characters.';
        }
        if (code.includes('auth/network-request-failed')) {
            return 'Network error. Please check your connection.';
        }
        if (code.includes('auth/popup-closed-by-user')) {
            return 'Sign-in cancelled.';
        }
        if (code.includes('auth/invalid-phone-number')) {
            return 'The phone number provided is invalid.';
        }
        if (code.includes('auth/too-many-requests')) {
            return 'Too many requests. Please try again later.';
        }
        if (code.includes('auth/code-expired')) {
            return 'The verification code has expired. Please request a new one.';
        }
        if (code.includes('auth/invalid-verification-code')) {
            return 'Invalid verification code. Please try again.';
        }
        if (code.includes('auth/captcha-check-failed')) {
            return 'Captcha verification failed. Please try again.';
        }
        return `Authentication failed: ${code.replace('auth/', '').replace(/-/g, ' ')}`;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            if (mode === 'signUp') {
                if (!formData.name) throw new Error('Please enter your name');
                await signUpWithEmail(formData.email, formData.password, formData.name);
                onClose();
            } else if (mode === 'signIn') {
                await signInWithEmail(formData.email, formData.password);
                onClose();
            } else if (mode === 'forgot') {
                await resetPassword(formData.email);
                setResetSent(true);
            }
        } catch (err) {
            console.error("Auth Error:", err);
            setError(getFriendlyErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        setLoading(true);
        setError('');
        try {
            await loginWithGoogle();
            onClose();
        } catch (err) {
            console.error("Google Auth Error:", err);
            setError(getFriendlyErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const handleSendOTP = async (e) => {
        e.preventDefault();
        if (!phone) return setError("Enter a valid phone number.");
        
        setLoading(true);
        setError('');
        
        try {
            // Initialize verifier only if it doesn't exist
            if (!recaptchaVerifier.current) {
                // Ensure any existing container is removed
                const existing = document.getElementById(recaptchaId);
                if (existing) existing.remove();

                // Create an invisible off-screen container element dynamically
                const container = document.createElement('div');
                container.id = recaptchaId;
                container.style.position = 'fixed';
                container.style.bottom = '-9999px';
                container.style.right = '-9999px';
                container.style.opacity = '0';
                container.style.pointerEvents = 'none';
                document.body.appendChild(container);

                try {
                    recaptchaVerifier.current = new RecaptchaVerifier(auth, container, {
                        size: 'invisible',
                        callback: () => {
                            // reCAPTCHA solved
                        },
                        'expired-callback': () => {
                            setError("reCAPTCHA expired. Please try again.");
                            cleanupRecaptcha();
                        }
                    });
                    await recaptchaVerifier.current.render();
                } catch (e) {
                    console.error("Recaptcha init error:", e);
                }
            }

            const cleanPhone = phone.replace(/\D/g, '');
            const formattedPhone = `${countryCode}${cleanPhone}`;
            const result = await signInWithPhoneNumber(auth, formattedPhone, recaptchaVerifier.current);
            setConfirmationResult(result);
            setStep('verify');
            setCooldown(60);
        } catch (err) {
            console.error("Phone Auth Error:", err);
            const friendlyError = getFriendlyErrorMessage(err);
            setError(friendlyError);
            
            // If it's a "already rendered" or "reset" error, we must clear it
            if (err.code === 'auth/captcha-check-failed' || err.message?.includes('already rendered')) {
                cleanupRecaptcha();
            }
        } finally {
            setLoading(false);
        }
    };

    const handleOtpChange = (value, idx) => {
        const val = value.replace(/\D/g, ''); // only allow digits
        if (!val) {
            const newOtp = [...otpValues];
            newOtp[idx] = '';
            setOtpValues(newOtp);
            return;
        }

        const newOtp = [...otpValues];
        newOtp[idx] = val.slice(-1);
        setOtpValues(newOtp);

        // Move focus to next input
        if (idx < 5) {
            otpRefs.current[idx + 1]?.focus();
        } else if (idx === 5) {
            // Auto submit
            const fullCode = newOtp.join('');
            if (fullCode.length === 6) {
                setTimeout(() => {
                    handleAutoVerify(fullCode);
                }, 100);
            }
        }
    };

    const handleOtpKeyDown = (e, idx) => {
        if (e.key === 'Backspace') {
            if (otpValues[idx] === '' && idx > 0) {
                const newOtp = [...otpValues];
                newOtp[idx - 1] = '';
                setOtpValues(newOtp);
                otpRefs.current[idx - 1]?.focus();
            } else {
                const newOtp = [...otpValues];
                newOtp[idx] = '';
                setOtpValues(newOtp);
            }
        }
    };

    const handleOtpPaste = (e) => {
        e.preventDefault();
        const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
        if (pasteData.length === 6) {
            const digits = pasteData.split('');
            setOtpValues(digits);
            otpRefs.current[5]?.focus();
            setTimeout(() => {
                handleAutoVerify(pasteData);
            }, 100);
        }
    };

    const handleAutoVerify = async (code) => {
        setLoading(true);
        setError('');
        try {
            const result = await confirmationResult.confirm(code);
            const user = result.user;
            // Signing in is only the sign-in: a missing name or email is asked later, in the app.
            if (user) onClose();
        } catch (err) {
            console.error("OTP Auto Verification Error:", err);
            setError(getFriendlyErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOTP = async (e) => {
        if (e) e.preventDefault();
        const code = otpValues.join('');
        if (code.length !== 6) return setError("Enter 6-digit code.");
        
        setLoading(true);
        setError('');
        
        try {
            const result = await confirmationResult.confirm(code);
            const user = result.user;
            
            // Check if profile is incomplete (common for first-time phone signups)
            // Signing in is only the sign-in: a missing name or email is asked later, in the app.
            if (user) onClose();
        } catch (err) {
            console.error("OTP Verification Error:", err);
            setError(getFriendlyErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const handleCompleteProfile = async (e) => {
        e.preventDefault();
        // Phone sign-ins only need a name; an email is optional.
        if (!formData.name) return setError("Add your name.");
        
        setLoading(true);
        try {
            const { updateUserProfile } = useStore.getState();
            await updateUserProfile(auth.currentUser.uid, {
                displayName: formData.name,
                ...(formData.email ? { email: formData.email.trim().toLowerCase() } : {}),
            });
            // The phone fields are written by the server, from the sign-in account.
            if (auth.currentUser.phoneNumber) {
                const { saveProfilePhone } = await import('../../lib/profilePhone');
                await saveProfilePhone(auth.currentUser.phoneNumber).catch(err => console.warn('[auth] phone save:', err.message));
            }
            onClose();
        } catch (err) {
            setError(getFriendlyErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const go = (next) => { setMode(next); setResetSent(false); setError(''); };
    const view = resetSent ? 'sent' : mode === 'phone' && step === 'verify' ? 'verify' : mode;
    const [title, subtitle] = TITLES[view];
    const changeNumber = () => { setStep('input'); setOtpValues(['', '', '', '', '', '']); setError(''); };
    const back = view === 'verify' ? changeNumber : view === 'signIn' || view === 'complete_profile' ? null : () => go('signIn');
    const field = (key) => ({ value: formData[key], onChange: (e) => setFormData({ ...formData, [key]: e.target.value }) });
    const alert = error && <p role="alert" className="rounded-2xl bg-red-500/10 px-4 py-3 text-[14px] font-semibold leading-snug text-red-700 dark:text-red-300">{error}</p>;

    return (
        <Sheet
            open
            onClose={onClose}
            width="sm"
            header={(
                <div className="flex items-start gap-1.5">
                    {back && (
                        <button type="button" onClick={back} aria-label="Back" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-600 hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/10">
                            <ChevronLeft size={22} />
                        </button>
                    )}
                    <div className="min-w-0 pt-1">
                        <h2 className="text-balance font-heading text-[28px] font-extrabold leading-[1.15] tracking-[-0.025em]">{title}</h2>
                        {subtitle && <p className="mt-1.5 text-[15px] leading-snug text-gray-600 dark:text-zinc-400">{subtitle}</p>}
                    </div>
                </div>
            )}
        >
            <div className="pb-1 pt-2 font-heading">
                {view === 'sent' && (
                    <div className="space-y-5">
                        <p role="status" className="text-[16px] leading-relaxed text-gray-700 dark:text-zinc-300">A link is on its way to <span className="font-bold [overflow-wrap:anywhere]">{formData.email}</span>. Open it to set a new password.</p>
                        <Button className="w-full" onClick={() => go('signIn')}>Back to sign in</Button>
                    </div>
                )}

                {view === 'phone' && (
                    <form onSubmit={handleSendOTP} className="space-y-4">
                        <div>
                            <label htmlFor="auth-phone" className="block px-1 pb-1.5 text-[13px] font-bold text-gray-700 dark:text-zinc-300">Phone number</label>
                            <div className="flex gap-2">
                                <GlassSelect
                                    value={countryCode}
                                    onChange={(e) => setCountryCode(e.target.value)}
                                    aria-label="Country code"
                                    className={cn(INPUT, '!w-[6.75rem] h-[52px] shrink-0 pl-4 font-bold')}
                                >
                                    <option value="+91">🇮🇳 +91</option>
                                    <option value="+1">🇺🇸 +1</option>
                                    <option value="+44">🇬🇧 +44</option>
                                    <option value="+971">🇦🇪 +971</option>
                                </GlassSelect>
                                <input id="auth-phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="99999 99999" required value={phone} onChange={(e) => setPhone(e.target.value)} className={cn(INPUT, 'h-[52px] min-w-0 flex-1 px-4')} />
                            </div>
                        </div>
                        {alert}
                        <Button type="submit" className="w-full" loading={loading} disabled={cooldown > 0}>{cooldown > 0 ? `Send again in ${cooldown}s` : 'Send code'}</Button>
                    </form>
                )}

                {view === 'verify' && (
                    <form onSubmit={handleVerifyOTP} className="space-y-4">
                        <p className={QUIET}>Sent to {countryCode} {phone ? `••••••${phone.slice(-4)}` : ''}. <button type="button" onClick={changeNumber} className="font-bold text-gray-950 underline decoration-black/25 underline-offset-4 dark:text-white dark:decoration-white/30">Change number</button></p>
                        <div role="group" aria-label="6-digit code" className="grid grid-cols-6 gap-2">
                            {otpValues.map((digit, idx) => (
                                <input
                                    key={idx}
                                    ref={el => { otpRefs.current[idx] = el; }}
                                    type="text"
                                    inputMode="numeric"
                                    aria-label={`Digit ${idx + 1}`}
                                    maxLength={1}
                                    value={digit}
                                    disabled={loading}
                                    onChange={e => handleOtpChange(e.target.value, idx)}
                                    onKeyDown={e => handleOtpKeyDown(e, idx)}
                                    onPaste={handleOtpPaste}
                                    className={cn(INPUT, 'h-[60px] px-0 text-center text-[24px] font-extrabold tabular-nums')}
                                />
                            ))}
                        </div>
                        {alert}
                        <Button type="submit" className="w-full" loading={loading} disabled={otpValues.join('').length !== 6}>Sign in</Button>
                        <div className="text-center">
                            {cooldown > 0
                                ? <p className={cn(QUIET, 'flex min-h-11 items-center justify-center tabular-nums')}>Send again in {cooldown}s</p>
                                : <button type="button" onClick={handleSendOTP} disabled={loading} className={LINK}>Send a new code</button>}
                        </div>
                    </form>
                )}

                {view === 'complete_profile' && (
                    <form onSubmit={handleCompleteProfile} className="space-y-4">
                        <TextInput label="Your name" autoComplete="name" required {...field('name')} />
                        <TextInput label="Email (optional)" type="email" autoComplete="email" {...field('email')} />
                        {alert}
                        <Button type="submit" className="w-full" loading={loading}>Done</Button>
                    </form>
                )}

                {(view === 'signIn' || view === 'signUp' || view === 'forgot') && (
                    <>
                        {view !== 'forgot' && (
                            <>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button type="button" onClick={handleGoogleLogin} disabled={loading} className={METHOD}><GoogleMark /> Google</button>
                                    <button type="button" onClick={() => go('phone')} disabled={loading} className={METHOD}><Phone size={18} /> Phone</button>
                                </div>
                                <p className={cn(QUIET, 'my-5 flex items-center gap-4 before:h-px before:flex-1 before:bg-black/10 after:h-px after:flex-1 after:bg-black/10 dark:before:bg-white/15 dark:after:bg-white/15')}>or with your email</p>
                            </>
                        )}
                        <form key={mode} onSubmit={handleSubmit} className="space-y-4">
                            {view === 'signUp' && <TextInput label="Your name" autoComplete="name" required {...field('name')} />}
                            <TextInput label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" required {...field('email')} />
                            {view !== 'forgot' && <TextInput label="Password" type="password" autoComplete={view === 'signUp' ? 'new-password' : 'current-password'} required {...field('password')} />}
                            {alert}
                            <Button type="submit" className="w-full" loading={loading}>{view === 'signIn' ? 'Sign in' : view === 'signUp' ? 'Create account' : 'Send the link'}</Button>
                        </form>
                        {view !== 'forgot' && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4">
                                {view === 'signIn' ? (
                                    <>
                                        <button type="button" onClick={() => go('forgot')} className={LINK}>Forgot password?</button>
                                        <button type="button" onClick={() => go('signUp')} className={LINK}>Create account</button>
                                    </>
                                ) : <button type="button" onClick={() => go('signIn')} className={LINK}>I have an account</button>}
                            </div>
                        )}
                    </>
                )}
            </div>
        </Sheet>
    );
};

export default AuthOverlay;
