import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Sheet, TextInput } from '../../components/app';
import { useT } from '../../i18n';
import { HAIR, MUTED, Row } from '../creator/home/plain';
import { cn } from '../../lib/utils';

const MAX = 30;

/* Another show for the plan: the ones on its days first, then the rest, soonest first. */
const AddShowSheet = ({ open, onClose, items, plan, busy, onPick }) => {
    const t = useT();
    const [q, setQ] = useState('');
    const days = useMemo(() => new Set(plan.stops.map(s => s.date)), [plan]);
    const shown = useMemo(() => {
        const had = new Set(plan.stops.filter(s => s.type === 'show').map(s => `${s.kind === 'show' ? 'listing' : 'show'}:${s.ref}`));
        const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const all = items.filter(i => /^(listing|show):/.test(i.key) && i.kind !== 'trips' && i.when && !had.has(i.key))
            .filter((i) => { const hay = [i.title, i.venue, i.city, ...(i.lineup || [])].join(' ').toLowerCase(); return words.every(w => hay.includes(w)); });
        const sameDay = (i) => days.has(format(i.when, 'yyyy-MM-dd'));
        return [...all.filter(sameDay), ...all.filter(i => !sameDay(i))].slice(0, MAX);
    }, [items, plan, q, days]);
    return (
        <Sheet open={open} onClose={onClose} title={t('Add a show')} width="sm">
            <TextInput value={q} onChange={e => setQ(e.target.value)} placeholder={t('Show, artist, venue or city')} aria-label={t('Find a show')} type="search" />
            <div className={cn(HAIR, 'mt-2', busy && 'pointer-events-none opacity-60')}>
                {shown.map((i) => {
                    const [kind, ...id] = i.key.split(':');
                    return <Row key={i.key} title={i.title} onClick={() => onPick({ kind: kind === 'listing' ? 'show' : 'event', id: id.join(':') })}>{[format(i.when, 'EEE d MMM'), i.timeLabel, i.venue || i.city].filter(Boolean).join(' · ')}</Row>;
                })}
            </div>
            {!shown.length && <p className={cn('py-6 text-[15px]', MUTED)}>{q ? t('Nothing listed matches that.') : t('No other shows are listed right now.')}</p>}
        </Sheet>
    );
};

export default AddShowSheet;
