import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Award from '../../icons/award';
import BadgePercent from '../../icons/badge-percent';
import Camera from '../../icons/camera';
import ClipboardCheck from '../../icons/clipboard-check';
import Flame from '../../icons/flame';
import HeartHandshake from '../../icons/heart-handshake';
import Ticket from '../../icons/ticket';
import { Button } from '../../components/app';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { CAMPUS_FAMILIES } from '../../lib/campusBadges';
import { useAppStore } from '../../lib/store/appStore';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { TrophyCase } from '../creator/badges/BadgesTab';
import { BadgeTile } from '../creator/badges/BadgeParts';
import { appPath } from '../host';
import AppNotFound from '../pages/AppNotFound';
import { BackButton } from '../pages/ExpandedCard';
import PageHeader, { PageBody } from '../pages/PageHeader';
import { EmptyState } from '../pages/parts';
import { CampusBadgeSheet } from './BadgeSheets';
import { useCampusOn } from './launch';
import { useCampus } from './useCampus';
import { useCampusBadges } from './useCampusBadges';

/* /campus/badges: every student badge, in the trophy case creators have (creator/badges/BadgesTab). */
const GO = {
    photo: { label: 'Add your photo', icon: Camera, to: '/campus?id=1' },
    streak: { label: 'Claim today’s points', icon: Flame, to: '/campus' },
    tasks: { label: 'See the tasks', icon: ClipboardCheck, to: '/campus' },
    brands: { label: 'See the brands', icon: HeartHandshake, to: '/campus' },
    prices: { label: 'See student prices', icon: BadgePercent, to: '/campus' },
    shows: { label: 'Find a show', icon: Ticket, to: '/explore' },
};

const BadgesPage = () => {
    const t = useT();
    const navigate = useNavigate();
    useDynamicMeta({ page: 'campus' });
    const on = useCampusOn();
    const authReady = useAppStore(s => s.authReady);
    const uid = useAppStore(s => s.authUser?.uid);
    const { error: campusError } = useCampus();
    const { student, badges, error } = useCampusBadges();
    const [open, setOpen] = useState(null);
    if (!on) return authReady ? <AppNotFound /> : null;
    const actionFor = (badge) => { const go = GO[badge.todo]; return go ? { label: go.label, icon: go.icon, onClick: () => { setOpen(null); navigate(appPath(go.to)); } } : null; };
    const locked = authReady && (!uid || (student && student.status !== 'verified'));
    const failed = campusError || error;
    return (
        <PageBody>
            <div>
                <BackButton to={appPath('/campus')}>{t('Campus')}</BackButton>
                <PageHeader title={t('Your')} highlight={t('badges.')} />
            </div>
            {locked ? <EmptyState icon={Award} title={t('Verify your college to start')} message={t('Your first badge is yours as soon as you do.')} action={<Button to={appPath('/campus/verify')}>{t('Verify my college')}</Button>} />
                : badges.length ? (
                    <div className="space-y-8">
                        <TrophyCase badges={badges} onOpen={setOpen} actionFor={actionFor} line="Earn them with tasks, brands and nights out." />
                        {CAMPUS_FAMILIES.map((f) => {
                            const list = badges.filter(b => b.set === f.id);
                            return (
                                <section key={f.id} className="space-y-3">
                                    <div className="flex items-end justify-between gap-3">
                                        <div>
                                            <h2 className="font-heading text-[20px] font-extrabold tracking-[-0.03em]">{t(f.label)}</h2>
                                            <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t(f.blurb)}</p>
                                        </div>
                                        <span className="shrink-0 rounded-full bg-black/[0.04] px-2.5 py-1 text-[12px] font-black tabular-nums text-gray-600 dark:bg-white/[0.06] dark:text-zinc-300">{list.filter(b => b.earned).length}/{list.length}</span>
                                    </div>
                                    <div className={cn('grid gap-2.5 sm:grid-cols-4 lg:grid-cols-6', list.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>{list.map(b => <BadgeTile key={b.id} badge={b} onOpen={setOpen} />)}</div>
                                </section>
                            );
                        })}
                        <CampusBadgeSheet badge={open} onClose={() => setOpen(null)} actionFor={actionFor} />
                    </div>
                ) : failed ? <EmptyState icon={Award} title={t('We couldn’t load your badges')} message={failed} action={<Button variant="secondary" to={appPath('/campus')}>{t('Back to Campus')}</Button>} />
                    : <div className="h-96 animate-pulse rounded-[2rem] bg-black/[0.05] dark:bg-white/[0.05]" />}
        </PageBody>
    );
};

export default BadgesPage;
