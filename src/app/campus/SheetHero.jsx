import React from 'react';
import { cn } from '../../lib/utils';

/*
 * The top of a Campus sheet: the same bright block as the card that opened it, with the
 * picture (a logo, a sticker) hanging off its edge onto the page below. `line` is what's
 * plain to know (where, hours, places); `facts` are chips, for the one or two that matter most.
 */
const SheetHero = ({ as: Title = 'h2', className, box, eyebrow, title, line, facts = [], art }) => (
    <div className="relative">
        <div className={cn('px-5 pb-12 pr-16 pt-9 text-black sm:px-8 sm:pr-20', box, className)}>
            <p className="inline-block rounded-full bg-black px-3 py-1.5 text-[12px] font-bold leading-none text-white">{eyebrow}</p>
            <Title className="mt-3 break-words font-heading text-[30px] font-extrabold leading-[1.04] tracking-[-0.035em] sm:text-[36px]">{title}</Title>
            {line && <p className="mt-2.5 pr-8 text-[15px] font-semibold leading-snug text-black/75 sm:text-[17px]">{line}</p>}
            {facts.filter(Boolean).length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2 pr-14">
                    {facts.filter(Boolean).map(f => <li key={f.text} className={cn('rounded-full border-2 border-black px-3 py-1.5 text-[13px] font-bold leading-none', f.strong ? 'bg-black text-white' : 'bg-white/70')}>{f.text}</li>)}
                </ul>
            )}
        </div>
        <div className="absolute -bottom-7 right-5 sm:right-8">{art}</div>
    </div>
);

/* A titled part of the sheet's body. */
export const Part = ({ title, children }) => (
    <section>
        <h3 className="font-heading text-[19px] font-extrabold tracking-[-0.02em]">{title}</h3>
        <div className="mt-2.5">{children}</div>
    </section>
);

/* Things to do, numbered. */
export const Steps = ({ items }) => (
    <ol className="space-y-3">
        {items.map((step, i) => (
            <li key={step} className="flex gap-3 text-[16px] leading-snug">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neon-green text-[13px] font-black text-black">{i + 1}</span>
                <span className="min-w-0 break-words pt-0.5">{step}</span>
            </li>
        ))}
    </ol>
);

/* A line about where things stand. tone: good | wait | warn. */
export const Standing = ({ tone = 'wait', children }) => (
    <p className={cn('rounded-2xl p-4 text-[15px] font-semibold leading-snug', {
        good: 'bg-emerald-500/10 text-emerald-800 dark:text-neon-green', warn: 'bg-amber-500/10 text-amber-800 dark:text-amber-300', wait: 'bg-black/[0.04] dark:bg-white/[0.06]',
    }[tone])}>{children}</p>
);

export default SheetHero;
