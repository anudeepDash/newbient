import React, { useState } from 'react';
import ClipboardCheck from '../../../icons/clipboard-check';
import { Badge, Card, EmptyState, SURFACE, SegmentedTabs } from '../ui';
import { TASK_KINDS } from '../../../lib/campus';
import { PROGRAM_KINDS, kindOf } from '../../../lib/campusRoles';
import { cn } from '../../../lib/utils';
import { Meter, shortDate, taskState } from './kit';

const GRID = 'lg:grid-cols-[minmax(0,1fr)_120px_150px_120px_80px]';

/* Tasks as rows: what it is, points, how many have done it, the last day. `sorted`: already filtered to live ones, so they don't each say it. */
export const TaskList = ({ tasks, campus, onOpen, empty, sorted }) => {
    if (!tasks.length) return <Card><EmptyState icon={ClipboardCheck} title="No tasks yet" description={empty} /></Card>;
    return (
        <div className={cn(SURFACE, 'overflow-hidden')}>
            <div aria-hidden="true" className={cn('hidden gap-4 border-b border-black/[0.06] px-5 py-3 text-[12px] text-gray-500 dark:border-white/[0.08] dark:text-zinc-400 lg:grid', GRID)}><span>Task</span><span>Points</span><span>Done</span><span>Last day</span><span /></div>
            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {tasks.map(t => {
                    const state = taskState(t, campus.today);
                    const waiting = campus.data.entries.filter(e => e.task === t.id).length;
                    const program = t.program && campus.programOf(t.program);
                    const who = [t.by || TASK_KINDS[t.kind], t.program && `only for its ${program ? PROGRAM_KINDS[kindOf(program)].people.toLowerCase() : 'programme'}`, t.city].filter(Boolean).join(', ');
                    return (
                        <li key={t.id}>
                            <button type="button" onClick={() => onOpen(t)} className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-4 text-left hover:bg-black/[0.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/40 dark:hover:bg-white/[0.03] lg:px-5', GRID)}>
                                <span className="min-w-0"><span className="line-clamp-2 text-[15px] font-bold leading-snug">{t.title}</span><span className="mt-0.5 block truncate text-[13px] text-gray-500 dark:text-zinc-400">{who}</span></span>
                                <span className="justify-self-end lg:order-last">{!(sorted && state.id === 'live') && <Badge tone={state.tone}>{state.label}</Badge>}</span>
                                <span className="hidden text-[14px] font-semibold tabular-nums lg:block">{t.points ? `${t.points} NB` : '–'}</span>
                                <span className="hidden text-[14px] tabular-nums lg:block"><span className="font-semibold">{t.done || 0}</span>{t.places ? <span className="text-gray-500 dark:text-zinc-400"> of {t.places}</span> : null}{t.places ? <Meter value={t.done || 0} max={t.places} className="mt-1.5 w-24" /> : null}{waiting > 0 && <span className="mt-1 block text-[12px] font-semibold text-amber-800 dark:text-amber-300">{waiting} to check</span>}</span>
                                <span className="hidden text-[14px] lg:block">{shortDate(t.ends) || '–'}</span>
                                <span className="col-span-2 text-[13px] text-gray-600 dark:text-zinc-300 lg:hidden">{[t.points && `${t.points} NB`, `${t.done || 0}${t.places ? ` of ${t.places}` : ''} done`, waiting && `${waiting} to check`, t.ends && `until ${shortDate(t.ends)}`].filter(Boolean).join(' · ')}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};

const FILTERS = [['live', 'Live'], ['draft', 'Drafts'], ['over', 'Over']];
const TasksPage = ({ campus, onOpen, newButton }) => {
    const [filter, setFilter] = useState('');
    const { tasks } = campus.data;
    if (!tasks.length) return <Card><EmptyState icon={ClipboardCheck} title="No tasks yet" description="Write one, and verified students see it in their Campus tab." action={newButton} /></Card>;
    const of = (id) => tasks.filter(t => taskState(t, campus.today).id === id);
    const filters = FILTERS.filter(([id]) => of(id).length);
    const on = filters.some(([id]) => id === filter) ? filter : filters[0][0];
    return (
        <div className="space-y-4">
            {filters.length > 1 && <SegmentedTabs value={on} onChange={setFilter} items={filters.map(([value, label]) => ({ value, label, count: of(value).length }))} />}
            <TaskList sorted tasks={of(on)} campus={campus} onOpen={onOpen} />
        </div>
    );
};

export default TasksPage;
