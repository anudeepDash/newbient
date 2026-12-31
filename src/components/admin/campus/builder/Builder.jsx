import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ArrowLeft from '../../../../icons/arrow-left';
import CircleCheck from '../../../../icons/circle-check';
import { Button, SegmentedTabs } from '../../ui';
import { useBodyScrollLock } from '../../../../hooks/useBodyScrollLock';
import { cn } from '../../../../lib/utils';
import { Logo, Problem, useWide } from '../kit';

/*
 * The Campus builders (tasks and programmes): write on the left, and the student's own
 * screen on the right fills in as you go. Tap a part of the phone to edit it.
 */
const Ctx = createContext({});
const LINE = 'border-black/[0.06] dark:border-white/[0.08]';

const Frame = ({ title, status, onBack, buttons, children }) => {
    useBodyScrollLock(true);
    const root = useRef(null);
    useEffect(() => { const before = document.activeElement; root.current?.focus(); return () => before?.focus?.(); }, []);
    return createPortal(
        <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex h-dvh flex-col bg-[#f6f7f9] font-heading text-gray-900 outline-none dark:bg-[#07080b] dark:text-white">
            <header className={cn('flex shrink-0 items-center gap-2 border-b bg-white px-2 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] dark:bg-[#0c0e14] sm:px-4', LINE)}>
                <button type="button" onClick={onBack} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10"><ArrowLeft size={19} /></button>
                <div className="min-w-0 flex-1"><h1 className="truncate text-[16px] font-bold leading-tight">{title}</h1>{status && <p className="truncate text-[13px] text-gray-500 dark:text-zinc-400">{status}</p>}</div>
                {buttons}
            </header>
            {children}
        </div>, document.body);
};

/* The first screen of a new one: pick what's closest, or copy one made before. */
export const Start = ({ title, question, options, past = [], pastTitle, onPick, onCopy, onBack }) => (
    <Frame title={title} onBack={onBack}>
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-4xl px-5 pb-16 pt-8 sm:pt-14">
                <h2 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-[36px]">{question}</h2>
                <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {options.map(o => (
                        <li key={o.id}>
                            <button type="button" onClick={() => onPick(o)} className={cn('flex h-full w-full items-center gap-4 rounded-2xl p-4 text-left text-black transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/50 motion-reduce:transform-none sm:min-h-[176px] sm:flex-col sm:items-start sm:justify-between sm:p-5', o.color)}>
                                <o.icon size={52} variant="sticker" accent="#FFFFFF" className="shrink-0 -rotate-6" />
                                <span><span className="block text-[18px] font-extrabold leading-tight tracking-tight">{o.title}</span><span className="mt-1 block text-[14px] font-medium leading-snug text-black/75">{o.hint}</span></span>
                            </button>
                        </li>
                    ))}
                </ul>
                {past.length > 0 && (
                    <section className="mt-10">
                        <h3 className="text-[17px] font-bold">{pastTitle}</h3>
                        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                            {past.slice(0, 8).map(p => (
                                <li key={p.id}><button type="button" onClick={() => onCopy(p.record)} className={cn('flex min-h-[60px] w-full items-center gap-3 rounded-2xl border bg-white px-3.5 py-2.5 text-left hover:border-black/25 dark:bg-white/[0.03] dark:hover:border-white/25', LINE)}>
                                    {p.logo !== undefined && <Logo src={p.logo} name={p.name} size={38} />}
                                    <span className="min-w-0"><span className="block truncate text-[15px] font-bold">{p.name}</span><span className="block truncate text-[13px] text-gray-500 dark:text-zinc-400">{p.detail}</span></span>
                                </button></li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>
        </div>
    </Frame>
);

/* One part of the form. `id` ties it to its part of the phone and to what's missing from it. */
export const Block = ({ id, title, hint, children }) => {
    const { missing, tried, setPart } = useContext(Ctx);
    const gaps = tried ? missing.filter(m => m.block === id) : [];
    return (
        <section id={`build-${id}`} onFocusCapture={() => setPart(id)} onClickCapture={() => setPart(id)} aria-label={title} className={cn('scroll-mt-4 rounded-2xl border bg-white p-5 dark:bg-white/[0.03] sm:p-6', gaps.length ? 'border-red-500/60' : LINE)}>
            <h2 className="text-[19px] font-extrabold tracking-tight">{title}</h2>
            {hint && <p className="mt-0.5 text-[14px] text-gray-500 dark:text-zinc-400">{hint}</p>}
            {gaps.length > 0 && <div className="mt-2"><Problem>Add {gaps.map(g => g.text).join(', ')}.</Problem></div>}
            <div className="mt-5 space-y-6">{children}</div>
        </section>
    );
};

/*
 * missing: [{ text, block }] still needed before it can go live.
 * preview(part, onPart): the phone. secondary: { label, onClick, disabled }.
 */
const Builder = ({ title, live, missing, busy, error, onBack, secondary, onPublish, preview, children }) => {
    const wide = useWide();
    const [part, setPart] = useState('');
    const [view, setView] = useState('edit');
    const [tried, setTried] = useState(false);
    const jump = (block) => {
        setView('edit'); setPart(block);
        setTimeout(() => {
            const el = document.getElementById(`build-${block}`);
            el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
            const boxes = [...(el?.querySelectorAll('input:not([type=file]), textarea') || [])];
            (boxes.find(b => !b.value) || boxes[0])?.focus({ preventScroll: true });
        }, 30);
    };
    // The gap nearest the top of the form, whatever order they were found in.
    const first = () => [...document.querySelectorAll('[id^="build-"]')].map(el => el.id.slice(6)).find(id => missing.some(m => m.block === id));
    const publish = () => { if (missing.length) { setTried(true); jump(first() || missing[0].block); } else onPublish(); };
    const word = live ? 'Save' : 'Publish';
    const main = (cls) => <Button variant="primary" className={cls} disabled={Boolean(busy)} onClick={publish}>{busy === 'live' ? 'Saving…' : word}</Button>;
    const second = secondary && <Button disabled={secondary.disabled || Boolean(busy)} onClick={secondary.onClick}>{secondary.label}</Button>;
    return (
        <Ctx.Provider value={{ missing, tried, setPart }}>
            <Frame title={title} onBack={onBack} status={missing.length ? `${missing.length} left to fill in` : live ? 'Live now' : 'Ready to publish'} buttons={<><span className="hidden sm:block">{second}</span>{main()}</>}>
                {!wide && <div className={cn('flex shrink-0 justify-center border-b py-2', LINE)}><SegmentedTabs value={view} onChange={setView} items={[{ value: 'edit', label: 'Edit' }, { value: 'see', label: 'Preview' }]} /></div>}
                <main className="flex min-h-0 flex-1">
                    <div hidden={!wide && view !== 'edit'} className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
                        <div className="mx-auto max-w-2xl space-y-4 px-4 pb-16 pt-5 sm:px-6 sm:pt-7">
                            {error && <div className="rounded-2xl bg-red-500/10 p-4"><Problem>{error}</Problem></div>}
                            {children}
                            <div className="px-1 pt-4">
                                {missing.length ? (
                                    <>
                                        <p className="text-[15px] font-bold">Still to fill in</p>
                                        <div className="mt-2.5 flex flex-wrap gap-2">{missing.map(m => <button key={m.text} type="button" onClick={() => jump(m.block)} className="min-h-10 rounded-full bg-amber-500/15 px-3.5 text-[13px] font-semibold text-amber-800 hover:bg-amber-500/25 dark:text-amber-300">{m.text.charAt(0).toUpperCase() + m.text.slice(1)}</button>)}</div>
                                    </>
                                ) : <p className="flex items-center gap-2 text-[15px] font-bold"><CircleCheck size={18} className="text-emerald-600 dark:text-neon-green" /> {live ? 'Everything’s filled in' : 'Ready for students'}</p>}
                                <div className="mt-5 flex gap-2 [&>button]:flex-1">{second}{main()}</div>
                            </div>
                        </div>
                    </div>
                    {(wide || view === 'see') && (
                        <aside aria-label="Preview" className={cn('flex min-w-0 flex-col p-4 sm:p-6', wide ? cn('w-[42%] max-w-[560px] border-l bg-black/[0.02] dark:bg-white/[0.02]', LINE) : 'flex-1')}>
                            {preview(part, jump)}
                            <p className="mt-3 text-center text-[13px] text-gray-500 dark:text-zinc-400">Tap any part to edit it</p>
                        </aside>
                    )}
                </main>
            </Frame>
        </Ctx.Provider>
    );
};

export default Builder;
