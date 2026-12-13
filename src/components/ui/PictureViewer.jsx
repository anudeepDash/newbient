import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import X from 'lucide-react/dist/esm/icons/x';
import Download from 'lucide-react/dist/esm/icons/download';
import Share2 from 'lucide-react/dist/esm/icons/share-2';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import LoaderCircle from 'lucide-react/dist/esm/icons/loader-circle';
import Check from 'lucide-react/dist/esm/icons/check';
import Smartphone from 'lucide-react/dist/esm/icons/smartphone';
import Heart from 'lucide-react/dist/esm/icons/heart';
import Send from 'lucide-react/dist/esm/icons/send';
import { cn } from '../../lib/utils';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useT } from '../../i18n';
import { isSizedMedia, sizedImage, MEDIA_MAX_WIDTH } from '../../lib/image';

/*
 * A full-screen viewer for the pictures on a deliverable (the story creative to
 * post, or a creator's screenshot), for creators and for the team in the admin. Always dark, whatever the app theme:
 * the picture floats over a blurred, glowing copy of itself.
 *
 * Swipe (or the arrows / arrow keys / thumbnails) to move between pictures;
 * the neighbours shrink away as you go. Pinch or double-tap to zoom, drag to
 * look around, swipe down to throw it away. "Story preview" puts the picture in
 * a 9:16 frame under a mock story header and reply bar, fitted the way a story
 * fits a picture that isn't 9:16, so a creator sees what will be covered. Gestures write transforms straight
 * to the elements (no re-render per frame). Download saves the full-size picture; Share hands it to the phone's
 * share sheet (Instagram Stories, WhatsApp…). Uploads are stored as WebP,
 * which Instagram and some galleries refuse, so the file is turned into a JPEG
 * first. It is fetched as soon as a picture is on screen: the share sheet only
 * opens straight after a tap, with no wait in between.
 */

const files = new Map(); // picture link -> Promise<File>

const toJpeg = (blob) => new Promise((resolve, reject) => {
    const src = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(src);
        canvas.toBlob((out) => (out ? resolve(out) : reject(new Error('no jpeg'))), 'image/jpeg', 0.93);
    };
    img.onerror = () => { URL.revokeObjectURL(src); reject(new Error('unreadable picture')); };
    img.src = src;
});

const fetchBlob = async (link) => {
    const res = await fetch(link);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.blob();
};

const makeFile = async (url, name) => {
    // The largest copy, from our own domain where there is one (no cross-origin fetch).
    const own = isSizedMedia(url) ? sizedImage(url, MEDIA_MAX_WIDTH) : url;
    let blob;
    try { blob = await fetchBlob(own); } catch (err) {
        if (own === url) throw err;
        blob = await fetchBlob(url);
    }
    if (blob.type === 'image/png') return new File([blob], `${name}.png`, { type: 'image/png' });
    if (blob.type !== 'image/jpeg') blob = await toJpeg(blob);
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
};

const fileFor = (url, name) => {
    if (!files.has(url)) {
        const made = makeFile(url, name);
        made.catch(() => files.delete(url)); // let a later tap try again
        files.set(url, made);
    }
    return files.get(url);
};

const saveFile = (file) => {
    const href = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = href;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 4000);
};

const GLASS = 'bg-white/10 ring-1 ring-inset ring-white/15 backdrop-blur-xl';
const ROUND = `flex h-11 w-11 items-center justify-center rounded-full text-white transition hover:bg-white/20 active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${GLASS}`;
const ACTION = 'flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-bold transition active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60';

const MAX_ZOOM = 4;
const TAP_ZOOM = 2.5;
const CLOSE_MS = 220;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const CSS = `
@keyframes pv-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes pv-rise { from { opacity: 0; transform: translateY(24px) scale(.9) } to { opacity: 1; transform: none } }
@keyframes pv-up { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }
@keyframes pv-pop { 0% { transform: scale(.4) } 60% { transform: scale(1.25) } 100% { transform: scale(1) } }
.pv-root { animation: pv-fade .25s ease-out both }
.pv-stage { animation: pv-rise .45s cubic-bezier(.2,.9,.25,1.1) backwards }
.pv-dock { animation: pv-up .4s .08s cubic-bezier(.2,.9,.25,1) both }
.pv-pop { animation: pv-pop .35s cubic-bezier(.3,1.4,.5,1) both }
.pv-frame { animation: pv-rise .4s cubic-bezier(.2,.9,.25,1.1) backwards }
.pv-chrome { animation: pv-fade .5s .15s ease-out both }
.pv-leaving { opacity: 0; transition: opacity ${CLOSE_MS}ms ease-in }
.pv-leaving .pv-stage { transform: scale(.92); transition: transform ${CLOSE_MS}ms ease-in }
@media (prefers-reduced-motion: reduce) { .pv-root, .pv-stage, .pv-dock, .pv-pop, .pv-frame, .pv-chrome { animation: none } }
`;

/* What a story draws over a picture: the bar and name on top, the reply row below. */
const StoryChrome = ({ t }) => (
    <div aria-hidden="true" className="pv-chrome pointer-events-none absolute inset-0 flex flex-col justify-between text-white">
        <div className="bg-gradient-to-b from-black/45 to-transparent px-[4%] pb-8 pt-[3.5%]">
            <div className="h-[2.5px] overflow-hidden rounded-full bg-white/35"><div className="h-full w-3/5 rounded-full bg-white" /></div>
            <div className="mt-[3.5%] flex items-center gap-2">
                <span className="h-8 w-8 rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-violet-600 p-[2px]"><span className="block h-full w-full rounded-full bg-zinc-300 ring-2 ring-black" /></span>
                <span className="text-[13px] font-semibold drop-shadow">{t('Your story')}</span>
                <span className="text-[13px] text-white/70 drop-shadow">{t('now')}</span>
            </div>
        </div>
        <div className="flex items-center gap-3 bg-gradient-to-t from-black/50 to-transparent px-[4%] pb-[4%] pt-8">
            <span className="flex h-10 flex-1 items-center rounded-full border border-white/70 px-4 text-[13px] text-white/90">{t('Send message')}</span>
            <Heart size={24} />
            <Send size={23} />
        </div>
    </div>
);

const PictureViewer = ({ pictures, start = 0, onClose, fileName = 'newbi-picture', storyPreview = true }) => {
    const t = useT();
    const count = pictures.length;
    const [index, setIndex] = useState(clamp(start, 0, count - 1));
    const [zoomed, setZoomed] = useState(false);
    const [busy, setBusy] = useState('');
    const [done, setDone] = useState('');
    const [note, setNote] = useState('');
    const [hint, setHint] = useState(true);
    const [leaving, setLeaving] = useState(false);
    const [preview, setPreview] = useState(false);
    const previewRef = useRef(preview);
    previewRef.current = preview;
    const root = useRef(null);
    const stage = useRef(null);
    const strip = useRef(null);
    const glow = useRef(null);
    const cards = useRef([]);
    const imgs = useRef([]);
    const closeBtn = useRef(null);
    const indexRef = useRef(index);
    indexRef.current = index;
    // The gesture in progress and the zoom of the picture on screen.
    const g = useRef({ pointers: new Map(), mode: null, scale: 1, tx: 0, ty: 0, moved: false, lastTap: 0 });
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';

    useBodyScrollLock(true);

    const nameOf = useCallback((i) => (count > 1 ? `${fileName}-${i + 1}` : fileName), [count, fileName]);
    const url = pictures[index];

    const close = useCallback(() => {
        if (reducedMotion()) { onClose(); return; }
        setLeaving(true);
        setTimeout(onClose, CLOSE_MS);
    }, [onClose]);

    /* Neighbours shrink and dim with their distance from the middle of the strip. */
    const paintCards = useCallback(() => {
        const el = strip.current;
        if (!el || !el.clientWidth) return;
        const at = el.scrollLeft / el.clientWidth;
        cards.current.forEach((card, i) => {
            if (!card) return;
            const d = Math.min(Math.abs(at - i), 1);
            card.style.transform = `scale(${1 - d * 0.14})`;
            card.style.opacity = String(1 - d * 0.55);
        });
    }, []);

    // Start on the picture that was tapped.
    useLayoutEffect(() => {
        const el = strip.current;
        if (el) el.scrollLeft = el.clientWidth * index;
        paintCards();
        closeBtn.current?.focus();
        const off = setTimeout(() => setHint(false), 3200);
        return () => clearTimeout(off);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Have the file ready before Download or Share is tapped.
    useEffect(() => { fileFor(url, nameOf(index)).catch(() => {}); }, [url, index, nameOf]);

    const applyZoom = (animate) => {
        const img = imgs.current[indexRef.current];
        if (!img) return;
        const { scale, tx, ty } = g.current;
        img.style.transition = animate ? 'transform .28s cubic-bezier(.2,.8,.2,1)' : 'none';
        img.style.transform = scale === 1 ? '' : `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
    };

    /* Sets the zoom, keeping the picture's edges from leaving the screen. */
    const zoomTo = (scale, tx, ty, animate = false) => {
        const img = imgs.current[indexRef.current];
        const box = stage.current;
        // The story preview stays at its own size: it shows the frame, not the detail.
        const s = previewRef.current ? 1 : clamp(scale, 1, MAX_ZOOM);
        let x = 0;
        let y = 0;
        if (img && box && s > 1) {
            const maxX = Math.max(0, (img.offsetWidth * s - box.clientWidth) / 2);
            const maxY = Math.max(0, (img.offsetHeight * s - box.clientHeight) / 2);
            x = clamp(tx, -maxX, maxX);
            y = clamp(ty, -maxY, maxY);
        }
        Object.assign(g.current, { scale: s, tx: x, ty: y });
        applyZoom(animate);
        setZoomed(s > 1);
    };

    const go = useCallback((to) => {
        const el = strip.current;
        if (!el || to < 0 || to >= count) return;
        el.scrollTo({ left: el.clientWidth * to, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }, [count]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') { e.stopPropagation(); close(); }
            else if (e.key === 'ArrowRight') go(index + 1);
            else if (e.key === 'ArrowLeft') go(index - 1);
        };
        // Capture, so a sheet underneath doesn't close on the same Escape.
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [go, index, close]);

    const onScroll = () => {
        paintCards();
        const el = strip.current;
        if (!el || !el.clientWidth) return;
        const at = Math.round(el.scrollLeft / el.clientWidth);
        if (at !== index && at >= 0 && at < count) { setIndex(at); setNote(''); setDone(''); }
    };

    /* Swipe down: the picture follows the finger and the room fades. */
    const paintDismiss = (dy, animate) => {
        const el = stage.current;
        if (!el) return;
        const ease = animate ? `${CLOSE_MS}ms cubic-bezier(.2,.8,.2,1)` : '0s';
        el.style.transition = `transform ${ease}`;
        el.style.transform = dy ? `translate3d(0, ${dy}px, 0) scale(${1 - Math.min(dy / 1400, 0.25)})` : '';
        if (root.current) {
            root.current.style.transition = `background-color ${ease}`;
            root.current.style.backgroundColor = `rgba(0,0,0,${1 - Math.min(dy / 500, 0.75)})`;
        }
        if (glow.current) {
            glow.current.style.transition = `opacity ${ease}`;
            glow.current.style.opacity = String(1 - Math.min(dy / 350, 1));
        }
    };

    const spread = () => {
        const [a, b] = [...g.current.pointers.values()];
        return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };

    const onPointerDown = (e) => {
        const s = g.current;
        s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (s.pointers.size === 1) {
            Object.assign(s, { mode: null, moved: false, x0: e.clientX, y0: e.clientY, t0: Date.now(), tx0: s.tx, ty0: s.ty, dy: 0 });
        } else if (s.pointers.size === 2) {
            if (s.mode === 'dismiss') paintDismiss(0, true);
            const at = spread();
            Object.assign(s, { mode: 'pinch', moved: true, d0: at.dist, s0: s.scale, mx0: at.mx, my0: at.my, tx0: s.tx, ty0: s.ty });
        }
    };

    const onPointerMove = (e) => {
        const s = g.current;
        if (!s.pointers.has(e.pointerId)) return;
        s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (s.mode === 'pinch' && s.pointers.size >= 2) {
            const at = spread();
            zoomTo(s.s0 * (at.dist / s.d0), s.tx0 + (at.mx - s.mx0), s.ty0 + (at.my - s.my0));
            return;
        }
        if (s.pointers.size !== 1 || s.mode === 'pinch') return;
        const dx = e.clientX - s.x0;
        const dy = e.clientY - s.y0;
        if (Math.hypot(dx, dy) > 8) s.moved = true;
        if (s.scale > 1) { s.mode = 'pan'; zoomTo(s.scale, s.tx0 + dx, s.ty0 + dy); return; }
        if (!s.mode && dy > 10 && dy > Math.abs(dx) * 1.3) s.mode = 'dismiss';
        if (s.mode === 'dismiss') { s.dy = Math.max(0, dy); paintDismiss(s.dy, false); }
    };

    const onPointerUp = (e) => {
        const s = g.current;
        if (!s.pointers.delete(e.pointerId)) return;
        if (s.pointers.size > 0) {
            // One finger left after a pinch: carry on as a pan from where it is.
            const [p] = [...s.pointers.values()];
            Object.assign(s, { mode: s.scale > 1 ? 'pan' : null, x0: p.x, y0: p.y, tx0: s.tx, ty0: s.ty });
            return;
        }
        if (s.mode === 'dismiss') {
            const fast = s.dy / Math.max(Date.now() - s.t0, 1) > 0.6;
            if (e.type === 'pointerup' && (s.dy > 110 || (fast && s.dy > 40))) {
                paintDismiss(window.innerHeight, true);
                setLeaving(true);
                setTimeout(onClose, CLOSE_MS);
            } else paintDismiss(0, true);
        } else if (s.mode === 'pinch' || s.mode === 'pan') {
            if (s.scale < 1.08) zoomTo(1, 0, 0, true);
        } else if (e.type === 'pointerup' && !s.moved && Date.now() - s.t0 < 280 && e.target.tagName === 'IMG') {
            // A second tap soon after the first, in the same place: zoom in on that spot, or back out.
            const now = Date.now();
            if (now - s.lastTap < 320 && Math.hypot(e.clientX - s.tapX, e.clientY - s.tapY) < 40) {
                s.lastTap = 0;
                if (s.scale > 1) zoomTo(1, 0, 0, true);
                else {
                    const r = e.target.getBoundingClientRect();
                    const px = e.clientX - (r.left + r.width / 2);
                    const py = e.clientY - (r.top + r.height / 2);
                    zoomTo(TAP_ZOOM, -px * (TAP_ZOOM - 1), -py * (TAP_ZOOM - 1), true);
                }
            } else Object.assign(s, { lastTap: now, tapX: e.clientX, tapY: e.clientY });
        }
        s.mode = null;
    };

    // Moving to another picture puts the one left behind back to its own size.
    useEffect(() => () => {
        const img = imgs.current[index];
        if (img) { img.style.transition = 'none'; img.style.transform = ''; }
        Object.assign(g.current, { scale: 1, tx: 0, ty: 0 });
        setZoomed(false);
    }, [index]);

    const togglePreview = () => {
        zoomTo(1, 0, 0);
        setHint(false);
        setPreview(v => !v);
    };

    const succeed = (what, message) => {
        setDone(what);
        setNote(message);
        try { navigator.vibrate?.(12); } catch { /* no haptics */ }
        setTimeout(() => setDone(d => (d === what ? '' : d)), 2200);
    };

    const download = async () => {
        if (busy) return;
        setBusy('download');
        setNote('');
        try {
            saveFile(await fileFor(url, nameOf(index)));
            succeed('download', t('Saved to your downloads.'));
        } catch {
            // Couldn't read it here: the browser can still open and save it.
            window.open(url, '_blank', 'noopener');
        } finally { setBusy(''); }
    };

    const share = async () => {
        if (busy) return;
        setBusy('share');
        setNote('');
        try {
            const file = await fileFor(url, nameOf(index));
            if (!navigator.canShare({ files: [file] })) { setNote(t('This browser can’t share pictures. Download it instead.')); return; }
            await navigator.share({ files: [file] });
            succeed('share', '');
        } catch (err) {
            if (err?.name !== 'AbortError') setNote(t('Couldn’t share the picture. Download it instead.'));
        } finally { setBusy(''); }
    };

    const icon = (what, Icon) => (
        busy === what ? <LoaderCircle size={18} className="animate-spin" />
            : done === what ? <Check size={18} strokeWidth={3} className="pv-pop text-emerald-500" />
                : <Icon size={18} />
    );
    const line = note || (preview ? t('How it will look as a story') : hint ? t('Double-tap to zoom · swipe down to close') : '');

    return createPortal(
        <div ref={root} role="dialog" aria-modal="true" aria-label={t('Picture viewer')} className={cn('pv-root fixed inset-0 z-[1000] flex flex-col overflow-hidden bg-black text-white', leaving && 'pv-leaving pointer-events-none')} style={{ colorScheme: 'dark' }}>
            <style>{CSS}</style>

            {/* The picture's own colours, blurred, behind everything. */}
            <div ref={glow} aria-hidden="true" className="pointer-events-none absolute inset-0">
                {pictures.map((src, i) => (
                    <img key={`${src}-${i}`} src={sizedImage(src, 160)} alt="" className={cn('absolute inset-0 h-full w-full scale-125 object-cover blur-3xl saturate-150 transition-opacity duration-700', i === index ? 'opacity-60' : 'opacity-0')} />
                ))}
                <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/10 to-black/80" />
            </div>

            <div className="relative z-10 px-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
                {count > 1 && (
                    <div className="mb-3 flex gap-1.5 px-1">
                        {pictures.map((src, i) => (
                            <button key={`${src}-${i}`} type="button" onClick={() => go(i)} aria-label={t('Picture {n}', { n: i + 1 })} aria-current={i === index} className="group -my-2 flex-1 py-2">
                                <span className={cn('block h-[3px] rounded-full transition-colors duration-300', i <= index ? 'bg-white' : 'bg-white/25 group-hover:bg-white/40')} />
                            </button>
                        ))}
                    </div>
                )}
                <div className="flex items-center justify-between gap-3">
                    {count > 1
                        ? <span className={cn('rounded-full px-3 py-1.5 font-mono text-[12px] font-bold tabular-nums', GLASS)} aria-live="polite">{index + 1} / {count}</span>
                        : <span />}
                    <div className="flex items-center gap-2">
                        {storyPreview && (
                            <button type="button" onClick={togglePreview} aria-pressed={preview} className={cn('flex h-11 items-center gap-2 rounded-full px-4 text-[13px] font-bold transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white', preview ? 'bg-white text-black' : `text-white hover:bg-white/20 ${GLASS}`)}>
                                <Smartphone size={16} /> {t('Story preview')}
                            </button>
                        )}
                        <button ref={closeBtn} type="button" onClick={close} aria-label={t('Close')} className={ROUND}><X size={20} /></button>
                    </div>
                </div>
            </div>

            <div
                ref={stage}
                className="pv-stage relative z-10 min-h-0 flex-1 will-change-transform"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
            >
                <div
                    ref={strip}
                    onScroll={onScroll}
                    className={cn('flex h-full w-full snap-x snap-mandatory overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', zoomed ? 'touch-none overflow-x-hidden' : 'touch-pan-x overflow-x-auto')}
                >
                    {pictures.map((src, i) => (
                        <div
                            key={`${src}-${i}`}
                            onClick={(e) => { if (e.target === e.currentTarget && !g.current.moved) close(); }}
                            className="flex h-full w-full shrink-0 snap-center items-center justify-center px-4 py-3"
                        >
                            <div ref={(el) => { cards.current[i] = el; }} className="pointer-events-none flex h-full w-full items-center justify-center will-change-transform">
                                {/* A 9:16 frame in the story preview; otherwise not a box at all. */}
                                <div className={preview ? 'pv-frame pointer-events-auto relative aspect-[9/16] h-full max-w-full overflow-hidden rounded-[26px] bg-black shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] ring-1 ring-white/15' : 'contents'}>
                                    {preview && <img src={sizedImage(src, 160)} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl" />}
                                    <img
                                        ref={(el) => { imgs.current[i] = el; }}
                                        src={sizedImage(src, 1600)}
                                        alt={t('Picture {n}', { n: i + 1 })}
                                        draggable={false}
                                        loading={Math.abs(i - index) <= 1 ? 'eager' : 'lazy'}
                                        className={cn(
                                            'select-none will-change-transform',
                                            preview ? 'relative h-full w-full object-contain'
                                                : 'pointer-events-auto max-h-full max-w-full rounded-2xl object-contain shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] ring-1 ring-white/10',
                                            !preview && (zoomed && i === index ? 'cursor-grab' : 'cursor-zoom-in')
                                        )}
                                    />
                                    {preview && <StoryChrome t={t} />}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
                {count > 1 && !zoomed && (
                    <>
                        {index > 0 && (
                            <button type="button" onClick={() => go(index - 1)} aria-label={t('Previous picture')} className={cn(ROUND, 'absolute left-4 top-1/2 hidden -translate-y-1/2 sm:flex')}><ChevronLeft size={22} /></button>
                        )}
                        {index < count - 1 && (
                            <button type="button" onClick={() => go(index + 1)} aria-label={t('Next picture')} className={cn(ROUND, 'absolute right-4 top-1/2 hidden -translate-y-1/2 sm:flex')}><ChevronRight size={22} /></button>
                        )}
                    </>
                )}
            </div>

            <div className="pv-dock relative z-10 px-4 pt-1" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
                <p className={cn('mb-2 min-h-[18px] text-center text-[12.5px] text-white/75 transition-opacity duration-500', line ? 'opacity-100' : 'opacity-0')} aria-live="polite">{line}</p>
                {count > 1 && (
                    <div className="mb-3 flex justify-center gap-2">
                        {pictures.map((src, i) => (
                            <button key={`${src}-${i}`} type="button" onClick={() => go(i)} tabIndex={-1} aria-hidden="true" className={cn('h-12 w-9 overflow-hidden rounded-lg transition-all duration-300', i === index ? 'scale-110 opacity-100 ring-2 ring-white' : 'opacity-45 ring-1 ring-white/20 hover:opacity-80')}>
                                <img src={sizedImage(src, 160)} alt="" draggable={false} className="h-full w-full object-cover" />
                            </button>
                        ))}
                    </div>
                )}
                <div className={cn('mx-auto flex max-w-sm items-center gap-2 rounded-full p-1.5', GLASS)}>
                    <button type="button" onClick={download} disabled={Boolean(busy)} className={cn(ACTION, canShare ? 'text-white hover:bg-white/10' : 'bg-white text-black hover:bg-white/90')}>
                        {icon('download', Download)} {t('Download')}
                    </button>
                    {canShare && (
                        <button type="button" onClick={share} disabled={Boolean(busy)} className={cn(ACTION, 'bg-white text-black shadow-[0_0_30px_-6px_rgba(255,255,255,0.7)] hover:bg-white/90')}>
                            {icon('share', Share2)} {t('Share')}
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

/*
 * A picture that opens in the viewer when tapped: the button and the viewer in
 * one, for places with no state of their own to hold "which picture is open".
 * `pictures` is the whole set to swipe through (default: just this one).
 */
export const PictureButton = ({ url, pictures = null, index = 0, children, className, label, fileName, storyPreview }) => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} aria-label={label} className={className}>{children}</button>
            {open && <PictureViewer pictures={pictures || [url]} start={pictures ? index : 0} onClose={() => setOpen(false)} fileName={fileName} storyPreview={storyPreview} />}
        </>
    );
};

export default PictureViewer;
