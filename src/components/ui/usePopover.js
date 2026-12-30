import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isPhone } from './GlassSheet';

/*
 * Where a glass panel goes and when it closes: under its field, or above when
 * there's no room; a sheet from the bottom on phones (unless sheet is false).
 * Shared by the date picker and the suggestion field.
 */
export const usePopover = ({ width, height, sheet = true }) => {
    const [open, setOpen] = useState(false);
    const [phone, setPhone] = useState(false);
    const [pos, setPos] = useState(null);
    const anchorRef = useRef(null);
    const panelRef = useRef(null);

    const place = useCallback(() => {
        const r = anchorRef.current?.getBoundingClientRect();
        if (!r) return;
        const w = Math.min(width || r.width, window.innerWidth - 16);
        const below = window.innerHeight - r.bottom;
        // Its real height once it's on screen, the estimate before that.
        const tall = panelRef.current?.scrollHeight || height;
        const up = below < tall + 12 && r.top > below;
        const room = (up ? r.top : below) - 16;
        // Taller than either side: it covers its field rather than being cut off.
        const over = tall > room;
        setPos({
            position: 'fixed', width: w,
            left: Math.min(Math.max(8, r.left), window.innerWidth - w - 8),
            ...(over ? { top: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - tall - 10)) } : up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
            maxHeight: over ? window.innerHeight - 16 : room,
        });
    }, [width, height]);

    const show = () => { setPhone(sheet && isPhone()); place(); setOpen(true); };
    const close = useCallback(() => setOpen(false), []);

    useLayoutEffect(() => { if (open) place(); }, [open, place]);
    // Placed again with its real height as soon as it's drawn.
    const drawn = open && Boolean(pos);
    useLayoutEffect(() => { if (drawn && !phone) place(); }, [drawn, phone, place]);
    useEffect(() => {
        if (!open) return undefined;
        const outside = (e) => !anchorRef.current?.contains(e.target) && !panelRef.current?.contains(e.target);
        const onDown = (e) => { if (!phone && outside(e)) setOpen(false); };
        const onScroll = (e) => { if (!phone && !panelRef.current?.contains(e.target)) place(); };
        // Capture and stop, so Escape closes this and not the sheet it sits in.
        const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false); anchorRef.current?.focus?.({ preventScroll: true }); } };
        const before = document.body.style.overflow;
        if (phone) document.body.style.overflow = 'hidden';
        document.addEventListener('mousedown', onDown);
        document.addEventListener('touchstart', onDown, { passive: true });
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', place);
        window.addEventListener('scroll', onScroll, true);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('touchstart', onDown);
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', onScroll, true);
            if (phone) document.body.style.overflow = before;
        };
    }, [open, phone, place]);

    return { open, phone, pos, anchorRef, panelRef, show, close };
};
