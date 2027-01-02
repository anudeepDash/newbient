import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Check from '../../icons/check';
import Users from '../../icons/users';
import { cn } from '../../lib/utils';
import { squadsApi } from '../../lib/showsApi';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { INTENTS, useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { useGoing } from '../shows/useShowListings';
import { appPath } from '../host';
import { useT } from '../../i18n';
import newbiIcon from '../../assets/logo/newbi-icon.svg';
import { FILL, GREEN, SUB, goingFor } from './askLook';
import { startBooking } from './askStore';
import { countAsk } from './askApi';

/*
 * "I'm going" and "Go with friends", on the chat's big ticket (owner, 2 Jan 2027: people
 * don't know these exist, so the chat is where they meet them).
 *   I'm going        a show sold on another app: saved under Your tickets on Home, and its page
 *                    then offers a reminder the day before (shows/useShowListings useGoing)
 *   Go with friends  starts a squad, a link for the group chat where friends tap "I'm in"
 *                    (api/_lib/squads.js). For shows, our own events and trips.
 * Both need an account, and carry on after sign-in.
 */

const TAP = { WebkitTapHighlightColor: 'transparent' };
const toast = (msg, tone = 'success') => useLegacyStore.getState().addToast?.(msg, tone);
const BTN = 'flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-3 text-[14px] font-bold transition-transform active:scale-[0.97] disabled:opacity-60';

const ImGoing = ({ id, count }) => {
    const t = useT();
    const { run } = useAuthGate();
    const { going, setGoing } = useGoing({ id, going: count });
    const change = async (on) => {
        const r = await setGoing(on);
        if (!r.ok) toast(r.error, 'error');
        else if (on) { countAsk('tap-going'); toast(t('Saved under Your tickets. Open the show to get a reminder the day before.')); }
    };
    useResumeIntent(INTENTS.showGoing, (payload) => { if (payload?.id === id) change(true); });
    return (
        <button type="button" aria-pressed={going} onClick={() => run({ type: INTENTS.showGoing, payload: { id } }, () => change(!going))} style={TAP} className={cn(BTN, going ? 'bg-neon-green text-black' : cn(FILL, 'text-gray-900 dark:text-white'))}>
            {going && <Check size={17} strokeWidth={2.6} variant="line" />}{going ? t('You’re going') : t('I’m going')}
        </button>
    );
};

const WithFriends = ({ kind, id, from }) => {
    const t = useT();
    const navigate = useNavigate();
    const { run } = useAuthGate();
    const [busy, setBusy] = useState(false);
    const start = async () => {
        if (busy) return;
        setBusy(true);
        // Starting one twice gives back the one you have, so this also opens your squad.
        const res = await squadsApi('start', { kind, id });
        setBusy(false);
        if (res.ok) countAsk('tap-squad');
        if (res.ok) navigate(appPath(`/s/${res.data.squad.code}`), { state: from ? { backgroundLocation: from } : undefined });
        else toast(res.error, 'error');
    };
    useResumeIntent(INTENTS.squadStart, (p) => { if (p?.id === id && p?.kind === kind) start(); });
    return (
        <button type="button" disabled={busy} onClick={() => run({ type: INTENTS.squadStart, payload: { kind, id } }, start, { require: ['name'] })} style={TAP} className={cn(BTN, FILL, 'text-gray-900 dark:text-white')}>
            <Users size={17} />{busy ? t('Starting…') : t('Go with friends')}
        </button>
    );
};

/* The two buttons under a ticket, and how many are going. Nothing for a thing that has neither. */
export const GoingBar = ({ thing }) => {
    const t = useT();
    const can = goingFor(thing);
    if (!can) return null;
    const from = thing.linkState?.backgroundLocation || thing.card?.linkState?.backgroundLocation || null;
    const count = Number(thing.goingCount) || 0;
    return (
        <div className="px-1.5 pb-1 pt-2.5">
            <div className="flex gap-2">
                {can.listing && <ImGoing id={can.listing} count={count} />}
                <WithFriends {...can.squad} from={from} />
            </div>
            {count >= 3 && <p className={cn('mt-1.5 text-center text-[12px] leading-4', SUB)}>{t('{n} people are going', { n: count.toLocaleString('en-IN') })}</p>}
        </div>
    );
};

const TIP = 'nb-ask-tip-going';
const told = () => { try { return localStorage.getItem(TIP) === '1'; } catch { return false; } };

/* Said once, under the first ticket that has the buttons: what they do. */
export const GoingTip = ({ thing }) => {
    const t = useT();
    const [hidden, setHidden] = useState(told);
    const can = goingFor(thing);
    if (hidden || !can) return null;
    const done = () => { try { localStorage.setItem(TIP, '1'); } catch { /* private mode */ } setHidden(true); };
    return (
        <aside className={cn('flex shrink-0 items-start gap-3 rounded-[18px] p-3.5', FILL)}>
            <img src={newbiIcon} alt="" className="mt-0.5 h-auto w-[18px] shrink-0" />
            <p className="min-w-0 flex-1 text-[13px] leading-[19px]">
                {can.listing && <><span className={cn('font-bold', GREEN)}>{t('I’m going')}</span>{` ${t('keeps a show under Your tickets and can remind you the day before.')} `}</>}
                <span className={cn('font-bold', GREEN)}>{t('Go with friends')}</span>{` ${t('makes a squad: one link for your group chat, and everyone who taps “I’m in” shows on it.')}`}
            </p>
            <button type="button" onClick={done} style={TAP} className="-my-1.5 flex min-h-[44px] shrink-0 items-center text-[13px] font-bold underline underline-offset-4">{t('Got it')}</button>
        </aside>
    );
};

/* Our own event, on sale: its ticket's button opens checkout over the chat (./AskBooking), after sign-in if need be. */
export const BookButton = ({ thing, children }) => {
    const { run } = useAuthGate();
    const id = String(thing.key).slice(5);
    const open = () => { countAsk('book'); startBooking(id); };
    useResumeIntent('ask-book', (p) => { if (p?.id === id) open(); });
    return (
        <button type="button" onClick={() => run({ type: 'ask-book', payload: { id } }, open, { require: ['name'] })} style={TAP} className="flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-neon-green px-5 text-[14px] font-bold text-black transition-transform active:scale-[0.97]">
            {children}
        </button>
    );
};
