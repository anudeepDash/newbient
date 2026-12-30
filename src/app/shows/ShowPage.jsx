import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { format } from 'date-fns';
import CalendarDays from '../../icons/calendar-days';
import Mic2 from '../../icons/mic-vocal';
import MapPin from '../../icons/map-pin';
import Navigation from '../../icons/navigation';
import Ticket from '../../icons/ticket';
import Tag from '../../icons/tag';
import Check from '../../icons/check';
import Copy from '../../icons/copy';
import Hourglass from '../../icons/hourglass';
import { Button, Field, Section } from '../../components/app';
import { copyToClipboard } from '../../lib/clipboard';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { brandThumb } from '../../lib/brandThumbs';
import { goPath } from '../../lib/showListings';
import { showsApi } from '../../lib/showsApi';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useAppStore } from '../../lib/store/appStore';
import { INTENTS, useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { APP_ORIGIN, appPath } from '../host';
import { shareLink } from '../community/communityParts';
import { clock } from '../tickets/eventDetails';
import { ActionBar, BackButton, BarStatus, ExpandedHero, ExpandedMissing, ExpandedPage, ExpandedSkeleton, ExpandedTitle, useCloseExpanded } from '../pages/ExpandedCard';
import { useT } from '../../i18n';
import SquadRow from '../squads/SquadRow';
import { useGoing, useShowListings } from './useShowListings';

/*
 * /shows/:id: a show whose tickets are sold somewhere else. What it is, when,
 * where, from how much, our code when there is one, and one button to the
 * ticket page through our counted link (/go/:code). "I'm going" is one tap.
 *
 * It never says or implies the ticket site is a partner, always says who sells
 * the ticket, and calls the price a "from" price that the ticket site settles.
 */

const dayOf = (d) => new Date(`${d}T00:00:00`);
const toast = (msg, tone = 'success') => useLegacyStore.getState().addToast?.(msg, tone);

const REPORTS = [['date', 'Wrong date or venue'], ['price', 'Wrong price'], ['link', 'The link doesn’t work'], ['off', 'Cancelled or sold out']];

const Report = ({ id }) => {
    const t = useT();
    const { requestSignIn } = useAuthGate();
    const uid = useAppStore(s => s.authUser?.uid);
    const [open, setOpen] = useState(false);
    const [done, setDone] = useState(false);
    if (done) return <p className="text-[14px] text-gray-600 dark:text-zinc-400">{t('Thanks. We’ll check it.')}</p>;
    if (!open) return <button type="button" onClick={() => (uid ? setOpen(true) : requestSignIn())} className="h-10 text-[14px] font-semibold text-gray-600 underline underline-offset-4 dark:text-zinc-400">{t('Something wrong here?')}</button>;
    return (
        <div className="flex flex-wrap gap-2">
            {REPORTS.map(([what, label]) => (
                <button
                    key={what}
                    type="button"
                    onClick={async () => { const r = await showsApi('report', { id, what }); if (r.ok) setDone(true); else toast(r.error, 'error'); }}
                    className="h-10 rounded-full bg-black/[0.05] px-4 text-[14px] font-semibold dark:bg-white/[0.08]"
                >
                    {t(label)}
                </button>
            ))}
        </div>
    );
};

const Code = ({ show }) => {
    const t = useT();
    const [copied, setCopied] = useState(false);
    const copy = async () => { if (await copyToClipboard(show.code)) { setCopied(true); setTimeout(() => setCopied(false), 1800); } };
    return (
        <button type="button" onClick={copy} className="flex w-full items-center gap-3 rounded-2xl bg-emerald-500/10 p-4 text-left ring-1 ring-inset ring-emerald-500/20 dark:bg-neon-green/[0.08] dark:ring-neon-green/25">
            <Tag size={18} className="shrink-0 text-emerald-700 dark:text-neon-green" />
            <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{t('Use code {code}', { code: show.code })}</span>
                {show.codeNote && <span className="block text-[14px] text-gray-600 dark:text-zinc-400">{show.codeNote}</span>}
            </span>
            {copied ? <Check size={17} className="shrink-0" /> : <Copy size={17} className="shrink-0 text-gray-500 dark:text-zinc-400" />}
        </button>
    );
};

const ShowPage = ({ overlay = false }) => {
    const t = useT();
    const { id } = useParams();
    const { shows, loaded } = useShowListings();
    const show = shows.find(s => s.id === id) || null;
    const close = useCloseExpanded(appPath('/explore'));
    const { run } = useAuthGate();
    const { going, count, setGoing } = useGoing(show);
    useDynamicMeta({ page: 'show', ...(show ? { title: show.title } : {}) });

    const change = async (on) => { const r = await setGoing(on); if (!r.ok) toast(r.error, 'error'); };
    // Said "I'm going" signed out: it's done as soon as they're back.
    useResumeIntent(INTENTS.showGoing, (payload) => { if (payload?.id === id) change(true); });
    const tapGoing = () => run({ type: INTENTS.showGoing, payload: { id } }, () => change(!going));

    const frame = { overlay, onClose: close, back: <BackButton to={appPath('/explore')}>{t('Explore')}</BackButton>, label: show?.title || t('Show') };
    if (!show) {
        return (
            <ExpandedPage {...frame} body={loaded
                ? <ExpandedMissing title={t('This show isn’t listed any more')} message={t('It may have happened already.')} action={<Button to={appPath('/explore')}>{t('See what’s on')}</Button>} />
                : <ExpandedSkeleton />} />
        );
    }

    const first = dayOf(show.date);
    const days = show.endDate ? `${format(first, 'EEE d MMM')} to ${format(dayOf(show.endDate), 'EEE d MMM')}` : format(first, 'EEEE d MMMM');
    const times = [show.time && clock(show.time), show.gates && t(show.time ? 'gates {time}' : 'Gates {time}', { time: clock(show.gates) })].filter(Boolean).join(', ');
    const place = [show.venue, show.city].filter(Boolean).join(', ');
    const map = show.mapUrl || (show.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null);
    const amount = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
    const price = show.free ? t('Free entry') : show.priceFrom ? t('From {price}', { price: amount(show.priceFrom) }) : null;

    const bar = (
        <ActionBar onShare={() => shareLink({ title: show.title, url: `${APP_ORIGIN}/shows/${encodeURIComponent(show.id)}` })}>
            {show.soldOut ? <BarStatus icon={Ticket}>{show.platform ? t('Sold out on {platform}.', { platform: show.platform }) : t('Sold out')}</BarStatus>
                : show.linkBroken ? <BarStatus icon={Hourglass}>{t('Tickets: check back soon.')}</BarStatus>
                    : <Button size="lg" href={goPath(show.go, 'show')} target="_blank" rel="noopener" className="flex-1">{show.platform ? t('Get tickets on {platform}', { platform: show.platform }) : t('Get tickets')}</Button>}
        </ActionBar>
    );

    return (
        <ExpandedPage
            {...frame}
            hero={<ExpandedHero whole image={show.image || brandThumb(show.title)} chips={[show.promoted && { label: t('Promoted'), tone: 'accent' }]} />}
            bar={bar}
        >
            <ExpandedTitle title={show.title}>
                <p className="text-[15px] text-gray-600 dark:text-zinc-400">{[show.type, show.age].filter(Boolean).join(' · ')}</p>
            </ExpandedTitle>

            <div className="flex items-center gap-3">
                <Button variant={going ? 'primary' : 'secondary'} icon={going ? Check : undefined} aria-pressed={going} onClick={tapGoing}>{going ? t('You’re going') : t('I’m going')}</Button>
                {count > 0 && <span className="text-[14px] font-semibold text-gray-600 dark:text-zinc-400">{count === 1 ? t('1 going') : t('{count} going', { count: count.toLocaleString('en-IN') })}</span>}
            </div>

            <SquadRow kind="show" id={show.id} />

            {show.code && !show.soldOut && <Code show={show} />}

            <Section>
                <div className="space-y-5">
                    <Field icon={CalendarDays} label={t('When')}><span className="block">{days}</span>{times && <span className="block text-gray-600 dark:text-zinc-400">{times}</span>}</Field>
                    <Field icon={MapPin} label={t('Where')}>
                        <span className="block">{place}</span>
                        {map && <a href={map} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-[32px] items-center gap-1.5 text-[14px] font-bold text-emerald-700 dark:text-neon-green"><Navigation size={14} /> {t('Get directions')}</a>}
                    </Field>
                    {price && <Field icon={Ticket} label={t('Tickets')}><span className="block">{price}</span>{!show.free && show.platform && <span className="block text-[14px] text-gray-600 dark:text-zinc-400">{t('Sold on {platform}. Check the final price there.', { platform: show.platform })}</span>}</Field>}
                    {show.lineup?.length > 0 && <Field icon={Mic2} label={t('Lineup')}>{show.lineup.join(', ')}</Field>}
                </div>
            </Section>

            {show.description && <Section title={t('About')}><p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{show.description}</p></Section>}

            <Report id={show.id} />
        </ExpandedPage>
    );
};

export default ShowPage;
