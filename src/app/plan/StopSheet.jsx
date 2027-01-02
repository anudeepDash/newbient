import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Button, INPUT, Sheet, TextInput } from '../../components/app';
import DateInput from '../../components/ui/DateInput';
import { cn } from '../../lib/utils';
import { STOP_IDEAS, readStop } from '../../lib/planStops';
import { useT } from '../../i18n';
import { TEXT_LINK } from '../creator/home/plain';

const Label = ({ children }) => <span className="mb-1.5 block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{children}</span>;
const blank = (day, idea) => ({ title: idea || '', where: '', date: day || '', time: '', cost: '' });

/*
 * Adding a stop of your own, or changing one. Only the name and the day are needed, and the day is
 * filled in from the plan. The server checks the same things again (lib/planStops readStop).
 *   stop  the one being changed    day, idea  what a new one starts with
 */
const StopSheet = ({ open, onClose, stop, day, idea, busy, title, save, onSave, onDrop }) => {
    const t = useT();
    const [v, setV] = useState(() => blank(day, idea));
    const [error, setError] = useState('');
    useEffect(() => {
        if (!open) return;
        setError('');
        setV(stop ? { title: stop.title, where: [stop.place, stop.map].filter(Boolean).join(' '), date: stop.date, time: stop.time || '', cost: stop.cost ?? '' } : blank(day, idea));
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
    const set = (k) => (e) => { setError(''); setV(s => ({ ...s, [k]: e.target.value })); };
    const send = () => {
        const r = readStop(v);
        if (r.error) { setError(r.error); return; }
        onSave(v);
    };
    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={title || (stop ? t('Change this stop') : t('Add a stop'))}
            width="sm"
            footer={(
                <div className="space-y-3">
                    {error && <p role="alert" className="text-[14px] font-semibold text-red-700 dark:text-red-400">{t(error)}</p>}
                    <Button size="lg" className="w-full" loading={busy} onClick={send}>{save || (stop ? t('Save') : t('Add to plan'))}</Button>
                    {stop && onDrop && <button type="button" disabled={busy} onClick={onDrop} className={cn(TEXT_LINK, 'w-full justify-center text-red-700 dark:text-red-400')}>{t('Take it out')}</button>}
                </div>
            )}
        >
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
                {!stop && (
                    <div className="flex flex-wrap gap-2">
                        {STOP_IDEAS.map(x => (
                            <button key={x} type="button" aria-pressed={v.title === t(x)} onClick={() => setV(s => ({ ...s, title: t(x) }))} className={cn('h-10 rounded-full px-3.5 text-[14px] font-bold', v.title === t(x) ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.08]')}>{t(x)}</button>
                        ))}
                    </div>
                )}
                <TextInput label={t('What is it?')} value={v.title} onChange={set('title')} maxLength={60} placeholder={t('Dinner')} />
                <TextInput label={t('Where (optional)')} value={v.where} onChange={set('where')} maxLength={1200} hint={t('Type a name, or paste a Google Maps link')} />
                <div>
                    <Label>{t('Day')}</Label>
                    <DateInput type="date" required value={v.date} min={format(new Date(), 'yyyy-MM-dd')} onChange={set('date')} aria-label={t('Day')} className={cn(INPUT, 'h-[52px] px-4')} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <Label>{t('Time (optional)')}</Label>
                        <DateInput type="time" value={v.time} onChange={set('time')} aria-label={t('Time')} className={cn(INPUT, 'h-[52px] px-4')} />
                    </div>
                    <TextInput label={t('₹ each (optional)')} value={v.cost} onChange={(e) => set('cost')({ target: { value: e.target.value.replace(/\D/g, '') } })} inputMode="numeric" maxLength={6} />
                </div>
                <button type="submit" className="sr-only" tabIndex={-1}>{t('Save')}</button>
            </form>
        </Sheet>
    );
};

export default StopSheet;
