import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import BrandLayers from '../../components/app/BrandLayers';
import { sendsGlobalPrivacyControl, useConsent } from '../../lib/consent';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { landingUrl } from '../host';
import { markTold, setLearning, usePicks } from '../picks/usePicks';
import { useT } from '../../i18n';

/*
 * "Home learns what you like", in the cookie banner's place and look
 * (components/consent/ConsentBanner). Said once per account, before anything is
 * learned: the privacy page promises to tell people first, so learning starts when
 * this has been shown. It waits for the cookie choice and for the sign-in sheet, so
 * there's never one on top of the other, and stays for the visit until it's answered.
 */

const btn = 'inline-flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-full px-3 text-[13px] font-bold transition-colors';

const LearnBanner = () => {
    const t = useT();
    const { uid, taste } = usePicks();
    const asked = Boolean(useConsent());
    const signingIn = useLegacyStore(s => s.isAuthOpen);
    // The account it's showing for: another account signing in is told for itself.
    const [showing, setShowing] = useState(null);
    const due = Boolean(uid && taste?.on && !taste.told) && asked && !signingIn && !sendsGlobalPrivacyControl();
    useEffect(() => { if (due) setShowing(uid); }, [due, uid]);
    const open = Boolean(uid) && showing === uid;
    // Once it's on screen, not before.
    useEffect(() => { if (open) markTold(); }, [open]);
    if (!open) return null;
    return createPortal(
        <div data-takes-turn className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:justify-start sm:p-5">
            <section aria-labelledby="nb-learn-title" className="pointer-events-auto relative isolate w-full max-w-[21rem] overflow-hidden rounded-[1.25rem] bg-[#f7f7f3] p-4 text-gray-900 shadow-[0_18px_50px_-14px_rgba(0,0,0,0.35)] ring-1 ring-inset ring-black/[0.06] dark:bg-[#0b0d12] dark:text-white dark:ring-white/10">
                <BrandLayers mark={false} soft />
                <div className="relative">
                    <h2 id="nb-learn-title" className="font-heading text-[15px] font-extrabold tracking-[-0.01em]">
                        {t('Home learns what you like')}<span className="text-emerald-600 dark:text-neon-green">.</span>
                    </h2>
                    <p className="mt-1 text-[13px] leading-snug text-gray-600 dark:text-zinc-400">
                        {t('It uses the shows you open and keeps it with your account, for every phone you sign in on. We never sell it.')}{' '}
                        <a href={landingUrl('/privacy#what-we-collect')} className="font-semibold text-gray-900 underline underline-offset-2 dark:text-white">{t('Privacy')}</a>
                    </p>
                    <div className="mt-3 flex gap-2">
                        <button type="button" className={`${btn} bg-white/60 ring-1 ring-inset ring-black/15 hover:bg-white dark:bg-white/[0.04] dark:ring-white/20 dark:hover:bg-white/[0.08]`} onClick={() => { setShowing(null); setLearning(false); }}>{t('Turn off')}</button>
                        <button type="button" className={`${btn} bg-gray-950 text-white hover:bg-black dark:bg-white dark:text-black dark:hover:bg-zinc-200`} onClick={() => setShowing(null)}>{t('OK')}</button>
                    </div>
                </div>
            </section>
        </div>,
        document.body
    );
};

export default LearnBanner;
