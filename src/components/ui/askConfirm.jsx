import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import TriangleAlert from '../../icons/triangle-alert';
import CircleQuestionMark from '../../icons/circle-question-mark';
import { cn } from '../../lib/utils';

/*
 * window.confirm in the site's own look. Call it from anywhere:
 *
 *   if (!(await askConfirm({ title: 'Delete this?', body: '…', confirmLabel: 'Delete', danger: true }))) return;
 *
 * Resolves to true or false. With `input` ({ label, placeholder, type }) it also asks
 * for a line of text, and resolves to that text instead of true.
 * <ConfirmHost /> is mounted once, in App.jsx.
 */
let ask = null;
export const askConfirm = (options) => {
    const o = typeof options === 'string' ? { title: options } : options;
    if (ask) return ask(o);
    const text = [o.title, o.body].filter(Boolean).join('\n\n');
    return Promise.resolve(o.input ? window.prompt(text) || false : window.confirm(text));
};

export const ConfirmHost = () => {
    const [state, setState] = useState(null);
    const resolver = useRef(null);
    const before = useRef(null);
    const okRef = useRef(null);
    const cancelRef = useRef(null);
    const inputRef = useRef(null);
    const [text, setText] = useState('');

    const answer = (value) => {
        resolver.current?.(value);
        resolver.current = null;
        setState(null);
        before.current?.focus?.({ preventScroll: true });
    };

    useEffect(() => {
        ask = (o) => new Promise((resolve) => {
            resolver.current?.(false); // a second question replaces the first
            resolver.current = resolve;
            before.current = document.activeElement;
            setText(o.input?.value || '');
            setState(o);
        });
        return () => { ask = null; resolver.current?.(false); };
    }, []);

    useEffect(() => {
        if (!state) return undefined;
        // A risky one starts on Cancel, so Enter alone never deletes anything.
        (inputRef.current || (state.danger ? cancelRef.current || okRef.current : okRef.current))?.focus({ preventScroll: true });
        const onKey = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); answer(false); }
            if (e.key === 'Tab') {
                const both = [inputRef.current, cancelRef.current, okRef.current].filter(Boolean);
                e.preventDefault();
                both[(both.indexOf(document.activeElement) + (e.shiftKey ? both.length - 1 : 1)) % both.length]?.focus();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [state]);

    if (!state) return null;
    const Icon = state.icon || (state.danger ? TriangleAlert : CircleQuestionMark);
    return createPortal(
        <div className="fixed inset-0 z-[10010] flex items-end justify-center font-heading sm:items-center sm:p-4">
            <div className="nb-glass-backdrop absolute inset-0" onClick={() => answer(false)} aria-hidden="true" />
            <div role="alertdialog" aria-modal="true" aria-labelledby="nb-ask-title" aria-describedby={state.body ? 'nb-ask-body' : undefined}
                className="nb-glass-menu relative w-full max-w-[420px] rounded-t-[1.75rem] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:rounded-[1.75rem] sm:pb-6">
                <span className={cn('mb-4 flex h-12 w-12 items-center justify-center rounded-2xl', state.danger ? 'bg-red-500/15 text-red-600 dark:text-red-400' : 'nb-glass-picked')}><Icon size={24} /></span>
                <p id="nb-ask-title" className="text-[19px] font-extrabold leading-snug tracking-tight">{state.title}</p>
                {state.body && <p id="nb-ask-body" className="mt-2 select-text break-words text-[14px] leading-relaxed text-gray-600 dark:text-zinc-300">{state.body}</p>}
                {state.input && (
                    <input ref={inputRef} type={state.input.type || 'text'} value={text} onChange={(e) => setText(e.target.value)} placeholder={state.input.placeholder} aria-label={state.input.label || state.title}
                        onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { e.preventDefault(); answer(text.trim()); } }}
                        className="nb-glass-well mt-4 h-12 w-full rounded-xl px-3.5 text-[15px] font-medium outline-none placeholder:text-gray-400 focus:border-emerald-500/60 dark:text-white dark:focus:border-neon-green/50" />
                )}
                <div className="mt-6 flex gap-2">
                    {state.cancelLabel !== null && <button ref={cancelRef} type="button" onClick={() => answer(false)} className="nb-glass-well h-12 flex-1 rounded-full text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60">{state.cancelLabel || 'Cancel'}</button>}
                    <button ref={okRef} type="button" disabled={Boolean(state.input) && !text.trim()} onClick={() => answer(state.input ? text.trim() : true)} className={cn('h-12 flex-1 rounded-full text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-2 disabled:opacity-40 dark:focus-visible:ring-offset-zinc-900', state.danger ? 'bg-red-600 text-white hover:bg-red-500' : 'bg-gray-900 text-white hover:bg-black dark:bg-neon-green dark:text-black')}>{state.confirmLabel || 'Continue'}</button>
                </div>
            </div>
        </div>,
        document.body
    );
};
