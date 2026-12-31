import React, { useState } from 'react';
import Sparkles from '../../icons/sparkles';
import SlidersHorizontal from '../../icons/sliders-horizontal';
import ChevronRight from '../../icons/chevron-right';
import { Card } from '../../components/app';
import { cn } from '../../lib/utils';
import { useAuthGate, useResumeIntent } from '../auth/AuthGate';
import PicksSheet from '../picks/PicksSheet';
import { CardSkeleton, GLASS, Rail, SectionHeader } from '../pages/parts';
import { useT } from '../../i18n';

/*
 * Home's "For you": the shows that fit best (lib/taste.js), each with the reason it's
 * there. The button beside the title opens "Shows for you" (picks/PicksSheet), where
 * you choose what you like and can stop Home learning from what you open.
 */

const INTENT = 'home-picks';

/* A line saying why a card is here, inside it. */
export const Why = ({ children }) => (
    <p className="mt-1 flex items-start gap-1.5 text-[13px] font-semibold leading-snug text-emerald-700 dark:text-neon-green">
        <Sparkles size={14} className="mt-[2px] shrink-0" /><span className="min-w-0">{children}</span>
    </p>
);

/* Why a show was picked, in a few words; null when nothing about you put it there. */
export const reasonText = (t, { item, reason }) => {
    if (!reason) return null;
    const at = reason.tag.indexOf(':');
    const kind = reason.tag.slice(0, at);
    const value = reason.tag.slice(at + 1);
    if (kind === 'artist') {
        const name = (item.lineup || []).find(a => String(a).trim().toLowerCase() === value) || value;
        return reason.why === 'opened' ? t('You’ve looked at {name} before', { name }) : t('You’re already seeing {name}', { name });
    }
    if (reason.why === 'picked') return t('You like {type}', { type: value });
    if (reason.why === 'went') return t('More {type}, like your other tickets', { type: value });
    if (reason.why === 'going') return t('More {type}, like the shows you’re going to', { type: value });
    return t('You’ve been looking at {type}', { type: value });
};

const ForYou = ({ title, ranked, loaded, invite }) => {
    const t = useT();
    const { run } = useAuthGate();
    const [open, setOpen] = useState(false);
    useResumeIntent(INTENT, () => setOpen(true));
    const tune = () => run({ type: INTENT }, () => setOpen(true));
    if (loaded && !ranked.length) return null;
    return (
        <section className="space-y-3">
            <SectionHeader
                title={title}
                action={(
                    <button type="button" onClick={tune} style={{ WebkitTapHighlightColor: 'transparent' }} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-black/[0.05] px-3.5 text-[14px] font-semibold text-gray-800 transition-transform active:scale-[0.97] dark:bg-white/[0.08] dark:text-zinc-200">
                        <SlidersHorizontal size={15} /> {t('Your picks')}
                    </button>
                )}
            />
            {!ranked.length ? (
                <Rail><CardSkeleton /><CardSkeleton /></Rail>
            ) : (
                // A new first card (your picks have arrived) starts the row over, or it would stay scrolled to the old one.
                <Rail key={ranked[0].item.key}>
                    {ranked.map((r) => {
                        const why = reasonText(t, r);
                        return <Card key={r.item.key} {...r.item.card}>{why && <Why>{why}</Why>}</Card>;
                    })}
                </Rail>
            )}
            {invite && ranked.length > 0 && (
                <button type="button" onClick={tune} style={{ WebkitTapHighlightColor: 'transparent' }} className={cn('flex w-full items-center gap-4 rounded-[1.75rem] p-4 text-left transition-transform duration-200 active:scale-[0.985]', GLASS)}>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center"><Sparkles size={36} variant="sticker" accent="#39FF14" className="-rotate-6" /></span>
                    <span className="min-w-0 flex-1">
                        <span className="block font-heading text-[16px] font-extrabold tracking-[-0.02em]">{t('Make this yours')}</span>
                        <span className="block text-[13px] text-gray-600 dark:text-zinc-400">{t('Tell us what you like, and it comes first here.')}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-gray-400" />
                </button>
            )}
            <PicksSheet open={open} onClose={() => setOpen(false)} />
        </section>
    );
};

export default ForYou;
