import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../../../lib/utils';

/*
 * What students see, drawn by the app's own components in a page 375 wide. It's a frame,
 * so the phone layout is the real one however wide the admin's window is.
 *
 * parts(root) → [{ id, el }]: which bit of the page each block of the form fills in. A tap
 * on one calls onPart(id); when `part` changes the page scrolls there and marks it.
 */
const W = 375;
const H = 740;
const BLANK = '<!doctype html><html><head><style>html{scrollbar-width:none}::-webkit-scrollbar{display:none}</style></head><body></body></html>';

const Phone = ({ children, parts, part, onPart, footer }) => {
    const box = useRef(null);
    const frame = useRef(null);
    const root = useRef(null);
    const [doc, setDoc] = useState(null);
    const [scale, setScale] = useState(1);

    useEffect(() => {
        const fit = new ResizeObserver(([e]) => setScale(Math.min(1, e.contentRect.width / (W + 20), e.contentRect.height / (H + 20))));
        fit.observe(box.current);
        return () => fit.disconnect();
    }, []);

    // The same styles and theme as this page, kept in step (each page's styles load when it's opened).
    useEffect(() => {
        if (!doc) return undefined;
        const copies = new Map();
        const styles = () => document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach(el => {
            if (copies.has(el)) return;
            const copy = doc.importNode(el, true);
            copies.set(el, copy);
            doc.head.appendChild(copy);
        });
        const theme = () => { doc.documentElement.className = `${document.documentElement.className.replace('admin-route', '')} app-route`; };
        styles(); theme();
        const seen = new MutationObserver(styles);
        const themed = new MutationObserver(theme);
        seen.observe(document.head, { childList: true });
        themed.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        return () => { seen.disconnect(); themed.disconnect(); };
    }, [doc]);

    useEffect(() => {
        const el = part && root.current && parts(root.current).find(p => p.id === part)?.el;
        if (!el) return;
        const page = doc.scrollingElement;
        const top = el.getBoundingClientRect().top + page.scrollTop;
        page.scrollTo({ top: Math.max(0, top - 90), behavior: 'smooth' });
        el.animate?.([{ boxShadow: '0 0 0 6px rgba(16,185,129,0.55)' }, { boxShadow: '0 0 0 6px rgba(16,185,129,0)' }], { duration: 900, easing: 'ease-out' });
        // Only when the block being filled in changes, not on every letter.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [part, doc]);

    const tap = (e) => {
        e.preventDefault(); e.stopPropagation();
        const hit = parts(root.current).filter(p => p.el?.contains(e.target)).pop();
        if (hit) onPart(hit.id);
    };
    return (
        <div ref={box} className="flex min-h-0 flex-1 items-center justify-center">
            <div style={{ width: (W + 20) * scale, height: (H + 20) * scale }}>
                <div className="origin-top-left overflow-hidden rounded-[2.75rem] bg-gray-950 p-2.5 shadow-xl ring-1 ring-white/15" style={{ width: W + 20, height: H + 20, transform: `scale(${scale})` }}>
                    <iframe ref={frame} title="What students see" srcDoc={BLANK} onLoad={() => setDoc(frame.current.contentDocument)} className="block rounded-[2.2rem] bg-white dark:bg-[#0b0d12]" style={{ width: W, height: H }} />
                    {doc && createPortal(
                        <div ref={root} onClickCapture={tap} className={cn('flex min-h-screen cursor-pointer flex-col bg-[#f7f7f3] text-gray-950 dark:bg-[#0b0d12] dark:text-white', '[&_section]:rounded-xl [&_section]:outline-offset-8 [&_section]:outline-emerald-500 hover:[&_section:hover]:outline-dashed hover:[&_section:hover]:outline-2')}>
                            {children}
                            {footer && <div className="sticky bottom-0 mt-auto border-t border-black/[0.06] bg-[#f7f7f3] px-5 py-4 dark:border-white/[0.08] dark:bg-[#0b0d12]">{footer}</div>}
                        </div>, doc.body)}
                </div>
            </div>
        </div>
    );
};

export default Phone;
