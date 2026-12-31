import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import BadgeCheck from '../../icons/badge-check';
import Camera from '../../icons/camera';
import Share2 from '../../icons/share-2';
import X from '../../icons/x';
import mark from '../../assets/logo/newbi-icon.svg';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { sizedImage } from '../../lib/image';
import { uploadFile } from '../../lib/media';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import { rolesLine } from '../../lib/campusRoles';
import { useT } from '../../i18n';
import { landingUrl } from '../host';
import { byRarity } from '../../lib/creator/achievements';
import BadgeMedal from '../creator/badges/BadgeMedal';
import { drawIdPicture } from './idPicture';
import { BrandPatch, niceDay } from './parts';
import { useCampusBadges } from './useCampusBadges';

/*
 * Your Newbi ID. The button on the page is a strip of the ID itself: neon, your photo, the
 * tick. Tapping it brings the ID up as a card over a darkened page, out of that button: a neon
 * block that says you're a verified student, your photo across its edge, then your name,
 * college and the date it lasts to. The words behind the photo keep moving, so a screenshot
 * gives itself away. Under the card, by your thumb: share a picture of it, and close.
 */

const LINE = 'NEWBI CAMPUS ✦ VERIFIED STUDENT ✦ ';

/* Rows of words sliding past each other. Held still for people who ask for less motion (index.css). */
const Drift = ({ rows, small }) => (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex -rotate-6 scale-110 select-none flex-col justify-center gap-0.5 overflow-hidden font-heading font-extrabold leading-none tracking-[-0.03em] text-black/[0.09]">
        {Array.from({ length: rows }, (_, i) => (
            <span key={i} className={cn('nb-id-drift block w-max whitespace-nowrap', small ? 'text-[19px]' : 'text-[30px]', i % 2 && 'nb-id-drift-back')}>{LINE.repeat(6)}</span>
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

const Popup = ({ s, brands, from, onClose }) => {
    const t = useT();
    const still = useReducedMotion();
    const closer = useRef(null);
    const photo = useAppStore(x => x.profile?.photoURL || x.authUser?.photoURL || '');
    const now = brands.filter(b => !b.over).slice(0, 3);
    const medals = useCampusBadges().badges.filter(b => b.earned).sort(byRarity).slice(0, 4);
    useBodyScrollLock(true);
    useEffect(() => {
        const before = document.activeElement;
        closer.current?.focus({ preventScroll: true });
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => { window.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
    }, [onClose]);

    // The picture is ready before it's asked for: phones only open their share sheet straight from a tap.
    const picture = useRef(null);
    const [ready, setReady] = useState(false);
    const [note, setNote] = useState('');
    const who = `${s.name}|${s.college}|${photo}|${now.map(b => b.id).join()}`;
    useEffect(() => {
        let alive = true;
        setReady(false);
        drawIdPicture({ student: s, photo, brands: now }).catch(() => null).then((blob) => { if (alive) { picture.current = blob; setReady(true); } });
        return () => { alive = false; };
    }, [who]); // eslint-disable-line react-hooks/exhaustive-deps
    const share = () => {
        setNote('');
        const blob = picture.current;
        if (!blob) { setNote(t('The picture couldn’t be made here. Try another browser.')); return; }
        const file = new File([blob], 'newbi-id.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) { navigator.share({ files: [file], text: t('I’m on Newbi Campus: {url}', { url: landingUrl('/campus') }) }).catch(() => {}); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'newbi-id.png'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setNote(t('Saved as a picture.'));
    };

    // Grows out of the button that was tapped, and goes back into it.
    const away = { opacity: 0, scale: 0.3, x: from.x - window.innerWidth / 2, y: from.y - window.innerHeight / 2, rotate: -8 };
    const card = still ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
        : { initial: away, animate: { opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }, exit: { ...away, transition: { duration: 0.24, ease: [0.4, 0, 1, 1] } }, transition: { type: 'spring', stiffness: 300, damping: 24 } };
    // Then the pieces land one after another.
    const land = (n, first, spring) => (still ? {} : { initial: { opacity: 0, ...first }, animate: { opacity: 1, y: 0, scale: 1, rotate: spring?.rotate ?? 0 }, transition: { type: 'spring', stiffness: 380, damping: spring?.damping ?? 26, delay: 0.14 + n * 0.07 } });
    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} role="dialog" aria-modal="true" aria-label={t('Newbi ID')} onClick={(e) => { if (e.target === e.currentTarget || e.target.dataset.away) onClose(); }} className="fixed inset-0 z-[120] overflow-y-auto bg-black/80">
            <div data-away="1" className="flex min-h-dvh flex-col items-center justify-center gap-5 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))]">
                <motion.div {...card} className="relative isolate w-full max-w-[23.5rem] shrink-0 overflow-hidden rounded-[2.25rem] bg-white pb-7 text-gray-950 dark:bg-[#12151c] dark:text-white">
                    <Watermark className="-z-10 bottom-4 right-4 w-14" />
                    <div className="relative h-[12.5rem] overflow-hidden bg-neon-green text-black">
                        <Drift rows={8} />
                        {/* Stamped on. */}
                        <motion.p {...land(3, { scale: 1.9, rotate: -8 }, { damping: 18 })} className="relative flex items-center justify-center gap-2 pt-6 font-heading text-[21px] font-extrabold tracking-[-0.02em]"><BadgeCheck size={25} /> {t('Verified student')}</motion.p>
                    </div>
                    <div className="relative -mt-[7.75rem] px-5 text-center">
                        <div className="relative z-10 mx-auto h-40 w-40">
                            <motion.div {...(still ? { style: { rotate: -3 } } : land(0, { scale: 0.3, rotate: -50 }, { rotate: -3, damping: 13 }))} className={cn(FRAME, 'h-full w-full rounded-[2rem] border-[4px] text-[80px] shadow-[4px_4px_0_#000] dark:shadow-[4px_4px_0_rgba(255,255,255,0.92)]')}><Picture name={s.name} width={480} /></motion.div>
                            {/* The brand's patch, stamped onto the corner of the photo last. More than one pile up it, each tucked under the one below. */}
                            {now.map((b, i) => (
                                <motion.div key={b.id} {...(still ? {} : land(4 + i, { scale: 2.4, rotate: 40 }, { rotate: i % 2 ? -8 : 10, damping: 14 }))} style={{ zIndex: 3 - i, bottom: `${-1.4 + i * 2.9}rem`, right: `${-2.1 - (i % 2) * 0.5}rem` }} className="absolute h-20 w-20"><BrandPatch src={b.logo} label={rolesLine([b])} className="h-full w-full" /></motion.div>
                            ))}
                        </div>
                        <motion.p {...land(1, { y: 26 })} className="mt-7 break-words font-heading text-[30px] font-extrabold leading-[1.06] tracking-[-0.035em]">{s.name}</motion.p>
                        <motion.div {...land(2, { y: 22 })}>
                            <p className="mt-2 break-words text-[16px] font-bold leading-snug">{s.college}</p>
                            <p className="mt-0.5 text-[14px] text-gray-600 dark:text-zinc-400">{[s.course, t('Class of {year}', { year: s.gradYear })].filter(Boolean).join(' · ')}</p>
                            {now.length > 0 && <p className="mx-auto mt-3 w-max max-w-full rounded-[1.1rem] bg-neon-green px-4 py-1.5 text-[14px] font-bold leading-tight text-black">{rolesLine(now)}</p>}
                        </motion.div>
                        <motion.div {...land(3, { y: 18 })}>
                            <p className="mt-3 text-[14px] font-semibold">{t('Verified until {date}', { date: niceDay(s.until, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
                            {medals.length > 0 && <p className="mt-3 flex justify-center gap-1.5">{medals.map(b => <BadgeMedal key={b.id} badge={b} size={40} compact />)}</p>}
                            <PhotoButton has={Boolean(photo)} />
                        </motion.div>
                    </div>
                </motion.div>
                <motion.div {...land(4, { y: 24 })} className="w-full max-w-[23.5rem] shrink-0">
                    <div className="flex items-center gap-3">
                        <button type="button" onClick={share} disabled={!ready} className="flex h-14 flex-1 items-center justify-center gap-2.5 rounded-full bg-neon-green font-heading text-[17px] font-bold text-black transition-transform active:scale-[0.97] disabled:opacity-60"><Share2 size={19} /> {t('Share my ID')}</button>
                        <button ref={closer} type="button" onClick={onClose} aria-label={t('Close')} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-[0.94]"><X size={24} /></button>
                    </div>
                    {note && <p role="status" className="mt-3 text-center text-[14px] font-semibold text-white">{note}</p>}
                </motion.div>
            </div>
        </motion.div>
    );
};

/* A strip of the ID: neon, the moving words, your photo and the tick. */
const IdButton = ({ s, brands }) => {
    const t = useT();
    const [from, setFrom] = useState(null);
    const button = useRef(null);
    const [params, setParams] = useSearchParams();
    const asked = params.get('id') === '1';
    const close = useCallback(() => setFrom(null), []);
    const open = useCallback(() => { const b = button.current.getBoundingClientRect(); setFrom({ x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }); }, []);
    // A link straight to the ID (/campus?id=1), from the badge for adding a photo.
    useEffect(() => { if (asked) { open(); setParams({}, { replace: true }); } }, [asked, open, setParams]);
    return (
        <>
            <button ref={button} type="button" onClick={open} aria-label={t('Show my Newbi ID')} style={{ WebkitTapHighlightColor: 'transparent' }} className="relative flex h-14 shrink-0 items-center gap-2.5 overflow-hidden rounded-[1.1rem] border-[3px] border-black bg-neon-green pl-1.5 pr-4 font-heading text-[17px] font-extrabold tracking-[-0.02em] text-black transition-transform duration-200 active:scale-[0.96] dark:border-white">
                <Drift rows={3} small />
                <span className={cn(FRAME, 'nb-id-hello relative h-10 w-10 shrink-0 rounded-[0.75rem] border-[2.5px] text-[19px]')}><Picture name={s.name} width={160} /></span>
                <span className="relative">{t('My ID')}</span>
                <BadgeCheck size={19} className="relative -ml-1 shrink-0" />
            </button>
            {createPortal(<AnimatePresence>{from && <Popup s={s} brands={brands} from={from} onClose={close} />}</AnimatePresence>, document.body)}
        </>
    );
};

export default IdButton;
