import React, { useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';
import { usePopover } from './usePopover';

/*
 * A text field with suggestions: <input list> with a <datalist>, in the glass
 * style. Anything can still be typed; the list only offers. Takes every <input>
 * prop, plus `options` (strings). onChange gets an event, as from an input.
 */
const MAX = 40;

const SuggestInput = React.forwardRef(({ options = [], value = '', onChange, onKeyDown, onFocus, onBlur, className, name, id, ...rest }, outerRef) => {
    const { open, pos, anchorRef, panelRef, show, close } = usePopover({ height: 240, sheet: false });
    const [active, setActive] = useState(-1);
    const listId = useId();
    const text = String(value ?? '');
    const hits = useMemo(() => {
        const q = text.trim().toLowerCase();
        const all = [...new Set(options.filter(Boolean).map(String))];
        // An exact match is already chosen: offer the others again, as a dropdown would.
        if (!q || all.some(o => o.toLowerCase() === q)) return all.slice(0, MAX);
        return [...all.filter(o => o.toLowerCase().startsWith(q)), ...all.filter(o => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q))].slice(0, MAX);
    }, [options, text]);
    const shown = open && hits.length > 0;

    const pick = (option) => {
        const target = { value: option, name, id };
        onChange?.({ target, currentTarget: target, preventDefault() {}, stopPropagation() {} });
        setActive(-1);
        close();
    };
    const keys = (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) { show(); return; }
            setActive(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % Math.max(1, hits.length));
            return;
        }
        if (shown && active >= 0 && e.key === 'Enter') { e.preventDefault(); pick(hits[active]); return; }
        if (e.key === 'Tab') close();
        onKeyDown?.(e);
    };

    return (
        <>
            <input
                {...rest}
                ref={(el) => { anchorRef.current = el; if (typeof outerRef === 'function') outerRef(el); else if (outerRef) outerRef.current = el; }}
                id={id}
                name={name}
                value={text}
                autoComplete="off"
                role="combobox"
                aria-expanded={shown}
                aria-controls={shown ? listId : undefined}
                aria-autocomplete="list"
                aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
                className={className}
                onChange={(e) => { onChange?.(e); setActive(-1); if (!open) show(); }}
                onFocus={(e) => { onFocus?.(e); show(); }}
                onClick={() => { if (!open) show(); }}
                onBlur={(e) => { onBlur?.(e); close(); }}
                onKeyDown={keys}
            />
            {shown && pos && createPortal(
                <div ref={panelRef} id={listId} role="listbox" style={{ ...pos, maxHeight: Math.min(260, pos.maxHeight) }} data-side={pos.bottom !== undefined ? 'top' : 'bottom'}
                    onMouseDown={(e) => e.preventDefault()}
                    className="nb-glass-menu z-[10001] overflow-y-auto overscroll-contain rounded-[1.1rem] p-1.5 font-heading">
                    {hits.map((option, i) => (
                        <div key={option} id={`${listId}-${i}`} role="option" aria-selected={option === text} data-active={i === active ? 'true' : undefined} onClick={() => pick(option)}
                            className={cn('nb-glass-option flex min-h-11 cursor-pointer select-none items-center rounded-xl px-3 py-2 text-[14px]', option === text ? 'nb-glass-picked font-semibold' : 'text-gray-800 dark:text-zinc-200')}>
                            <span className="min-w-0 truncate">{option}</span>
                        </div>
                    ))}
                </div>,
                document.body
            )}
        </>
    );
});
SuggestInput.displayName = 'SuggestInput';

export default SuggestInput;
