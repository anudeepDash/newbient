import React, { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import Bell from '../../icons/bell';
import BellRing from '../../icons/bell-ring';
import CalendarDays from '../../icons/calendar-days';
import Mic2 from '../../icons/mic-vocal';
import MapPin from '../../icons/map-pin';
import Navigation from '../../icons/navigation';
import Ticket from '../../icons/ticket';
import Tag from '../../icons/tag';
import Check from '../../icons/check';
import Copy from '../../icons/copy';
import Hourglass from '../../icons/hourglass';
import ShieldCheck from '../../icons/shield-check';
import Timer from '../../icons/timer';
import { Button, Field, Section, Stat, StatRow } from '../../components/app';
import ArtistLineup from '../../components/app/ArtistLineup';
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
import { clock, quickFacts, timeRange } from '../tickets/eventDetails';
import FactBadges from '../tickets/FactBadges';
import { ROW } from '../pages/DetailLayout';
import { ActionBar, BackButton, BarStatus, ExpandedHero, ExpandedMissing, ExpandedPage, ExpandedSkeleton, ExpandedTitle, useCloseExpanded } from '../pages/ExpandedCard';
import { useT } from '../../i18n';
import SquadRow from '../squads/SquadRow';
import PlanRow from '../plan/PlanRow';
import StudentPrice from '../campus/StudentPrice';
import { useLearnFrom } from '../home/useLearnFrom';
import CreatorLink, { useCameBy } from './CreatorLink';
import { useGoing, useShowDetails, useShowListings } from './useShowListings';

/*
 * /shows/:id: a show whose tickets are sold somewhere else. What it is, when,
 * where, who's playing with songs to hear, the kinds of ticket, what to know
 * before going, our code when there is one, and one button to the ticket page
 * through our counted link (/go/:code). "I'm going" is one tap, and a reminder
 * the day before is one more. The list's copy shows at once; the rest follows.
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

const amount = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/* What the ticket site sells, cheapest first; the long tail waits behind "Show all". */
const TicketTypes = ({ types }) => {
    const t = useT();
    const [all, setAll] = useState(false);
    const shown = all ? types : types.slice(0, 4);
    return (
        <div className={`px-4 ${ROW}`}>
            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {shown.map(x => (
                    <li key={`${x.name}-${x.price}`} className="flex items-baseline justify-between gap-4 py-3 text-[15px]">
                        <span className={`min-w-0 break-words font-semibold ${x.soldOut ? 'text-gray-600 dark:text-zinc-400' : ''}`}>{x.name}</span>
                        <span className={`shrink-0 ${x.soldOut ? 'text-[13px] text-gray-600 dark:text-zinc-400' : 'font-bold tabular-nums'}`}>{x.soldOut ? t('Sold out') : amount(x.price)}</span>
                    </li>
                ))}
            </ul>
            {types.length > 4 && !all && <button type="button" onClick={() => setAll(true)} className="h-11 w-full text-[14px] font-bold text-emerald-700 dark:text-neon-green">{t('Show all {n}', { n: types.length })}</button>}
        </div>
    );
};

const ShowPage = ({ overlay = false }) => {
    const t = useT();
    const { id } = useParams();
    const location = useLocation();
    const by = useCameBy(id, location.search);
    const { shows, loaded } = useShowListings();
    const details = useShowDetails(id);
    const listed = shows.find(s => s.id === id) || null;
    const show = listed || details.show ? { ...listed, ...details.show } : null;
    const close = useCloseExpanded(appPath('/explore'));
    const { run } = useAuthGate();
    const { going, count, setGoing, remind, setRemind } = useGoing(show);
    useLearnFrom(show ? { key: `listing:${id}`, kind: 'shows', title: show.title, genre: show.type, lineup: show.lineup } : null);
    useDynamicMeta({ page: 'show', ...(show ? { title: show.title } : {}) });

    const change = async (on) => { const r = await setGoing(on); if (!r.ok) toast(r.error, 'error'); };
    // Said "I'm going" signed out: it's done as soon as they're back.
    useResumeIntent(INTENTS.showGoing, (payload) => { if (payload?.id === id) change(true); });
    const tapRemind = async () => {
        const r = await setRemind(!remind);
        if (!r.ok) { toast(r.error, 'error'); return; }
        if (remind) return;
        toast(t('We’ll remind you the day before.'));
        // Asked for only here, on a tap. Without it the reminder still shows under the bell in the app.
        import('../../lib/notifications').then(m => m.requestNotificationPermission()).catch(() => {});
    };
    const tapGoing = () => run({ type: INTENTS.showGoing, payload: { id } }, () => change(!going));

    const frame = { overlay, onClose: close, back: <BackButton to={appPath('/explore')}>{t('Explore')}</BackButton>, label: show?.title || t('Show') };
    if (!show) {
        return (
            <ExpandedPage {...frame} body={loaded && details.done
                ? <ExpandedMissing title={t('This show isn’t listed any more')} message={t('It may have happened already.')} action={<Button to={appPath('/explore')}>{t('See what’s on')}</Button>} />
                : <ExpandedSkeleton />} />
        );
    }

    const first = dayOf(show.date);
    const days = show.endDate ? `${format(first, 'EEE d MMM')} to ${format(dayOf(show.endDate), 'EEE d MMM')}` : format(first, 'EEEE d MMMM');
    // The same facts, worded the same way, as on our own event pages.
    const like = { date: show.date, time: show.time, endTime: show.endDate ? '' : show.endTime, doorsOpen: show.gates, info: { ...show.info, ageLimit: show.age } };
    const facts = quickFacts(like);
    const factOf = (key) => facts.find(f => f.key === key)?.value;
    const badges = facts.filter(f => !['age', 'duration'].includes(f.key));
    const times = show.time ? (like.endTime ? timeRange(like) : clock(show.time)) : '';
    const artists = show.artists || [];
    // Names alone read better as a line than as a row of blank circles.
    const plain = !artists.some(a => a.image || a.songs?.length || a.spotify || a.bio);
    const names = artists.length ? artists.map(a => a.name) : show.lineup || [];
    const place = [show.venue, show.city].filter(Boolean).join(', ');
    const map = show.mapUrl || (show.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null);
    const price = show.free ? t('Free entry') : show.priceFrom ? t('From {price}', { price: amount(show.priceFrom) }) : null;

    const bar = (
        <ActionBar onShare={() => shareLink({ title: show.title, url: `${APP_ORIGIN}/shows/${encodeURIComponent(show.id)}` })}>
            {show.soldOut ? <BarStatus icon={Ticket}>{show.platform ? t('Sold out on {platform}.', { platform: show.platform }) : t('Sold out')}</BarStatus>
                : show.linkBroken ? <BarStatus icon={Hourglass}>{t('Tickets: check back soon.')}</BarStatus>
                    : <Button size="lg" href={goPath(show.go, 'show', by)} target="_blank" rel="noopener" className="flex-1">{show.platform ? t('Get tickets on {platform}', { platform: show.platform }) : t('Get tickets')}</Button>}
        </ActionBar>
    );

    return (
        <ExpandedPage
            {...frame}
            hero={<ExpandedHero whole image={show.image || brandThumb(show.title)} chips={[show.promoted && { label: t('Promoted'), tone: 'accent' }]} />}
            bar={bar}
        >
            <ExpandedTitle title={show.title}>
                {show.type && <p className="text-[15px] text-gray-600 dark:text-zinc-400">{show.type}</p>}
                <StatRow>
                    <Stat label={t('Age')} value={factOf('age')} icon={ShieldCheck} />
                    <Stat label={t('Duration')} value={factOf('duration')} icon={Timer} />
                </StatRow>
            </ExpandedTitle>

            <div className="flex flex-wrap items-center gap-3">
                <Button variant={going ? 'primary' : 'secondary'} icon={going ? Check : undefined} aria-pressed={going} onClick={tapGoing}>{going ? t('You’re going') : t('I’m going')}</Button>
                {count > 0 && <span className="text-[14px] font-semibold text-gray-600 dark:text-zinc-400">{count === 1 ? t('1 going') : t('{count} going', { count: count.toLocaleString('en-IN') })}</span>}
                {going && <Button variant="secondary" icon={remind ? BellRing : Bell} aria-pressed={remind} onClick={tapRemind}>{remind ? t('Reminder on') : t('Remind me')}</Button>}
            </div>

            <div className="space-y-2">
                <SquadRow kind="show" id={show.id} />
                <PlanRow kind="show" id={show.id} />
            </div>
            <CreatorLink key={show.id} show={show} />

            <StudentPrice key={`student-${show.id}`} show={show} />
            {show.code && !show.soldOut && <Code show={show} />}

            <Section title={t('Details')}>
                <div className={`divide-y divide-black/[0.05] px-4 dark:divide-white/[0.06] ${ROW}`}>
                    <Field icon={CalendarDays} label={t('When')}><span className="block">{days}</span>{times && <span className="block text-[13.5px] font-medium text-gray-600 dark:text-zinc-400">{times}</span>}</Field>
                    <Field icon={MapPin} label={t('Where')}>
                        <span className="block">{place}</span>
                        {show.address && <span className="block text-[13.5px] font-medium text-gray-600 dark:text-zinc-400">{show.address}</span>}
                        {map && <a href={map} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-[32px] items-center gap-1.5 text-[14px] font-bold text-emerald-700 dark:text-neon-green"><Navigation size={14} /> {t('Get directions')}</a>}
                    </Field>
                    {price && <Field icon={Ticket} label={t('Tickets')}><span className="block">{price}</span>{!show.free && show.platform && <span className="block text-[13.5px] font-medium text-gray-600 dark:text-zinc-400">{t('Sold on {platform}. Check the final price there.', { platform: show.platform })}</span>}</Field>}
                    {plain && names.length > 0 && <Field icon={Mic2} label={t('Line-up')}>{names.join(', ')}</Field>}
                    <FactBadges facts={badges} />
                </div>
            </Section>

            {!plain && <Section title={t('Line-up')}><ArtistLineup key={show.id} lineup={artists} /></Section>}

            {show.ticketTypes?.length > 1 && !show.soldOut && <Section title={t('Ticket types')}><TicketTypes types={show.ticketTypes} /></Section>}

            {show.know?.length > 0 && (
                <Section title={t('Things to know')}>
                    <ul className={`space-y-2 px-4 py-3.5 ${ROW}`}>
                        {show.know.map(line => <li key={line} className="flex gap-2.5 text-[14.5px] text-gray-700 dark:text-zinc-300"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-neon-green" /> {line}</li>)}
                    </ul>
                </Section>
            )}

            {show.description && <Section title={t('About')}><p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{show.description}</p></Section>}

            <Report id={show.id} />
        </ExpandedPage>
    );
};

export default ShowPage;
