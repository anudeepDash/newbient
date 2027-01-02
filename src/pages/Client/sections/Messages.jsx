import React, { useEffect, useRef, useState } from 'react';
import Send from '../../../icons/send';
import { cn } from '../../../lib/utils';
import { Card } from '../../../components/admin/ui';
import { Spinner } from '../../../components/admin/campaigns/parts';
import { day } from '../parts';

const dateOf = (at) => { const d = new Date(at || ''); return Number.isFinite(d.getTime()) ? d : null; };
const dayName = (d) => {
    const ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
    return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : day(d.toISOString());
};

/**
 * The conversation, used by the client and by the team. `side`: whose messages sit on the right.
 * `header`: who they are talking to, along the top of the window. `tall`: fills the screen, for a page of its own.
 */
export const Conversation = ({ messages, side, onSend, readOnly, placeholder = 'Write a message', header, tall }) => {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const box = useRef(null);
    const input = useRef(null);
    useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [messages.length]);
    // The box grows with what is written, up to a few lines.
    useEffect(() => { const el = input.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 160)}px`; } }, [text]);
    const send = async () => {
        if (busy || !text.trim()) return;
        setBusy(true);
        if (await onSend(text.trim())) setText('');
        setBusy(false);
    };
    return (
        <Card className={cn('flex flex-col overflow-hidden', tall ? 'h-[calc(100dvh-11.25rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-h-[22rem] sm:h-[calc(100dvh-14rem)] lg:h-[calc(100dvh-11rem)]' : 'h-[65dvh] min-h-[24rem]')}>
            {header && <div className="shrink-0 border-b border-black/[0.06] px-4 py-3.5 dark:border-white/[0.07] sm:px-6">{header}</div>}
            <div ref={box} className="flex-1 overflow-y-auto bg-black/[0.015] px-4 py-5 dark:bg-black/20 sm:px-6">
                {messages.length === 0 && <div className="flex h-full flex-col items-center justify-center text-center"><p className="text-[17px] font-bold">{readOnly ? 'No messages yet' : 'Say hello'}</p><p className="mt-1 max-w-xs text-[15px] text-gray-500 dark:text-zinc-400">{side === 'client' ? 'Ask us anything about the work. We reply here and by email.' : 'What you write here also goes to them by email.'}</p></div>}
                {messages.map((m, i) => {
                    const before = messages[i - 1];
                    const at = dateOf(m.at);
                    const was = dateOf(before?.at);
                    const newDay = at && (!was || at.toDateString() !== was.toDateString());
                    const same = before && !newDay && before.from === m.from && before.name === m.name;
                    const mine = m.from === side;
                    return (
                        <React.Fragment key={m.id}>
                            {newDay && <p className={cn('mb-4 text-center text-[13px] font-semibold text-gray-500 dark:text-zinc-400', i > 0 && 'mt-7')}>{dayName(at)}</p>}
                            <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start', same ? 'mt-1' : !newDay && 'mt-5')}>
                                {!same && !mine && <p className="mb-1 ml-1 text-[13px] font-bold text-gray-600 dark:text-zinc-300">{m.name}</p>}
                                <div className={cn('max-w-[85%] rounded-[1.25rem] px-4 py-2.5 sm:max-w-[34rem]', mine ? 'rounded-br-md bg-gray-950 text-white dark:bg-white dark:text-black' : 'rounded-bl-md border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-white/[0.08]')}>
                                    <p className="whitespace-pre-line break-words text-[16px] leading-relaxed">{m.text}</p>
                                    {at && <p className={cn('mt-0.5 text-right text-[12px]', mine ? 'text-white/70 dark:text-black/60' : 'text-gray-500 dark:text-zinc-400')}>{at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</p>}
                                </div>
                            </div>
                        </React.Fragment>
                    );
                })}
            </div>
            {!readOnly && (
                <div className="shrink-0 border-t border-black/[0.06] p-3 dark:border-white/[0.07] sm:p-4">
                    <div className="flex items-end gap-2 rounded-[1.6rem] border border-black/10 bg-white p-1.5 pl-4 focus-within:border-black/30 dark:border-white/[0.14] dark:bg-white/[0.05] dark:focus-within:border-white/35">
                        <textarea ref={input} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label="Message" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} className="min-h-11 flex-1 resize-none bg-transparent py-2.5 text-[16px] leading-6 outline-none placeholder:text-gray-500 dark:placeholder:text-zinc-400" />
                        <button type="button" onClick={send} disabled={busy || !text.trim()} aria-label="Send" className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors', text.trim() ? 'bg-neon-green text-black' : 'bg-black/[0.06] text-gray-500 dark:bg-white/[0.08] dark:text-zinc-400')}>{busy ? <Spinner /> : <Send size={18} />}</button>
                    </div>
                </div>
            )}
        </Card>
    );
};
