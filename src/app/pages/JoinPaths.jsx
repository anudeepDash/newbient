import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppStore, useCapability } from '../../lib/store/appStore';
import { Button } from '../../components/app';
import { appPath } from '../host';
import { useAuthGate, useResumeIntent, INTENTS } from '../auth/AuthGate';
import Zap from '../../icons/zap';
import Users from '../../icons/users';
import { cn } from '../../lib/utils';
import { GLASS } from './parts';
import JoinCommunitySheet from '../community/JoinCommunitySheet';
import { useT } from '../../i18n';

/*
 * The ways into the app on Home: become a creator (campaigns) and join the
 * community (guestlists, gigs, giveaways), each until you've done it. Light
 * rows in one glass panel (icon, one line, one button), so Home isn't a stack
 * of big cards; the hero above is the only big panel.
 *
 * Applying opens the application in place (a sheet over Home). Joining the
 * community opens the short welcome form (JoinCommunitySheet); signed-out
 * visitors sign in first and the form opens when they come back.
 */

const Row = ({ icon: Icon, accent, title, text, action }) => {
    const t = useT();
    return (
    // The button sits beside the text while there's room for both; on a narrow phone it drops under it
    // (squeezed between icon and button, the text had about ten letters a line).
    <div className="flex items-start gap-4 py-4 first:pt-0 last:pb-0 lg:py-0">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center">
            <Icon size={36} variant="sticker" accent={accent ? '#39FF14' : '#FF4F8B'} className="-rotate-6" />
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2.5 self-center">
            <div className="min-w-[9.5rem] flex-1">
                <p className="font-heading text-[16px] font-extrabold leading-tight tracking-[-0.02em]">{t(title)}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{t(text)}</p>
            </div>
            <div className="shrink-0">{action}</div>
        </div>
    </div>
    );
};

const JoinPaths = () => {
    const t = useT();
    const authUser = useAppStore(s => s.authUser);
    const profileLoaded = useAppStore(s => s.profileLoaded);
    const isCreator = useCapability('creator');
    const isMember = useCapability('member');
    const { run } = useAuthGate();
    const location = useLocation();
    const [joinOpen, setJoinOpen] = useState(false);

    const join = () => setJoinOpen(true);
    useResumeIntent(INTENTS.joinCommunity, join);

    // Signed-in users: wait for the profile so a member never sees "Join".
    if (authUser && !profileLoaded) return null;

    const tiles = [
        !isCreator && {
            key: 'creator',
            icon: Zap,
            accent: true,
            title: 'Become a Newbi creator',
            text: 'Passes, products and paid work for posting about shows.',
            action: <Button size="sm" to={appPath('/creator/apply')} state={{ backgroundLocation: location }}>{t('Apply')}</Button>,
        },
        !isMember && {
            key: 'community',
            icon: Users,
            title: 'Join the community',
            text: 'Guestlists, gigs and giveaways near you. Free.',
            action: <Button size="sm" variant="secondary" onClick={() => run({ type: INTENTS.joinCommunity }, join)}>{t('Join')}</Button>,
        },
    ].filter(Boolean);

    if (!tiles.length) return null;

    return (
        <>
            <section aria-label={t('Ways in')} className={cn('rounded-[1.75rem] px-5 py-5 lg:grid lg:gap-8 lg:px-7', GLASS, tiles.length > 1 && 'divide-y divide-black/[0.06] dark:divide-white/[0.08] lg:grid-cols-2 lg:divide-y-0')}>
                {tiles.map(({ key, ...tile }) => <Row key={key} {...tile} />)}
            </section>
            <JoinCommunitySheet open={joinOpen} onClose={() => setJoinOpen(false)} />
        </>
    );
};

export default JoinPaths;
