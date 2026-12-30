import React, { useEffect, useRef, useState } from 'react';
import Send from 'lucide-react/dist/esm/icons/send';
import { cn } from '../../../lib/utils';
import { Button, Card } from '../../../components/admin/ui';
import { Spinner } from '../../../components/admin/campaigns/parts';
import { areaCls } from '../../../components/admin/uploads/UploadKit';
import { dayTime } from '../parts';

/** The conversation, used by the client and by the team. `side`: whose messages sit on the right. */
export const Conversation = ({ messages, side, onSend, readOnly, placeholder = 'Write a message' }) => {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const box = useRef(null);
    useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [messages.length]);
    const send = async () => {
        if (busy || !text.trim()) return;
        setBusy(true);
        if (await onSend(text.trim())) setText('');
        setBusy(false);
    };
    return (
        <Card className="overflow-hidden">
            <div ref={box} className="max-h-[55dvh] min-h-40 space-y-3 overflow-y-auto p-4 sm:p-5">
                {messages.length === 0 && <p className="py-10 text-center text-[14px] text-gray-500 dark:text-zinc-400">No messages yet.</p>}
                {messages.map(m => (
                    <div key={m.id} className={cn('flex flex-col', m.from === side ? 'items-end' : 'items-start')}>
                        <p className="mb-1 text-[12px] text-gray-500 dark:text-zinc-400">{m.name} · {dayTime(m.at)}</p>
                        <p className={cn('max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed', m.from === side ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.08]')}>{m.text}</p>
                    </div>
                ))}
            </div>
            {!readOnly && (
                <div className="flex items-end gap-2 border-t border-black/[0.06] p-3 dark:border-white/[0.07]">
                    <textarea className={cn(areaCls, 'min-h-12')} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label="Message" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} />
                    <Button variant="primary" onClick={send} disabled={busy || !text.trim()} className="h-12" aria-label="Send">{busy ? <Spinner /> : <Send size={16} />} <span className="hidden sm:inline">Send</span></Button>
                </div>
            )}
        </Card>
    );
};
