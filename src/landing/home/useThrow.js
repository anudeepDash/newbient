import { useCallback, useEffect, useRef } from 'react';

/*
 * Lets a sticker be picked up, dragged and thrown. It flies on with the speed it
 * was let go at, then springs home. Up and down swipes on a phone still scroll
 * the page (touch-action: pan-y). A press that doesn't move stays a click.
 * With reduced motion it can be dragged, and simply goes back.
 */
export default function useThrow() {
    const ref = useRef(null);
    const state = useRef({ x: 0, y: 0, vx: 0, vy: 0, held: false, moved: false, frame: 0 });

    const paint = () => {
        const s = state.current;
        if (ref.current) ref.current.style.translate = s.x || s.y ? `${s.x.toFixed(1)}px ${s.y.toFixed(1)}px` : '';
    };
    const spring = useCallback(() => {
        const s = state.current;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { s.x = 0; s.y = 0; paint(); return; }
        let last = performance.now();
        const tick = (now) => {
            const dt = Math.min(0.032, (now - last) / 1000);
            last = now;
            s.vx += (-170 * s.x - 11 * s.vx) * dt;
            s.vy += (-170 * s.y - 11 * s.vy) * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            if (Math.hypot(s.x, s.y) < 0.4 && Math.hypot(s.vx, s.vy) < 6) { s.x = 0; s.y = 0; paint(); return; }
            paint();
            s.frame = requestAnimationFrame(tick);
        };
        s.frame = requestAnimationFrame(tick);
    }, []);
    useEffect(() => { const s = state.current; return () => cancelAnimationFrame(s.frame); }, []);

    const onPointerDown = (e) => {
        if (e.button) return;
        const s = state.current;
        cancelAnimationFrame(s.frame);
        Object.assign(s, { held: true, moved: false, px: e.clientX - s.x, py: e.clientY - s.y, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, at: e.timeStamp, vx: 0, vy: 0 });
    };
    const onPointerMove = (e) => {
        const s = state.current;
        if (!s.held) return;
        if (!s.moved) {
            if (Math.hypot(e.clientX - s.sx, e.clientY - s.sy) < 7) return;
            s.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
        }
        const dt = Math.max(8, e.timeStamp - s.at) / 1000;
        s.vx = 0.6 * s.vx + 0.4 * ((e.clientX - s.lx) / dt);
        s.vy = 0.6 * s.vy + 0.4 * ((e.clientY - s.ly) / dt);
        Object.assign(s, { x: e.clientX - s.px, y: e.clientY - s.py, lx: e.clientX, ly: e.clientY, at: e.timeStamp });
        paint();
    };
    const release = () => {
        const s = state.current;
        if (!s.held) return;
        s.held = false;
        if (s.x || s.y) spring();
    };
    // The click that ends a drag is not a pick.
    const onClickCapture = (e) => {
        if (state.current.moved) { e.preventDefault(); e.stopPropagation(); state.current.moved = false; }
    };
    return { ref, onPointerDown, onPointerMove, onPointerUp: release, onPointerCancel: release, onClickCapture };
}
