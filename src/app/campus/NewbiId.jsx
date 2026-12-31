import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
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
 *
 * Opening and closing run on the GPU (the browser's own animations of transform and opacity,
 * no JavaScript per frame), and everything heavy waits until the card has landed: the moving
 * words and the picture to share. That's what keeps it smooth on a phone.
 */

const OPEN_MS = 380;
const CLOSE_MS = 200;
const calm = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const LINE = 'NEWBI CAMPUS ✦ VERIFIED STUDENT ✦ ';

/* Rows of words sliding past each other. Held still for people who ask for less motion (index.css). */
const Drift = ({ rows, small }) => (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex -rotate-6 scale-110 select-none flex-col justify-center gap-0.5 overflow-hidden font-heading font-extrabold leading-none tracking-[-0.03em] text-black/[0.09]">
        {Array.from({ length: rows }, (_, i) => (
            <span key={i} className={cn('nb-id-drift block w-max whitespace-nowrap', small ? 'text-[19px]' : 'text-[30px]', i % 2 && 'nb-id-drift-back')}>{LINE.repeat(3)}</span>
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

const Popup = ({ s, brands, button, onClose }) => {
    const t = useT();
    const closer = useRef(null);
    const photo = useAppStore(x => x.profile?.photoURL || x.authUser?.photoURL || '');
    const now = brands.filter(b => !b.over).slice(0, 3);
    const medals = useCampusBadges().badges.filter(b => b.earned).sort(byRarity).slice(0, 4);
    useBodyScrollLock(true);

    // Grows out of the button that was tapped, and goes back into it.
    const shade = useRef(null);
    const scroller = useRef(null);
    const card = useRef(null);
    const bar = useRef(null);
    const home = useRef(null); // the middle of the card where it rests
    const closing = useRef(false);
    const timer = useRef(0);
    const [phase, setPhase] = useState('opening'); // 'opening' → 'open' → 'closing'
    const atButton = useCallback(() => {
        const b = button.current?.getBoundingClientRect();
        if (!b || !home.current) return 'scale(0.3)';
        const x = Math.round(b.left + b.width / 2 - home.current.x);
        const y = Math.round(b.top + b.height / 2 - (home.current.y - (scroller.current?.scrollTop || 0)));
        return `translate3d(${x}px, ${y}px, 0) scale(0.3) rotate(-8deg)`;
    }, [button]);
    useLayoutEffect(() => {
        const box = card.current.getBoundingClientRect();
        home.current = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        const less = calm();
        const run = (el, frames, options) => el.animate?.(frames, { fill: 'backwards', ...options });
        const all = [
            run(shade.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }),
            run(card.current, less ? [{ opacity: 0 }, { opacity: 1 }]
                : [{ opacity: 0, transform: atButton() }, { opacity: 1, offset: 0.3 }, { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)' }], { duration: less ? 160 : OPEN_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }),
            run(bar.current, less ? [{ opacity: 0 }, { opacity: 1 }]
                : [{ opacity: 0, transform: 'translate3d(0, 24px, 0)' }, { opacity: 1, transform: 'translate3d(0, 0, 0)' }], { duration: 260, delay: less ? 0 : 120, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }),
        ];
        timer.current = setTimeout(() => setPhase('open'), OPEN_MS + 260);
        return () => { clearTimeout(timer.current); all.forEach(x => x?.cancel()); };
    }, [atButton]);
    const close = useCallback(() => {
        if (closing.current) return;
        closing.current = true;
        clearTimeout(timer.current);
        setPhase('closing');
        const less = calm();
        const ms = less ? 120 : CLOSE_MS;
        // From wherever it is now, so closing half way through opening doesn't jump.
        const leave = (el, to, duration = ms) => {
            if (!el?.animate) return;
            const now = getComputedStyle(el);
            const first = { opacity: now.opacity, transform: now.transform };
            el.getAnimations().forEach(x => x.cancel());
            el.animate([first, { ...first, ...to }], { duration, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
        };
        leave(shade.current, { opacity: 0 });
        leave(card.current, less ? { opacity: 0 } : { opacity: 0, transform: atButton() });
        leave(bar.current, { opacity: 0 }, ms / 2);
        setTimeout(onClose, card.current?.animate ? ms : 0);
    }, [atButton, onClose]);
    useEffect(() => {
        const before = document.activeElement;
        closer.current?.focus({ preventScroll: true });
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        window.addEventListener('keydown', onKey);
        return () => { window.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
    }, [close]);

    // The picture is ready before it's asked for: phones only open their share sheet straight from a tap.
    // Drawn once the card has landed, since drawing it holds everything else up.
    const landed = phase !== 'opening';
    const picture = useRef(null);
    const [ready, setReady] = useState(false);
    const [note, setNote] = useState('');
    const who = `${s.name}|${s.college}|${photo}|${now.map(b => b.id).join()}`;
    useEffect(() => {
        if (!landed) return undefined;
        let alive = true;
        setReady(false);
        drawIdPicture({ student: s, photo, brands: now }).catch(() => null).then((blob) => { if (alive) { picture.current = blob; setReady(true); } });
        return () => { alive = false; };
    }, [who, landed]); // eslint-disable-line react-hooks/exhaustive-deps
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

    // The photo, the stamp and the patches land one after another (index.css .nb-id-land).
    const land = (delay, from, to = 'none') => ({ '--from': from, '--to': to, animationDelay: `${delay}ms` });
    return (
        <div role="dialog" aria-modal="true" aria-label={t('Newbi ID')} data-phase={phase} className={cn('nb-id-popup fixed inset-0 z-[120]', phase === 'closing' && 'pointer-events-none')}>
            {/* The dark is a layer of its own, so fading it doesn't redraw the card. */}
            <div ref={shade} className="absolute inset-0 bg-black/80 will-change-[opacity]" />
            <div ref={scroller} className="absolute inset-0 overflow-y-auto overscroll-contain" onClick={(e) => { if (e.target === e.currentTarget || e.target.dataset.away) close(); }}>
            <div data-away="1" className="flex min-h-dvh flex-col items-center justify-center gap-5 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))]">
                <div ref={card} className="relative isolate w-full max-w-[23.5rem] shrink-0 overflow-hidden rounded-[2.25rem] will-change-transform bg-white pb-7 text-gray-950 dark:bg-[#12151c] dark:text-white">
                    <Watermark className="-z-10 bottom-4 right-4 w-14" />
                    <div className="relative h-[12.5rem] overflow-hidden bg-neon-green text-black">
                        <Drift rows={8} />
                        {/* Stamped on. */}
                        <p style={land(300, 'scale(1.7) rotate(-8deg)')} className="nb-id-land relative flex items-center justify-center gap-2 pt-6 font-heading text-[21px] font-extrabold tracking-[-0.02em]"><BadgeCheck size={25} /> {t('Verified student')}</p>
                    </div>
                    <div className="relative -mt-[7.75rem] px-5 text-center">
                        <div className="relative z-10 mx-auto h-40 w-40">
                            <div style={land(120, 'scale(0.5) rotate(-32deg)', 'rotate(-3deg)')} className={cn(FRAME, 'nb-id-land h-full w-full rounded-[2rem] border-[4px] text-[80px] shadow-[4px_4px_0_#000] dark:shadow-[4px_4px_0_rgba(255,255,255,0.92)]')}><Picture name={s.name} width={480} /></div>
                            {/* The brand's patch, stamped onto the corner of the photo last. More than one pile up it, each tucked under the one below. */}
                            {now.map((b, i) => (
                                <div key={b.id} style={{ ...land(360 + i * 60, 'scale(2) rotate(40deg)', `rotate(${i % 2 ? -8 : 10}deg)`), zIndex: 3 - i, bottom: `${-1.4 + i * 2.9}rem`, right: `${-2.1 - (i % 2) * 0.5}rem` }} className="nb-id-land absolute h-20 w-20"><BrandPatch src={b.logo} label={rolesLine([b])} className="h-full w-full" /></div>
                            ))}
                        </div>
                        <p className="mt-7 break-words font-heading text-[30px] font-extrabold leading-[1.06] tracking-[-0.035em]">{s.name}</p>
                        <div>
                            <p className="mt-2 break-words text-[16px] font-bold leading-snug">{s.college}</p>
                            <p className="mt-0.5 text-[14px] text-gray-600 dark:text-zinc-400">{[s.course, t('Class of {year}', { year: s.gradYear })].filter(Boolean).join(' · ')}</p>
                            {now.length > 0 && <p className="mx-auto mt-3 w-max max-w-full rounded-[1.1rem] bg-neon-green px-4 py-1.5 text-[14px] font-bold leading-tight text-black">{rolesLine(now)}</p>}
                        </div>
                        <div>
                            <p className="mt-3 text-[14px] font-semibold">{t('Verified until {date}', { date: niceDay(s.until, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
                            {medals.length > 0 && <p className="mt-3 flex justify-center gap-1.5">{medals.map(b => <BadgeMedal key={b.id} badge={b} size={40} compact />)}</p>}
                            <PhotoButton has={Boolean(photo)} />
                        </div>
                    </div>
                </div>
                <div ref={bar} className="w-full max-w-[23.5rem] shrink-0">
                    <div className="flex items-center gap-3">
                        <button type="button" onClick={share} disabled={!ready} className="flex h-14 flex-1 items-center justify-center gap-2.5 rounded-full bg-neon-green font-heading text-[17px] font-bold text-black transition-transform active:scale-[0.97] disabled:opacity-60"><Share2 size={19} /> {t('Share my ID')}</button>
                        <button ref={closer} type="button" onClick={close} aria-label={t('Close')} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-[0.94]"><X size={24} /></button>
                    </div>
                    {note && <p role="status" className="mt-3 text-center text-[14px] font-semibold text-white">{note}</p>}
                </div>
            </div>
            </div>
        </div>
    );
};

/* A strip of the ID: neon, the moving words, your photo and the tick. */
const IdButton = ({ s, brands }) => {
    const t = useT();
    const [shown, setShown] = useState(false);
    const button = useRef(null);
    const [params, setParams] = useSearchParams();
    const asked = params.get('id') === '1';
    const close = useCallback(() => setShown(false), []);
    const open = useCallback(() => setShown(true), []);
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
            {shown && createPortal(<Popup s={s} brands={brands} button={button} onClose={close} />, document.body)}
        </>
    );
};

export default IdButton;
