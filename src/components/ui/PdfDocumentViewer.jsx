import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { cn } from '../../lib/utils';
import ZoomIn from 'lucide-react/dist/esm/icons/zoom-in';
import ZoomOut from 'lucide-react/dist/esm/icons/zoom-out';
import Maximize2 from 'lucide-react/dist/esm/icons/maximize-2';
import Minimize2 from 'lucide-react/dist/esm/icons/minimize-2';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import LayoutGrid from 'lucide-react/dist/esm/icons/layout-grid';
import AlertTriangle from 'lucide-react/dist/esm/icons/alert-triangle';
import Download from 'lucide-react/dist/esm/icons/download';
import Printer from 'lucide-react/dist/esm/icons/printer';
import Expand from 'lucide-react/dist/esm/icons/expand';
import X from 'lucide-react/dist/esm/icons/x';

// Set up PDF.js worker
if (typeof window !== 'undefined') {
    try {
        pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker || `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
    } catch (e) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
    }
}

// A blank sheet with the outline of a page on it, shown until the real page is drawn.
// The same sheet covers the download and the first draw, so nothing jumps in between.
const PageSkeleton = () => (
    <div className="absolute inset-0 overflow-hidden bg-white" aria-hidden="true">
        <div className="flex flex-col gap-[3.2%] px-[9%] pt-[10%]" style={{ height: '100%' }}>
            <div className="h-[3.4%] w-[58%] rounded-md bg-black/[0.09]" />
            <div className="h-[1.3%] w-[34%] rounded-full bg-black/[0.05]" />
            <div className="h-[26%] w-full rounded-xl bg-black/[0.045]" />
            {[['w-full', 'w-[94%]', 'w-[71%]'], ['w-[97%]', 'w-full', 'w-[88%]', 'w-[46%]']].map((lines, i) => (
                <div key={i} className="flex flex-col gap-2.5 sm:gap-3.5">
                    {lines.map((w, j) => <div key={j} className={cn('h-2 rounded-full bg-black/[0.055] sm:h-2.5', w)} />)}
                </div>
            ))}
        </div>
        <div className="page-sheen absolute inset-0" />
    </div>
);

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3;
const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +z.toFixed(2)));

// The ancestor that scrolls the document up and down, or null when the window does.
const verticalScroller = (el) => {
    let curr = el?.parentElement;
    while (curr && curr !== document.body && curr !== document.documentElement) {
        const { overflowY } = window.getComputedStyle(curr);
        if ((overflowY === 'auto' || overflowY === 'scroll') && curr.scrollHeight > curr.clientHeight + 4) return curr;
        curr = curr.parentElement;
    }
    return null;
};

const megabytes = (bytes) => (bytes / (1024 * 1024)).toFixed(1);

// Subcomponent: Individual PDF Page Canvas
const SinglePdfPage = React.memo(function SinglePdfPage({
    pdfDoc,
    pageNumber,
    zoom,
    containerWidth,
    onVisible,
    totalPages,
    theme,
    onFirstPageRendered
}) {
    const canvasRef = useRef(null);
    const containerRef = useRef(null);
    const renderTaskRef = useRef(null);
    const [pageDimensions, setPageDimensions] = useState({ width: 794, height: 1123, aspectRatio: 1123 / 794 });
    const [isRendered, setIsRendered] = useState(false);
    const [isVisible, setIsVisible] = useState(false);
    // The page is drawn as a picture, so the PDF's own links are laid over it as real links,
    // in percent of the page so they follow the zoom.
    const [links, setLinks] = useState([]);

    // Track visibility to render pages when approaching viewport
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const renderObserver = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (entry.isIntersecting) {
                    setIsVisible(true);
                }
            },
            { rootMargin: '600px 0px 600px 0px', threshold: 0.01 }
        );

        renderObserver.observe(el);
        return () => renderObserver.disconnect();
    }, []);

    // Track active page currently in the center focus area of the viewport
    useEffect(() => {
        const el = containerRef.current;
        if (!el || !onVisible) return;

        const activeObserver = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (entry.isIntersecting) {
                    onVisible(pageNumber);
                }
            },
            { rootMargin: '-30% 0px -30% 0px', threshold: 0 }
        );

        activeObserver.observe(el);
        return () => activeObserver.disconnect();
    }, [pageNumber, onVisible]);

    // Initial page dimension probe
    useEffect(() => {
        let isMounted = true;
        if (!pdfDoc) return;

        pdfDoc.getPage(pageNumber).then((page) => {
            if (!isMounted) return;
            const viewport = page.getViewport({ scale: 1 });
            setPageDimensions({
                width: viewport.width,
                height: viewport.height,
                aspectRatio: viewport.height / viewport.width
            });
            page.getAnnotations({ intent: 'display' }).then((annots) => {
                if (!isMounted) return;
                setLinks(annots
                    .filter(a => a.subtype === 'Link' && /^(https?:|mailto:|tel:)/i.test(a.url || ''))
                    .map((a) => {
                        // Two corners (this pdf.js has no convertToViewportRectangle).
                        const [x1, y1] = viewport.convertToViewportPoint(a.rect[0], a.rect[1]);
                        const [x2, y2] = viewport.convertToViewportPoint(a.rect[2], a.rect[3]);
                        return {
                            url: a.url,
                            left: (Math.min(x1, x2) / viewport.width) * 100,
                            top: (Math.min(y1, y2) / viewport.height) * 100,
                            width: (Math.abs(x2 - x1) / viewport.width) * 100,
                            height: (Math.abs(y2 - y1) / viewport.height) * 100,
                        };
                    }));
            }).catch((err) => console.warn(`Could not read the links on page ${pageNumber}:`, err));
        }).catch(err => {
            console.warn(`Error probing page ${pageNumber}:`, err);
        });

        return () => {
            isMounted = false;
        };
    }, [pdfDoc, pageNumber]);

    // Render page canvas when visible or zoom changes
    useEffect(() => {
        if (!pdfDoc || !isVisible || !canvasRef.current) return;

        let isCancelled = false;

        const renderPage = async () => {
            try {
                if (renderTaskRef.current) {
                    try {
                        renderTaskRef.current.cancel();
                    } catch (e) {
                        // ignore cancel error
                    }
                }

                const page = await pdfDoc.getPage(pageNumber);
                if (isCancelled) return;

                const baseViewport = page.getViewport({ scale: 1 });
                // Target width: default A4 is 794px, scaled by zoom
                const targetWidth = Math.min(containerWidth || 794, 794) * zoom;
                const scale = targetWidth / baseViewport.width;
                // Crisp on retina, within what a browser will hold (phones run out of canvas memory first)
                const maxPixels = (containerWidth || 794) < 600 ? 6e6 : 16e6;
                const area = targetWidth * targetWidth * (baseViewport.height / baseViewport.width);
                const dpr = Math.min(window.devicePixelRatio || 1.5, 2.5, Math.sqrt(maxPixels / area));

                const viewport = page.getViewport({ scale: scale * dpr });
                const canvas = canvasRef.current;
                if (!canvas || isCancelled) return;

                // Drawn off-screen first, so the old picture stays up (stretched) while zooming
                const buffer = document.createElement('canvas');
                buffer.width = Math.floor(viewport.width);
                buffer.height = Math.floor(viewport.height);
                const context = buffer.getContext('2d', { alpha: false });

                const renderContext = {
                    canvasContext: context,
                    viewport: viewport,
                    intent: 'display'
                };

                const task = page.render(renderContext);
                renderTaskRef.current = task;
                await task.promise;

                if (!isCancelled) {
                    canvas.width = buffer.width;
                    canvas.height = buffer.height;
                    canvas.getContext('2d', { alpha: false }).drawImage(buffer, 0, 0);
                }
                buffer.width = 0; // hand the memory back now
                buffer.height = 0;

                if (!isCancelled) {
                    setIsRendered(true);
                    if (pageNumber === 1 && onFirstPageRendered && canvasRef.current) {
                        try {
                            const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.85);
                            onFirstPageRendered(dataUrl);
                        } catch (e) {
                            // ignore cross-origin canvas security errors
                        }
                    }
                }
            } catch (err) {
                if (err?.name !== 'RenderingCancelledException') {
                    console.error(`Page ${pageNumber} render error:`, err);
                }
            }
        };

        renderPage();

        return () => {
            isCancelled = true;
            if (renderTaskRef.current) {
                try {
                    renderTaskRef.current.cancel();
                } catch (e) {
                    // ignore
                }
            }
        };
    }, [pdfDoc, pageNumber, isVisible, zoom, containerWidth]);

    const targetWidth = Math.min(containerWidth || 794, 794) * zoom;
    const targetHeight = targetWidth * pageDimensions.aspectRatio;

    return (
        <div
            id={`pdf-page-${pageNumber}`}
            ref={containerRef}
            className="group relative flex flex-col items-center mb-4 sm:mb-8"
            style={{ width: `${targetWidth}px` }}
        >
            {/* White Paper Canvas Card */}
            <div 
                className="relative bg-white text-black rounded-[2px] shadow-[0_20px_60px_rgba(0,0,0,0.12)] dark:shadow-[0_30px_90px_rgba(0,0,0,0.55)] border border-black/5 dark:border-white/10 overflow-hidden"
                style={{ width: `${targetWidth}px`, minHeight: `${targetHeight}px` }}
            >
                {/* Canvas element */}
                <canvas 
                    ref={canvasRef} 
                    className={cn(
                        "block w-full h-auto transition-opacity duration-300",
                        isRendered ? "opacity-100" : "opacity-0"
                    )}
                />

                {isRendered && links.map((link, i) => (
                    <a
                        key={i}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${link.url}`}
                        title={link.url}
                        className="absolute z-[1] rounded-[2px] transition-colors hover:bg-sky-500/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
                        style={{ left: `${link.left}%`, top: `${link.top}%`, width: `${link.width}%`, height: `${link.height}%` }}
                    />
                ))}

                {!isRendered && <PageSkeleton />}
            </div>
        </div>
    );
});

// Main PdfDocumentViewer
export default function PdfDocumentViewer({
    pdfUrl,
    documentData = {},
    theme = { primary: '#39FF14', text: 'text-neon-green', bg: 'bg-neon-green' },
    onDownload,
    onPrint,
    onFirstPageRendered
}) {
    const [pdfDoc, setPdfDoc] = useState(null);
    const [numPages, setNumPages] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [zoom, setZoom] = useState(1);
    const [isLoading, setIsLoading] = useState(true);
    const [progress, setProgress] = useState({ loaded: 0, total: 0 });
    const [error, setError] = useState(null);
    const [showThumbnails, setShowThumbnails] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [containerWidth, setContainerWidth] = useState(794);
    const containerRef = useRef(null);
    const [hudCenter, setHudCenter] = useState(null);

    // Responsive container measurement
    useEffect(() => {
        const updateWidth = () => {
            if (containerRef.current) {
                const available = containerRef.current.clientWidth - 48; // padding
                setContainerWidth(Math.min(available, 794));
            } else if (typeof window !== 'undefined') {
                const available = window.innerWidth - (window.innerWidth >= 1024 ? 460 : 48);
                setContainerWidth(Math.min(available, 794));
            }
        };

        updateWidth();
        window.addEventListener('resize', updateWidth);
        return () => window.removeEventListener('resize', updateWidth);
    }, []);

    // Load PDF Document
    useEffect(() => {
        let isMounted = true;
        if (!pdfUrl) {
            setIsLoading(false);
            return;
        }

        setIsLoading(true);
        setError(null);
        setProgress({ loaded: 0, total: 0 });

        const loadingTask = pdfjsLib.getDocument({
            url: pdfUrl,
            cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/cmaps/',
            cMapPacked: true,
            enableXfa: true,
        });

        loadingTask.onProgress = ({ loaded, total }) => {
            // The size is missing when the server doesn't send it.
            if (!isMounted || !(total > 0)) return;
            setProgress(prev => ({ loaded: Math.max(prev.loaded, Math.min(loaded, total)), total }));
        };

        loadingTask.promise
            .then((doc) => {
                if (!isMounted) return;
                setPdfDoc(doc);
                setNumPages(doc.numPages);
                setIsLoading(false);
            })
            .catch((err) => {
                if (!isMounted) return;
                console.error("PDF.js loading error:", err);
                setError(err.message || "Failed to parse document");
                setIsLoading(false);
            });

        return () => {
            isMounted = false;
            try {
                loadingTask.destroy();
            } catch (e) {
                // ignore
            }
        };
    }, [pdfUrl]);

    // Zooming keeps one point of a page still: the middle of the screen for the buttons,
    // the spot between the fingers for a pinch.
    const scrollerRef = useRef(null);
    const stackRef = useRef(null);
    const anchorRef = useRef(null);
    const zoomRef = useRef(zoom);
    zoomRef.current = zoom;

    const anchorAt = useCallback((x, y) => {
        const pages = [...(stackRef.current?.children || [])];
        const el = pages.find(p => p.getBoundingClientRect().bottom >= y) || pages[pages.length - 1];
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        return { el, fx: (x - rect.left) / rect.width, fy: (y - rect.top) / rect.height, x, y };
    }, []);

    const settleAnchor = useCallback(() => {
        const anchor = anchorRef.current;
        anchorRef.current = null;
        if (!anchor || !scrollerRef.current) return;
        const rect = anchor.el.getBoundingClientRect();
        scrollerRef.current.scrollLeft += rect.left + anchor.fx * rect.width - anchor.x;
        const top = rect.top + anchor.fy * rect.height - anchor.y;
        (verticalScroller(anchor.el) || window).scrollBy({ top, behavior: 'instant' });
    }, []);

    useLayoutEffect(settleAnchor, [zoom, settleAnchor]);

    const zoomTo = useCallback((next) => {
        const z = clampZoom(next);
        if (z === zoomRef.current) return;
        const box = scrollerRef.current?.getBoundingClientRect();
        if (box) anchorRef.current = anchorAt(box.left + box.width / 2, window.innerHeight / 2);
        setZoom(z);
    }, [anchorAt]);

    const handleZoomIn = () => zoomTo(zoom + 0.2);
    const handleZoomOut = () => zoomTo(zoom - 0.2);
    const handleResetZoom = () => zoomTo(1);

    // Pinch: the pages scale under the fingers, then redraw sharp when they lift
    useEffect(() => {
        const scroller = scrollerRef.current;
        const stack = stackRef.current;
        if (!scroller || !stack) return;
        let pinch = null;

        const read = (touches) => {
            const [a, b] = touches;
            return {
                x: (a.clientX + b.clientX) / 2,
                y: (a.clientY + b.clientY) / 2,
                gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
            };
        };
        const start = (e) => {
            if (e.touches.length !== 2) return;
            e.preventDefault();
            const at = read(e.touches);
            const rect = stack.getBoundingClientRect();
            pinch = { ...at, scale: 1, lastX: at.x, lastY: at.y, anchor: anchorAt(at.x, at.y) };
            stack.style.transformOrigin = `${at.x - rect.left}px ${at.y - rect.top}px`;
            stack.style.willChange = 'transform';
        };
        const move = (e) => {
            if (!pinch || e.touches.length < 2) return;
            e.preventDefault();
            const at = read(e.touches);
            pinch.scale = clampZoom(zoomRef.current * (at.gap / pinch.gap)) / zoomRef.current;
            pinch.lastX = at.x;
            pinch.lastY = at.y;
            stack.style.transform = `translate(${at.x - pinch.x}px, ${at.y - pinch.y}px) scale(${pinch.scale})`;
        };
        const end = (e) => {
            if (!pinch || e.touches.length >= 2) return;
            const { anchor, scale, lastX, lastY } = pinch;
            pinch = null;
            stack.style.transform = '';
            stack.style.transformOrigin = '';
            stack.style.willChange = '';
            if (!anchor) return;
            anchorRef.current = { ...anchor, x: lastX, y: lastY };
            const next = clampZoom(zoomRef.current * scale);
            if (next === zoomRef.current) settleAnchor();
            else setZoom(next);
        };

        scroller.addEventListener('touchstart', start, { passive: false });
        scroller.addEventListener('touchmove', move, { passive: false });
        scroller.addEventListener('touchend', end);
        scroller.addEventListener('touchcancel', end);
        return () => {
            scroller.removeEventListener('touchstart', start);
            scroller.removeEventListener('touchmove', move);
            scroller.removeEventListener('touchend', end);
            scroller.removeEventListener('touchcancel', end);
        };
    }, [pdfDoc, isLoading, anchorAt, settleAnchor]);

    const isProgrammaticScrollRef = useRef(false);
    const scrollTimeoutRef = useRef(null);

    useEffect(() => {
        return () => {
            if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
        };
    }, []);

    const handlePageVisible = useCallback((pageNum) => {
        if (isProgrammaticScrollRef.current) return;
        setCurrentPage(pageNum);
    }, []);

    // Jump to page reliably across mobile (window scroll) and desktop (main scroll)
    const scrollToPage = useCallback((pageNum) => {
        setCurrentPage(pageNum);
        isProgrammaticScrollRef.current = true;
        if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => {
            isProgrammaticScrollRef.current = false;
        }, 800);

        const el = document.getElementById(`pdf-page-${pageNum}`);
        if (!el) return;

        const scrollParent = verticalScroller(el);

        if (scrollParent) {
            // Container with scrollbar (e.g. desktop <main>)
            const parentRect = scrollParent.getBoundingClientRect();
            const elRect = el.getBoundingClientRect();
            const targetTop = scrollParent.scrollTop + (elRect.top - parentRect.top) - 16;
            scrollParent.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
        } else {
            // Mobile viewport where window/body is the scrolling element
            const elRect = el.getBoundingClientRect();
            const currentY = window.pageYOffset || document.documentElement.scrollTop;
            const targetTop = currentY + elRect.top - (window.innerWidth >= 1024 ? 80 : 72); // clear the sticky top bar
            window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
        }
    }, []);

    const handlePrevPage = useCallback((e) => {
        e?.stopPropagation?.();
        e?.preventDefault?.();
        if (currentPage > 1) {
            scrollToPage(currentPage - 1);
        }
    }, [currentPage, scrollToPage]);

    const handleNextPage = useCallback((e) => {
        e?.stopPropagation?.();
        e?.preventDefault?.();
        if (currentPage < numPages) {
            scrollToPage(currentPage + 1);
        }
    }, [currentPage, numPages, scrollToPage]);

    // Fullscreen toggle
    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            containerRef.current?.requestFullscreen?.();
            setIsFullscreen(true);
        } else {
            document.exitFullscreen?.();
            setIsFullscreen(false);
        }
    };

    useEffect(() => {
        const handleFsChange = () => {
            setIsFullscreen(Boolean(document.fullscreenElement));
        };
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, []);

    // Calculate and track the exact horizontal center of the PDF document
    const updateHudPosition = useCallback(() => {
        if (isFullscreen) {
            setHudCenter(window.innerWidth / 2);
            return;
        }

        if (containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            if (rect.width > 0) {
                setHudCenter(rect.left + rect.width / 2);
            }
        }
    }, [isFullscreen]);

    useEffect(() => {
        updateHudPosition();
        const rafId = requestAnimationFrame(updateHudPosition);

        const handleResizeOrScroll = () => {
            updateHudPosition();
        };

        window.addEventListener('resize', handleResizeOrScroll);

        const scrollParent = containerRef.current?.closest('main') || window;
        scrollParent.addEventListener('scroll', handleResizeOrScroll, { passive: true });

        let ro = null;
        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
            ro = new ResizeObserver(() => {
                updateHudPosition();
            });
            ro.observe(containerRef.current);
        }

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('resize', handleResizeOrScroll);
            scrollParent.removeEventListener('scroll', handleResizeOrScroll);
            if (ro) ro.disconnect();
        };
    }, [updateHudPosition, zoom, numPages]);

    // Error State Fallback
    if (error) {
        return (
            <div className="w-full max-w-2xl mx-auto p-12 bg-white dark:bg-zinc-900 rounded-3xl border border-red-500/20 shadow-2xl flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500 mb-6">
                    <AlertTriangle size={32} />
                </div>
                <h3 className="text-xl font-black uppercase tracking-tight text-gray-900 dark:text-white mb-2">
                    Direct PDF Rendering Issue
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 max-w-md">
                    We could not render the pages directly inline with the high-resolution engine. You can open the document directly or download it.
                </p>
                <div className="flex items-center gap-3">
                    <a
                        href={pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-6 py-3 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white border border-black/10 dark:border-white/10 text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-gray-100 dark:hover:bg-zinc-700 transition-all flex items-center gap-2"
                    >
                        Open in New Tab
                    </a>
                    {onDownload && (
                        <button
                            onClick={onDownload}
                            className="px-6 py-3 bg-neon-green text-black text-[10px] font-black uppercase tracking-widest rounded-xl hover:opacity-90 transition-all flex items-center gap-2 shadow-lg shadow-neon-green/20"
                        >
                            <Download size={14} /> Download File
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div ref={containerRef} className="w-full relative flex flex-col items-center">
            {/* Loading: the sheet the first page will land on, and how much has arrived,
                in the spot where the page controls appear next */}
            {isLoading && (
                <>
                    <div
                        className="relative mb-4 max-w-full overflow-hidden rounded-[2px] border border-black/5 bg-white shadow-[0_20px_60px_rgba(0,0,0,0.12)] dark:border-white/10 dark:shadow-[0_30px_90px_rgba(0,0,0,0.55)] sm:mb-8"
                        style={{ width: `${containerWidth}px`, aspectRatio: '794 / 1123' }}
                    >
                        <PageSkeleton />
                    </div>
                    <div
                        role="status"
                        style={{ left: hudCenter != null ? `${hudCenter}px` : '50%' }}
                        className="fixed bottom-[calc(var(--doc-dock,0px)+0.75rem)] z-30 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full border border-white/15 bg-zinc-950/85 px-4 py-2.5 text-white shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-2xl md:bottom-[calc(var(--doc-dock,0px)+1.5rem)]"
                    >
                        <span className="text-[13px] font-semibold">Opening</span>
                        <span className="relative h-1 w-24 overflow-hidden rounded-full bg-white/15 sm:w-32" aria-hidden="true">
                            <span
                                className={cn('absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out', !progress.total && 'animate-pulse')}
                                style={{ width: progress.total ? `${Math.max(4, (progress.loaded / progress.total) * 100)}%` : '35%', backgroundColor: theme.primary || '#39FF14' }}
                            />
                        </span>
                        {progress.total > 0 && (
                            <span className="text-[12px] tabular-nums text-zinc-400" aria-hidden="true">
                                {megabytes(progress.loaded)} / {megabytes(progress.total)} MB
                            </span>
                        )}
                    </div>
                </>
            )}

            {/* Document Pages Stack */}
            {!isLoading && pdfDoc && (
                <div ref={scrollerRef} className="relative z-10 -mx-3 w-[calc(100%+1.5rem)] touch-pan-x touch-pan-y overflow-x-auto overflow-y-hidden [scrollbar-width:none] sm:mx-0 sm:w-full [&::-webkit-scrollbar]:hidden">
                <div ref={stackRef} className="flex w-max min-w-full flex-col items-center gap-4">
                    {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
                        <SinglePdfPage
                            key={pageNum}
                            pdfDoc={pdfDoc}
                            pageNumber={pageNum}
                            zoom={zoom}
                            containerWidth={containerWidth}
                            totalPages={numPages}
                            onVisible={handlePageVisible}
                            theme={theme}
                            onFirstPageRendered={onFirstPageRendered}
                        />
                    ))}
                </div>
                </div>
            )}

            {/* Mobile Sleek Floating Bottom Control Pill (< md) */}
            {!isLoading && pdfDoc && (
                <div className="md:hidden fixed bottom-[calc(var(--doc-dock,0px)+0.75rem)] inset-x-0 flex justify-center z-40 px-4 pointer-events-none select-none">
                    <div className="pointer-events-auto bg-zinc-950/85 dark:bg-black/90 backdrop-blur-2xl border border-white/15 text-white shadow-[0_12px_36px_rgba(0,0,0,0.6)] rounded-full px-2 py-1 flex items-center gap-1">
                        {/* Prev Page Button */}
                        <button
                            type="button"
                            onClick={handlePrevPage}
                            disabled={currentPage <= 1}
                            className="p-2.5 rounded-full text-gray-300 hover:text-white hover:bg-white/10 active:scale-95 disabled:opacity-20 disabled:hover:bg-transparent transition-all"
                            title="Previous Page"
                        >
                            <ChevronLeft size={16} />
                        </button>

                        {/* Interactive Page Scrubber & Trigger */}
                        <button
                            onClick={() => setShowThumbnails(!showThumbnails)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 active:scale-95 border border-white/10 transition-all"
                            title="Browse all pages"
                        >
                            <span className="text-xs font-mono font-bold tracking-tight">
                                {currentPage} <span className="opacity-40 font-normal">/</span> {numPages}
                            </span>
                            <LayoutGrid size={11} className={cn("ml-0.5", theme.text)} />
                        </button>

                        {/* Next Page Button */}
                        <button
                            type="button"
                            onClick={handleNextPage}
                            disabled={currentPage >= numPages}
                            className="p-2.5 rounded-full text-gray-300 hover:text-white hover:bg-white/10 active:scale-95 disabled:opacity-20 disabled:hover:bg-transparent transition-all"
                            title="Next Page"
                        >
                            <ChevronRight size={16} />
                        </button>

                        <span className="h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

                        <button
                            type="button"
                            onClick={handleZoomOut}
                            disabled={zoom <= MIN_ZOOM}
                            className="p-2.5 rounded-full text-gray-300 hover:text-white hover:bg-white/10 active:scale-95 disabled:opacity-20 disabled:hover:bg-transparent transition-all"
                            aria-label="Zoom out"
                        >
                            <ZoomOut size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={handleResetZoom}
                            className="min-w-[2.75rem] py-2 text-center text-xs font-mono font-bold tabular-nums active:scale-95 transition-all"
                            aria-label="Reset zoom"
                        >
                            {Math.round(zoom * 100)}%
                        </button>
                        <button
                            type="button"
                            onClick={handleZoomIn}
                            disabled={zoom >= MAX_ZOOM}
                            className="p-2.5 rounded-full text-gray-300 hover:text-white hover:bg-white/10 active:scale-95 disabled:opacity-20 disabled:hover:bg-transparent transition-all"
                            aria-label="Zoom in"
                        >
                            <ZoomIn size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* Mobile Slide-Up Thumbnails Sheet (< md) */}
            {showThumbnails && (
                <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
                    <div 
                        onClick={() => setShowThumbnails(false)} 
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in"
                    />
                    <div className="relative bg-zinc-950/95 border-t border-white/15 rounded-t-3xl max-h-[75vh] flex flex-col p-5 shadow-2xl z-10 animate-in slide-in-from-bottom duration-200">
                        <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                            <div className="flex items-center gap-2">
                                <LayoutGrid size={16} className={cn(theme.text)} />
                                <h4 className="text-xs font-black uppercase tracking-wider text-white">All Pages ({numPages})</h4>
                            </div>
                            <button
                                onClick={() => setShowThumbnails(false)}
                                className="p-1.5 text-gray-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        
                        <div className="grid grid-cols-3 gap-3 overflow-y-auto max-h-[50vh] custom-scrollbar p-1 pb-4">
                            {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
                                <button
                                    key={pageNum}
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        scrollToPage(pageNum);
                                        setShowThumbnails(false);
                                    }}
                                    className={cn(
                                        "h-24 w-full rounded-2xl border flex flex-col items-center justify-center gap-1.5 p-2 transition-all active:scale-95 select-none relative",
                                        currentPage === pageNum
                                            ? "bg-neon-green/15 border-neon-green text-white shadow-lg shadow-neon-green/10 ring-1 ring-neon-green"
                                            : "bg-white/[0.04] border-white/10 text-gray-400 hover:bg-white/[0.08] hover:text-white"
                                    )}
                                >
                                    <span className={cn(
                                        "w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0",
                                        currentPage === pageNum ? "bg-neon-green text-black shadow-sm" : "bg-white/10 text-gray-200"
                                    )}>
                                        {pageNum}
                                    </span>
                                    <span className="text-[11px] font-bold tracking-tight text-white/90">
                                        Page {pageNum}
                                    </span>
                                    {currentPage === pageNum && (
                                        <span className="text-[8px] font-black uppercase tracking-widest text-neon-green">
                                            Current
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Desktop Floating Glassmorphic Viewer Controls HUD (md+) */}
            {!isLoading && pdfDoc && (
                <div 
                    style={{ left: hudCenter != null ? `${hudCenter}px` : undefined }}
                    className={cn(
                        "hidden md:block fixed bottom-[calc(var(--doc-dock,0px)+1.5rem)] z-30 transition-[bottom,opacity] duration-200 -translate-x-1/2",
                        isFullscreen 
                            ? "left-1/2" 
                            : "left-1/2"
                    )}
                >
                    <div className="bg-zinc-950/80 dark:bg-black/85 backdrop-blur-2xl border border-white/15 text-white shadow-[0_20px_50px_rgba(0,0,0,0.55)] rounded-full px-4 py-2 flex items-center gap-2 select-none">
                        
                        {/* Page Navigation */}
                        <div className="flex items-center gap-1 border-r border-white/10 pr-2">
                            <button
                                type="button"
                                onClick={handlePrevPage}
                                disabled={currentPage <= 1}
                                className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                                title="Previous Page"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <span className="text-[10px] font-mono font-bold tracking-wider px-2">
                                {currentPage} <span className="opacity-40">/</span> {numPages}
                            </span>
                            <button
                                type="button"
                                onClick={handleNextPage}
                                disabled={currentPage >= numPages}
                                className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                                title="Next Page"
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>

                        {/* Zoom Controls */}
                        <div className="flex items-center gap-1 border-r border-white/10 pr-2">
                            <button
                                onClick={handleZoomOut}
                                disabled={zoom <= MIN_ZOOM}
                                className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                                title="Zoom Out"
                            >
                                <ZoomOut size={16} />
                            </button>
                            <button
                                onClick={handleResetZoom}
                                className="text-[10px] font-mono font-bold tracking-wider px-2 py-0.5 rounded-md hover:bg-white/10 transition-colors"
                                title="Reset Zoom (100%)"
                            >
                                {Math.round(zoom * 100)}%
                            </button>
                            <button
                                onClick={handleZoomIn}
                                disabled={zoom >= MAX_ZOOM}
                                className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                                title="Zoom In"
                            >
                                <ZoomIn size={16} />
                            </button>
                        </div>

                        {/* Thumbnail Drawer Toggle */}
                        <button
                            onClick={() => setShowThumbnails(!showThumbnails)}
                            className={cn(
                                "p-1.5 rounded-full transition-colors flex items-center gap-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider",
                                showThumbnails 
                                    ? "bg-neon-green/20 text-neon-green border border-neon-green/30" 
                                    : "hover:bg-white/10 text-gray-300"
                            )}
                            title="Thumbnails"
                        >
                            <LayoutGrid size={14} />
                            <span className="hidden sm:inline">Pages</span>
                        </button>

                        {/* Fullscreen Toggle */}
                        <button
                            onClick={toggleFullscreen}
                            className="p-1.5 rounded-full hover:bg-white/10 text-gray-300 transition-colors"
                            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                        >
                            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                        </button>

                        {/* Download Shortcut */}
                        {onDownload && (
                            <button
                                onClick={onDownload}
                                className="p-1.5 rounded-full hover:bg-white/10 text-gray-300 transition-colors ml-1"
                                title="Download Document"
                            >
                                <Download size={15} />
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Slide-out Thumbnails Drawer (md+) */}
            {showThumbnails && (
                <div className="hidden md:flex fixed inset-y-0 right-0 z-50 w-72 bg-zinc-950/90 backdrop-blur-2xl border-l border-white/10 shadow-2xl p-6 flex-col transition-all duration-300 animate-in slide-in-from-right">
                    <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
                        <div className="flex items-center gap-2">
                            <LayoutGrid size={16} className="text-neon-green" />
                            <h4 className="text-xs font-black uppercase tracking-wider text-white">All Pages ({numPages})</h4>
                        </div>
                        <button
                            onClick={() => setShowThumbnails(false)}
                            className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
                        >
                            <X size={16} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-4 custom-scrollbar pr-1">
                        {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
                            <button
                                key={pageNum}
                                onClick={() => {
                                    scrollToPage(pageNum);
                                    setShowThumbnails(false);
                                }}
                                className={cn(
                                    "w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition-all group",
                                    currentPage === pageNum
                                        ? "bg-neon-green/10 border-neon-green/40 text-white shadow-lg shadow-neon-green/10"
                                        : "bg-white/[0.03] border-white/5 text-gray-400 hover:bg-white/[0.06] hover:text-white"
                                )}
                            >
                                <div className="flex items-center gap-3">
                                    <span className={cn(
                                        "w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-mono font-bold",
                                        currentPage === pageNum ? "bg-neon-green text-black" : "bg-white/10 text-gray-400"
                                    )}>
                                        {pageNum}
                                    </span>
                                    <span className="text-[11px] font-medium tracking-wide">
                                        Page {pageNum}
                                    </span>
                                </div>
                                {currentPage === pageNum && (
                                    <span className="text-[9px] font-black uppercase tracking-widest text-neon-green">
                                        Active
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
