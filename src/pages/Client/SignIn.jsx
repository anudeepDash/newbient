import React, { useState } from 'react';
import Mail from '../../icons/mail';
import { cn } from '../../lib/utils';
import { useStore } from '../../lib/store';
import { Spinner } from '../../components/admin/campaigns/parts';
import NewbiLogo from '../../components/brand/NewbiLogo';
import { Tile } from './icons';
import { BUTTON, Mark, SOLID } from './signInParts';
import EmailSheet from './EmailSheet';

/*
 * The client's own front door: what someone sees at /client/:id before signing in.
 * `client` is { name, logo } (client-door), or null at /client and for a link that
 * isn't a dashboard. `color` is the logo's main colour (logoColor.js); without one
 * the picture is black with Newbi's green.
 */
const hello = (hour = new Date().getHours()) => (hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 17 ? 'Good afternoon' : 'Good evening');

const GoogleMark = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
);

const panelPaint = (color) => {
    if (!color) return 'radial-gradient(100% 90% at 100% 0%, rgba(57,255,20,0.45), transparent 65%), linear-gradient(160deg, #1b1e22, #0a0b0d)';
    const { h, s } = color;
    // Dark yellow turns to olive, so a yellow brand's shade leans to amber.
    const shade = h >= 40 && h <= 75 ? 32 : h;
    return `linear-gradient(160deg, hsl(${h} ${s}% 54%), hsl(${shade} ${s}% 34%))`;
};

/* What's behind the sign-in, drawn like the dashboard on a phone. Only what every client has, and no numbers: nobody has signed in yet. */
const INSIDE = [
    ['creatives', 'Work', 'See it and approve it'],
    ['billing', 'Billing', 'Invoices and contracts'],
    ['chat', 'Chat', 'Talk to the Newbi team'],
];
const Peek = ({ client, color }) => (
    <div className="overflow-hidden rounded-[32px] px-6 py-8 sm:px-12 lg:rounded-[40px] lg:px-14 lg:py-12" style={{ background: panelPaint(color) }}>
        <div className="mx-auto max-w-[340px] rounded-[36px] border-[6px] border-black bg-[#f4f4f1] px-4 pb-6 pt-5 text-gray-900 shadow-[0_0_50px_rgba(0,0,0,0.3)] dark:bg-[#0c0d10] dark:text-white">
            <p className="flex items-center gap-2.5 px-1 text-[16px] font-extrabold">
                {client ? <><Mark client={client} className="h-8 w-8 rounded-[10px] text-[15px]" /><span className="truncate">{client.name}</span></> : <NewbiLogo className="h-7 w-auto" />}
            </p>
            <p className="mb-2.5 mt-6 px-1 text-[15px] font-extrabold">What’s inside</p>
            <ul className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] bg-white dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-white/[0.04]">
                {INSIDE.map(([icon, label, hint]) => (
                    <li key={icon} className="flex items-center gap-3 px-3.5 py-3">
                        <Tile name={icon} />
                        <span className="min-w-0"><span className="block text-[15px] font-bold">{label}</span><span className="block text-[13px] text-gray-500 dark:text-zinc-400">{hint}</span></span>
                    </li>
                ))}
            </ul>
        </div>
    </div>
);

const googleError = (code = '') => {
    if (code.includes('popup-closed') || code.includes('cancelled-popup')) return '';
    if (code.includes('popup-blocked')) return 'Your browser blocked the Google window. Allow pop-ups, or use your email.';
    if (code.includes('network')) return 'Check your connection and try again.';
    return 'Google sign-in didn’t work. Try again, or use your email.';
};

const SignIn = ({ client, color }) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [byEmail, setByEmail] = useState(false);
    const google = async () => {
        setBusy(true);
        setError('');
        try {
            await useStore.getState().loginWithGoogle();
        } catch (err) {
            console.warn('[client sign-in]', err?.code || err);
            setError(googleError(err?.code));
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="grid grid-cols-1 items-center gap-10 pt-4 sm:pt-8 lg:min-h-[calc(100dvh-12rem)] lg:grid-cols-2 lg:gap-16 lg:pt-0">
            <div className="mx-auto w-full max-w-md lg:mx-0">
                {client && <Mark client={client} className="mb-6 h-20 w-20 rounded-[22px] text-[36px] lg:mb-8 lg:h-24 lg:w-24 lg:rounded-[26px] lg:text-[44px]" />}
                <h1 className="text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] sm:text-[40px] lg:text-[52px]">
                    <span className={cn('block text-balance break-words text-gray-500 dark:text-zinc-400', client?.name.length > 18 && 'text-[0.7em] leading-tight')}>{hello()}{client ? `, ${client.name}.` : '.'}</span>
                    <span className="block text-balance">See how your work is going.</span>
                </h1>
                <div className="mt-7 flex flex-col gap-3 lg:mt-9">
                    <button type="button" onClick={google} disabled={busy} className={cn(BUTTON, SOLID)}>
                        {busy ? <Spinner className="h-5 w-5" /> : <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white"><GoogleMark /></span>} Continue with Google
                    </button>
                    <button type="button" onClick={() => { setError(''); setByEmail(true); }} disabled={busy} className={cn(BUTTON, 'border border-black/10 bg-white/70 hover:bg-white dark:border-white/[0.12] dark:bg-white/[0.05] dark:hover:bg-white/[0.09]')}>
                        <Mail size={19} /> Use your email
                    </button>
                </div>
                <p role="alert" className="text-[14px] font-semibold text-rose-600 empty:hidden dark:text-rose-400 [&:not(:empty)]:mt-3">{error}</p>
                <p className="mt-4 text-[14px] leading-relaxed text-gray-500 dark:text-zinc-400">Sign in with the email address our invite was sent to.</p>
            </div>
            <div className="mx-auto w-full max-w-md lg:max-w-none"><Peek client={client} color={color} /></div>
            <EmailSheet open={byEmail} onClose={() => setByEmail(false)} client={client} color={color} />
        </div>
    );
};

export default SignIn;
