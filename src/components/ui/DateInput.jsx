import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CalendarDays from '../../icons/calendar-days';
import Clock from '../../icons/clock';
import ChevronLeft from '../../icons/chevron-left';
import ChevronRight from '../../icons/chevron-right';
import ChevronDown from '../../icons/chevron-down';
import { cn } from '../../lib/utils';
import GlassSheet from './GlassSheet';
import { usePopover } from './usePopover';
import {
    MONTHS, addDays, addMonths, dayKey, inRange, keyOf, monthGrid, parseDay, parseTime, readDay, readTime, showDay, showValue, timeKey,
} from '../../lib/dateInput';

/*
 * Drop-in replacement for <input type="date | time | datetime-local">, whose
 * calendar is the browser's own and can't be styled. Same values, min, max and
 * onChange(event) with event.target.value. Click a day, use the arrow keys, or
 * just type ("8 jan", "7:30 pm"). Phones get a glass sheet from the bottom.
 * `picked` styles the chosen day (Newbi green; the admin passes its accent).
 */
const WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const HINT = { date: 'Type a date, like 8 Jan', time: 'Type a time, like 7:30 pm' };
const navBtn = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-black/[0.06] hover:text-gray-900 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white';

/* A box to type into. It applies on Enter or on leaving it, and says so when it can't be read. */
const TypeBox = React.forwardRef(({ kind, onValue }, ref) => {
    const [text, setText] = useState('');
    const [bad, setBad] = useState(false);
    const apply = (done) => {
        if (!text.trim()) return;
        const value = kind === 'date' ? parseDay(text) : parseTime(text);
        if (value && onValue(value, done)) setText(''); else setBad(true);
    };
    return (
        <input
            ref={ref}
            value={text}
            onChange={(e) => { setText(e.target.value); setBad(false); }}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); apply(true); } }}
            onBlur={() => apply(false)}
            placeholder={HINT[kind]}
            aria-label={HINT[kind]}
            aria-invalid={bad || undefined}
            className={cn('nb-glass-well h-10 w-full rounded-xl px-3 text-[14px] font-medium outline-none placeholder:text-gray-500 focus:border-emerald-500/60 dark:text-white dark:placeholder:text-zinc-400 dark:focus:border-neon-green/50', bad && '!border-red-500/70')}
        />
    );
});
TypeBox.displayName = 'TypeBox';

const Calendar = ({ value, min, max, onPick, picked, big }) => {
    const today = keyOf(new Date());
    const start = readDay(value) ? value.slice(0, 10) : min && min.slice(0, 10) > today ? min.slice(0, 10) : max && max.slice(0, 10) < today ? max.slice(0, 10) : today;
    const [focus, setFocus] = useState(start); // the day the arrow keys are on; its month is the one shown
    const [months, setMonths] = useState(false);
    const gridRef = useRef(null);
    const typeRef = useRef(null);
    const moved = useRef(false);
    const { y, m } = readDay(focus);
    const ok = (key) => inRange(key, min, max);

    // Focus follows the arrow keys. On opening, it's put on the grid by the picker.
    useEffect(() => { if (moved.current) { moved.current = false; gridRef.current?.querySelector(`[data-day="${focus}"]`)?.focus(); } }, [focus]);

    const go = (key) => { moved.current = true; setFocus(key); };
    const onKeyDown = (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (step) { e.preventDefault(); go(addDays(focus, step)); return; }
        if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); go(addMonths(focus, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1))); return; }
        // Starting to type goes to the box.
        if (/^[0-9a-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) typeRef.current?.focus();
    };
    const cell = big ? 'h-12 text-[16px]' : 'h-10 text-[14px]';

    return (
        <div>
            <div className="mb-1 flex items-center gap-1">
                <button type="button" className={navBtn} onClick={() => setFocus(addMonths(focus, months ? -12 : -1))} aria-label={months ? 'Previous year' : 'Previous month'}><ChevronLeft size={16} /></button>
                <button type="button" onClick={() => setMonths(v => !v)} aria-expanded={months} aria-label={`${MONTHS[m]} ${y}. Choose another month`} className="nb-glass-option flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-[15px] font-bold">
                    {months ? y : `${MONTHS[m]} ${y}`} <ChevronDown size={13} className={cn('text-gray-400 transition-transform', months && 'rotate-180')} />
                </button>
                <button type="button" className={navBtn} onClick={() => setFocus(addMonths(focus, months ? 12 : 1))} aria-label={months ? 'Next year' : 'Next month'}><ChevronRight size={16} /></button>
            </div>
            {months ? (
                <div className="grid grid-cols-3 gap-1.5 py-1">
                    {MONTHS.map((name, i) => (
                        <button key={name} type="button" aria-pressed={i === m} onClick={() => { setFocus(addMonths(dayKey(y, i, 1), 0)); setMonths(false); }}
                            className={cn('nb-glass-option rounded-xl font-semibold', big ? 'h-14 text-[16px]' : 'h-12 text-[14px]', i === m && picked)} aria-selected={i === m || undefined}>
                            {name.slice(0, 3)}
                        </button>
                    ))}
                </div>
            ) : (
                <div ref={gridRef} role="grid" aria-label={`${MONTHS[m]} ${y}`} onKeyDown={onKeyDown}>
                    <div className="grid grid-cols-7" role="row">
                        {WEEK.map(w => <span key={w} role="columnheader" className="flex h-8 items-center justify-center text-[12px] font-bold text-gray-500 dark:text-zinc-400">{w}</span>)}
                    </div>
                    <div className="grid grid-cols-7 gap-y-0.5">
                        {monthGrid(y, m).map(({ key, d, inside }) => {
                            const chosen = value && key === value.slice(0, 10);
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    role="gridcell"
                                    data-day={key}
                                    tabIndex={key === focus ? 0 : -1}
                                    disabled={!ok(key)}
                                    aria-selected={chosen || undefined}
                                    aria-current={key === today ? 'date' : undefined}
                                    aria-label={showDay(key)}
                                    onClick={() => onPick(key)}
                                    className={cn(
                                        'nb-glass-option relative mx-auto flex w-full max-w-12 items-center justify-center rounded-full font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 disabled:cursor-not-allowed disabled:opacity-25 dark:focus-visible:ring-neon-green/60',
                                        cell, !inside && 'text-gray-500 dark:text-zinc-400', chosen && cn(picked, 'font-extrabold')
                                    )}
                                >
                                    {d}
                                    {key === today && !chosen && <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-emerald-500 dark:bg-neon-green" />}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
            <div className="mt-2 flex items-center gap-2">
                <TypeBox ref={typeRef} kind="date" onValue={(key, done) => { if (!ok(key)) return false; setFocus(key); onPick(key, !done); return true; }} />
                <button type="button" disabled={!ok(today)} onClick={() => { setFocus(today); onPick(today); }} className="nb-glass-well h-10 shrink-0 rounded-xl px-3.5 text-[13px] font-bold disabled:opacity-40">Today</button>
            </div>
        </div>
    );
};

const Column = ({ label, items, current, near, onPick, picked, big }) => {
    const ref = useRef(null);
    // The chosen one (or a likely one) starts in the middle.
    useEffect(() => { const el = ref.current?.querySelector('[aria-selected="true"], [data-near]'); if (el) ref.current.scrollTop = el.offsetTop - ref.current.clientHeight / 2 + el.clientHeight / 2; }, []);
    const onKeyDown = (e) => {
        const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const all = [...ref.current.querySelectorAll('button:not(:disabled)')];
        all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
    };
    return (
        <div ref={ref} role="listbox" aria-label={label} onKeyDown={onKeyDown} className="relative h-44 flex-1 space-y-0.5 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map(({ value, text, disabled }) => (
                <button key={value} type="button" role="option" aria-selected={value === current} data-near={value === near || undefined} disabled={disabled} onClick={() => onPick(value)}
                    className={cn('nb-glass-option flex w-full items-center justify-center rounded-xl font-semibold tabular-nums disabled:opacity-25', big ? 'h-12 text-[17px]' : 'h-10 text-[14px]', value === current && picked)}>
                    {text}
                </button>
            ))}
        </div>
    );
};

const TimeColumns = ({ value, allowed, onPick, picked, big }) => {
    const now = readTime(value);
    const at = now || { h: 19, min: 0 };
    const pm = at.h >= 12;
    const mins = [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), at.min])].sort((a, b) => a - b);
    const set = (patch) => {
        const next = { h12: at.h % 12, min: at.min, pm, ...patch };
        onPick(timeKey({ h: next.h12 + (next.pm ? 12 : 0), min: next.min }));
    };
    const can = (h, from, to) => allowed(timeKey({ h, min: from }), timeKey({ h, min: to }));
    return (
        <div>
            <div className="flex gap-1.5">
                <Column label="Hour" big={big} picked={picked} near={at.h % 12} current={now ? at.h % 12 : null} onPick={(h12) => set({ h12 })}
                    items={Array.from({ length: 12 }, (_, i) => ({ value: i, text: i || 12, disabled: !can(i + (pm ? 12 : 0), 0, 59) }))} />
                <Column label="Minute" big={big} picked={picked} current={now ? at.min : null} onPick={(min) => set({ min })}
                    items={mins.map(x => ({ value: x, text: String(x).padStart(2, '0'), disabled: !can(at.h, x, x) }))} />
                <Column label="am or pm" big={big} picked={picked} current={now ? pm : null} onPick={(v) => set({ pm: v })}
                    items={[{ value: false, text: 'am' }, { value: true, text: 'pm' }]} />
            </div>
            <div className="mt-2"><TypeBox kind="time" onValue={(t, done) => (allowed(t, t) ? (onPick(t, done), true) : false)} /></div>
        </div>
    );
};

const DateInput = React.forwardRef(({
    type = 'date', value, onChange, min, max, className, disabled, id, name, required, placeholder, picked = 'nb-glass-picked', style, title,
    'aria-label': ariaLabel, onBlur, ...rest
}, outerRef) => {
    const both = type === 'datetime-local';
    const current = String(value ?? '');
    const pop = usePopover({ width: 324, height: type === 'time' ? 290 : both ? 520 : 440 });
    const { open, phone, pos, anchorRef, panelRef, show, close } = pop;
    const passThrough = Object.fromEntries(Object.entries(rest).filter(([k]) => k.startsWith('data-') || k.startsWith('aria-')));
    const [part, setPart] = useState('date'); // for a date and time: which one is showing

    const emit = (next) => {
        if (next === current) return;
        const target = { value: next, name, id, type };
        onChange?.({ target, currentTarget: target, preventDefault() {}, stopPropagation() {} });
    };
    const finish = () => { close(); anchorRef.current?.focus({ preventScroll: true }); };

    // The panel takes the keyboard: the chosen day, or the first thing in it.
    useEffect(() => {
        if (!open || (!phone && !pos)) return;
        const el = panelRef.current?.querySelector(part === 'time' || type === 'time' ? '[aria-selected="true"]' : '[data-day][tabindex="0"]');
        (el || panelRef.current)?.focus?.({ preventScroll: true });
    }, [open, Boolean(pos)]); // eslint-disable-line react-hooks/exhaustive-deps

    const pickDay = (key, stay) => {
        if (!both) { emit(key); if (!stay) finish(); return; }
        let t = readTime(current) ? timeKey(readTime(current)) : '10:00';
        // A limit on the same day moves the time inside it.
        if (min && `${key}T${t}` < min) t = min.slice(11, 16) || t;
        if (max && `${key}T${t}` > max) t = max.slice(11, 16) || t;
        emit(`${key}T${t}`);
        if (!stay) setPart('time');
    };
    const day = readDay(current) ? current.slice(0, 10) : '';
    const pickTime = (t, done) => {
        emit(both ? `${day || (min && min.slice(0, 10)) || keyOf(new Date())}T${t}` : t);
        if (done) finish();
    };
    const timeAllowed = (from, to) => (both ? !day || ((!min || `${day}T${to}` >= min) && (!max || `${day}T${from}` <= max)) : (!min || to >= min) && (!max || from <= max));

    const Icon = type === 'time' ? Clock : CalendarDays;
    const text = showValue(type, current);
    const label = ariaLabel || (type === 'time' ? 'Choose a time' : both ? 'Choose a date and time' : 'Choose a date');
    const tab = (k, name2, shown) => (
        <button type="button" aria-pressed={part === k} onClick={() => setPart(k)} className={cn('h-10 flex-1 rounded-full text-[13px] font-bold transition-colors', part === k ? 'bg-white text-gray-900 shadow-sm dark:bg-white/15 dark:text-white' : 'text-gray-500 dark:text-zinc-400')}>{shown || name2}</button>
    );
    const showTimePart = type === 'time' || (both && part === 'time');

    const body = (
        <div className={phone ? 'px-2' : undefined}>
            {both && <div className="nb-glass-well mb-2 flex gap-1 rounded-full p-1">{tab('date', 'Date', showDay(current))}{tab('time', 'Time', showValue('time', current))}</div>}
            {showTimePart
                ? <TimeColumns key={type} value={current} allowed={timeAllowed} onPick={pickTime} picked={picked} big={phone} />
                : <Calendar value={day} min={min} max={max} onPick={pickDay} picked={picked} big={phone} />}
            <div className="mt-2 flex gap-2">
                {current && !required && <button type="button" onClick={() => { emit(''); finish(); }} className="nb-glass-option h-11 flex-1 rounded-xl text-[14px] font-semibold text-gray-600 dark:text-zinc-300">Clear</button>}
                {(showTimePart || both) && <button type="button" onClick={finish} className="h-11 flex-1 rounded-xl bg-gray-900 text-[14px] font-bold text-white dark:bg-white dark:text-black">Done</button>}
            </div>
        </div>
    );

    return (
        <>
            <button
                {...passThrough}
                ref={(el) => { anchorRef.current = el; if (typeof outerRef === 'function') outerRef(el); else if (outerRef) outerRef.current = el; }}
                type="button"
                id={id}
                title={title}
                style={style}
                disabled={disabled}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={ariaLabel ? `${ariaLabel}${text ? `, ${text}` : ''}` : undefined}
                onClick={() => { if (open) { close(); return; } setPart('date'); show(); }}
                onKeyDown={(e) => { if (!open && e.key === 'ArrowDown') { e.preventDefault(); setPart('date'); show(); } }}
                onBlur={onBlur}
                className={cn('relative flex items-center gap-2 text-left', className || 'h-12 w-full rounded-xl border border-black/10 bg-white px-3.5 text-[15px] font-semibold dark:border-white/10 dark:bg-white/[0.04]', 'cursor-pointer pr-10 disabled:cursor-not-allowed', open && 'border-emerald-500/60 dark:border-neon-green/50')}
            >
                <span className={cn('min-w-0 flex-1 truncate tabular-nums', !text && 'font-medium text-gray-500 dark:text-zinc-400')}>{text || placeholder || (type === 'time' ? 'Pick a time' : 'Pick a date')}</span>
                <Icon size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                {/* So a form still refuses to send without a required date. */}
                {required && <input tabIndex={-1} aria-hidden="true" required value={current} onChange={() => {}} className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0" />}
            </button>
            {open && createPortal(phone ? (
                <GlassSheet onClose={close} title={label} panelRef={panelRef}>{body}</GlassSheet>
            ) : pos && (
                <div ref={panelRef} role="dialog" aria-label={label} tabIndex={-1} style={pos} data-side={pos.bottom !== undefined ? 'top' : 'bottom'}
                    className="nb-glass-menu z-[10001] overflow-y-auto overscroll-contain rounded-[1.35rem] p-3 font-heading outline-none">
                    {body}
                </div>
            ), document.body)}
        </>
    );
});
DateInput.displayName = 'DateInput';

export default DateInput;
