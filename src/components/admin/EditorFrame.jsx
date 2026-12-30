import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import Eye from 'lucide-react/dist/esm/icons/eye';
import RefreshCw from 'lucide-react/dist/esm/icons/refresh-cw';
import Sheet from './Sheet';
import { Button } from './ui';
import { useAccent } from './theme';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { cn } from '../../lib/utils';

/*
 * The one layout for the big editors (invoice, proposal, contract, event,
 * campaign):
 *   top     back, name and save state, extra actions, the green main button
 *   left    the sections (pills under the top bar below xl)
 *   middle  one section at a time
 *   right   the live preview (a sheet below lg)
 *   bottom  a running figure, previous and next
 * It only draws. Each editor keeps its own data, checks and saving.
 */

const LINE = 'border-black/[0.06] dark:border-white/[0.06]';

const StepNumber = ({ n, active }) => (
    <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums', active ? 'bg-white/25 dark:bg-black/15' : 'bg-black/5 dark:bg-white/10')}>{n}</span>
);
const Alert = () => <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" role="img" aria-label="Needs attention" />;

const MainButton = ({ primary, className }) => (
    <Button variant="primary" onClick={primary.onClick} disabled={primary.disabled} className={cn('px-3.5 sm:px-4', className)}>
        {primary.busy ? <RefreshCw size={15} className="animate-spin" /> : primary.icon ? <primary.icon size={15} /> : null}
        <span className="sm:hidden">{primary.shortLabel || primary.label}</span>
        <span className="hidden sm:inline">{primary.label}</span>
    </Button>
);

/** One section of an editor that keeps every section mounted (so uploads and drafts survive a switch). */
export const StepPanel = ({ id, step, children }) => (
    <div id={id} data-step={id} hidden={id !== step} className="space-y-5">{children}</div>
);

/** Open the section holding a field, then bring the field into view. */
export const revealField = (elementId, onStep) => {
    const el = document.getElementById(elementId);
    const panel = el?.closest('[data-step]');
    if (panel) onStep(panel.dataset.step);
    // After the section has been shown.
    setTimeout(() => document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
};

/**
 * steps: [{ id, label, desc, icon, count, alert }]. Leave out for a read-only record.
 * primary: { label, shortLabel, icon, onClick, disabled, busy, inFooter }.
 * summary: { label, value, onClick } in the bottom bar.
 * overlay: cover the admin shell (for editors opened inside a page that has one).
 */
const EditorFrame = ({
    title, subtitle, badge, status, statusError, onBack, backLabel, backBusy,
    actions, primary,
    steps, step, onStep, navLabel = 'Sections', banner, contentRef, children,
    summary, footerActions,
    preview, previewExpanded, previewOpen, onPreviewOpen, previewSubtitle, previewFooter, previewClassName,
    overlay, className,
}) => {
    const a = useAccent();
    const pillsRef = useRef(null);
    useBodyScrollLock(Boolean(overlay));

    useEffect(() => {
        const nav = pillsRef.current;
        const pill = nav?.querySelector('[aria-current="step"]');
        if (nav && pill) nav.scrollTo({ left: pill.offsetLeft - nav.clientWidth / 2 + pill.clientWidth / 2, behavior: 'smooth' });
    }, [step]);

    const list = steps || [];
    const index = Math.max(0, list.findIndex(s => s.id === step));
    const current = list[index];
    const prev = list[index - 1];
    const next = list[index + 1];

    const frame = (
        <div className={cn('flex h-dvh flex-col overflow-hidden bg-[#f6f7f9] font-heading text-gray-900 dark:bg-[#07080b] dark:text-white', overlay && 'fixed inset-0 z-[60]', className)}>
            <header className={cn('relative z-40 shrink-0 border-b bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:bg-[#07080b]/90', LINE)}>
                <div className="flex h-16 items-center gap-1.5 px-2 sm:gap-2 sm:px-4">
                    <button type="button" onClick={onBack} disabled={backBusy} aria-label={backLabel} className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-gray-600 hover:bg-black/5 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-white/10">
                        {backBusy ? <RefreshCw size={16} className="animate-spin" /> : <ArrowLeft size={18} />}
                    </button>
                    <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-2">
                            <h1 className="truncate text-[15px] font-bold leading-tight">
                                {title}{subtitle ? <span className="font-medium text-gray-500"> · {subtitle}</span> : null}
                            </h1>
                            {badge && <span className="hidden shrink-0 sm:inline-flex">{badge}</span>}
                        </div>
                        {status && <div className={cn('truncate text-[12px] font-medium', statusError ? 'text-red-500' : 'text-gray-500')}>{status}</div>}
                    </div>
                    {actions}
                    {preview && (
                        <Button variant="secondary" onClick={() => onPreviewOpen(true)} className="w-11 px-0 sm:w-auto sm:px-4 lg:hidden" aria-label="Preview">
                            <Eye size={15} /> <span className="hidden sm:inline">Preview</span>
                        </Button>
                    )}
                    {primary && <MainButton primary={primary} />}
                </div>
                {list.length > 0 && (
                    <nav ref={pillsRef} aria-label={navLabel} className="relative flex gap-1 overflow-x-auto px-2 pb-2 [scrollbar-width:none] sm:px-4 xl:hidden [&::-webkit-scrollbar]:hidden">
                        {list.map((s, i) => {
                            const active = s.id === current?.id;
                            return (
                                <button key={s.id} type="button" onClick={() => onStep(s.id)} aria-current={active ? 'step' : undefined}
                                    className={cn('flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold transition-colors',
                                        active ? a.solid : 'text-gray-600 hover:bg-black/5 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white')}>
                                    <StepNumber n={i + 1} active={active} />
                                    {s.label}{s.count ? ` · ${s.count}` : ''}
                                    {s.alert && !active && <Alert />}
                                </button>
                            );
                        })}
                    </nav>
                )}
            </header>

            <main className="flex min-h-0 flex-1 overflow-hidden">
                {list.length > 0 && (
                    <nav aria-label={navLabel} className={cn('hidden w-60 shrink-0 flex-col gap-1 overflow-y-auto border-r p-3', LINE, !previewExpanded && 'xl:flex')}>
                        {list.map((s, i) => {
                            const active = s.id === current?.id;
                            return (
                                <button key={s.id} type="button" onClick={() => onStep(s.id)} aria-current={active ? 'step' : undefined}
                                    className={cn('flex w-full shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                                        active ? cn(a.soft, 'text-gray-900 dark:text-white') : 'text-gray-600 hover:bg-black/[0.04] dark:text-zinc-400 dark:hover:bg-white/[0.04]')}>
                                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', active ? a.chip : 'bg-black/[0.04] dark:bg-white/[0.06]')}><s.icon size={15} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[13px] font-bold">{s.label}{s.count ? ` · ${s.count}` : ''}</span>
                                        <span className="block text-[11px] tabular-nums text-gray-500">Step {i + 1}</span>
                                    </span>
                                    {s.alert && <Alert />}
                                </button>
                            );
                        })}
                    </nav>
                )}

                <section className={cn('flex min-w-0 flex-1 flex-col', previewExpanded && 'lg:hidden')}>
                    <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                        <div className="mx-auto w-full max-w-3xl px-4 pb-10 pt-6 sm:px-6">
                            {banner}
                            {current && (
                                <div className="mb-5 flex items-start gap-3">
                                    <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl', a.chip)}><current.icon size={20} /></span>
                                    <div className="min-w-0">
                                        <h2 className="text-[22px] font-extrabold leading-tight tracking-tight">{current.label}</h2>
                                        <p className="text-[13px] text-gray-500">{current.desc}</p>
                                    </div>
                                </div>
                            )}
                            {children}
                        </div>
                    </div>

                    {list.length > 0 && (
                        <div className={cn('shrink-0 border-t bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:bg-[#07080b]/95', LINE)}>
                            <div className="mx-auto flex h-16 max-w-3xl items-center gap-2 px-3 sm:px-6">
                                {summary ? React.createElement(summary.onClick ? 'button' : 'div', {
                                    className: 'min-w-0 flex-1 text-left',
                                    ...(summary.onClick ? { type: 'button', onClick: summary.onClick } : {}),
                                }, (
                                    <>
                                        <span className="block truncate text-[11px] text-gray-500">{summary.label}</span>
                                        <span className={cn('block font-extrabold tabular-nums', summary.text ? 'line-clamp-2 text-[13px] leading-tight' : 'truncate text-[16px]')}>{summary.value}</span>
                                    </>
                                )) : <div className="flex-1" />}
                                {footerActions}
                                <Button variant="secondary" onClick={() => onStep(prev.id)} disabled={!prev} className="w-11 px-0" aria-label={prev ? `Previous: ${prev.label}` : 'Previous section'}><ChevronLeft size={17} /></Button>
                                {next ? (
                                    <Button variant="secondary" onClick={() => onStep(next.id)}>
                                        <span>Next<span className="hidden sm:inline">: {next.label}</span></span> <ChevronRight size={17} />
                                    </Button>
                                ) : primary && primary.inFooter !== false ? <MainButton primary={primary} /> : null}
                            </div>
                        </div>
                    )}
                </section>

                {preview && (
                    <aside aria-label="Preview" className={cn('hidden min-w-0 flex-col overflow-hidden lg:flex', previewExpanded ? 'flex-1' : cn('w-[420px] shrink-0 border-l 2xl:w-[560px]', LINE))}>
                        {preview}
                    </aside>
                )}
            </main>

            {preview && (
                <Sheet open={Boolean(previewOpen)} onClose={() => onPreviewOpen(false)} size="xl" title="Preview" subtitle={previewSubtitle || undefined} bodyClassName="flex flex-col p-0" footer={previewFooter}>
                    <div className={cn('flex h-[66dvh] flex-1 flex-col', previewClassName)}>{preview}</div>
                </Sheet>
            )}
        </div>
    );
    return overlay ? createPortal(frame, document.body) : frame;
};

/** The preview column of an editor whose preview is a card, not paper. */
export const CardPreview = ({ caption, children }) => (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
        <div className="mx-auto w-full max-w-sm space-y-3">
            <p className="text-[12px] font-bold text-gray-500">{caption}</p>
            {children}
        </div>
    </div>
);

export default EditorFrame;
