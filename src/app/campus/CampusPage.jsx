import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useStableLocation } from '../../hooks/useStableLocation';
import ClipboardCheck from '../../icons/clipboard-check';
import BadgePercent from '../../icons/badge-percent';
import ChevronRight from '../../icons/chevron-right';
import Coins from '../../icons/coins';
import Hourglass from '../../icons/hourglass';
import IdCardIcon from '../../icons/id-card';
import Megaphone from '../../icons/megaphone';
import Award from '../../icons/award';
import Send from '../../icons/send';
import BriefcaseBusiness from '../../icons/briefcase-business';
import HeartHandshake from '../../icons/heart-handshake';
import { Button, MetaPill } from '../../components/app';
import { campusApi } from '../../lib/showsApi';
import { PROGRAM_KINDS, kindOf, programWords } from '../../lib/campusRoles';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAppStore, useCapability } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useT } from '../../i18n';
import { appPath } from '../host';
import { useNearCity } from '../explore/useNearCity';
import { PosterGrid } from '../explore/Listing';
import { SpotlightSkeleton } from '../home/Spotlight';
import { useHomeItems } from '../home/useHomeItems';
import { usePicks } from '../picks/usePicks';
import { useAppContent } from '../useAppContent';
import AppNotFound from '../pages/AppNotFound';
import PageHeader, { PageBody } from '../pages/PageHeader';
import Headline from '../pages/Headline';
import { EmptyState, GLASS, SectionHeader } from '../pages/parts';
import art from '../../assets/campus/campus.webp';
import { CampusBadgeUnlock } from './BadgeSheets';
import { useConfirm } from './ConfirmSheet';
import AlertsRow from './AlertsRow';
import BadgesStrip from './BadgesStrip';
import CampusLead from './CampusLead';
import { DetailsRow, DetailsSheet } from './DetailsForm';
import CampusMoves from './CampusMoves';
import { campusLead, campusMoves, openHere, studentShows, todayIST } from './campusRows';
import NewbiId from './NewbiId';
import { clearNext, nextPath, readNext } from './nextProgram';
import { useCampusOn } from './launch';
import { BrandLogo, BrandChip, CampusPanel, niceDay } from './parts';
import { PriceCard } from './PriceCard';
import ProgramSheet from './ProgramSheet';
import LockedTask from './LockedTask';
import TaskSheet from './TaskSheet';
import { setStudent, useCampus, useCampusHome, useCampusOpen } from './useCampus';
import { useCampusBadges } from './useCampusBadges';

/*
 * /campus. Before verifying: what it is and the way in (while an ID is checked, or sent back:
 * where it stands), then what's really open, for anyone to look through: programmes, tasks,
 * shows for students. Verifying is asked for only when they apply or start a task.
 * Verified, top to bottom, in the order it matters (campusRows.js decides):
 *   hello, with the streak, points and your Newbi ID a tap away (NewbiId.jsx)
 *   the lead, one big thing, when there is one · Your move · your badges
 *   student prices · ambassador programmes, internships, event work · shows listed for students
 *   what you've sent · certificates · what opens here and isn't open now
 * Only shows the team lists for students are here ("Show on Campus" or a student price);
 * everything else that's on is Explore's. A section with nothing in it isn't drawn.
 * ?task= and ?brand= open that task or programme (share.js sends these links; before verifying,
 * a task opens as LockedTask and a programme as its own page), ?details=1 your saved details, so a card or a message can link to it.
 */

const toast = (msg, tone = 'success') => useLegacyStore.getState().addToast?.(msg, tone);

const Row = ({ to, icon: Icon, title, body }) => (
    <Link to={to} className={cn('flex items-center gap-4 rounded-[1.75rem] p-4', GLASS)}>
        <Icon size={36} variant="sticker" className="shrink-0" />
        <span className="min-w-0 flex-1">
            <span className="block font-heading text-[17px] font-extrabold tracking-[-0.02em]">{title}</span>
            <span className="block text-[14px] text-gray-600 dark:text-zinc-400">{body}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-gray-400" />
    </Link>
);

/* What it is, and where your verification stands. */
const Doors = ({ student }) => {
    const t = useT();
    const says = {
        pending: { icon: Hourglass, title: t('We’re checking your ID'), body: t('A person on our team looks at it. We’ll tell you in the app when it’s done.') },
        again: { icon: IdCardIcon, title: t('We need another look'), body: student?.reason || t('Please send your details again.'), action: t('Send it again') },
        ended: { icon: Hourglass, title: t('Time to verify again'), body: t('We check once a year that you’re still in college.'), action: t('Verify again') },
    }[student?.status];
    return (
        <CampusPanel className="pt-24 sm:pt-8" artClass="left-1/2 top-0 w-[230px] -translate-x-1/2 sm:left-auto sm:right-8 sm:w-[300px] sm:translate-x-0 lg:right-14 lg:w-[380px]">
            <div className="space-y-3 pt-24 sm:max-w-[52%] sm:py-6 lg:py-12">
                {says ? (
                    <>
                        <h2 className="flex items-start gap-3 font-heading text-[24px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[32px]"><says.icon size={28} variant="sticker" className="mt-0.5 shrink-0" />{says.title}</h2>
                        <p className="text-[15px] text-gray-700 dark:text-zinc-300 lg:text-[17px]">{says.body}</p>
                        {says.action && <Button to={appPath('/campus/verify')}>{says.action}</Button>}
                    </>
                ) : (
                    <>
                        <h2 className="font-heading text-[24px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[34px]">{t('Verify once. Campus opens.')}</h2>
                        <ul className="space-y-2 text-[15px] text-gray-700 dark:text-zinc-300 lg:text-[17px]">
                            <li className="flex gap-2.5"><BadgePercent size={19} className="mt-0.5 shrink-0 text-emerald-600 dark:text-neon-green" />{t('Student prices, agreed with the organisers')}</li>
                            <li className="flex gap-2.5"><Coins size={19} className="mt-0.5 shrink-0 text-emerald-600 dark:text-neon-green" />{t('Tasks that earn you NB points')}</li>
                            <li className="flex gap-2.5"><HeartHandshake size={19} className="mt-0.5 shrink-0 text-emerald-600 dark:text-neon-green" />{t('Be a brand’s ambassador at your college')}</li>
                        </ul>
                        <Button size="lg" to={appPath('/campus/verify')}>{t('Verify my college')}</Button>
                    </>
                )}
            </div>
        </CampusPanel>
    );
};

/* A link to a task that has ended, filled up or isn't for them: says so once, and the page stays. */
const useGoneTask = (id, tasks, close) => {
    const t = useT();
    const gone = Boolean(id && tasks && !tasks.some(x => x.id === id));
    useEffect(() => { if (gone) { toast(t('That task isn’t open to you any more.'), 'info'); close(); } }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
};

const STATE = { sent: ['We’re checking it', 'default'], done: ['Done', 'accent'] };

/* What you've already sent: small, under what's still to do. */
const SentTasks = ({ tasks }) => {
    const t = useT();
    if (!tasks.length) return null;
    return (
        <section className="space-y-3">
            <SectionHeader title={t('Your tasks')} />
            <ul className={cn('divide-y divide-black/[0.06] rounded-[1.75rem] px-4 dark:divide-white/[0.08] sm:px-5', GLASS)}>
                {tasks.map((x) => {
                    const [label, tone] = STATE[x.mine.status];
                    return (
                        <li key={x.id}>
                            <Link to={appPath(`/campus?task=${x.id}`)} className="flex min-h-[60px] items-center justify-between gap-3 py-3">
                                <span className="min-w-0"><span className="block truncate text-[15px] font-bold">{x.title}</span>{x.points > 0 && <span className="block text-[13px] text-gray-600 dark:text-zinc-400">{t('{n} NB points', { n: x.points })}</span>}</span>
                                <MetaPill label={t(label)} tone={tone} />
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

const ASKED = { sent: ['You’ve applied', 'default'], picked: ['You’re in', 'accent'], no: ['Not this time', 'default'] };

const Program = ({ p, to }) => {
    const t = useT();
    const [label, tone] = ASKED[p.mine?.status] || [];
    return (
        <Link to={to || appPath(`/campus?brand=${p.id}`)} className={cn('flex w-full flex-col gap-3 rounded-[1.75rem] p-4 transition-transform active:scale-[0.99] sm:p-5', GLASS)}>
            <span className="flex items-center gap-3">
                <BrandLogo src={p.logo} className="h-14 w-14" />
                <span className="min-w-0">
                    <span className="block break-words font-heading text-[18px] font-extrabold leading-[1.2] tracking-[-0.02em]">{kindOf(p) === 'ambassador' ? p.brand : p.role}</span>
                    {kindOf(p) !== 'ambassador' && <span className="block truncate text-[14px] font-semibold">{p.brand}</span>}
                    <span className="block text-[14px] text-gray-600 dark:text-zinc-400">{[to && p.city, t('{from} to {to}', { from: niceDay(p.starts), to: niceDay(p.ends) })].filter(Boolean).join(' · ')}</span>
                </span>
            </span>
            <span className="text-[15px] font-bold text-emerald-700 dark:text-neon-green">{p.gets}</span>
            <span className="mt-auto flex flex-wrap items-center gap-1.5">
                {label ? <MetaPill label={t(label)} tone={tone} /> : (
                    <>
                        <MetaPill label={p.left === 1 ? t('1 place left') : t('{n} places left', { n: p.left })} tone={p.left <= 5 ? 'warn' : 'default'} />
                        <MetaPill label={t('Apply by {date}', { date: niceDay(p.closes) })} />
                    </>
                )}
            </span>
        </Link>
    );
};

/* Programmes by kind: brand ambassadors, internships, event work. `toPage` opens each one's own page, which anyone can read. */
const Programs = ({ programs, toPage }) => {
    const t = useT();
    return Object.entries(PROGRAM_KINDS).map(([kind, { group }]) => {
        const list = programs.filter(p => kindOf(p) === kind);
        return list.length > 0 && (
            <section key={kind} className="space-y-3">
                <SectionHeader title={t(group)} />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map(p => <Program key={p.id} p={p} to={toPage ? appPath(`/campus/apply/${p.id}`) : undefined} />)}</div>
            </section>
        );
    });
};

/* Programmes that have ended. Theirs to keep, so it shows even once college is over. */
const Certificates = ({ brands }) => {
    const t = useT();
    const over = brands.filter(b => b.over);
    if (!over.length) return null;
    return (
        <section className="space-y-3">
            <SectionHeader title={t('Your certificates')} />
            <div className="grid gap-3 sm:grid-cols-2">{over.map(b => <Row key={b.id} to={appPath(`/campus/certificate/${b.id}`)} icon={Award} title={kindOf(b) === 'ambassador' ? b.brand : programWords(b).is} body={t('{from} to {to}', { from: niceDay(b.starts), to: niceDay(b.ends, { day: 'numeric', month: 'short', year: 'numeric' }) })} />)}</div>
        </section>
    );
};

const Bones = () => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className="h-36 animate-pulse rounded-[1.75rem] bg-black/[0.05] dark:bg-white/[0.05]" />)}</div>;
const Failed = ({ error, onRetry }) => {
    const t = useT();
    return <EmptyState title={t('We couldn’t load this')} message={error} action={<Button variant="secondary" onClick={onRetry}>{t('Try again')}</Button>} />;
};

/* What opens on Campus and isn't open right now, so the page says what it's for even on a quiet day. */
const Soon = ({ home }) => {
    const t = useT();
    const none = [
        !home.tasks.length && { icon: ClipboardCheck, title: t('Tasks'), body: t('Do one, send proof, get NB points.') },
        !home.prices.length && { icon: BadgePercent, title: t('Student prices'), body: t('Lower prices on shows, agreed with the organiser.') },
        !home.programs.some(p => kindOf(p) === 'ambassador') && { icon: HeartHandshake, title: t('Brand ambassadors'), body: t('Represent a brand at your college, with a certificate at the end.') },
        !home.programs.some(p => kindOf(p) !== 'ambassador') && { icon: BriefcaseBusiness, title: t('Internships and event work'), body: t('Roles at Newbi, at brands and at shows, open to students here.') },
    ].filter(Boolean);
    if (!none.length) return null;
    return (
        <section className={cn('rounded-[2rem] p-5 sm:p-7', GLASS)}>
            <h2 className="font-heading text-[20px] font-extrabold tracking-[-0.03em] lg:text-[24px]">{t('Opens here next')}</h2>
            <ul className={cn('mt-4 grid gap-4', none.length > 1 && 'lg:grid-cols-2 lg:gap-6')}>
                {none.map(x => (
                    <li key={x.title} className="flex items-center gap-4">
                        <x.icon size={40} variant="sticker" className="shrink-0 -rotate-6" />
                        <span className="min-w-0"><span className="block font-heading text-[17px] font-extrabold leading-tight tracking-[-0.02em]">{x.title}</span><span className="block text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{x.body}</span></span>
                    </li>
                ))}
            </ul>
            <p className="mt-5 text-[14px] text-gray-600 dark:text-zinc-400">{t('None open right now. The next one goes to the top of this page.')}</p>
        </section>
    );
};

/* Shows listed for students, and nothing else from Explore. */
const StudentShows = ({ items }) => {
    const t = useT();
    if (!items.length) return null;
    return <section className="space-y-3"><SectionHeader title={t('Shows for students')} /><PosterGrid items={items} withCity /></section>;
};

const Open = ({ student, brands, items, showsReady, city }) => {
    const t = useT();
    const { home, error, reload } = useCampusHome();
    const [params, setParams] = useSearchParams();
    const [leaving, setLeaving] = useState(false);
    const [ask, confirmSheet] = useConfirm();
    const isCreator = useCapability('creator');
    const { badges, ready: badgesReady } = useCampusBadges();
    const uid = useAppStore(s => s.authUser?.uid);
    const closeSheet = () => setParams({}, { replace: true });
    useGoneTask(params.get('task'), home?.tasks, closeSheet);
    const leave = async () => {
        const yes = await ask({ title: t('Remove your student details?'), body: t('We delete your college, course, saved details and anything you’ve sent for tasks, and you’d have to verify again to come back. You also leave any brand’s programme and lose any certificates here, so save those first. Your NB points stay.'), yes: t('Remove them'), no: t('Keep them') });
        if (!yes) return;
        setLeaving(true);
        const r = await campusApi('leave');
        setLeaving(false);
        if (!r.ok) { toast(r.error, 'error'); return; }
        setStudent(r.data.student);
        toast(t('Your student details are gone.'));
    };
    // If Campus itself couldn't load, the shows still do.
    const mine = home || { tasks: [], programs: [], prices: [] };
    // What they came for before they had to verify, until they've applied, or opened the task (or it's gone).
    const [wanted, setWanted] = useState(() => readNext(todayIST()));
    const forTask = wanted?.kind === 'task';
    const met = Boolean(wanted && home && (forTask
        ? params.get('task') === wanted.id || !home.tasks.some(x => x.id === wanted.id && !x.mine)
        : home.programs.some(p => p.id === wanted.id && p.mine)));
    useEffect(() => { if (met) { clearNext(wanted.id); setWanted(null); } }, [met, wanted]);
    const shows = studentShows({ items, city, priced: mine.prices.map(p => p.id) });
    const lead = campusLead({ ...mine, brands, shows, today: todayIST() });
    // A show leads only once we know nothing of theirs should, so it doesn't change under them.
    const settled = Boolean(home || error) && (Boolean(lead && lead.kind !== 'show') || showsReady);
    const moves = campusMoves({ tasks: mine.tasks, lead, isCreator });
    const prices = mine.prices.filter(p => !(lead?.kind === 'price' && lead.price.id === p.id));
    const programs = mine.programs.filter(p => !(lead?.kind === 'program' && lead.program.id === p.id));
    const sent = mine.tasks.filter(x => ['sent', 'done'].includes(x.mine?.status)).sort((a, b) => (a.mine.status === 'done') - (b.mine.status === 'done'));
    const otherShows = lead?.kind === 'show' ? shows.slice(1) : shows;
    return (
        <>
            {error && !home && <Failed error={error} onRetry={reload} />}
            {wanted && !met && (home || !forTask) && <Row to={appPath(nextPath(wanted))} icon={forTask ? ClipboardCheck : Send} title={forTask ? t('The task you came for') : t('Finish applying')} body={wanted.title} />}
            {!settled ? <SpotlightSkeleton /> : <CampusLead lead={lead} />}
            {settled && <CampusMoves moves={moves} />}
            {settled && <BadgesStrip badges={badges} />}
            {prices.length > 0 && (
                <section className="space-y-3">
                    <SectionHeader title={t('Student prices')} />
                    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">{prices.map(p => <PriceCard key={p.id} p={p} />)}</div>
                </section>
            )}
            <Programs programs={programs} />
            {settled && <StudentShows items={otherShows} />}
            <SentTasks tasks={sent} />
            <Certificates brands={brands} />
            {settled && home && <Soon home={home} />}
            <DetailsRow student={student} onOpen={() => setParams({ details: '1' }, { replace: true })} />
            <AlertsRow student={student} />
            <button type="button" onClick={leave} disabled={leaving} className="h-11 text-[14px] font-semibold text-gray-600 underline underline-offset-4 disabled:opacity-50 dark:text-zinc-400">{t('Remove my student details')}</button>
            {/* The campus, faded into the foot of the page. */}
            <img src={art} alt="" width={720} height={602} loading="lazy" className="pointer-events-none mx-auto !mt-0 w-[86%] max-w-[520px] select-none opacity-[0.16] [mask-image:linear-gradient(to_bottom,#000_45%,transparent_96%)] dark:opacity-[0.2]" />
            <TaskSheet task={mine.tasks.find(x => x.id === params.get('task')) || null} onClose={closeSheet} />
            <DetailsSheet open={params.get('details') === '1'} student={student} onClose={closeSheet} />
            {confirmSheet}
            <CampusBadgeUnlock uid={uid ? `campus:${uid}` : null} badges={badges} ready={badgesReady && !params.toString()} />
            <ProgramSheet program={mine.programs.find(x => x.id === params.get('brand')) || null} onClose={closeSheet} />
        </>
    );
};

/* Not verified yet: the way in, then everything that's open, to look through first. */
const Before = ({ student, brands, shows, showsReady, city }) => {
    const t = useT();
    const { open, error, reload } = useCampusOpen();
    const isCreator = useCapability('creator');
    const here = openHere({ ...open, city });
    const [params, setParams] = useSearchParams();
    const closeSheet = () => setParams({}, { replace: true });
    // From a link, so it opens even when it's another city's.
    const asked = params.get('task');
    const task = open?.tasks.find(x => x.id === asked);
    useGoneTask(asked, open?.tasks, closeSheet);
    const moves = campusMoves({ tasks: here.tasks, isCreator }).filter(m => m.kind !== 'fest');
    return (
        <>
            <Doors student={student} />
            {!open ? (error ? <Failed error={error} onRetry={reload} /> : <Bones />) : <Programs programs={here.programs} toPage />}
            <CampusMoves moves={moves} locked={student?.status === 'pending' ? t('After your ID check') : t('Verify to do it')} />
            <Certificates brands={brands} />
            {showsReady && <StudentShows items={shows} />}
            {open && showsReady && <Soon home={{ ...here, prices: shows.filter(s => s.studentPrice) }} />}
            <Row to={appPath('/campus/reach')} icon={Megaphone} title={t('I want to reach students')} body={t('For brands, organisers and college fests.')} />
            <LockedTask task={task ? { ...task, mine: null, left: null } : null} pending={student?.status === 'pending'} onClose={closeSheet} />
        </>
    );
};

const CampusPage = () => {
    const t = useT();
    useDynamicMeta({ page: 'campus' });
    const on = useCampusOn();
    const authReady = useAppStore(s => s.authReady);
    const uid = useAppStore(s => s.authUser?.uid);
    const { student, brands, error, reload } = useCampus();
    useAppContent({ campaigns: false });
    const location = useStableLocation();
    const { items, loaded: showsReady } = useHomeItems(location);
    const { picks } = usePicks();
    const [params] = useSearchParams();
    const { city } = useNearCity(student?.city || picks?.city || '');
    const shows = useMemo(() => studentShows({ items, city }), [items, city]);
    if (!on) return authReady ? <AppNotFound /> : null;
    const verified = student?.status === 'verified';
    // A programme's link from someone else's Campus: its own page, which they can read.
    const brand = params.get('brand');
    if (brand && !verified && authReady && (!uid || student)) return <Navigate to={appPath(`/campus/apply/${encodeURIComponent(brand)}`)} replace />;
    return (
        <PageBody>
            {verified ? (
                // Their college, their campus. The ID is the photo beside it, a tap away.
                <Headline before={student.college} title={t('{name}’s', { name: student.name.split(/\s+/)[0] })} word={t('campus.')}>
                    <div className="flex min-w-0 items-center gap-2.5 lg:max-w-[50%] lg:shrink-0"><NewbiId s={student} brands={brands} /><BrandChip brands={brands} /></div>
                </Headline>
            ) : <PageHeader title={t('College,')} highlight={t('but better.')} />}
            {uid && !student ? (error ? <Failed error={error} onRetry={reload} /> : <Bones />) : verified ? <Open student={student} brands={brands} items={items} showsReady={showsReady} city={city} />
                : <Before student={student} brands={brands} shows={shows} showsReady={showsReady} city={city} />}
        </PageBody>
    );
};

export default CampusPage;
