import React, { useCallback, useRef, useState } from 'react';
import { Button, Sheet } from '../../components/app';

/*
 * Campus's own "are you sure": a pink block that asks, what happens under it, and two
 * buttons. const [ask, confirmSheet] = useConfirm(); then `if (await ask({ title, body,
 * yes, no })) …`, with confirmSheet drawn somewhere on the page.
 */
export const useConfirm = () => {
    const [asked, setAsked] = useState(null);
    const answer = useRef(null);
    const last = useRef(null);
    if (asked) last.current = asked;
    const q = asked || last.current;
    const ask = useCallback((question) => new Promise((resolve) => { answer.current = resolve; setAsked(question); }), []);
    const say = (yes) => { answer.current?.(yes); answer.current = null; setAsked(null); };
    const sheet = (
        <Sheet open={Boolean(asked)} onClose={() => say(false)} bleed width="sm" bodyClassName="p-0">
            {q && (
                <div className="pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                    <div className="bg-[#ff5fa2] px-6 pb-7 pr-16 pt-10 text-black"><h2 className="font-heading text-[28px] font-extrabold leading-[1.06] tracking-[-0.035em]">{q.title}</h2></div>
                    <div className="space-y-6 px-6 pt-6">
                        <p className="text-[16px] leading-relaxed text-gray-700 dark:text-zinc-300">{q.body}</p>
                        <div className="flex flex-col gap-3">
                            <Button size="lg" className="w-full" onClick={() => say(false)}>{q.no}</Button>
                            <button type="button" onClick={() => say(true)} className="h-12 rounded-full text-[15px] font-bold text-red-700 underline underline-offset-4 dark:text-red-300">{q.yes}</button>
                        </div>
                    </div>
                </div>
            )}
        </Sheet>
    );
    return [ask, sheet];
};
