import React, { useEffect, useMemo, useRef, useState } from 'react';
import GraduationCap from '../../../icons/graduation-cap';
import { Avatar, Badge, Card, EmptyState, Pagination, SURFACE, SearchInput, Select } from '../ui';
import { collegeKey } from '../../../lib/campus';
import { cn } from '../../../lib/utils';
import { niceDate, plural } from './kit';
import { StudentRecord } from './records';

const SIZE = 50;
const GRID = 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,0.8fr)_80px_minmax(0,1fr)_120px]';

const StudentsPage = ({ campus }) => {
    const [search, setSearch] = useState('');
    const [college, setCollege] = useState('');
    const [page, setPage] = useState(1);
    const [picked, setPicked] = useState(null);
    const last = useRef(null);
    if (picked) last.current = picked;
    const { students, ambassadors } = campus.data;
    useEffect(() => { setPage(1); }, [search, college]);

    const colleges = useMemo(() => {
        const map = new Map();
        students.forEach(s => { const k = collegeKey(s.college); map.set(k, { name: map.get(k)?.name || s.college, n: (map.get(k)?.n || 0) + 1 }); });
        return [...map].sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name));
    }, [students]);
    const roles = useMemo(() => {
        const map = new Map();
        ambassadors.filter(a => a.status === 'picked').forEach(a => map.set(a.uid, [...(map.get(a.uid) || []), a.brand]));
        return map;
    }, [ambassadors]);
    if (!students.length) return <Card><EmptyState icon={GraduationCap} title="No verified students yet" description="They show here once their college email or student ID is checked." /></Card>;

    const q = search.trim().toLowerCase();
    const shown = students.filter(s => (!college || collegeKey(s.college) === college) && (!q || [s.name, s.college, s.city, s.course].some(v => String(v || '').toLowerCase().includes(q))));
    const pages = Math.max(1, Math.ceil(shown.length / SIZE));
    const at = Math.min(page, pages);
    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <SearchInput value={search} onChange={setSearch} placeholder="Search name, college or city" className="sm:w-80" />
                {colleges.length > 1 && <Select label="College" value={college} onChange={setCollege} className="sm:w-72" options={[{ value: '', label: 'Every college' }, ...colleges.map(([value, c]) => ({ value, label: `${c.name} (${c.n})` }))]} />}
                <p className="text-[13px] text-gray-500 dark:text-zinc-400 sm:ml-auto">{plural(shown.length, 'student')}</p>
            </div>
            {!shown.length ? <Card><EmptyState icon={GraduationCap} title="Nobody matches that" /></Card> : (
                <div className={cn(SURFACE, 'overflow-hidden')}>
                    <div aria-hidden="true" className={cn('hidden gap-4 border-b border-black/[0.06] px-5 py-3 text-[12px] text-gray-500 dark:border-white/[0.08] dark:text-zinc-400 lg:grid', GRID)}><span>Student</span><span>College</span><span>City</span><span>Finishes</span><span>Programmes</span><span>Verified until</span></div>
                    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        {shown.slice((at - 1) * SIZE, at * SIZE).map(s => (
                            <li key={s.uid}>
                                <button type="button" onClick={() => setPicked(s)} className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 text-left text-[14px] hover:bg-black/[0.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/40 dark:hover:bg-white/[0.03] lg:px-5', GRID)}>
                                    <span className="flex min-w-0 items-center gap-3"><Avatar name={s.name} size={36} /><span className="min-w-0"><span className="block truncate text-[15px] font-bold">{s.name}</span><span className="block truncate text-[13px] text-gray-500 dark:text-zinc-400"><span className="lg:hidden">{s.college}</span><span className="hidden lg:inline">{s.course}</span></span></span></span>
                                    <span className="hidden truncate lg:block">{s.college}</span>
                                    <span className="hidden truncate lg:block">{s.city}</span>
                                    <span className="hidden tabular-nums lg:block">{s.gradYear}</span>
                                    <span className="hidden truncate lg:block">{(roles.get(s.uid) || []).join(', ')}</span>
                                    <span className="justify-self-end text-[13px] lg:justify-self-start lg:text-[14px]">{s.status === 'ended' ? <Badge>Ended</Badge> : <span className="hidden lg:inline">{niceDate(s.until)}</span>}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    <Pagination page={at} pageCount={pages} onChange={setPage} total={shown.length} pageSize={SIZE} />
                </div>
            )}
            {last.current && <StudentRecord key={last.current.uid} student={last.current} campus={campus} open={Boolean(picked)} onClose={() => setPicked(null)} />}
        </div>
    );
};

export default StudentsPage;
