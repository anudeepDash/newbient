import React, { useMemo } from 'react';
import Check from '../../icons/check';
import Plus from '../../icons/plus';
import { cn } from '../../lib/utils';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { useT } from '../../i18n';
import { FILL, SUB } from './askLook';
import { countAsk } from './askApi';
import { followKeyOf, isFollowing, setFollow, useFollows } from './useFollows';

/*
 * Following from the chat: a chip for each act on a show's bill and for its venue. Tap
 * one and you are told (in the app and as a notification) when a new show of theirs is
 * listed. It needs an account, and carries on after sign-in.
 */
const TAP = { WebkitTapHighlightColor: 'transparent' };
const toast = (msg, tone = 'success') => useLegacyStore.getState().addToast?.(msg, tone);

export const FollowChip = ({ kind, name, big = false }) => {
    const t = useT();
    const { run } = useAuthGate();
    const { list } = useFollows();
    const on = isFollowing(list, kind, name);
    const key = followKeyOf(kind, name);
    const change = async (next) => {
        const r = await setFollow(kind, name, next);
        if (r.ok && next) countAsk('tap-follow');
        if (!r.ok) toast(r.error, 'error');
        else if (next) toast(kind === 'venue' ? t('Done. I’ll tell you when {name} lists a new show.', { name }) : t('Done. I’ll tell you when {name} announces.', { name }));
    };
    useResumeIntent('ask-follow', (p) => { if (p?.kind === kind && p?.key === key) change(true); });
    if (!key) return null;
    return (
        <button
            type="button" aria-pressed={on} style={TAP}
            onClick={() => run({ type: 'ask-follow', payload: { kind, key } }, () => change(!on))}
            className={cn('flex items-center gap-1.5 rounded-full font-bold transition-transform active:scale-[0.97]', big ? 'min-h-[48px] px-6 text-[15px]' : 'min-h-[40px] px-3.5 text-[14px]', on ? 'bg-neon-green text-black' : big ? 'bg-neon-green text-black' : cn(FILL, 'text-gray-900 dark:text-white'))}
        >
            {on ? <Check size={16} strokeWidth={2.6} variant="line" /> : <Plus size={16} strokeWidth={2.6} variant="line" />}
            {big ? (on ? t('Following {name}', { name }) : t('Follow {name}', { name })) : name}
        </button>
    );
};

/* Under one show: who is on it and where, each a tap to follow. */
export const FollowRow = ({ thing }) => {
    const t = useT();
    const names = useMemo(() => (thing.lineup || []).map(a => (typeof a === 'string' ? a : a?.name)).filter(Boolean).slice(0, 4), [thing.lineup]);
    const venue = thing.venue ? String(thing.venue).split(',')[0].trim() : '';
    if (!names.length && !venue) return null;
    return (
        <div className="flex shrink-0 flex-col gap-2">
            <p className={cn('text-[13px] leading-[18px]', SUB)}>{t('Get told when they announce a new show')}</p>
            <div className="flex flex-wrap gap-2">
                {names.map(n => <FollowChip key={`a:${n}`} kind="artist" name={n} />)}
                {venue && <FollowChip kind="venue" name={venue} />}
            </div>
        </div>
    );
};
