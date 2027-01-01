import { useEffect, useRef, useState } from 'react';
import { getConsent, onOpenConsentSettings, sendsGlobalPrivacyControl, setConsent } from '../../lib/consent';
import { landingUrl } from '../../app/host';
import BrandLayers from '../app/BrandLayers';
import X from '../../icons/x';
import { useT } from '../../i18n';

/*
 * Cookie settings, shared by newbi.live and the app. There is no banner (owner,
 * 2027-01-01): videos that set cookies stay off until someone turns them on here. Opened from "Cookie settings" in the footers and on You
 * (src/lib/consent.js). Saving without the switch is as easy as allowing. It renders
 * only once opened, so the prerendered landing pages hydrate unchanged.
 */

const Switch = ({ checked, onChange, label, disabled }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${checked ? 'bg-emerald-600 dark:bg-neon-green' : 'bg-black/15 dark:bg-white/20'}`}
    >
        <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-1'}`} />
    </button>
);

const btn = 'inline-flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-full px-3 text-[13px] font-bold transition-colors';
const solid = `${btn} bg-gray-950 text-white hover:bg-black dark:bg-white dark:text-black dark:hover:bg-zinc-200`;
const outline = `${btn} bg-white/60 text-gray-900 ring-1 ring-inset ring-black/15 hover:bg-white dark:bg-white/[0.04] dark:text-white dark:ring-white/20 dark:hover:bg-white/[0.08]`;

// One settings row: the name, a one-line reason, and its switch.
const Row = ({ title, hint, children }) => (
    <li className="flex items-center gap-3 py-2">
        <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold">{title}</p>
            <p className="text-[12px] leading-snug text-gray-600 dark:text-zinc-400">{hint}</p>
        </div>
        {children}
    </li>
);

export default function CookieSettings() {
    const t = useT();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [draft, setDraft] = useState({ media: false, music: true });
    const panelRef = useRef(null);

    useEffect(() => onOpenConsentSettings(() => {
        const current = getConsent();
        setDraft({ media: Boolean(current?.media), music: current ? current.music : true });
        setSettingsOpen(true);
    }), []);
    useEffect(() => {
        if (settingsOpen) panelRef.current?.focus();
    }, [settingsOpen]);
    useEffect(() => {
        if (!settingsOpen) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setSettingsOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [settingsOpen]);

    if (!settingsOpen) return null;

    const choose = (value) => {
        setConsent(value);
        setSettingsOpen(false);
    };
    const privacyHref = landingUrl('/privacy#cookies');
    const gpc = sendsGlobalPrivacyControl();

    return (
        <div data-takes-turn className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:justify-start sm:p-5">
            <section
                ref={panelRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="false"
                aria-labelledby="nb-consent-title"
                className="pointer-events-auto relative isolate w-full max-w-[21rem] overflow-hidden rounded-[1.25rem] bg-[#f7f7f3] p-4 text-gray-900 shadow-[0_18px_50px_-14px_rgba(0,0,0,0.35)] ring-1 ring-inset ring-black/[0.06] outline-none dark:bg-[#0b0d12] dark:text-white dark:ring-white/10"
            >
                {/* The app's N. card: green glow from the corner and a fading dot grid. */}
                <BrandLayers mark={false} soft />
                <button type="button" onClick={() => setSettingsOpen(false)} aria-label={t('Close')} className="absolute right-1.5 top-1.5 z-10 flex h-11 w-11 items-center justify-center rounded-full text-gray-600 hover:text-gray-950 dark:text-zinc-400 dark:hover:text-white"><X size={16} /></button>
                <h2 id="nb-consent-title" className="font-heading text-[15px] font-extrabold tracking-[-0.01em]">
                    {t('Cookie settings')}<span className="text-emerald-600 dark:text-neon-green">.</span>
                </h2>
                {gpc && (
                    <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[12px] text-emerald-800 dark:bg-neon-green/10 dark:text-neon-green">
                        {t('Your browser sends Global Privacy Control, so everything optional stays off.')}
                    </p>
                )}
                <ul className="mt-1 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    <Row title={t('Essential')} hint={t('Sign-in, settings and offline passes. Always on.')}>
                        <Switch checked disabled label={t('Essential, always on')} />
                    </Row>
                    <Row title={t('Embedded videos')} hint={t('YouTube, Vimeo and Instagram set their own cookies.')}>
                        <Switch checked={draft.media} disabled={gpc} label={t('Embedded videos')} onChange={(v) => setDraft(d => ({ ...d, media: v }))} />
                    </Row>
                    <Row title={t('Spotify player')} hint={t('Shows on artist cards. Off, it waits for your tap.')}>
                        <Switch checked={draft.music && !gpc} disabled={gpc} label={t('Spotify player')} onChange={(v) => setDraft(d => ({ ...d, music: v }))} />
                    </Row>
                </ul>
                <div className="mt-2 flex gap-2">
                    <button type="button" className={outline} onClick={() => choose(gpc ? {} : draft)}>{t('Save choices')}</button>
                    <button type="button" className={solid} disabled={gpc} onClick={() => choose({ media: true, music: true })}>{t('Allow all')}</button>
                </div>
                <p className="mt-2 text-[11px] text-gray-500 dark:text-zinc-500">
                    <a href={privacyHref} className="underline underline-offset-2">{t('Privacy Policy')}</a>
                </p>
            </section>
        </div>
    );
}
