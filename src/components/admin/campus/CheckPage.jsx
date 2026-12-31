import React, { useState } from 'react';
import ClipboardCheck from '../../../icons/clipboard-check';
import { Card, EmptyState, SegmentedTabs } from '../ui';
import { PersonRow, Split, daysSince, waited } from './kit';
import { EntryRecord, IdRecord, PersonRecord } from './records';

const KINDS = [['id', 'Student IDs'], ['task', 'Tasks'], ['person', 'Applications']];

/* Everything waiting for an answer, oldest first, answered one after another. */
const CheckPage = ({ campus }) => {
    const [kind, setKind] = useState('all');
    const { queue } = campus;
    const count = (k) => queue.filter(q => q.kind === k).length;
    const kinds = KINDS.filter(([k]) => count(k));
    // The last one of a kind answered: back to everything.
    const on = kinds.some(([k]) => k === kind) ? kind : 'all';
    if (!queue.length) return <Card><EmptyState icon={ClipboardCheck} title="Nothing to check" description="Student IDs, finished tasks and applications land here." /></Card>;
    return (
        <div className="space-y-4">
            {kinds.length > 1 && <SegmentedTabs value={on} onChange={setKind} className="carousel-scrollbar max-w-full overflow-x-auto" items={[{ value: 'all', label: 'All', count: queue.length }, ...kinds.map(([value, label]) => ({ value, label, count: count(value) }))]} />}
            <Split items={on === 'all' ? queue : queue.filter(q => q.kind === on)} row={q => <PersonRow name={q.name} detail={q.detail} aside={waited(q.at)} tone={daysSince(q.at) >= 3 ? 'font-semibold text-amber-800 dark:text-amber-300' : ''} />}>
                {(q, props) => (q.kind === 'id' ? <IdRecord student={q.record} campus={campus} {...props} />
                    : q.kind === 'task' ? <EntryRecord entry={q.record} campus={campus} {...props} />
                        : <PersonRecord person={q.record} campus={campus} {...props} />)}
            </Split>
        </div>
    );
};

export default CheckPage;
