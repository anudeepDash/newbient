import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import X from 'lucide-react/dist/esm/icons/x';
import { cn } from '../../lib/utils';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import BrandLayers from './BrandLayers';

/*
 * The app's one modal primitive.
 *
 * Phones: a bottom sheet sized in dvh (so Safari's toolbars never cover it),
 * page scroll locked, padded clear of the home bar. It is dragged down to
 * close from anywhere on it: a downward swipe that starts with the content
 * scrolled to the top (or reaches the top mid-swipe) moves the sheet instead
 * of the content, and it follows the finger. Sideways swipes (carousels) and
 * form fields are left alone.
 * Every close (X, backdrop, Escape, swipe) slides the sheet away first and
 * calls onClose when it is gone, so a sheet opened as a route (a card over a
 * list) animates out instead of vanishing when the route changes.
 * Desktop: a centred dialog.
 *
 *   <Sheet open={open} onClose={close} title="Complete your profile" footer={<Button/>}>
 *     ...
 *   </Sheet>
 *
 * size: 'auto' (fits content, up to 92dvh) or 'full' (full height on phones).
 * bleed: no header row; the body starts at the very top (for a full-width
 * image) and the close button (and the phone drag handle) float over it.
 * Every sheet sits on the Newbi surface (BrandLayers: corner glow and dot
 * grid; the N. mark stays on the Home notice panels only). backdrop: an element painted instead, behind the header and body.
 */

const MOBILE_QUERY = '(max-width: 767px)';
const stack = [];

/* iOS's sheet curve: a quick start that settles softly. */
const EASE_SHEET = [0.32, 0.72, 0, 1];
const OPEN = { duration: 0.42, ease: EASE_SHEET };
const DESKTOP = { type: 'spring', stiffness: 420, damping: 36 };
/* When an open sheet is swapped for another (a loading sheet for the loaded
   one), the new one appears in place instead of sliding up a second time. */
const HANDOFF_MS = 120;
let lastOpenUnmount = 0;

const viewportHeight = () => (typeof window !== 'undefined' ? window.innerHeight || 800 : 800);

/* The element a touch would scroll vertically, inside `root` (the sheet). */
const scrollableFrom = (target, root) => {
    for (let el = target; el && el !== root; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1) {
            const oy = window.getComputedStyle(el).overflowY;
            if (oy === 'auto' || oy === 'scroll') return el;
        }
    }
    return null;
};

const NO_DRAG = 'input, textarea, select, [contenteditable="true"], [data-sheet-no-drag]';

export const useIsPhone = () => {
    const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(MOBILE_QUERY).matches);
    useEffect(() => {
        const mq = window.matchMedia?.(MOBILE_QUERY);
        if (!mq) return undefined;
        const onChange = (e) => setPhone(e.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);
    return phone;
};

const Sheet = ({
    open,
    onClose,
    title,
    subtitle,
    header,
    children,
    footer,
    size = 'auto',
    width = 'md',
    dismissible = true,
    className,
    bodyClassName,
    zIndex,
    backdrop,
    bleed = false,
}) => {
    const phone = useIsPhone();
    useBodyScrollLock(open);

    const panelRef = useRef(null);
    const bodyRef = useRef(null);
    // The sheet's offset while dragged (and while sliding in and out on phones).
    const y = useMotionValue(0);
    // The backdrop thins out as the sheet is dragged down.
    const backdropOpacity = useTransform(y, (v) => 1 - Math.min(1, Math.max(0, v) / viewportHeight()));

    // closing: sliding away; onClose is called once it is gone.
    const [closing, setClosing] = useState(false);
    const [exitDuration, setExitDuration] = useState(0.3);
    const closingRef = useRef(false);
    closingRef.current = closing;

    // Appear in place when this sheet replaces one that was open a moment ago.
    const [skipEnter] = useState(() => open && Date.now() - lastOpenUnmount < HANDOFF_MS);
    const openRef = useRef(open);
    openRef.current = open;
    useEffect(() => () => { if (openRef.current && !closingRef.current) lastOpenUnmount = Date.now(); }, []);

    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    // The parent closed it (or never did): ready to open again.
    useEffect(() => { if (!open) setClosing(false); }, [open]);

    const requestClose = (velocity = 0) => {
        if (!dismissible || closingRef.current) return;
        // A flick finishes as fast as it was thrown; a tap on X or the backdrop takes the usual time.
        const remaining = Math.max(0, viewportHeight() - y.get());
        const speed = Math.max(velocity, 0);
        setExitDuration(speed > 400 ? Math.min(0.3, Math.max(0.14, remaining / speed)) : 0.3);
        closingRef.current = true;
        setClosing(true);
    };

    const onExitComplete = () => {
        if (!closingRef.current) return;
        closeRef.current?.();
        // A parent that keeps it open after all (or a route that doesn't change) gets it back.
        setTimeout(() => { if (openRef.current) setClosing(false); }, 400);
    };

    useEffect(() => {
        if (!open) return undefined;
        const token = {};
        stack.push(token);
        const onKey = (e) => {
            if (e.key === 'Escape' && dismissible && stack[stack.length - 1] === token) requestCloseRef.current();
        };
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('keydown', onKey);
            stack.splice(stack.indexOf(token), 1);
        };
    }, [open, dismissible]);
    const requestCloseRef = useRef(requestClose);
    requestCloseRef.current = requestClose;

    // Swipe down from anywhere to close (phones).
    const shown = open && !closing;
    useEffect(() => {
        const panel = panelRef.current;
        if (!phone || !shown || !dismissible || !panel) return undefined;
        let g = null; // the current gesture

        const onStart = (e) => {
            if (e.touches.length !== 1) { g = null; return; }
            const t = e.touches[0];
            g = {
                x: t.clientX, y: t.clientY, base: 0, mode: e.target.closest?.(NO_DRAG) ? 'off' : null,
                scroller: scrollableFrom(e.target, panel), lastY: t.clientY, lastT: e.timeStamp, v: 0,
            };
        };
        const onMove = (e) => {
            if (!g || g.mode === 'off') return;
            const t = e.touches[0];
            const dx = t.clientX - g.x;
            const dy = t.clientY - g.y;
            const atTop = !g.scroller || g.scroller.scrollTop <= 0;
            if (g.mode === null) {
                if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
                if (Math.abs(dx) > Math.abs(dy)) { g.mode = 'off'; return; }
                g.mode = dy > 0 && atTop ? 'drag' : 'scroll';
                g.base = t.clientY;
            }
            // Scrolled back up to the top mid-swipe: carry on as a drag.
            if (g.mode === 'scroll' && atTop && t.clientY > g.lastY && e.cancelable) {
                g.mode = 'drag';
                g.base = t.clientY;
            }
            if (g.mode === 'drag') {
                if (e.cancelable) e.preventDefault();
                const dt = e.timeStamp - g.lastT;
                if (dt > 0) g.v = 0.7 * ((t.clientY - g.lastY) / dt) * 1000 + 0.3 * g.v;
                // Pulled above where it rests: a little give, then it stops.
                const off = t.clientY - g.base;
                y.set(off >= 0 ? off : Math.max(-24, off * 0.15));
            }
            g.lastY = t.clientY;
            g.lastT = e.timeStamp;
        };
        const onEnd = () => {
            if (!g) return;
            const { mode, v } = g;
            g = null;
            if (mode !== 'drag') return;
            const off = y.get();
            const threshold = Math.min(140, panel.offsetHeight * 0.25);
            if ((off > threshold && v > -300) || (v > 650 && off > 12)) requestCloseRef.current(v);
            else animate(y, 0, { type: 'spring', stiffness: 520, damping: 42, velocity: v });
        };

        panel.addEventListener('touchstart', onStart, { passive: true });
        panel.addEventListener('touchmove', onMove, { passive: false });
        panel.addEventListener('touchend', onEnd);
        panel.addEventListener('touchcancel', onEnd);
        return () => {
            panel.removeEventListener('touchstart', onStart);
            panel.removeEventListener('touchmove', onMove);
            panel.removeEventListener('touchend', onEnd);
            panel.removeEventListener('touchcancel', onEnd);
        };
    }, [phone, shown, dismissible, y]);

    const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', '2xl': 'max-w-5xl' };

    if (typeof document === 'undefined') return null;

    const hidden = phone ? { y: viewportHeight() } : { opacity: 0, scale: 0.97, y: 8 };

    return createPortal(
        <AnimatePresence onExitComplete={onExitComplete}>
            {shown && (
                <div
                    style={zIndex ? { zIndex } : undefined}
                    className={cn('fixed inset-0 z-[400] flex', phone ? 'items-end' : 'items-center justify-center p-6')}
                >
                    <motion.div
                        initial={skipEnter ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, transition: { duration: phone ? exitDuration : 0.18, ease: 'easeOut' } }}
                        transition={{ duration: phone ? 0.3 : 0.18 }}
                        onClick={() => requestClose()}
                        className="absolute inset-0"
                    >
                        <motion.div style={{ opacity: backdropOpacity }} className="absolute inset-0 bg-black/45 dark:bg-black/75" />
                    </motion.div>
                    <motion.div
                        ref={panelRef}
                        role="dialog"
                        aria-modal="true"
                        aria-label={typeof title === 'string' ? title : undefined}
                        style={{ y }}
                        initial={skipEnter ? false : hidden}
                        animate={phone ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
                        exit={phone
                            ? { y: viewportHeight(), transition: { duration: exitDuration, ease: EASE_SHEET } }
                            : { opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.16, ease: 'easeIn' } }}
                        transition={phone ? OPEN : DESKTOP}
                        className={cn(
                            'relative isolate flex w-full flex-col overflow-hidden border-black/[0.08] bg-[#f7f7f3] text-gray-900 shadow-2xl dark:border-white/[0.1] dark:bg-[#0b0d12] dark:text-white',
                            phone && 'will-change-transform',
                            phone
                                ? cn('rounded-t-[1.75rem] border-t', size === 'full' ? 'h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)]' : 'max-h-[92dvh]')
                                : cn('max-h-[88dvh] rounded-[2rem] border shadow-[0_40px_120px_-30px_rgba(0,0,0,0.6)]', widths[width] || widths.md),
                            className
                        )}
                    >
                        {backdrop ? <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">{backdrop}</div> : <BrandLayers soft mark={false} />}
                        {phone && (
                            // The handle shows it can be pulled down (the whole sheet can).
                            <div
                                aria-hidden="true"
                                className={cn('pointer-events-none flex h-6 shrink-0 items-center justify-center', bleed ? 'absolute inset-x-0 top-0 z-30' : 'relative')}
                            >
                                <span className={cn('h-1 w-10 rounded-full', bleed ? 'bg-white/80 shadow-[0_1px_4px_rgba(0,0,0,0.4)]' : 'bg-black/15 dark:bg-white/20')} />
                            </div>
                        )}
                        {bleed && dismissible && (
                            <button
                                type="button"
                                onClick={() => requestClose()}
                                aria-label="Close"
                                className="absolute right-3 top-3 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-inset ring-white/20 backdrop-blur-md transition-colors hover:bg-black/75"
                            >
                                <X size={18} />
                            </button>
                        )}
                        {!bleed && (header || title || dismissible) && (
                            <div className={cn('relative flex shrink-0 items-start justify-between gap-4 px-5 pb-3', phone ? 'pt-1' : 'px-7 pt-6')}>
                                {header ? <div className="min-w-0 flex-1">{header}</div> : (
                                    <div className="min-w-0">
                                        {title && <h2 className="font-heading text-[20px] font-extrabold tracking-[-0.02em]">{title}</h2>}
                                        {subtitle && <p className="mt-0.5 text-[13px] text-gray-500 dark:text-zinc-400">{subtitle}</p>}
                                    </div>
                                )}
                                {dismissible && (
                                    <button
                                        type="button"
                                        onClick={() => requestClose()}
                                        aria-label="Close"
                                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/70 text-gray-600 ring-1 ring-inset ring-black/[0.08] transition-colors hover:text-gray-900 dark:bg-white/[0.08] dark:text-zinc-300 dark:ring-white/[0.12] dark:hover:text-white"
                                    >
                                        <X size={18} />
                                    </button>
                                )}
                            </div>
                        )}
                        <div ref={bodyRef} className={cn('relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1 [-webkit-overflow-scrolling:touch]', !phone && 'px-7 pb-7', bodyClassName)}>
                            {children}
                        </div>
                        {footer ? (
                            // Phones: a solid bar, since a live blur on a sliding sheet stutters on iPhone Safari.
                            <div className={cn('relative shrink-0 border-t border-black/[0.06] px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 dark:border-white/[0.08]', phone ? 'bg-[#f7f7f3] dark:bg-[#0b0d12]' : 'bg-[#f7f7f3]/85 px-7 pb-5 backdrop-blur-xl dark:bg-[#0b0d12]/85')}>
                                {footer}
                            </div>
                        ) : phone && <div className="h-[env(safe-area-inset-bottom)] shrink-0" />}
                    </motion.div>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default Sheet;
