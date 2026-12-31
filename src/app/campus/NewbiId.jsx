import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import BadgeCheck from '../../icons/badge-check';
import Camera from '../../icons/camera';
import X from '../../icons/x';
import mark from '../../assets/logo/newbi-icon.svg';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { sizedImage } from '../../lib/image';
import { uploadFile } from '../../lib/media';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { byRarity } from '../../lib/creator/achievements';
import BadgeMedal from '../creator/badges/BadgeMedal';
import { BrandPatch, niceDay } from './parts';
import { useCampusBadges } from './useCampusBadges';

/*
 * Your Newbi ID: a pass on your phone. On the page it's only your photo beside the hello,
 * tilted, with a tick; tapping it opens the ID out of that spot to fill the screen: a neon
 * block that says you're a verified student, your photo across its edge, then your name,
 * college and the date it lasts to. The words behind the photo keep moving, so a screenshot
 * gives itself away. For people who ask for less motion it just appears.
 */

const LINE = 'NEWBI CAMPUS ✦ VERIFIED STUDENT ✦ ';

/* Rows of words sliding past each other. Held still for people who ask for less motion (index.css). */
const Drift = ({ rows }) => (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex -rotate-6 scale-110 select-none flex-col justify-center gap-0.5 overflow-hidden font-heading font-extrabold leading-none tracking-[-0.03em] text-black/[0.09]">
        {Array.from({ length: rows }, (_, i) => (
            <span key={i} className={cn('nb-id-drift block w-max whitespace-nowrap text-[34px]', i % 2 && 'nb-id-drift-back')}>{LINE.repeat(6)}</span>
        ))}
    </span>
);

/* The profile photo, or their initial. */
const Picture = ({ name, width }) => {
    const src = useAppStore(s => s.profile?.photoURL || s.authUser?.photoURL);
    const [broken, setBroken] = useState('');
    return src && broken !== src
        ? <img src={sizedImage(src, width)} alt="" referrerPolicy="no-referrer" onError={() => setBroken(src)} className="h-full w-full object-cover" />
        : <span aria-hidden="true">{name.charAt(0).toUpperCase()}</span>;
};
const FRAME = 'flex items-center justify-center overflow-hidden border-black bg-[#ff5fa2] font-heading font-extrabold text-black';

/* The faded N. of the app's other panels: whole, in the corner, behind the words. */
const Watermark = ({ className }) => <img src={mark} alt="" className={cn('pointer-events-none absolute -rotate-[8deg] select-none opacity-[0.12] dark:opacity-[0.18]', className)} />;

/* The photo on the ID is their Newbi profile photo, so adding it here adds it everywhere. */
const PhotoButton = ({ has }) => {
    const t = useT();
    const picker = useRef(null);
    const updateProfile = useAppStore(x => x.updateProfile);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pick = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true); setError('');
        try { await updateProfile({ photoURL: await uploadFile(file) }); } catch (err) { console.error(err); setError(t('The photo didn’t save. Check your connection and try again.')); }
        setBusy(false);
    };
    return (
        <div className="mt-2 text-center">
            <input ref={picker} type="file" accept="image/*" onChange={pick} className="hidden" />
            <button type="button" onClick={() => picker.current?.click()} disabled={busy} className="inline-flex h-11 items-center gap-2 px-3 text-[14px] font-semibold text-gray-700 underline decoration-neon-green decoration-2 underline-offset-4 disabled:opacity-60 dark:text-zinc-300"><Camera size={16} /> {busy ? t('Saving your photo…') : has ? t('Change photo') : t('Add your photo')}</button>
            {error && <p role="alert" className="text-[13px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
        </div>
    );
};

const FullScreen = ({ s, brands, from, onClose }) => {
    const t = useT();
    const still = useReducedMotion();
    const closer = useRef(null);
    const hasPhoto = useAppStore(x => Boolean(x.profile?.photoURL || x.authUser?.photoURL));
    const now = brands.filter(b => !b.over);
    const medals = useCampusBadges().badges.filter(b => b.earned).sort(byRarity).slice(0, 4);
    useBodyScrollLock(true);
    useEffect(() => {
        const before = document.activeElement;
        closer.current?.focus({ preventScroll: true });
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => { window.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
    }, [onClose]);
    // Opens out of the photo that was tapped, and goes back into it.
    const spot = `${from.x}px ${from.y}px`;
    const wipe = still
        ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.15 } }
        : { initial: { clipPath: `circle(28px at ${spot})` }, animate: { clipPath: `circle(${Math.ceil(Math.hypot(window.innerWidth, window.innerHeight))}px at ${spot})` }, exit: { clipPath: `circle(0px at ${spot})` }, transition: { duration: 0.5, ease: [0.3, 0.9, 0.3, 1] } };
    // Then the pieces land one after another.
    const land = (n, first, spring) => (still ? {} : { initial: { opacity: 0, ...first }, animate: { opacity: 1, y: 0, scale: 1, rotate: spring?.rotate ?? 0 }, transition: { type: 'spring', stiffness: 380, damping: spring?.damping ?? 26, delay: 0.16 + n * 0.07 } });
    return (
        <motion.div {...wipe} role="dialog" aria-modal="true" aria-label={t('Newbi ID')} className="fixed inset-0 z-[120] overflow-y-auto bg-white text-gray-950 dark:bg-[#0b0d12] dark:text-white">
            <div className="relative isolate mx-auto flex min-h-dvh max-w-[30rem] flex-col">
                <Watermark className="-z-10 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] right-4 w-[4.5rem]" />
                <div className="flex h-14 shrink-0 items-center justify-between bg-black px-2 pt-[env(safe-area-inset-top)] text-white [box-sizing:content-box]">
                    <button ref={closer} type="button" onClick={onClose} aria-label={t('Close')} className="flex h-11 w-11 items-center justify-center rounded-full"><X size={22} /></button>
                    <p className="font-heading text-[18px] font-extrabold tracking-[-0.02em]">{t('Newbi ID')}</p>
                    <span className="w-11" />
                </div>
                <div className="relative h-[17rem] shrink-0 overflow-hidden bg-neon-green text-black">
                    <Drift rows={9} />
                    {/* Stamped on. */}
                    <motion.p {...land(3, { scale: 1.9, rotate: -8 }, { damping: 18 })} className="relative flex items-center justify-center gap-2 pt-8 font-heading text-[24px] font-extrabold tracking-[-0.02em]"><BadgeCheck size={28} /> {t('Verified student')}</motion.p>
                </div>
                <div className="relative -mt-40 px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] text-center">
                    <div className="relative z-10 mx-auto h-52 w-52">
                        <motion.div {...(still ? { style: { rotate: -3 } } : land(0, { scale: 0.3, rotate: -50 }, { rotate: -3, damping: 13 }))} className={cn(FRAME, 'h-full w-full rounded-[2.4rem] border-[4px] text-[104px] shadow-[5px_5px_0_#000] dark:shadow-[5px_5px_0_rgba(255,255,255,0.92)]')}><Picture name={s.name} width={480} /></motion.div>
                        {/* The brand's patch, stamped onto the corner of the photo last. More than one pile up it, each tucked under the one below. */}
                        {now.slice(0, 3).map((b, i) => (
                            <motion.div key={b.id} {...(still ? {} : land(4 + i, { scale: 2.4, rotate: 40 }, { rotate: i % 2 ? -8 : 10, damping: 14 }))} style={{ zIndex: 3 - i, bottom: `${-1.75 + i * 3.7}rem`, right: `${-2.5 - (i % 2) * 0.6}rem` }} className="absolute h-[6.25rem] w-[6.25rem]"><BrandPatch src={b.logo} label={t('Ambassador for {brand}', { brand: b.brand })} className="h-full w-full" /></motion.div>
                        ))}
                    </div>
                    <motion.p {...land(1, { y: 26 })} className="mt-9 break-words font-heading text-[36px] font-extrabold leading-[1.08] tracking-[-0.035em]">{s.name}</motion.p>
                    <motion.div {...land(2, { y: 22 })}>
                        <p className="mx-auto mt-2.5 max-w-[24rem] break-words text-[19px] font-bold leading-snug">{s.college}</p>
                        <p className="mt-1 text-[16px] text-gray-600 dark:text-zinc-400">{[s.course, t('Class of {year}', { year: s.gradYear })].filter(Boolean).join(' · ')}</p>
                        {now.length > 0 && <p className="mx-auto mt-3 w-max max-w-full rounded-full bg-neon-green px-4 py-2 text-[15px] font-bold leading-tight text-black">{t('Ambassador for {brand}', { brand: now.map(b => b.brand).join(', ') })}</p>}
                    </motion.div>
                    <motion.div {...land(3, { y: 18 })}>
                        <p className="mt-4 text-[16px] font-semibold">{t('Verified until {date}', { date: niceDay(s.until, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
                        {medals.length > 0 && <p className="mt-4 flex justify-center gap-1.5">{medals.map(b => <BadgeMedal key={b.id} badge={b} size={46} compact />)}</p>}
                        <PhotoButton has={hasPhoto} />
                    </motion.div>
                </div>
            </div>
        </motion.div>
    );
};

/* The button beside the hello. */
const IdButton = ({ s, brands }) => {
    const t = useT();
    const [from, setFrom] = useState(null);
    const button = useRef(null);
    const [params, setParams] = useSearchParams();
    const asked = params.get('id') === '1';
    const close = useCallback(() => setFrom(null), []);
    const open = useCallback(() => { const b = button.current.firstChild.getBoundingClientRect(); setFrom({ x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }); }, []);
    // A link straight to the ID (/campus?id=1), from the badge for adding a photo.
    useEffect(() => { if (asked) { open(); setParams({}, { replace: true }); } }, [asked, open, setParams]);
    return (
        <>
            <button ref={button} type="button" onClick={open} aria-label={t('Show my Newbi ID')} style={{ WebkitTapHighlightColor: 'transparent' }} className="mr-2 flex shrink-0 flex-col items-center gap-2 transition-transform duration-200 active:scale-[0.94]">
                <span className="nb-id-hello relative block">
                    <span className={cn(FRAME, 'h-[60px] w-[60px] rounded-[1.1rem] border-[3px] text-[30px] shadow-[3px_3px_0_#39FF14] lg:h-[72px] lg:w-[72px] lg:text-[36px]')}><Picture name={s.name} width={160} /></span>
                    <BadgeCheck size={24} variant="sticker" className="absolute -bottom-2 -right-2" />
                </span>
                <span className="text-[12px] font-bold leading-none">{t('My ID')}</span>
            </button>
            {createPortal(<AnimatePresence>{from && <FullScreen s={s} brands={brands} from={from} onClose={close} />}</AnimatePresence>, document.body)}
        </>
    );
};

export default IdButton;
