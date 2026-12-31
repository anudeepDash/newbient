import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import BadgePercent from '../../icons/badge-percent';
import ClipboardCheck from '../../icons/clipboard-check';
import ChevronRight from '../../icons/chevron-right';
import Coins from '../../icons/coins';
import BadgeCheck from '../../icons/badge-check';
import Hourglass from '../../icons/hourglass';
import IdCard from '../../icons/id-card';
import Megaphone from '../../icons/megaphone';
import Award from '../../icons/award';
import HeartHandshake from '../../icons/heart-handshake';
import Sticker from '../../components/brand/Sticker';
import SmoothImage from '../../components/app/SmoothImage';
import { Button, MetaPill } from '../../components/app';
import { askConfirm } from '../../components/ui/askConfirm';
import { brandThumb } from '../../lib/brandThumbs';
import { TASK_KINDS } from '../../lib/campus';
import { sizedImage } from '../../lib/image';
import { campusApi } from '../../lib/showsApi';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useT } from '../../i18n';
import { appPath } from '../host';
import AppNotFound from '../pages/AppNotFound';
import PageHeader, { PageBody } from '../pages/PageHeader';
import { EmptyState, GLASS, SectionHeader } from '../pages/parts';
import { useCampusOn } from './launch';
import { BrandLogo, CampusPanel, NameWithBadges, niceDay, rupees } from './parts';
import ProgramSheet from './ProgramSheet';
import TaskSheet from './TaskSheet';
import { setStudent, useCampus, useCampusHome } from './useCampus';

/*
 * /campus. Before verifying: what it is, and two doors (I'm a student, I want to
 * reach students). While an ID is checked, or sent back: where it stands. Verified:
 * your Campus ID, tasks, brands looking for ambassadors and student prices (api/_lib/campus.js).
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
        again: { icon: IdCard, title: t('We need another look'), body: student?.reason || t('Please send your details again.'), action: t('Send it again') },
        ended: { icon: Hourglass, title: t('Time to verify again'), body: t('We check once a year that you’re still in college.'), action: t('Verify again') },
    }[student?.status];
    return (
        <>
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
            <Row to={appPath('/campus/reach')} icon={Megaphone} title={t('I want to reach students')} body={t('For brands, organisers and college fests.')} />
        </>
    );
};

const CampusId = ({ s, brands }) => {
    const t = useT();
    return (
        <CampusPanel className="pt-10 sm:pt-8" artClass="right-2 top-0 w-[150px] sm:right-10 sm:w-[230px]">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-gray-600 dark:text-zinc-400">{t('Campus ID')}</p>
            <p className="mt-3 max-w-[calc(100%-8.5rem)] break-words font-heading text-[24px] font-extrabold leading-[1.1] tracking-[-0.03em] sm:max-w-[60%] sm:text-[30px]"><NameWithBadges name={s.name} brands={brands} label={(b) => t('Ambassador for {brand}', { brand: b.brand })} /></p>
            <p className="mt-4 text-[15px] font-semibold sm:mt-1.5 sm:max-w-[60%]">{s.college}</p>
            <p className="text-[14px] text-gray-600 dark:text-zinc-400">{[s.course, t('Class of {year}', { year: s.gradYear })].filter(Boolean).join(' · ')}</p>
            {brands.some(b => !b.over) && <p className="mt-2 text-[14px] font-bold sm:max-w-[60%]">{t('Ambassador for {brand}', { brand: brands.filter(b => !b.over).map(b => b.brand).join(', ') })}</p>}
            <p className="mt-3 flex items-center gap-1.5 text-[13px] font-bold text-emerald-700 dark:text-neon-green"><BadgeCheck size={16} />{t('Verified until {date}', { date: niceDay(s.until, { day: 'numeric', month: 'short', year: 'numeric' }) })}</p>
        </CampusPanel>
    );
};

const STATE = { sent: ['We’re checking it', 'default'], again: ['Send it again', 'warn'], done: ['Done', 'accent'] };

const Task = ({ task, onOpen }) => {
    const t = useT();
    const [label, tone] = STATE[task.mine?.status] || [];
    const full = !task.mine && task.left === 0;
    return (
        <button type="button" onClick={() => onOpen(task.id)} className={cn('flex w-full flex-col gap-3 rounded-[1.75rem] p-4 text-left transition-transform active:scale-[0.99] sm:p-5', GLASS)}>
            <span className="flex flex-wrap gap-1.5">
                <MetaPill label={task.by || t(TASK_KINDS[task.kind])} />
                {task.ambassadors && <MetaPill label={t('Ambassadors only')} tone="accent" />}
                {label && <MetaPill label={t(label)} tone={tone} />}
                {full ? <MetaPill label={t('Full')} /> : !task.mine && task.left !== null && task.left <= 20 && <MetaPill label={task.left === 1 ? t('1 place left') : t('{n} places left', { n: task.left })} tone="warn" />}
            </span>
            <span className="font-heading text-[18px] font-extrabold leading-[1.2] tracking-[-0.02em]">{task.title}</span>
            <span className="mt-auto flex items-end justify-between gap-3 text-[14px]">
                <span className="min-w-0 font-bold text-emerald-700 dark:text-neon-green">
                    {task.points > 0 && <span className="block">{t('+{n} NB points', { n: task.points })}</span>}
                    {task.extra && <span className="block">{task.extra}</span>}
                </span>
                <span className="shrink-0 text-gray-600 dark:text-zinc-400">{t('Ends {date}', { date: niceDay(task.ends) })}</span>
            </span>
        </button>
    );
};

const ASKED = { sent: ['You’ve applied', 'default'], picked: ['You’re in', 'accent'], no: ['Not this time', 'default'] };

const Program = ({ p, onOpen }) => {
    const t = useT();
    const [label, tone] = ASKED[p.mine?.status] || [];
    return (
        <button type="button" onClick={() => onOpen(p.id)} className={cn('flex w-full flex-col gap-3 rounded-[1.75rem] p-4 text-left transition-transform active:scale-[0.99] sm:p-5', GLASS)}>
            <span className="flex items-center gap-3">
                <BrandLogo src={p.logo} className="h-14 w-14" />
                <span className="min-w-0">
                    <span className="block break-words font-heading text-[18px] font-extrabold leading-[1.2] tracking-[-0.02em]">{p.brand}</span>
                    <span className="block text-[14px] text-gray-600 dark:text-zinc-400">{t('{from} to {to}', { from: niceDay(p.starts), to: niceDay(p.ends) })}</span>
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
        </button>
    );
};

/* Programmes that have ended. Theirs to keep, so it shows even once college is over. */
const Certificates = ({ brands }) => {
    const t = useT();
    const over = brands.filter(b => b.over);
    if (!over.length) return null;
    return (
        <section className="space-y-3">
            <SectionHeader title={t('Your certificates')} />
            <div className="grid gap-3 sm:grid-cols-2">{over.map(b => <Row key={b.id} to={appPath(`/campus/certificate/${b.id}`)} icon={Award} title={b.brand} body={t('{from} to {to}', { from: niceDay(b.starts), to: niceDay(b.ends, { day: 'numeric', month: 'short', year: 'numeric' }) })} />)}</div>
        </section>
    );
};

const Price = ({ p }) => {
    const t = useT();
    return (
        <Link to={appPath(`/shows/${p.id}`)} className="group block min-w-0">
            <span className="relative block aspect-[3/4] overflow-hidden rounded-2xl bg-[#0b0d12]">
                <SmoothImage whole src={sizedImage(p.image || brandThumb(p.title), 480)} placeholder={p.image ? sizedImage(p.image, 160) : undefined} alt="" className="h-full w-full object-cover" />
                <span className="absolute bottom-2.5 left-2.5 -rotate-3 rounded-lg border-2 border-black bg-neon-green px-2 py-0.5 font-heading text-[17px] font-black text-black shadow-[2px_2px_0_#000]">{rupees(p.price)}</span>
            </span>
            <span className="mt-2.5 block truncate text-[15px] font-bold">{p.title}</span>
            <span className="block truncate text-[13px] text-gray-600 dark:text-zinc-400">{[niceDay(p.date, { weekday: 'short', day: 'numeric', month: 'short' }), p.city].filter(Boolean).join(' · ')}</span>
            {(p.mine || p.left === 0 || p.was) && <span className="block truncate text-[13px] font-semibold text-gray-600 dark:text-zinc-400">{p.mine ? t('You have the code') : p.left === 0 ? t('All taken') : t('Usually {price}', { price: rupees(p.was) })}</span>}
        </Link>
    );
};

const Bones = () => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className="h-36 animate-pulse rounded-[1.75rem] bg-black/[0.05] dark:bg-white/[0.05]" />)}</div>;
const Failed = ({ error, onRetry }) => {
    const t = useT();
    return <EmptyState title={t('We couldn’t load this')} message={error} action={<Button variant="secondary" onClick={onRetry}>{t('Try again')}</Button>} />;
};

const Open = ({ student, brands }) => {
    const t = useT();
    const { home, error, reload } = useCampusHome();
    const [openId, setOpenId] = useState(null);
    const [programId, setProgramId] = useState(null);
    const [leaving, setLeaving] = useState(false);
    const task = home?.tasks.find(x => x.id === openId) || null;
    const leave = async () => {
        const yes = await askConfirm({ title: t('Remove your student details?'), body: t('We delete your college, course and anything you’ve sent for tasks, and you’d have to verify again to come back. You also stop being an ambassador and lose any certificates here, so save those first. Your NB points stay.'), confirmLabel: t('Remove'), cancelLabel: t('Keep them'), danger: true });
        if (!yes) return;
        setLeaving(true);
        const r = await campusApi('leave');
        setLeaving(false);
        if (!r.ok) { toast(r.error, 'error'); return; }
        setStudent(r.data.student);
        toast(t('Your student details are gone.'));
    };
    // What you can still do first, then what's with us, then what's done.
    const order = { again: 0, sent: 3, done: 4 };
    const place = (x) => order[x.mine?.status] ?? (x.left === 0 ? 2 : 1);
    const tasks = [...(home?.tasks || [])].sort((a, b) => place(a) - place(b));
    return (
        <>
            <CampusId s={student} brands={brands} />
            {!home && error ? <Failed error={error} onRetry={reload} /> : (
                <>
                    <section className="space-y-3">
                        <SectionHeader title={t('Tasks')} />
                        {!home ? <Bones /> : tasks.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{tasks.map(x => <Task key={x.id} task={x} onOpen={setOpenId} />)}</div>
                            : <EmptyState icon={ClipboardCheck} title={t('No tasks right now')} message={t('New ones show up here.')} />}
                    </section>
                    {home && (
                        <section className="space-y-3">
                            <SectionHeader title={t('Be a brand’s ambassador')} />
                            {home.programs.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{home.programs.map(p => <Program key={p.id} p={p} onOpen={setProgramId} />)}</div>
                                : <EmptyState icon={HeartHandshake} title={t('No brands looking right now')} message={t('When one wants students at your college, you can apply here.')} />}
                        </section>
                    )}
                    <Certificates brands={brands} />
                    {home && (
                        <section className="space-y-3">
                            <SectionHeader title={t('Student prices')} />
                            {home.prices.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">{home.prices.map(p => <Price key={p.id} p={p} />)}</div>
                                : <EmptyState icon={BadgePercent} title={t('No student prices right now')} message={t('When an organiser agrees one, it shows up here.')} action={<Button variant="secondary" to={appPath('/explore')}>{t('See what’s on')}</Button>} />}
                        </section>
                    )}
                </>
            )}
            <button type="button" onClick={leave} disabled={leaving} className="h-11 text-[14px] font-semibold text-gray-600 underline underline-offset-4 disabled:opacity-50 dark:text-zinc-400">{t('Remove my student details')}</button>
            <TaskSheet task={task} onClose={() => setOpenId(null)} />
            <ProgramSheet program={home?.programs.find(x => x.id === programId) || null} onClose={() => setProgramId(null)} />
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
    if (!on) return authReady ? <AppNotFound /> : null;
    const verified = student?.status === 'verified';
    return (
        <PageBody>
            {verified
                ? <PageHeader title={t('Hey,')} highlight={`${student.name.split(/\s+/)[0]}.`} />
                : <PageHeader title={t('College,')} highlight={t('but better.')} />}
            {uid && !student ? (error ? <Failed error={error} onRetry={reload} /> : <Bones />) : verified ? <Open student={student} brands={brands} /> : <><Doors student={student} /><Certificates brands={brands} /></>}
        </PageBody>
    );
};

export default CampusPage;
