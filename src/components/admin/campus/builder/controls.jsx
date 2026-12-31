import React, { useEffect, useRef, useState } from 'react';
import ArrowUp from '../../../../icons/arrow-up';
import Plus from '../../../../icons/plus';
import Upload from '../../../../icons/upload';
import X from '../../../../icons/x';
import ThemedDate from '../../ThemedDate';
import { useImageUpload, imageFromPaste } from '../../content/ContentKit';
import { fieldCls } from '../../uploads/UploadKit';
import { sizedImage } from '../../../../lib/image';
import { cn } from '../../../../lib/utils';

/* Controls for the Campus builders: one tap for the usual answers, typing for the rest. */

const chipCls = (on) => cn('inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-1.5 text-left text-[14px] font-semibold transition-colors',
    on ? 'border-emerald-500/70 bg-neon-green/[0.12] dark:border-neon-green/60' : 'border-black/10 hover:border-black/25 dark:border-white/10 dark:hover:border-white/25');

/* A question over its answer. Not a <label>: many of these hold several buttons. */
export const Ask = ({ label, hint, optional, children, className }) => (
    <div role="group" aria-label={label} className={className}>
        {label && <p className="mb-2 text-[14px] font-semibold">{label}{optional && <span className="font-normal text-gray-500 dark:text-zinc-400"> (optional)</span>}</p>}
        {children}
        {hint && <p className="mt-2 text-[13px] text-gray-500 dark:text-zinc-400">{hint}</p>}
    </div>
);

/* options: [{ value, label, icon, art }]. `many`: value is a list, and each is on or off by itself. */
export const Chips = ({ label, value, onChange, options, many }) => (
    <div role={many ? 'group' : 'radiogroup'} aria-label={label} className="flex flex-wrap gap-2">
        {options.map(o => {
            const on = many ? value.includes(o.value) : value === o.value;
            const pick = () => onChange(!many ? o.value : on ? value.filter(v => v !== o.value) : [...value, o.value]);
            return <button key={o.value} type="button" {...(many ? { 'aria-pressed': on } : { role: 'radio', 'aria-checked': on })} onClick={pick} className={chipCls(on)}>{o.art}{o.icon && <o.icon size={16} className="shrink-0" />}{o.label}</button>;
        })}
    </div>
);

/* The usual amounts, or any other. `none`: a chip for leaving it empty. */
export const Amount = ({ label, value, onChange, choices, none, unit = '' }) => {
    const v = String(value || '');
    const usual = choices.map(String).includes(v);
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Chips label={label} value={v} onChange={onChange} options={[...(none ? [{ value: '', label: none }] : []), ...choices.map(n => ({ value: String(n), label: `${n}${unit}` }))]} />
            <input inputMode="numeric" aria-label={`${label}: another number`} placeholder="Other" value={usual ? '' : v} onChange={e => onChange(e.target.value.replace(/\D/g, ''))} className={cn(fieldCls, 'h-11 w-24', !usual && v && 'border-emerald-500/70 dark:border-neon-green/60')} />
        </div>
    );
};

const iso = (d) => d.toISOString().slice(0, 10);
export const addDays = (day, n) => { if (!day) return ''; const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const addMonths = (day, n) => {
    if (!day) return '';
    const d = new Date(`${day}T00:00:00Z`);
    const date = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
    d.setUTCDate(Math.min(date, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    return iso(d);
};
/* A date, with the usual ones a tap away. choices: [label, date]; one without a date yet is left out. */
export const Day = ({ label, value, onChange, choices = [], min }) => (
    <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-52"><ThemedDate type="date" aria-label={label} min={min} className={cn(fieldCls, 'h-11')} value={value} onChange={e => onChange(e?.target ? e.target.value : e)} /></div>
        {choices.filter(c => c[1]).map(([name, date]) => <button key={name} type="button" aria-pressed={value === date} onClick={() => onChange(date)} className={chipCls(value === date)}>{name}</button>)}
    </div>
);

/* A textarea exactly as tall as what's in it. */
export const Grow = React.forwardRef(({ value, className, ...rest }, outer) => {
    const own = useRef(null);
    useEffect(() => { const el = own.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; } }, [value]);
    return <textarea ref={el => { own.current = el; if (typeof outer === 'function') outer(el); }} rows={1} value={value} className={cn(fieldCls, 'block h-auto min-h-12 resize-none overflow-hidden py-3 font-medium leading-snug', className)} {...rest} />;
});
Grow.displayName = 'Grow';

/* A list written line by line: Enter adds the next, Backspace on an empty one removes it, and a pasted list becomes lines. */
export const Lines = ({ value, onChange, placeholders = [], add, max = 10 }) => {
    const rows = value.length ? value : [''];
    const boxes = useRef([]);
    const [focus, setFocus] = useState(-1);
    useEffect(() => { if (focus >= 0) { boxes.current[focus]?.focus(); setFocus(-1); } }, [focus]);
    const put = (i, text) => onChange(rows.map((r, n) => (n === i ? text : r)));
    const insert = (i, list = ['']) => { onChange([...rows.slice(0, i), ...list, ...rows.slice(i)].slice(0, max)); setFocus(Math.min(max - 1, i + list.length - 1)); };
    const remove = (i) => { onChange(rows.filter((_, n) => n !== i)); setFocus(Math.max(0, i - 1)); };
    const up = (i) => { const next = [...rows]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; onChange(next); setFocus(i - 1); };
    const small = 'flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-black/5 hover:text-gray-900 dark:hover:bg-white/10 dark:hover:text-white';
    return (
        <div>
            <ol className="space-y-2">
                {rows.map((row, i) => (
                    <li key={i} className="group flex items-start gap-2">
                        <span className="mt-2.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neon-green text-[13px] font-black text-black">{i + 1}</span>
                        <Grow
                            ref={el => { boxes.current[i] = el; }} value={row} maxLength={200} aria-label={`Line ${i + 1}`} placeholder={placeholders[i] || ''}
                            onChange={e => put(i, e.target.value.replace(/\n/g, ' '))}
                            onKeyDown={e => {
                                if (e.nativeEvent.isComposing) return;
                                if (e.key === 'Enter') { e.preventDefault(); if (row.trim() && rows.length < max) insert(i + 1); }
                                if (e.key === 'Backspace' && !row && rows.length > 1) { e.preventDefault(); remove(i); }
                            }}
                            onPaste={e => {
                                const list = e.clipboardData.getData('text').split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
                                if (list.length < 2) return;
                                e.preventDefault();
                                if (row.trim()) insert(i + 1, list); else { onChange([...rows.slice(0, i), ...list, ...rows.slice(i + 1)].slice(0, max)); setFocus(Math.min(max, i + list.length) - 1); }
                            }}
                        />
                        {rows.length > 1 && (
                            <span className="flex shrink-0 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
                                <button type="button" className={cn(small, !i && 'invisible')} aria-label={`Move line ${i + 1} up`} onClick={() => up(i)}><ArrowUp size={16} /></button>
                                <button type="button" className={small} aria-label={`Remove line ${i + 1}`} onClick={() => remove(i)}><X size={16} /></button>
                            </span>
                        )}
                    </li>
                ))}
            </ol>
            {rows.length < max && <button type="button" onClick={() => insert(rows.length)} className="mt-2 inline-flex h-11 items-center gap-2 rounded-xl px-2 text-[14px] font-semibold text-gray-600 hover:text-gray-900 dark:text-zinc-300 dark:hover:text-white"><Plus size={16} /> {add}</button>}
        </div>
    );
};

/* Something most won't need: a button until it's wanted, open when it already has something. */
export const Extra = ({ label, open, children }) => {
    const [shown, setShown] = useState(open);
    return shown || open ? children : <button type="button" onClick={() => setShown(true)} className="mr-2 inline-flex h-11 items-center gap-2 rounded-xl px-2 text-[14px] font-semibold text-gray-600 hover:text-gray-900 dark:text-zinc-300 dark:hover:text-white"><Plus size={16} /> {label}</button>;
};

/* A logo as a small square: tap, drop or paste a picture, or paste its link. */
export const LogoPicker = ({ value, onChange }) => {
    const up = useImageUpload(onChange);
    const [typing, setTyping] = useState(false);
    return (
        <div className="flex items-center gap-4" onPaste={e => { const f = imageFromPaste(e); if (f) { e.preventDefault(); up.upload(f); } }}>
            <label onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) up.upload(f); }}
                className={cn('relative flex h-24 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl focus-within:ring-2 focus-within:ring-emerald-500/50', value ? 'bg-white ring-1 ring-black/10' : 'border-2 border-dashed border-black/15 text-gray-500 hover:border-black/30 dark:border-white/20 dark:text-zinc-400 dark:hover:border-white/40')}>
                {up.busy ? <span className="text-[14px] font-bold tabular-nums">{up.percent}%</span> : value ? <img src={sizedImage(value, 320)} alt="Logo" className="h-full w-full object-contain" /> : <Upload size={22} />}
                <input type="file" accept="image/*" aria-label="Upload a logo" disabled={up.busy} className="absolute inset-0 cursor-pointer opacity-0" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) up.upload(f); }} />
            </label>
            <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">Logo</p>
                <p className="text-[13px] text-gray-500 dark:text-zinc-400">Goes on each person’s Newbi ID and certificate</p>
                {typing ? <input autoFocus type="url" inputMode="url" aria-label="Link to the logo" placeholder="https://" className={cn(fieldCls, 'mt-2 h-11')} value={value.startsWith('data:') ? '' : value} onChange={e => { up.reset(); onChange(e.target.value.trim()); }} />
                    : <button type="button" onClick={() => setTyping(true)} className="-ml-1 h-9 px-1 text-[13px] font-semibold underline underline-offset-4">Use a link instead</button>}
                {up.error && <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{up.error}</p>}
            </div>
        </div>
    );
};
