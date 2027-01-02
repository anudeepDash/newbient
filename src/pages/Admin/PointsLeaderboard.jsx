import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Coins from '../../icons/coins';
import Flame from '../../icons/flame';
import ChevronDown from '../../icons/chevron-down';
import LayoutDashboard from '../../icons/layout-dashboard';
import Lock from '../../icons/lock';
import RefreshCw from '../../icons/refresh-cw';
import Trophy from '../../icons/trophy';
import Users from '../../icons/users';
import UserCheck from '../../icons/user-check';
import AccessNotice from '../../components/admin/workspace/AccessNotice';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import ExportMenu from '../../components/admin/ExportMenu';
import { Avatar, Badge, Button, Card, EmptyState, Pagination, SURFACE, SearchInput, SegmentedTabs, StatTile } from '../../components/admin/ui';
import { usePointsData } from '../../components/admin/points/usePointsData';
import { POINTS_ROLES } from '../../constants/adminNavigation';
import { useStoreSnapshot } from '../../hooks/useStoreSubscription';
import { earnedSince, pointsPeople, rankPoints } from '../../lib/pointsBoard';
import { useStore } from '../../lib/store';
import { cn } from '../../lib/utils';
import { exportSubtitle, fileDate } from '../../lib/xlsx';

/*
 * Every member and their NB points (daily streaks, Campus tasks, creator
 * welcome points), most earned first; members with none are at the end. For the team only: the app never shows one person's points
 * to another. Nothing here changes points.
 */
const SIZE = 50;
const PERIODS = [
    { value: 'all', label: 'All time', days: 0 },
    { value: '30', label: 'Last 30 days', days: 30 },
    { value: '7', label: 'Last 7 days', days: 7 },
];
const MEDAL = { 1: 'bg-amber-400 text-black', 2: 'bg-zinc-300 text-zinc-900 dark:bg-zinc-400', 3: 'bg-orange-700 text-white dark:bg-orange-400 dark:text-black' };
const GRID = 'grid-cols-[36px_minmax(0,1fr)_auto_20px] lg:grid-cols-[36px_minmax(0,1.6fr)_minmax(0,0.8fr)_130px_120px_110px_20px]';
const num = (n) => n.toLocaleString('en-IN');
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
const shortDay = (d) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

const Row = ({ row, open, onToggle }) => (
    <li>
        <button type="button" onClick={onToggle} aria-expanded={open} className={cn('grid w-full items-center gap-3 px-4 py-3 text-left text-[14px] hover:bg-black/[0.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/40 dark:hover:bg-white/[0.03] lg:gap-4 lg:px-5', GRID)}>
            <span className={cn('flex h-9 w-9 items-center justify-center rounded-full text-[13px] font-extrabold tabular-nums', MEDAL[row.rank] || 'bg-black/[0.05] text-gray-600 dark:bg-white/[0.06] dark:text-zinc-400')}>{row.rank || '–'}</span>
            <span className="flex min-w-0 items-center gap-3">
                <Avatar src={row.photo} name={row.name} size={38} />
                <span className="min-w-0">
                    <span className="flex items-center gap-1.5"><span className="truncate text-[15px] font-bold">{row.name || 'No name'}</span>{row.isCreator && <Badge className="hidden sm:inline-flex">Creator</Badge>}</span>
                    <span className="block truncate text-[13px] text-gray-500 dark:text-zinc-400">
                        <span className="lg:hidden">{row.streak ? `${days(row.streak)} in a row` : 'No streak now'}</span>
                        <span className="hidden lg:inline">{row.phone || row.email}</span>
                    </span>
                </span>
            </span>
            <span className="hidden truncate lg:block">{row.city}</span>
            <span className="hidden tabular-nums lg:block">{row.streak ? days(row.streak) : ''}</span>
            <span className="hidden tabular-nums lg:block">{shortDay(row.lastDay)}</span>
            <span className="text-right text-[17px] font-extrabold tabular-nums">{num(row.points)}</span>
            <ChevronDown size={16} className={cn('text-gray-400 transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
            <div className="px-4 pb-5 pl-[64px] text-[14px] lg:pl-[72px] lg:pr-16">
                <p className="break-words text-[13px] text-gray-600 dark:text-zinc-400">{[row.phone, row.email, row.city, `${num(row.balance)} points to spend`, row.best > 0 && `best streak ${days(row.best)}`].filter(Boolean).join(' · ')}</p>
                {!row.recent.length && <p className="mt-2">{row.balance ? 'No details kept for these points.' : 'No points yet.'}</p>}
                {row.recent.length > 0 && (
                    <>
                        <p className="mt-3 font-bold">Latest points</p>
                        <ul className="mt-1 max-w-xl divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                            {row.recent.map((l, i) => (
                                <li key={`${l.at}-${i}`} className="flex items-baseline gap-3 py-1.5">
                                    <span className="min-w-0 flex-1 truncate">{l.reason}</span>
                                    <span className="shrink-0 text-[13px] text-gray-500 dark:text-zinc-400">{shortDay(l.at)}</span>
                                    <span className="w-12 shrink-0 text-right font-bold tabular-nums">{l.delta > 0 ? `+${l.delta}` : l.delta}</span>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
                {row.isCreator && <Link to={`/admin/creators/${row.uid}`} className="mt-3 inline-block font-bold text-emerald-700 hover:underline dark:text-neon-green">Open creator profile</Link>}
            </div>
        )}
    </li>
);

const Board = () => {
    const [period, setPeriod] = useState('all');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(null);
    useStoreSnapshot(['allUsers', 'creators']);
    const users = useStore(s => s.allUsers);
    const creators = useStore(s => s.creators);
    const { balances, ledger, today, error, refresh } = usePointsData(period !== 'all');
    useEffect(() => { setPage(1); setOpen(null); }, [period, search]);

    const picked = PERIODS.find(p => p.value === period);
    const people = useMemo(() => pointsPeople(users || [], creators || []), [users, creators]);
    const usersLoaded = useStore(s => s.subscriptionsLoaded?.allUsers);
    const ready = Boolean(usersLoaded && balances && (!picked.days || ledger));
    const all = useMemo(() => (balances ? rankPoints({ balances, people, today }) : []), [balances, people, today]);
    const rows = useMemo(() => (!picked.days ? all : ready ? rankPoints({ balances, people, today, sums: earnedSince(ledger, picked.days, today) }) : []), [all, balances, ledger, people, picked, ready, today]);
    const q = search.trim().toLowerCase();
    const shown = q ? rows.filter(r => [r.name, r.email, r.phone, r.city].some(v => String(v).toLowerCase().includes(q))) : rows;
    const pages = Math.max(1, Math.ceil(shown.length / SIZE));
    const at = Math.min(page, pages);
    const earners = all.filter(r => r.points > 0);
    const onStreak = all.filter(r => r.streak > 0);
    const longest = onStreak.reduce((best, r) => (!best || r.streak > best.streak ? r : best), null);
    const stat = (v) => (balances && usersLoaded ? num(v) : '–');

    const exportSpec = () => ({
        filename: `newbi-points-leaderboard-${period === 'all' ? 'all-time' : `${period}-days`}-${fileDate()}`,
        sheetName: 'NB points',
        title: 'NB points leaderboard',
        subtitle: exportSubtitle(shown.length, 'member', picked.label),
        rows: shown,
        columns: [
            { header: 'Rank', type: 'number', value: r => r.rank || null },
            { header: 'Name', value: r => r.name },
            { header: 'Phone', value: r => r.phone },
            { header: 'Email', value: r => r.email },
            { header: 'City', value: r => r.city },
            { header: `Points earned (${picked.label.toLowerCase()})`, type: 'number', value: r => r.points },
            { header: 'Points to spend', type: 'number', value: r => r.balance },
            { header: 'Streak now (days)', type: 'number', value: r => r.streak },
            { header: 'Best streak (days)', type: 'number', value: r => r.best },
            { header: 'Last daily claim', value: r => r.lastDay },
        ],
    });

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <StatTile label="People with points" value={stat(earners.length)} hint={balances && usersLoaded ? `of ${num(all.length)} members` : undefined} icon={Users} tone="blue" />
                <StatTile label="Points earned" value={stat(all.reduce((n, r) => n + r.points, 0))} hint="By everyone, all time" icon={Coins} tone="amber" />
                <StatTile label="Claimed today" value={stat(all.filter(r => r.lastDay === today).length)} hint={balances ? `${num(onStreak.length)} on a streak` : undefined} icon={UserCheck} tone="green" />
                <StatTile label="Longest streak now" value={balances ? days(longest?.streak || 0) : '–'} hint={longest ? longest.name || 'No name' : undefined} icon={Flame} tone="orange" />
            </div>

            <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
                <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                    <SegmentedTabs value={period} onChange={setPeriod} items={PERIODS} />
                </div>
                <div className="flex flex-1 items-center gap-2 xl:justify-end">
                    <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone or city" className="flex-1 xl:max-w-xs" />
                    <Button onClick={refresh} disabled={!ready && !error} aria-label="Refresh" title="Refresh" className="w-11 px-0"><RefreshCw size={15} className={cn(!ready && !error && 'animate-spin')} /></Button>
                    <ExportMenu getSpec={exportSpec} />
                </div>
            </div>

            {error ? <Card className="flex items-center justify-between gap-3 p-4 text-[14px] font-semibold text-red-700 dark:text-red-300"><span>The points didn't load.</span><Button onClick={refresh}>Try again</Button></Card>
                : !ready ? <Card className="p-10 text-center text-[14px] text-gray-500 dark:text-zinc-400">Loading points…</Card>
                    : !shown.length ? <Card><EmptyState icon={Trophy} title={q ? 'Nobody matches that' : 'No members yet'} /></Card>
                        : (
                            <div className={cn(SURFACE, 'overflow-hidden')}>
                                <div aria-hidden="true" className={cn('hidden gap-4 border-b border-black/[0.06] px-5 py-3 text-[12px] text-gray-500 dark:border-white/[0.08] dark:text-zinc-400 lg:grid', GRID)}><span>Rank</span><span>Person</span><span>City</span><span>Streak now</span><span>Last claim</span><span className="text-right">Points</span><span /></div>
                                <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                                    {shown.slice((at - 1) * SIZE, at * SIZE).map(r => <Row key={r.uid} row={r} open={open === r.uid} onToggle={() => setOpen(open === r.uid ? null : r.uid)} />)}
                                </ul>
                                <Pagination page={at} pageCount={pages} onChange={setPage} total={shown.length} pageSize={SIZE} />
                            </div>
                        )}
        </div>
    );
};

const PointsLeaderboard = () => {
    const role = useStore(s => s.user?.role);
    if (!POINTS_ROLES.includes(role)) {
        return (
            <AccessNotice icon={Lock} tone="indigo" title="NB points is for founders and admins" actions={<Button as={Link} to="/admin" variant="primary" className="h-12 w-full"><LayoutDashboard size={15} /> Back to the dashboard</Button>}>
                Your role can't open the points leaderboard. Ask a founder if you need something here.
            </AccessNotice>
        );
    }
    return (
        <AdminCommunityHubLayout studioHeader={{ title: 'NB points', icon: Trophy, description: 'Every member and how many they’ve earned. Only the team sees this' }}>
            <Board />
        </AdminCommunityHubLayout>
    );
};

export default PointsLeaderboard;
