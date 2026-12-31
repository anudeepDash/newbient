import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import HeartHandshake from '../../../icons/heart-handshake';
import { Badge, Card, EmptyState, SURFACE, SegmentedTabs } from '../ui';
import { PROGRAM_KINDS, kindOf } from '../../../lib/campusRoles';
import { cn } from '../../../lib/utils';
import { Logo, Meter, programName, programState, shortDate } from './kit';

const FILTERS = [['live', 'Running'], ['draft', 'Drafts'], ['over', 'Ended']];

const ProgramCard = ({ program: p, campus, onEdit }) => {
    const state = programState(p, campus.today);
    const waiting = campus.applied.filter(a => a.program === p.id).length;
    const when = state.id === 'over' ? `Ended ${shortDate(p.ends)}` : p.closes >= campus.today ? `Apply by ${shortDate(p.closes)}` : p.ends ? `Ends ${shortDate(p.ends)}` : '';
    const inside = (
        <>
            <span className="flex items-start gap-3">
                <Logo src={p.logo} name={p.brand} size={48} />
                <span className="min-w-0 flex-1"><span className="line-clamp-2 text-[16px] font-bold leading-snug">{programName(p)}</span><span className="mt-0.5 block text-[13px] text-gray-500 dark:text-zinc-400">{[PROGRAM_KINDS[kindOf(p)].label, p.city].filter(Boolean).join(', ')}</span></span>
            </span>
            {state.id === 'draft' ? <span className="mt-auto text-[13px] text-gray-500 dark:text-zinc-400">Not published yet. Open it to finish.</span> : (
                <span className="mt-auto block">
                    <span className="mb-2 flex items-baseline justify-between gap-3 text-[13px]"><span className="font-semibold tabular-nums">{p.picked || 0} of {p.places} picked</span><span className="text-gray-500 dark:text-zinc-400">{when}</span></span>
                    <Meter value={p.picked || 0} max={p.places} />
                </span>
            )}
            {state.id === 'live' && <span className="flex flex-wrap gap-1.5"><Badge tone={state.tone}>{state.label}</Badge>{waiting > 0 && <Badge tone="amber">{waiting} waiting</Badge>}</span>}
        </>
    );
    const cls = cn(SURFACE, 'flex h-full min-h-[172px] w-full flex-col gap-4 p-5 text-left transition-colors hover:border-black/20 dark:hover:border-white/20');
    return state.id === 'draft' ? <button type="button" className={cls} onClick={() => onEdit(p)}>{inside}</button> : <Link className={cls} to={`/admin/campus/programmes/${p.id}`}>{inside}</Link>;
};

const ProgramsPage = ({ campus, onEdit, newButton }) => {
    const [filter, setFilter] = useState('');
    const { programs } = campus.data;
    if (!programs.length) return <Card><EmptyState icon={HeartHandshake} title="No programmes yet" description="Ambassadors for a brand, an internship, or crew for a show. Students apply in Campus and you pick." action={newButton} /></Card>;
    const of = (id) => programs.filter(p => programState(p, campus.today).id === id);
    const filters = FILTERS.filter(([id]) => of(id).length);
    const on = filters.some(([id]) => id === filter) ? filter : filters[0][0];
    return (
        <div className="space-y-4">
            {filters.length > 1 && <SegmentedTabs value={on} onChange={setFilter} items={filters.map(([value, label]) => ({ value, label, count: of(value).length }))} />}
            <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">{of(on).map(p => <li key={p.id}><ProgramCard program={p} campus={campus} onEdit={onEdit} /></li>)}</ul>
        </div>
    );
};

export default ProgramsPage;
