import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import Check from '../../icons/check';
import Instagram from '../../icons/instagram';
import ChevronRight from '../../icons/chevron-right';
import X from '../../icons/x';
import { Button, WhatsAppLogo } from '../../components/app';
import { squadsApi } from '../../lib/showsApi';
import { sizedImage } from '../../lib/image';
import { brandThumb } from '../../lib/brandThumbs';
import { cn } from '../../lib/utils';
import { askConfirm } from '../../components/ui/askConfirm';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAppStore } from '../../lib/store/appStore';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { INTENTS, useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { APP_ORIGIN, appPath } from '../host';
import { shareLink } from '../community/communityParts';
import { clock } from '../tickets/eventDetails';
import { countdownLabel } from '../explore/exploreItems';
import { ActionBar, BackButton, BarStatus, ExpandedHero, ExpandedMissing, ExpandedPage, ExpandedSkeleton, ExpandedTitle, useCloseExpanded } from '../pages/ExpandedCard';
import { useT } from '../../i18n';
import StorySheet from './StorySheet';
import SquadPlanRow from '../plan/SquadPlanRow';

/*
 * /s/:code: a squad for one show, opened from a group chat. Who's in, by first
 * name, and one button: "I'm in", or "Invite on WhatsApp" once you are. Anyone
 * with the link can look; joining takes an account.
 */

// Newbi's sticker colours, one per person in turn.
const COLOURS = ['#39FF14', '#FF4F8B', '#00F0FF', '#FFD43B', '#A855F7'];

const Face = ({ name, index }) => (
    <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-heading text-[18px] font-extrabold text-black" style={{ background: COLOURS[index % COLOURS.length] }}>
        {Array.from(name)[0]?.toUpperCase()}
    </span>
);

const SquadPage = ({ overlay = false }) => {
    const t = useT();
    const { code } = useParams();
    const location = useLocation();
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const authReady = useAppStore(s => s.authReady);
    const { run } = useAuthGate();
    const close = useCloseExpanded(appPath('/explore'));
    const [data, setData] = useState(null); // { squad, show } | { error, code }
    const [busy, setBusy] = useState('');
    const [story, setStory] = useState(false);
    const toast = (msg, tone = 'error') => useLegacyStore.getState().addToast?.(msg, tone);

    const load = useCallback(async () => {
        const r = await squadsApi('view', null, { method: 'GET', query: { code } });
        setData(d => (r.ok ? r.data : d?.squad ? d : { error: r.error, code: r.code }));
    }, [code]);
    // Again once we know who's looking (the page says whether you're in), and when they come back from the chat.
    useEffect(() => { if (authReady !== false) load(); }, [load, uid, authReady]);
    useEffect(() => {
        const again = () => { if (!document.hidden) load(); };
        document.addEventListener('visibilitychange', again);
        return () => document.removeEventListener('visibilitychange', again);
    }, [load]);

    const act = async (action, body = {}) => {
        if (busy) return null;
        setBusy(action);
        const r = await squadsApi(action, { code, ...body });
        setBusy('');
        if (!r.ok) { toast(r.error); return null; }
        setData(d => ({ ...d, squad: r.data.squad }));
        return r;
    };
    const join = () => act('join');
    useResumeIntent(INTENTS.squadJoin, (p) => { if (p?.code === code) join(); });

    const { squad, show } = data || {};
    useDynamicMeta({ page: 'squad', ...(show ? { title: t('Who’s in for {title}?', { title: show.title }) } : {}) });
    const frame = { overlay, onClose: close, back: <BackButton to={appPath('/explore')}>{t('Explore')}</BackButton>, label: t('Squad') };
    if (!squad || !show) {
        const retry = data?.code === 'OFFLINE' || data?.code === 'ERROR';
        return (
            <ExpandedPage {...frame} body={!data ? <ExpandedSkeleton /> : (
                <ExpandedMissing
                    title={retry ? t('Couldn’t open the squad') : squad ? t('This show isn’t listed any more') : t('This squad isn’t here')}
                    message={retry ? data.error : squad ? t('It may have been called off.') : t('Everyone may have left, or the link is cut short.')}
                    action={retry ? <Button onClick={load}>{t('Try again')}</Button> : <Button to={appPath('/explore')}>{t('See what’s on')}</Button>}
                />
            )} />
        );
    }

    const link = `${APP_ORIGIN}/s/${squad.code}`;
    const day = show.date ? format(new Date(`${show.date}T00:00:00`), 'EEE d MMM') : '';
    const when = [day, show.time && clock(show.time)].filter(Boolean).join(', ');
    const place = show.trip ? show.venue : [show.venue, show.city].filter(Boolean).join(', ');
    const image = show.image || brandThumb(show.title);
    const invite = day ? t('I’m going to {title} on {day}. Who’s in?', { title: show.title, day }) : t('I’m going to {title}. Who’s in?', { title: show.title });
    const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${invite}\n${link}`)}`;
    const count = squad.members.length;

    const leave = async () => {
        if (!(await askConfirm({ title: t('Leave this squad?'), body: t('Your name comes off the list. You can join again from the link.'), confirmLabel: t('Leave'), cancelLabel: t('Stay') }))) return;
        const r = await act('leave');
        if (r && !r.data.squad) close();
    };
    const remove = async (m) => {
        if (await askConfirm({ title: t('Remove {name}?', { name: m.name }), body: t('They won’t be able to join this squad again.'), confirmLabel: t('Remove'), cancelLabel: t('Keep'), danger: true })) act('remove', { member: m.key });
    };

    const bar = show.over ? <ActionBar><BarStatus icon={Check}>{t('This one has happened. Hope it was a good night.')}</BarStatus></ActionBar> : squad.in ? (
        <ActionBar onShare={() => shareLink({ title: show.title, text: invite, url: link })} shareLabel="Share squad link">
            <Button size="lg" href={whatsapp} target="_blank" rel="noopener noreferrer" className="flex-1"><WhatsAppLogo size={20} /> {t('Invite on WhatsApp')}</Button>
        </ActionBar>
    ) : (
        <ActionBar>
            {squad.full ? <BarStatus>{t('This squad is full. Start your own from the show’s page.')}</BarStatus>
                : <Button size="lg" className="flex-1" loading={busy === 'join'} onClick={() => run({ type: INTENTS.squadJoin, payload: { code } }, join, { require: ['name'] })}>{t('I’m in')}</Button>}
        </ActionBar>
    );

    return (
        <>
            <ExpandedPage {...frame} hero={<ExpandedHero whole image={image} />} bar={bar}>
                <ExpandedTitle title={squad.in ? show.title : t('{name} is going to {title}', { name: squad.startedBy || t('Your friend'), title: show.title })}>
                    <p className="text-[15px] text-gray-600 dark:text-zinc-400">{[when, place].filter(Boolean).join(' · ')}</p>
                </ExpandedTitle>

                <section className="space-y-3">
                    <h2 className="font-heading text-[18px] font-extrabold tracking-[-0.02em]">{count === 1 ? t('1 in so far') : t('{count} in so far', { count })}</h2>
                    <ul>
                        {squad.members.map((m, i) => (
                            <li key={m.key} className="flex min-h-[60px] items-center gap-3.5">
                                <Face name={m.name} index={i} />
                                <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{m.name}{m.you && <span className="font-medium text-gray-600 dark:text-zinc-400"> ({t('you')})</span>}</span>
                                {squad.mine && !m.you && !show.over && (
                                    <button type="button" onClick={() => remove(m)} aria-label={t('Remove {name}', { name: m.name })} className="flex h-11 w-11 items-center justify-center text-gray-400"><X size={17} /></button>
                                )}
                            </li>
                        ))}
                    </ul>
                    {!squad.in && !show.over && <p className="text-[14px] text-gray-600 dark:text-zinc-400">{t('Join and your first name shows here to anyone with this link.')}</p>}
                </section>

                {squad.in && !show.over && !show.trip && <SquadPlanRow squad={squad} />}

                <div className="divide-y divide-black/[0.07] border-y border-black/[0.07] dark:divide-white/[0.08] dark:border-white/[0.08]">
                    {squad.in && !show.over && (
                        <button type="button" onClick={() => setStory(true)} className="flex min-h-[58px] w-full items-center gap-3 text-left text-[16px] font-bold"><Instagram size={19} className="shrink-0" /><span className="flex-1">{t('Get more people in with a story')}</span><ChevronRight size={17} className="shrink-0 opacity-50" /></button>
                    )}
                    <Link to={appPath(show.path)} state={overlay ? location.state : undefined} className={cn('flex min-h-[58px] items-center gap-3 text-[16px] font-bold')}><span className="flex-1">{show.trip ? t('See the trip and book') : t('See the show and get tickets')}</span><ChevronRight size={17} className="shrink-0 opacity-50" /></Link>
                </div>

                {squad.in && <button type="button" onClick={leave} className="h-10 text-[14px] font-semibold text-gray-600 underline underline-offset-4 dark:text-zinc-400">{t('Leave squad')}</button>}
            </ExpandedPage>
            <StorySheet open={story} onClose={() => setStory(false)} info={{ title: show.title, day: when, soon: countdownLabel({ when: show.date ? new Date(`${show.date}T00:00:00`) : null })?.toLowerCase() || '', place, link, posterUrl: sizedImage(image, 1600), count, trip: Boolean(show.trip) }} />
        </>
    );
};

export default SquadPage;
