import React, { useEffect, useRef, useState } from 'react';
import { sendsGlobalPrivacyControl } from '../../lib/consent';
import { landingUrl } from '../host';
import PicksSheet from '../picks/PicksSheet';
import { markTold, usePicks } from '../picks/usePicks';
import { useT } from '../../i18n';

/*
 * Says that Home learns from the shows you open: one quiet line under For you, no banner
 * (owner, 2027-01-01). Said once per account, for that visit. The privacy page promises to
 * tell people before anything is learned, so learning starts only once this line has been
 * on screen. "Change" opens Your picks, where it turns off. While it's here it takes the
 * place of `children` (the weekend note), so there's one line at a time.
 */

const link = '-my-3 whitespace-nowrap py-3 font-semibold text-gray-900 underline decoration-black/25 underline-offset-4 dark:text-white dark:decoration-white/30';

const LearnNote = ({ children }) => {
    const t = useT();
    const { uid, taste } = usePicks();
    const ref = useRef(null);
    const [sheet, setSheet] = useState(false);
    // The account it's showing for: another account signing in is told for itself.
    const [showing, setShowing] = useState(null);
    const due = Boolean(uid && taste?.on && !taste.told) && !sendsGlobalPrivacyControl();
    useEffect(() => { if (due) setShowing(uid); }, [due, uid]);
    const open = Boolean(uid) && showing === uid && taste?.on !== false;
    // Told once it has really been seen: the whole line on screen, for a second.
    useEffect(() => {
        if (!open || !due || !ref.current) return undefined;
        let timer = null;
        const seen = new IntersectionObserver(([e]) => {
            clearTimeout(timer);
            if (e.isIntersecting) timer = setTimeout(markTold, 1000);
        }, { threshold: 1, rootMargin: '0px 0px -96px 0px' }); // clear of the tab bar
        seen.observe(ref.current);
        return () => { clearTimeout(timer); seen.disconnect(); };
    }, [open, due]);
    return (
        <>
            {open ? (
                <p ref={ref} className="py-3 text-[14px] leading-5 text-gray-600 dark:text-zinc-400">
                    {t('Home suggests shows from the ones you open, and keeps that with your account.')}{' '}
                    <button type="button" onClick={() => setSheet(true)} className={link}>{t('Change')}</button>{' · '}
                    <a href={landingUrl('/privacy#what-we-collect')} className={link}>{t('Privacy')}</a>
                </p>
            ) : children}
            <PicksSheet open={sheet} onClose={() => setSheet(false)} />
        </>
    );
};

export default LearnNote;
