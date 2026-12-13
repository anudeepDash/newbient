import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import X from 'lucide-react/dist/esm/icons/x';
import Download from 'lucide-react/dist/esm/icons/download';
import Share2 from 'lucide-react/dist/esm/icons/share-2';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import LoaderCircle from 'lucide-react/dist/esm/icons/loader-circle';
import { cn } from '../../../lib/utils';
import { useBodyScrollLock } from '../../../hooks/useBodyScrollLock';
import { useT } from '../../../i18n';
import { isSizedMedia, sizedImage, MEDIA_MAX_WIDTH } from '../../../lib/image';

/*
 * A full-screen viewer for the pictures on a deliverable (the story creative to
 * post, or the creator's own screenshot). Always black, whatever the app theme,
 * so the picture is judged on its own.
 *
 * Swipe (or the arrows / arrow keys) to move between pictures, double-tap to
 * zoom. Download saves the full-size picture; Share hands it to the phone's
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

const ROUND = 'flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';
const ACTION = 'flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60 sm:flex-none sm:px-7';

const PictureViewer = ({ pictures, start = 0, onClose, fileName = 'newbi-picture' }) => {
    const t = useT();
    const count = pictures.length;
    const [index, setIndex] = useState(Math.min(Math.max(start, 0), count - 1));
    const [zoomed, setZoomed] = useState(false);
    const [busy, setBusy] = useState('');
    const [note, setNote] = useState('');
    const strip = useRef(null);
    const closeBtn = useRef(null);
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';

    useBodyScrollLock(true);

    const nameOf = useCallback((i) => (count > 1 ? `${fileName}-${i + 1}` : fileName), [count, fileName]);
    const url = pictures[index];

    // Start on the picture that was tapped.
    useLayoutEffect(() => {
        const el = strip.current;
        if (el) el.scrollLeft = el.clientWidth * index;
        closeBtn.current?.focus();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Have the file ready before Download or Share is tapped.
    useEffect(() => { fileFor(url, nameOf(index)).catch(() => {}); }, [url, index, nameOf]);

    const go = useCallback((to) => {
        const el = strip.current;
        if (!el || to < 0 || to >= count) return;
        el.scrollTo({ left: el.clientWidth * to, behavior: 'smooth' });
    }, [count]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
            else if (e.key === 'ArrowRight') go(index + 1);
            else if (e.key === 'ArrowLeft') go(index - 1);
        };
        // Capture, so a sheet underneath doesn't close on the same Escape.
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
    }, [go, index, onClose]);

    const onScroll = () => {
        const el = strip.current;
        if (!el || !el.clientWidth) return;
        const at = Math.round(el.scrollLeft / el.clientWidth);
        if (at !== index && at >= 0 && at < count) { setIndex(at); setZoomed(false); setNote(''); }
    };

    const download = async () => {
        if (busy) return;
        setBusy('download');
        setNote('');
        try {
            saveFile(await fileFor(url, nameOf(index)));
            setNote(t('Saved to your downloads.'));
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
        } catch (err) {
            if (err?.name !== 'AbortError') setNote(t('Couldn’t share the picture. Download it instead.'));
        } finally { setBusy(''); }
    };

    return createPortal(
        <div role="dialog" aria-modal="true" aria-label={t('Picture viewer')} className="fixed inset-0 z-[1000] flex flex-col bg-black text-white" style={{ colorScheme: 'dark' }}>
            <div className="flex items-center justify-between gap-3 px-3 pb-2" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
                <span className="min-w-11 pl-2 font-mono text-[13px] font-bold tabular-nums text-white/80" aria-live="polite">
                    {count > 1 ? `${index + 1} / ${count}` : ''}
                </span>
                <button ref={closeBtn} type="button" onClick={onClose} aria-label={t('Close')} className={ROUND}><X size={20} /></button>
            </div>

            <div className="relative min-h-0 flex-1">
                <div
                    ref={strip}
                    onScroll={onScroll}
                    className={cn('flex h-full w-full snap-x snap-mandatory overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', zoomed ? 'overflow-x-hidden' : 'overflow-x-auto')}
                >
                    {pictures.map((src, i) => {
                        const big = zoomed && i === index;
                        return (
                            <div
                                key={`${src}-${i}`}
                                onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
                                className={cn('h-full w-full shrink-0 snap-center', big ? 'overflow-auto' : 'flex items-center justify-center overflow-hidden px-2')}
                            >
                                <img
                                    src={sizedImage(src, 1600)}
                                    alt={t('Picture {n}', { n: i + 1 })}
                                    draggable={false}
                                    loading={Math.abs(i - index) <= 1 ? 'eager' : 'lazy'}
                                    onDoubleClick={() => { if (i === index) setZoomed(z => !z); }}
                                    className={cn('select-none', big ? 'w-[220%] max-w-none cursor-zoom-out sm:w-[160%]' : 'max-h-full max-w-full cursor-zoom-in rounded-lg object-contain')}
                                />
                            </div>
                        );
                    })}
                </div>
                {count > 1 && !zoomed && (
                    <>
                        {index > 0 && (
                            <button type="button" onClick={() => go(index - 1)} aria-label={t('Previous picture')} className={cn(ROUND, 'absolute left-3 top-1/2 hidden -translate-y-1/2 sm:flex')}><ChevronLeft size={22} /></button>
                        )}
                        {index < count - 1 && (
                            <button type="button" onClick={() => go(index + 1)} aria-label={t('Next picture')} className={cn(ROUND, 'absolute right-3 top-1/2 hidden -translate-y-1/2 sm:flex')}><ChevronRight size={22} /></button>
                        )}
                    </>
                )}
            </div>

            <div className="px-4 pt-3" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
                <p className="mb-2 min-h-[18px] text-center text-[13px] text-white/75" aria-live="polite">{note}</p>
                <div className="mx-auto flex max-w-md items-center justify-center gap-3">
                    <button type="button" onClick={download} disabled={Boolean(busy)} className={cn(ACTION, canShare ? 'bg-white/12 text-white ring-1 ring-inset ring-white/25 hover:bg-white/20' : 'bg-white text-black hover:bg-white/90')}>
                        {busy === 'download' ? <LoaderCircle size={18} className="animate-spin" /> : <Download size={18} />} {t('Download')}
                    </button>
                    {canShare && (
                        <button type="button" onClick={share} disabled={Boolean(busy)} className={cn(ACTION, 'bg-white text-black hover:bg-white/90')}>
                            {busy === 'share' ? <LoaderCircle size={18} className="animate-spin" /> : <Share2 size={18} />} {t('Share')}
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default PictureViewer;
