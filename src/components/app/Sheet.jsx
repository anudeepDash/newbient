import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import X from '../../icons/x';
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
 * Motion runs on the GPU compositor, not in JavaScript: opening is a CSS
 * animation, closing and the snap back after a drag are CSS transitions, and
 * a drag only writes the transform. So the sheet keeps its frame rate while
 * the page inside it is still rendering, loading data or decoding pictures
 * (with a JavaScript animation library those frames were dropped).
 *
 *   <Sheet open={open} onClose={close} title="Complete your profile" footer={<Button/>}>
 *     ...
 *   </Sheet>
 *
 * size: 'auto' (fits content, up to 92dvh) or 'full' (full height on phones).
 * side: on desktop, a full-height panel on the right instead of a centred dialog
 * (the notifications). Phones get the usual sheet.
 * bleed: no header row; the body starts at the very top (for a full-width
 * image) and the close button (and the phone drag handle) float over it.
 * Every sheet sits on the Newbi surface (BrandLayers: corner glow and dot
 * grid; the N. mark stays on the Home notice panels only). backdrop: an element painted instead, behind the header and body.
 */

const MOBILE_QUERY = '(max-width: 767px)';
const stack = [];

/* iOS's sheet curve: a quick start that settles softly (also in tailwind.config.js). */
const EASE_SHEET = 'cubic-bezier(0.32, 0.72, 0, 1)';
/* Closing with a tap: it gathers speed first. The opening curve starts at full speed, which read as a jump. */
const EASE_CLOSE = 'cubic-bezier(0.4, 0.1, 0.3, 1)';
const CLOSE_S = 0.3;
const SNAP_BACK_S = 0.35;
/* When an open sheet is swapped for another (a loading sheet for the loaded
   one), the new one carries on the first one's slide from where it had got to,
   instead of sliding up a second time. handoff: when the last open sheet was
   taken out, and when its own slide had begun. */
const HANDOFF_MS = 120;
let handoff = { at: 0, startedAt: 0 };

const viewportHeight = () => (typeof window !== 'undefined' ? window.innerHeight || 800 : 800);
const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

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
    side = false,
}) => {
    const phone = useIsPhone();

    // present: in the page (it stays while it slides away). leaving: sliding away.
    const [present, setPresent] = useState(open);
    const [leaving, setLeaving] = useState(false);
    const leavingRef = useRef(false);
    useBodyScrollLock(present);

    const panelRef = useRef(null);
    const shadeRef = useRef(null);
    const phoneRef = useRef(phone);
    phoneRef.current = phone;

    const presentRef = useRef(present);
    presentRef.current = present;
    /*
     * Taking over from a sheet that was open a moment ago. The swap is usually one
     * React commit (the loading sheet goes and the loaded one arrives together),
     * so both halves run as layout effects: the old sheet's clean-up runs first,
     * the new sheet's effect after it, and both before the browser paints. A
     * negative delay starts the new sheet's slide where the old one had got to
     * (already finished, if the old one had settled), so there is one slide.
     */
    const slideStartRef = useRef(0);
    useLayoutEffect(() => {
        const now = performance.now();
        if (presentRef.current && now - handoff.at < HANDOFF_MS) {
            slideStartRef.current = handoff.startedAt;
            const delay = `-${Math.round(now - handoff.startedAt)}ms`;
            if (panelRef.current) panelRef.current.style.animationDelay = delay;
            if (shadeRef.current) shadeRef.current.style.animationDelay = delay;
        } else {
            slideStartRef.current = now;
        }
        return () => {
            if (presentRef.current && !leavingRef.current) handoff = { at: performance.now(), startedAt: slideStartRef.current };
        };
    }, []);

    const openRef = useRef(open);
    openRef.current = open;
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    /* Slides the sheet away from wherever it is now (mid-open, mid-drag or at
       rest), then takes it out of the page and calls `after`. */
    const leave = (after, velocity = 0) => {
        if (leavingRef.current) return;
        const panel = panelRef.current;
        const shade = shadeRef.current;
        const finish = () => {
            if (!leavingRef.current) return;
            leavingRef.current = false;
            setLeaving(false);
            setPresent(false);
            after?.();
        };
        leavingRef.current = true;
        setLeaving(true);
        if (!panel || reducedMotion()) { finish(); return; }

        const onPhone = phoneRef.current;
        // A flick finishes as fast as it was thrown; X, the backdrop or Escape take the usual time.
        const box = panel.getBoundingClientRect();
        const remaining = Math.max(0, viewportHeight() - box.top);
        const speed = Math.max(velocity, 0);
        const d = onPhone ? (speed > 400 ? Math.min(CLOSE_S, Math.max(0.14, remaining / speed)) : CLOSE_S) : side ? 0.24 : 0.16;

        // Freeze the current position (the opening animation may still be running), then transition from it.
        const from = getComputedStyle(panel);
        const fromShade = shade ? getComputedStyle(shade).opacity : '1';
        panel.style.transform = from.transform === 'none' ? '' : from.transform;
        panel.style.opacity = from.opacity;
        panel.style.animation = 'none';
        if (shade) { shade.style.opacity = fromShade; shade.style.animation = 'none'; }
        void panel.offsetHeight; // commit the frozen frame

        panel.style.transition = onPhone
            ? `transform ${d}s ${speed > 400 ? EASE_SHEET : EASE_CLOSE}`
            : `transform ${d}s ease-in, opacity ${d}s ease-in`;
        panel.style.transform = onPhone ? 'translate3d(0, 100%, 0)' : side ? 'translate3d(calc(100% + 1rem), 0, 0)' : 'translate3d(0, 8px, 0) scale(0.97)';
        if (!onPhone && !side) panel.style.opacity = '0';
        if (shade) { shade.style.transition = `opacity ${d}s ease-out`; shade.style.opacity = '0'; }

        const onEnd = (e) => { if (e.target === panel && e.propertyName === 'transform') finish(); };
        panel.addEventListener('transitionend', onEnd);
        setTimeout(finish, d * 1000 + 120);
    };

    const requestClose = (velocity = 0) => {
        if (!dismissible || leavingRef.current) return;
        leave(() => {
            closeRef.current?.();
            // A parent that keeps it open after all (or a route that doesn't change) gets it back.
            setTimeout(() => { if (openRef.current && !presentRef.current) setPresent(true); }, 400);
        }, velocity);
    };
    const requestCloseRef = useRef(requestClose);
    requestCloseRef.current = requestClose;

    // The parent opens or closes it.
    useEffect(() => {
        if (open) {
            leavingRef.current = false;
            setLeaving(false);
            // Opened again later (it was closed, not swapped): the slide starts now.
            if (!presentRef.current) slideStartRef.current = performance.now();
            setPresent(true);
        } else if (presentRef.current) {
            leave(null);
        }
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!present) return undefined;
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
    }, [present, dismissible]);

    // Swipe down from anywhere to close (phones).
    const shown = present && !leaving;
    useEffect(() => {
        const panel = panelRef.current;
        const shade = shadeRef.current;
        if (!phone || !shown || !dismissible || !panel) return undefined;
        let g = null; // the current gesture
        let height = 1;

        const place = (off, transition = 'none') => {
            panel.style.animation = 'none';
            panel.style.transition = transition;
            panel.style.transform = off ? `translate3d(0, ${off}px, 0)` : '';
            if (shade) {
                shade.style.animation = 'none';
                shade.style.transition = transition === 'none' ? 'none' : `opacity ${SNAP_BACK_S}s ease-out`;
                shade.style.opacity = String(1 - Math.min(1, Math.max(0, off) / height));
            }
        };

        const onStart = (e) => {
            if (e.touches.length !== 1) { g = null; return; }
            const t = e.touches[0];
            g = {
                x: t.clientX, y: t.clientY, base: 0, off: 0, mode: e.target.closest?.(NO_DRAG) ? 'off' : null,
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
                height = panel.offsetHeight || viewportHeight();
            }
            // Scrolled back up to the top mid-swipe: carry on as a drag.
            if (g.mode === 'scroll' && atTop && t.clientY > g.lastY && e.cancelable) {
                g.mode = 'drag';
                g.base = t.clientY;
                height = panel.offsetHeight || viewportHeight();
            }
            if (g.mode === 'drag') {
                if (e.cancelable) e.preventDefault();
                const dt = e.timeStamp - g.lastT;
                if (dt > 0) g.v = 0.7 * ((t.clientY - g.lastY) / dt) * 1000 + 0.3 * g.v;
                // Pulled above where it rests: a little give, then it stops.
                const raw = t.clientY - g.base;
                g.off = raw >= 0 ? raw : Math.max(-24, raw * 0.15);
                place(g.off);
            }
            g.lastY = t.clientY;
            g.lastT = e.timeStamp;
        };
        const onEnd = () => {
            if (!g) return;
            const { mode, v, off } = g;
            g = null;
            if (mode !== 'drag') return;
            const threshold = Math.min(140, height * 0.25);
            if ((off > threshold && v > -300) || (v > 650 && off > 12)) requestCloseRef.current(v);
            else place(0, `transform ${SNAP_BACK_S}s ${EASE_SHEET}`);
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
    }, [phone, shown, dismissible]);

    const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', '2xl': 'max-w-5xl' };

    if (typeof document === 'undefined' || !present) return null;

    return createPortal(
        <div
            style={zIndex ? { zIndex } : undefined}
            className={cn('fixed inset-0 z-[400] flex', phone ? 'items-end' : side ? 'justify-end p-3' : 'items-center justify-center p-6', leaving && 'pointer-events-none')}
        >
            <div
                ref={shadeRef}
                onClick={() => requestClose()}
                className="absolute inset-0 bg-black/45 will-change-[opacity] motion-safe:animate-shade-in dark:bg-black/75"
            />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={typeof title === 'string' ? title : undefined}
                className={cn(
                    'relative isolate flex w-full flex-col overflow-hidden border-black/[0.08] bg-[#f7f7f3] text-gray-900 shadow-2xl dark:border-white/[0.1] dark:bg-[#0b0d12] dark:text-white',
                    // Its own GPU layer, so moving it never repaints what is inside.
                    'will-change-transform [backface-visibility:hidden]',
                    phone ? 'motion-safe:animate-sheet-up' : side ? 'motion-safe:animate-panel-in' : 'motion-safe:animate-dialog-in',
                            phone
                                ? cn('rounded-t-[1.75rem] border-t', size === 'full' ? 'h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)]' : 'max-h-[92dvh]')
                                : cn(side ? 'h-full' : 'max-h-[88dvh]', 'rounded-[2rem] border shadow-[0_40px_120px_-30px_rgba(0,0,0,0.6)]', side ? 'max-w-[27rem]' : widths[width] || widths.md),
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
                                className="absolute right-3 top-3 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-black/75"
                            >
                                <X size={18} />
                            </button>
                        )}
                        {!bleed && (header || title || dismissible) && (
                            <div className={cn('relative flex shrink-0 items-start justify-between gap-4 px-5 pb-3', phone ? 'pt-1' : 'px-7 pt-6')}>
                                {header ? <div className="min-w-0 flex-1">{header}</div> : (
                                    <div className="min-w-0">
                                        {title && <h2 className="font-heading text-[20px] font-extrabold tracking-[-0.02em]">{title}</h2>}
                                        {subtitle && <p className="mt-0.5 text-[13px] text-gray-600 dark:text-zinc-400">{subtitle}</p>}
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
                        <div className={cn('relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1 [-webkit-overflow-scrolling:touch]', !phone && 'px-7 pb-7', bodyClassName)}>
                            {children}
                        </div>
                        {footer ? (
                            // A solid bar: a live blur on a moving sheet is re-drawn every frame and stutters.
                            <div data-sheet-footer="" className={cn('relative shrink-0 border-t border-black/[0.06] bg-[#f7f7f3] px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 dark:border-white/[0.08] dark:bg-[#0b0d12]', !phone && 'px-7 pb-5')}>
                                {footer}
                            </div>
                        ) : phone && <div className="h-[env(safe-area-inset-bottom)] shrink-0" />}
            </div>
        </div>,
        document.body
    );
};

export default Sheet;
