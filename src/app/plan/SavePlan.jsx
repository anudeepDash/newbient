import React from 'react';
import Pencil from '../../icons/pencil';
import { INTENTS, useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { useT } from '../../i18n';
import { FILL } from '../ask/askLook';
import { closeAsk } from '../ask/askStore';
import { cn } from '../../lib/utils';
import { useStartPlan } from './useStartPlan';

const showsOf = (cards) => cards.map(({ thing }) => {
    const [kind, ...rest] = String(thing.key).split(':');
    return { listing: { kind: 'show', id: rest.join(':') }, show: { kind: 'event', id: rest.join(':') } }[kind];
}).filter(Boolean);

/* Under a plan from Ask Newbi: keeps it as their own, where stops can be added and friends say they're in. */
const SavePlan = ({ cards }) => {
    const t = useT();
    const { run } = useAuthGate();
    const { busy, go } = useStartPlan();
    const shows = showsOf(cards);
    const key = shows.map(s => s.id).join();
    const save = async () => { if (await go('start', { shows })) closeAsk?.(); };
    useResumeIntent(INTENTS.planStart, (p) => { if (p?.key && p.key === key) save(); });
    if (!shows.length) return null;
    return (
        <button type="button" disabled={busy} onClick={() => run({ type: INTENTS.planStart, payload: { key } }, save, { require: ['name'] })} style={{ WebkitTapHighlightColor: 'transparent' }} className={cn('mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full text-[14px] font-bold disabled:opacity-60', FILL)}>
            <Pencil size={17} />{busy ? t('Saving…') : t('Save and add stops')}
        </button>
    );
};

export default SavePlan;
